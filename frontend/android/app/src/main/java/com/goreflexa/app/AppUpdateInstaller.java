package com.goreflexa.app;

import android.content.Context;
import android.content.Intent;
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
 * - Downloads HTTPS-only release APKs into app-private cache/updates/
 * - Verifies SHA-256 checksum (when supplied), exact package ID (com.goreflexa.app),
 *   and strictly higher versionCode before invoking Android's official Package Installer
 * - Respects Android 8+ REQUEST_INSTALL_PACKAGES without bypassing OS security
 * - Preserves all user data, login sessions, habits, alarms, and preferences via standard in-place upgrade
 */
public class AppUpdateInstaller {
    public interface EventCallback {
        void onEvent(JSONObject detail);
    }

    private static final int CONNECT_TIMEOUT_MS = 20_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final long MIN_VALID_APK_BYTES = 50_000L;

    private final Context appContext;
    private final EventCallback callback;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean cancelled = new AtomicBoolean(false);
    private final AtomicBoolean running = new AtomicBoolean(false);

    private volatile File pendingVerifiedApk = null;
    private volatile long pendingTargetVersionCode = 0;
    private volatile String pendingTargetVersion = "";

    public AppUpdateInstaller(Context context, EventCallback callback) {
        this.appContext = context.getApplicationContext();
        this.callback = callback;
        cleanupOldCacheFiles();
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
        if (running.getAndSet(true)) {
            return;
        }

        cancelled.set(false);
        pendingVerifiedApk = null;
        pendingTargetVersionCode = targetVersionCode;
        pendingTargetVersion = targetVersion != null ? targetVersion : "";

        executor.execute(() -> {
            HttpURLConnection conn = null;
            File outFile = null;
            try {
                emit("downloading", 0, "Connecting to GoReflexa release server...", targetVersionCode, pendingTargetVersion);

                File updatesDir = new File(appContext.getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                outFile = new File(updatesDir, "goreflexa-update-" + targetVersionCode + ".apk");
                if (outFile.exists()) {
                    outFile.delete();
                }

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
                     FileOutputStream out = new FileOutputStream(outFile)) {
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

                if (downloaded < MIN_VALID_APK_BYTES) {
                    throw new Exception("Downloaded update file appears incomplete or corrupted.");
                }

                emit("verifying", 100, "Verifying package authenticity & checksum...", targetVersionCode, pendingTargetVersion);

                // 1. Verify SHA-256 digest when provided by centralized release metadata
                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    String actualSha = computeSha256(outFile);
                    if (!actualSha.equalsIgnoreCase(expectedSha256.trim())) {
                        throw new Exception("APK integrity check failed (SHA-256 mismatch).");
                    }
                }

                // 2. Verify APK package ID matches com.goreflexa.app and versionCode is strictly newer
                PackageManager pm = appContext.getPackageManager();
                PackageInfo archiveInfo = pm.getPackageArchiveInfo(outFile.getAbsolutePath(), 0);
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

                pendingVerifiedApk = outFile;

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

                launchSystemInstaller(outFile, targetVersionCode, pendingTargetVersion);
            } catch (InterruptedException ie) {
                deleteQuietly(outFile);
                emit("interrupted", 0, "Download was interrupted. Tap Retry Update to resume.", targetVersionCode, pendingTargetVersion);
            } catch (Exception e) {
                deleteQuietly(outFile);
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
        File apk = pendingVerifiedApk;
        if (apk == null || !apk.exists()) {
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

    private void cleanupOldCacheFiles() {
        try {
            File updatesDir = new File(appContext.getCacheDir(), "updates");
            if (!updatesDir.exists() || !updatesDir.isDirectory()) return;
            File[] files = updatesDir.listFiles();
            if (files == null) return;
            for (File f : files) {
                deleteQuietly(f);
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
