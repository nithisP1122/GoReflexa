package com.goreflexa.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * Secure in-app Android APK updater for GoReflexa (com.goreflexa.app).
 * - Downloads HTTPS-only release APKs into app-private cache/updates/ using a temp .part file
 * - Verifies SHA-256 checksum (when supplied), exact package ID, and strictly newer versionCode
 * - Persists pending/completed update state in Android SharedPreferences and reconciles against
 *   OS PackageManager on every startup/resume so verified updates never repeat across restarts/reboots
 * - Respects Android 8+ REQUEST_INSTALL_PACKAGES without bypassing OS security
 */
public class AppUpdateInstaller {
    public interface EventCallback {
        void onEvent(JSONObject detail);
    }

    private static final int CONNECT_TIMEOUT_MS = 20_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final long MIN_VALID_APK_BYTES = 50_000L;

    private static final String PREFS_NAME = "goreflexa_app_update_prefs";
    private static final String KEY_PENDING_CODE = "pending_target_code";
    private static final String KEY_PENDING_VERSION = "pending_target_version";
    private static final String KEY_PENDING_STARTED_AT = "pending_started_at";
    private static final String KEY_COMPLETED_CODE = "last_completed_code";
    private static final String KEY_COMPLETED_VERSION = "last_completed_version";
    private static final String KEY_COMPLETED_AT = "last_completed_at";
    private static final String KEY_VERIFIED_APK_PATH = "verified_apk_path";
    private static final String KEY_VERIFIED_APK_SHA = "verified_apk_sha";

    private final Context appContext;
    private final EventCallback callback;
    private final SharedPreferences prefs;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final AtomicBoolean running = new AtomicBoolean(false);

    private volatile File pendingVerifiedApk = null;
    private volatile long pendingTargetVersionCode = 0;
    private volatile String pendingTargetVersion = "";

    public AppUpdateInstaller(Context context, EventCallback callback) {
        this.appContext = context.getApplicationContext();
        this.callback = callback;
        this.prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        reconcileUpdateState();
    }

    /**
     * Reconciles persisted SharedPreferences update markers strictly against OS PackageManager.
     * Never treats stored flags alone as proof of installation.
     */
    public synchronized JSONObject reconcileUpdateState() {
        JSONObject out = new JSONObject();
        try {
            PackageManager pm = appContext.getPackageManager();
            PackageInfo pInfo = pm.getPackageInfo(appContext.getPackageName(), 0);
            long installedCode = PackageInfoCompat.getLongVersionCode(pInfo);
            String installedVersion = pInfo.versionName != null ? pInfo.versionName : "";

            long pendingCode = prefs.getLong(KEY_PENDING_CODE, 0L);
            String pendingVer = prefs.getString(KEY_PENDING_VERSION, "");
            long completedCode = prefs.getLong(KEY_COMPLETED_CODE, 0L);
            String completedVer = prefs.getString(KEY_COMPLETED_VERSION, "");
            String storedApkPath = prefs.getString(KEY_VERIFIED_APK_PATH, "");

            if (pendingCode > 0 && installedCode >= pendingCode) {
                // OS PackageManager confirmed installation completed
                prefs.edit()
                        .remove(KEY_PENDING_CODE)
                        .remove(KEY_PENDING_VERSION)
                        .remove(KEY_PENDING_STARTED_AT)
                        .remove(KEY_VERIFIED_APK_PATH)
                        .remove(KEY_VERIFIED_APK_SHA)
                        .putLong(KEY_COMPLETED_CODE, installedCode)
                        .putString(KEY_COMPLETED_VERSION, installedVersion)
                        .putLong(KEY_COMPLETED_AT, System.currentTimeMillis())
                        .apply();
                pendingCode = 0L;
                pendingVer = "";
                completedCode = installedCode;
                completedVer = installedVersion;
                pendingVerifiedApk = null;
                cleanupObsoleteCacheFiles(installedCode);
            } else if (completedCode > installedCode) {
                // Stored flag exceeded actual PackageInfo -> reset untrusted flag
                prefs.edit()
                        .remove(KEY_COMPLETED_CODE)
                        .remove(KEY_COMPLETED_VERSION)
                        .remove(KEY_COMPLETED_AT)
                        .apply();
                completedCode = 0L;
                completedVer = "";
            } else {
                cleanupObsoleteCacheFiles(installedCode);
            }

            if (pendingCode > 0 && pendingVerifiedApk == null && storedApkPath != null && !storedApkPath.isEmpty()) {
                File candidate = new File(storedApkPath);
                if (candidate.exists()) {
                    pendingVerifiedApk = candidate;
                    pendingTargetVersionCode = pendingCode;
                    pendingTargetVersion = pendingVer != null ? pendingVer : "";
                }
            }

            out.put("installedVersionCode", installedCode);
            out.put("installedVersionName", installedVersion);
            out.put("pendingTargetCode", pendingCode);
            out.put("pendingTargetVersion", pendingVer != null ? pendingVer : "");
            out.put("lastCompletedCode", completedCode);
            out.put("lastCompletedVersion", completedVer != null ? completedVer : "");
            out.put("isDownloading", running.get());
            out.put("hasPendingVerifiedApk", pendingVerifiedApk != null && pendingVerifiedApk.exists());
        } catch (Exception ignored) {}
        return out;
    }

    public String getNativeUpdateStateJson() {
        return reconcileUpdateState().toString();
    }

    public boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return appContext.getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    public void openUnknownSourcesSettings(Context activityContext) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + appContext.getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activityContext.startActivity(intent);
            } catch (Exception e) {
                emit("failed", 0, "Unable to open Android install permission settings.", pendingTargetVersionCode, pendingTargetVersion);
            }
        }
    }

    public void startDownloadAndInstall(
            String apkUrl,
            String expectedSha256,
            long targetVersionCode,
            String targetVersion
    ) {
        if (apkUrl == null || !apkUrl.trim().toLowerCase(Locale.US).startsWith("https://")) {
            emit("failed", 0, "Update blocked: download URL must use HTTPS.", targetVersionCode, targetVersion);
            return;
        }

        try {
            PackageInfo installedNow = appContext.getPackageManager().getPackageInfo(appContext.getPackageName(), 0);
            long installedNowCode = PackageInfoCompat.getLongVersionCode(installedNow);
            if (targetVersionCode > 0 && installedNowCode >= targetVersionCode) {
                reconcileUpdateState();
                cleanupObsoleteCacheFiles(installedNowCode);
                emit("completed", 100, "GoReflexa v" + (installedNow.versionName != null ? installedNow.versionName : "") + " is already installed.", installedNowCode, installedNow.versionName != null ? installedNow.versionName : "");
                return;
            }
        } catch (Exception ignored) {}

        if (running.getAndSet(true)) {
            return;
        }

        cancelled.set(false);
        pendingVerifiedApk = null;
        pendingTargetVersionCode = targetVersionCode;
        pendingTargetVersion = targetVersion != null ? targetVersion : "";

        prefs.edit()
                .putLong(KEY_PENDING_CODE, targetVersionCode)
                .putString(KEY_PENDING_VERSION, pendingTargetVersion)
                .putLong(KEY_PENDING_STARTED_AT, System.currentTimeMillis())
                .remove(KEY_VERIFIED_APK_PATH)
                .apply();

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File partFile = null;
            File finalFile = null;
            try {
                File updatesDir = new File(appContext.getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                finalFile = new File(updatesDir, "goreflexa-update-" + targetVersionCode + ".apk");
                partFile = new File(updatesDir, "goreflexa-update-" + targetVersionCode + ".apk.part");
                deleteQuietly(partFile);

                // Reuse already-verified cached APK if present & matches expected SHA-256 and versionCode
                boolean reusedVerified = false;
                if (finalFile.exists() && finalFile.length() >= MIN_VALID_APK_BYTES) {
                    try {
                        PackageManager pmCheck = appContext.getPackageManager();
                        PackageInfo existingArch = pmCheck.getPackageArchiveInfo(finalFile.getAbsolutePath(), 0);
                        PackageInfo instCheck = pmCheck.getPackageInfo(appContext.getPackageName(), 0);
                        boolean shaOk = expectedSha256 == null || expectedSha256.trim().isEmpty()
                                || computeSha256(finalFile).equalsIgnoreCase(expectedSha256.trim());
                        if (shaOk && existingArch != null
                                && appContext.getPackageName().equals(existingArch.packageName)
                                && PackageInfoCompat.getLongVersionCode(existingArch) > PackageInfoCompat.getLongVersionCode(instCheck)) {
                            reusedVerified = true;
                        } else {
                            deleteQuietly(finalFile);
                        }
                    } catch (Exception ignored) {
                        deleteQuietly(finalFile);
                    }
                }

                if (!reusedVerified) {
                    emit("downloading", 0, "Connecting to GoReflexa release server...", targetVersionCode, pendingTargetVersion);
                    URL url = new URL(apkUrl.trim());
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setInstanceFollowRedirects(true);
                    conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                    conn.setReadTimeout(READ_TIMEOUT_MS);
                    conn.setRequestMethod("GET");

                    int statusCode = conn.getResponseCode();
                    if (statusCode < 200 || statusCode >= 300) {
                        throw new Exception("Download server responded with HTTP " + statusCode);
                    }

                    long totalBytes = conn.getContentLengthLong();
                    long downloaded = 0L;
                    int lastReportedPct = -1;

                    try (InputStream in = conn.getInputStream();
                         FileOutputStream out = new FileOutputStream(partFile)) {
                        byte[] buf = new byte[16 * 1024];
                        int read;
                        while ((read = in.read(buf)) != -1) {
                            if (cancelled.get()) {
                                throw new InterruptedException("Download cancelled");
                            }
                            out.write(buf, 0, read);
                            downloaded += read;
                            if (totalBytes > 0) {
                                int pct = (int) Math.min(99, (downloaded * 100L) / totalBytes);
                                if (pct != lastReportedPct && (pct % 3 == 0 || pct >= 95)) {
                                    lastReportedPct = pct;
                                    emit("downloading", pct, "Downloading update (" + pct + "%)...", targetVersionCode, pendingTargetVersion);
                                }
                            }
                        }
                        out.flush();
                    }

                    if (downloaded < MIN_VALID_APK_BYTES || (totalBytes > 0 && downloaded < totalBytes)) {
                        throw new Exception("Downloaded update file is incomplete or corrupted.");
                    }

                    if (!partFile.renameTo(finalFile)) {
                        throw new Exception("Unable to finalize downloaded APK file.");
                    }
                }

                emit("verifying", 100, "Verifying package authenticity & checksum...", targetVersionCode, pendingTargetVersion);

                // 1. Verify SHA-256 digest when provided by centralized release metadata
                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    String actualSha = computeSha256(finalFile);
                    if (!actualSha.equalsIgnoreCase(expectedSha256.trim())) {
                        throw new Exception("APK integrity check failed (SHA-256 mismatch).");
                    }
                }

                // 2. Verify APK package ID matches and versionCode is strictly newer
                PackageManager pm = appContext.getPackageManager();
                PackageInfo archiveInfo = pm.getPackageArchiveInfo(finalFile.getAbsolutePath(), 0);
                if (archiveInfo == null) {
                    throw new Exception("Downloaded file is not a valid Android package.");
                }
                if (!appContext.getPackageName().equals(archiveInfo.packageName)) {
                    throw new Exception("Update rejected: package ID mismatch.");
                }

                PackageInfo installedInfo = pm.getPackageInfo(appContext.getPackageName(), 0);
                long installedCode = PackageInfoCompat.getLongVersionCode(installedInfo);
                long archiveCode = PackageInfoCompat.getLongVersionCode(archiveInfo);
                if (archiveCode <= installedCode) {
                    throw new Exception("Downloaded package is not newer than the currently installed version.");
                }
                if (targetVersionCode > 0 && archiveCode < targetVersionCode) {
                    throw new Exception("Downloaded package versionCode (" + archiveCode + ") is older than expected release (" + targetVersionCode + ").");
                }

                pendingVerifiedApk = finalFile;
                prefs.edit()
                        .putString(KEY_VERIFIED_APK_PATH, finalFile.getAbsolutePath())
                        .putString(KEY_VERIFIED_APK_SHA, expectedSha256 != null ? expectedSha256.trim() : "")
                        .apply();

                // 3. Respect Android 8+ install permission before launching official installer
                if (!canRequestPackageInstalls()) {
                    emit(
                            "permission_required",
                            100,
                            "Allow 'Install unknown apps' for GoReflexa in Android Settings to finish updating.",
                            targetVersionCode,
                            pendingTargetVersion
                    );
                    return;
                }

                launchSystemInstaller(finalFile, targetVersionCode, pendingTargetVersion);
            } catch (InterruptedException ie) {
                deleteQuietly(partFile);
                deleteQuietly(finalFile);
                prefs.edit()
                        .remove(KEY_PENDING_CODE)
                        .remove(KEY_PENDING_VERSION)
                        .remove(KEY_PENDING_STARTED_AT)
                        .remove(KEY_VERIFIED_APK_PATH)
                        .apply();
                emit("cancelled", 0, "Update download was cancelled. Tap Update Now whenever you're ready.", targetVersionCode, pendingTargetVersion);
            } catch (Exception e) {
                deleteQuietly(partFile);
                deleteQuietly(finalFile);
                String msg = e.getMessage() != null ? e.getMessage() : "Update download failed.";
                emit("failed", 0, msg, targetVersionCode, pendingTargetVersion);
            } finally {
                if (conn != null) {
                    try {
                        conn.disconnect();
                    } catch (Exception ignored) {}
                }
                running.set(false);
            }
        });
    }

    public boolean retryPendingInstall() {
        reconcileUpdateState();
        File apk = pendingVerifiedApk;
        if (apk == null || !apk.exists()) {
            String stored = prefs.getString(KEY_VERIFIED_APK_PATH, "");
            if (stored != null && !stored.isEmpty()) {
                apk = new File(stored);
            }
        }
        if (apk == null || !apk.exists()) {
            return false;
        }
        try {
            PackageManager pm = appContext.getPackageManager();
            PackageInfo installed = pm.getPackageInfo(appContext.getPackageName(), 0);
            PackageInfo archive = pm.getPackageArchiveInfo(apk.getAbsolutePath(), 0);
            if (archive == null || PackageInfoCompat.getLongVersionCode(archive) <= PackageInfoCompat.getLongVersionCode(installed)) {
                deleteQuietly(apk);
                pendingVerifiedApk = null;
                prefs.edit().remove(KEY_VERIFIED_APK_PATH).apply();
                return false;
            }
        } catch (Exception e) {
            return false;
        }

        if (!canRequestPackageInstalls()) {
            emit(
                    "permission_required",
                    100,
                    "Please enable 'Install unknown apps' for GoReflexa, then tap Install Update.",
                    pendingTargetVersionCode,
                    pendingTargetVersion
            );
            return false;
        }
        launchSystemInstaller(apk, pendingTargetVersionCode, pendingTargetVersion);
        return true;
    }

    private void launchSystemInstaller(File apkFile, long targetVersionCode, String targetVersion) {
        try {
            Uri apkUri = FileProvider.getUriForFile(
                    appContext,
                    appContext.getPackageName() + ".fileprovider",
                    apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            appContext.startActivity(installIntent);
            emit(
                    "installing",
                    100,
                    "Confirm installation in Android to complete your update. Your account and data stay safe.",
                    targetVersionCode,
                    targetVersion
            );
        } catch (Exception e) {
            emit(
                    "failed",
                    0,
                    "Unable to launch Android installer: " + (e.getMessage() != null ? e.getMessage() : "unknown error"),
                    targetVersionCode,
                    targetVersion
            );
        }
    }

    public void cancel() {
        cancelled.set(true);
    }

    public void destroy() {
        cancelled.set(true);
        executor.shutdownNow();
    }

    private void cleanupObsoleteCacheFiles(long installedCode) {
        try {
            File updatesDir = new File(appContext.getCacheDir(), "updates");
            if (!updatesDir.exists() || !updatesDir.isDirectory()) return;
            File[] files = updatesDir.listFiles();
            if (files == null) return;
            PackageManager pm = appContext.getPackageManager();
            for (File f : files) {
                if (f.getName().endsWith(".part")) {
                    deleteQuietly(f);
                    continue;
                }
                if (f.getName().endsWith(".apk")) {
                    try {
                        PackageInfo arch = pm.getPackageArchiveInfo(f.getAbsolutePath(), 0);
                        if (arch == null || PackageInfoCompat.getLongVersionCode(arch) <= installedCode) {
                            deleteQuietly(f);
                        }
                    } catch (Exception ignored) {
                        deleteQuietly(f);
                    }
                }
            }
        } catch (Exception ignored) {}
    }

    private static void deleteQuietly(File file) {
        try {
            if (file != null && file.exists()) {
                file.delete();
            }
        } catch (Exception ignored) {}
    }

    private static String computeSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (FileInputStream fis = new FileInputStream(file)) {
            byte[] buf = new byte[16 * 1024];
            int n;
            while ((n = fis.read(buf)) != -1) {
                digest.update(buf, 0, n);
            }
        }
        byte[] hash = digest.digest();
        StringBuilder sb = new StringBuilder(hash.length * 2);
        for (byte b : hash) {
            sb.append(String.format("%02x", b));
        }
        return sb.toString();
    }

    private void emit(String stage, int progress, String message, long targetVersionCode, String targetVersion) {
        if (callback == null) return;
        try {
            JSONObject obj = new JSONObject();
            obj.put("stage", stage);
            obj.put("progress", progress);
            obj.put("message", message != null ? message : "");
            obj.put("targetVersionCode", targetVersionCode);
            obj.put("targetVersion", targetVersion != null ? targetVersion : "");
            callback.onEvent(obj);
        } catch (Exception ignored) {}
    }
}
