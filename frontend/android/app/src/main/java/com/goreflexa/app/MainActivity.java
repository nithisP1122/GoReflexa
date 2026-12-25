package com.goreflexa.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import androidx.core.content.pm.PackageInfoCompat;
import android.database.Cursor;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.google.firebase.FirebaseApp;
import com.razorpay.PaymentData;
import com.razorpay.PaymentResultWithDataListener;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity implements PaymentResultWithDataListener {
    private static final int REQ_POST_NOTIFICATIONS = 10042;
    private static final int REQ_PICK_CUSTOM_AUDIO = 10043;
    private static final int REQ_RECORD_AUDIO_VOICE_MODE = 10044;
    private static final String PREFS_NOTIF = "goreflexa_notif_prefs";
    private static final String KEY_NOTIF_PROMPTED = "has_prompted_post_notifications";
    private static final String APP_ORIGIN = "https://app.goreflexa.com";

    private static volatile WeakReference<MainActivity> activeInstance = new WeakReference<>(null);
    private String pendingDeepLinkPath = null;
    private GooglePlayBillingManager playBillingManager = null;
    private RazorpayNativeManager razorpayNativeManager = null;
    private AppUpdateInstaller appUpdateInstaller = null;
    private volatile JSONObject pendingRazorpayEvent = null;
    private final GoReflexaNativeBridge nativeBridge = new GoReflexaNativeBridge();
    private WeakReference<WebView> attachedBridgeWebView = new WeakReference<>(null);
    private SpeechRecognizer speechRecognizer = null;
    private volatile boolean speechListeningDesired = false;
    private String pendingSpeechLocale = "en-US";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        activeInstance = new WeakReference<>(this);
        playBillingManager = new GooglePlayBillingManager(this, this::emitPlayBillingEvent);
        razorpayNativeManager = new RazorpayNativeManager(this, this::emitRazorpayEvent);
        appUpdateInstaller = new AppUpdateInstaller(this, this::emitAppUpdateEvent);
        GoReflexaFirebaseMessagingService.ensureChannels(this);
        attachNativeBridge();
        configureWebViewPerformance();
        handleIncomingNavigationIntent(getIntent(), true);
    }

    @Override
    public void onStart() {
        super.onStart();
        activeInstance = new WeakReference<>(this);
        attachNativeBridge();
    }

    @Override
    public void onResume() {
        super.onResume();
        attachNativeBridge();
        if (pendingRazorpayEvent != null) {
            JSONObject queued = pendingRazorpayEvent;
            pendingRazorpayEvent = null;
            new Handler(Looper.getMainLooper()).postDelayed(() -> emitRazorpayEvent(queued), 250L);
        }
    }

    @Override
    public void onPaymentSuccess(String razorpayPaymentId, PaymentData paymentData) {
        if (razorpayNativeManager != null) {
            razorpayNativeManager.handlePaymentSuccess(razorpayPaymentId, paymentData);
        }
    }

    @Override
    public void onPaymentError(int code, String response, PaymentData paymentData) {
        if (razorpayNativeManager != null) {
            razorpayNativeManager.handlePaymentError(code, response, paymentData);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingNavigationIntent(intent, false);
    }

    @Override
    public void onDestroy() {
        if (playBillingManager != null) {
            playBillingManager.destroy();
            playBillingManager = null;
        }
        if (appUpdateInstaller != null) {
            appUpdateInstaller.destroy();
            appUpdateInstaller = null;
        }
        speechListeningDesired = false;
        destroySpeechRecognizerOnUi();
        MainActivity current = activeInstance.get();
        if (current == this) {
            activeInstance = new WeakReference<>(null);
        }
        super.onDestroy();
    }

    private void emitAppUpdateEvent(JSONObject detail) {
        if (detail == null) return;
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_app_update_event', { detail: "
                            + detail.toString()
                            + " }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    private void emitPlayBillingEvent(JSONObject detail) {
        if (detail == null) return;
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_play_billing_event', { detail: "
                            + detail.toString()
                            + " }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    private void emitRazorpayEvent(JSONObject detail) {
        if (detail == null) return;
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_razorpay_event', { detail: "
                            + detail.toString()
                            + " }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                } else {
                    pendingRazorpayEvent = detail;
                }
            } catch (Exception ignored) {
                pendingRazorpayEvent = detail;
            }
        });
    }

    public static void notifyFcmTokenRefreshed(String token) {
        if (token == null || token.isEmpty()) return;
        MainActivity activity = activeInstance.get();
        if (activity == null) return;
        activity.runOnUiThread(() -> {
            try {
                if (activity.getBridge() != null && activity.getBridge().getWebView() != null) {
                    String safeToken = JSONObject.quote(token);
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_native_fcm_token', { detail: { token: "
                            + safeToken
                            + " } }));";
                    activity.getBridge().getWebView().evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    private void handleIncomingNavigationIntent(Intent intent, boolean isColdStart) {
        if (intent == null) return;
        boolean isDebuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (isDebuggable) {
            String debugServerUrl = intent.getStringExtra("debugServerUrl");
            if (debugServerUrl != null
                    && (debugServerUrl.startsWith("http://localhost:")
                    || debugServerUrl.startsWith("http://127.0.0.1:"))) {
                long delayMs = isColdStart ? 450L : 100L;
                new Handler(Looper.getMainLooper()).postDelayed(() -> runOnUiThread(() -> {
                    try {
                        if (getBridge() != null && getBridge().getWebView() != null) {
                            getBridge().getWebView().loadUrl(debugServerUrl);
                        }
                    } catch (Exception ignored) {}
                }), delayMs);
                return;
            }
        }
        String target = intent.getStringExtra("deepLinkUrl");
        if (target == null || target.trim().isEmpty()) {
            target = intent.getStringExtra("url");
        }
        if ((target == null || target.trim().isEmpty()) && Intent.ACTION_VIEW.equals(intent.getAction())) {
            Uri data = intent.getData();
            if (data != null) {
                target = data.toString();
            }
        }
        if (target == null || target.trim().isEmpty()) return;

        String normalizedPath = normalizeInternalPath(target.trim());
        if (normalizedPath == null) return;

        pendingDeepLinkPath = normalizedPath;
        long delayMs = isColdStart ? 1200L : 150L;
        new Handler(Looper.getMainLooper()).postDelayed(() -> navigateWebViewToPath(normalizedPath), delayMs);
    }

    private String normalizeInternalPath(String raw) {
        if (raw.startsWith("/")) {
            return raw;
        }
        try {
            Uri uri = Uri.parse(raw);
            String host = uri.getHost();
            if (host != null && (host.equalsIgnoreCase("app.goreflexa.com") || host.equalsIgnoreCase("localhost"))) {
                String path = uri.getPath();
                if (path == null || path.isEmpty()) path = "/";
                String query = uri.getEncodedQuery();
                return query != null && !query.isEmpty() ? (path + "?" + query) : path;
            }
        } catch (Exception ignored) {}
        return null;
    }

    private void navigateWebViewToPath(String path) {
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    WebView webView = getBridge().getWebView();
                    String currentUrl = webView.getUrl();
                    String serverUrl = getBridge().getServerUrl();
                    String baseOrigin = (serverUrl != null && !serverUrl.trim().isEmpty())
                            ? serverUrl.trim().replaceAll("/+$", "")
                            : APP_ORIGIN;
                    String fullTarget = baseOrigin + path;
                    if (currentUrl != null && currentUrl.startsWith("http")) {
                        String quotedPath = JSONObject.quote(path);
                        String js = "window.dispatchEvent(new CustomEvent('goreflexa_native_deep_link', { detail: { path: "
                                + quotedPath
                                + " } })); if (window.location.pathname + window.location.search !== "
                                + quotedPath
                                + ") { window.location.assign("
                                + quotedPath
                                + "); }";
                        webView.evaluateJavascript(js, null);
                    } else {
                        webView.loadUrl(fullTarget);
                    }
                    pendingDeepLinkPath = null;
                }
            } catch (Exception ignored) {}
        });
    }

    @SuppressLint("JavascriptInterface")
    private void attachNativeBridge() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                if (attachedBridgeWebView.get() != webView) {
                    webView.addJavascriptInterface(nativeBridge, "GoReflexaNative");
                    attachedBridgeWebView = new WeakReference<>(webView);
                }
            }
        } catch (Exception ignored) {}
    }

    private void configureWebViewPerformance() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebView webView = getBridge().getWebView();
                webView.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
                WebSettings settings = webView.getSettings();
                settings.setCacheMode(WebSettings.LOAD_DEFAULT);
                settings.setDomStorageEnabled(true);
                settings.setDatabaseEnabled(true);
                settings.setMediaPlaybackRequiresUserGesture(false);
            }
        } catch (Exception ignored) {}
    }

    private boolean isNotificationPermissionGranted() {
        boolean osEnabled = NotificationManagerCompat.from(this).areNotificationsEnabled();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            boolean runtimeGranted = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;
            return osEnabled && runtimeGranted;
        }
        return osEnabled;
    }

    private boolean isIgnoringBatteryOptimizationsInternal() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    private void emitNotificationPermissionChanged(boolean granted) {
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_native_notif_permission_changed', { detail: { granted: "
                            + (granted ? "true" : "false")
                            + " } }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_PICK_CUSTOM_AUDIO) {
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                Uri uri = data.getData();
                try {
                    int flags = data.getFlags() & Intent.FLAG_GRANT_READ_URI_PERMISSION;
                    getContentResolver().takePersistableUriPermission(
                            uri,
                            flags != 0 ? flags : Intent.FLAG_GRANT_READ_URI_PERMISSION
                    );
                } catch (Exception ignored) {}
                String displayName = resolveAudioDisplayName(uri);
                emitCustomAudioPicked(uri.toString(), displayName, null);
            } else {
                emitCustomAudioPicked("", "", "cancelled");
            }
        }
    }

    private String resolveAudioDisplayName(Uri uri) {
        if (uri == null) return "Custom Audio";
        Cursor cursor = null;
        try {
            cursor = getContentResolver().query(
                    uri,
                    new String[]{OpenableColumns.DISPLAY_NAME},
                    null,
                    null,
                    null
            );
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String name = cursor.getString(idx);
                    if (name != null && !name.trim().isEmpty()) {
                        return name.trim();
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) {
                try {
                    cursor.close();
                } catch (Exception ignored) {}
            }
        }
        String lastSegment = uri.getLastPathSegment();
        if (lastSegment != null && !lastSegment.trim().isEmpty()) {
            int slash = lastSegment.lastIndexOf('/');
            return slash >= 0 ? lastSegment.substring(slash + 1) : lastSegment;
        }
        return "Custom Audio";
    }

    private void emitCustomAudioPicked(String uri, String name, String error) {
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    JSONObject detail = new JSONObject();
                    detail.put("uri", uri != null ? uri : "");
                    detail.put("name", name != null ? name : "");
                    if (error != null) {
                        detail.put("error", error);
                    }
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_custom_audio_picked', { detail: "
                            + detail.toString()
                            + " }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            @NonNull String[] permissions,
            @NonNull int[] grantResults
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_POST_NOTIFICATIONS) {
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED
                    && NotificationManagerCompat.from(this).areNotificationsEnabled();
            emitNotificationPermissionChanged(granted);
        } else if (requestCode == REQ_RECORD_AUDIO_VOICE_MODE) {
            boolean granted = grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            if (granted && speechListeningDesired) {
                startSpeechRecognizerOnUi(pendingSpeechLocale);
            } else {
                speechListeningDesired = false;
                emitSpeechEvent("permission_denied", "", 0f, "Microphone permission denied");
            }
        }
    }

    private void emitSpeechEvent(String type, String text, float level, String error) {
        runOnUiThread(() -> {
            try {
                if (getBridge() != null && getBridge().getWebView() != null) {
                    JSONObject detail = new JSONObject();
                    detail.put("type", type);
                    if (text != null && !text.isEmpty()) detail.put("text", text);
                    if (level > 0f) detail.put("level", level);
                    if (error != null && !error.isEmpty()) detail.put("error", error);
                    String js = "window.dispatchEvent(new CustomEvent('goreflexa_native_speech', { detail: "
                            + detail.toString() + " }));";
                    getBridge().getWebView().evaluateJavascript(js, null);
                }
            } catch (Exception ignored) {}
        });
    }

    private void destroySpeechRecognizerOnUi() {
        runOnUiThread(() -> {
            try {
                if (speechRecognizer != null) {
                    speechRecognizer.cancel();
                    speechRecognizer.destroy();
                    speechRecognizer = null;
                }
            } catch (Exception ignored) {}
        });
    }

    private void startSpeechRecognizerOnUi(String localeTag) {
        runOnUiThread(() -> {
            try {
                if (!speechListeningDesired || isFinishing()) return;
                if (speechRecognizer != null) {
                    try {
                        speechRecognizer.cancel();
                        speechRecognizer.destroy();
                    } catch (Exception ignored) {}
                    speechRecognizer = null;
                }
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                speechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) { emitSpeechEvent("ready", "", 0f, ""); }
                    @Override public void onBeginningOfSpeech() { emitSpeechEvent("speech_start", "", 0f, ""); }
                    @Override public void onRmsChanged(float rmsdB) {
                        float norm = Math.max(0.14f, Math.min(1.0f, (rmsdB + 2.0f) / 12.0f));
                        emitSpeechEvent("rms", "", norm, "");
                    }
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {}
                    @Override public void onEvent(int eventType, Bundle params) {}

                    @Override
                    public void onPartialResults(Bundle partialResults) {
                        if (partialResults == null) return;
                        ArrayList<String> list = partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (list != null && !list.isEmpty()) {
                            emitSpeechEvent("partial", list.get(0), 0f, "");
                        }
                    }

                    @Override
                    public void onResults(Bundle results) {
                        if (results != null) {
                            ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                            if (list != null && !list.isEmpty()) {
                                emitSpeechEvent("final", list.get(0), 0f, "");
                            }
                        }
                        if (speechListeningDesired) {
                            new Handler(Looper.getMainLooper()).postDelayed(() -> startSpeechRecognizerOnUi(localeTag), 140L);
                        }
                    }

                    @Override
                    public void onError(int error) {
                        if (!speechListeningDesired) return;
                        if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                            speechListeningDesired = false;
                            emitSpeechEvent("permission_denied", "", 0f, "Microphone permission denied");
                            return;
                        }
                        if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT) {
                            emitSpeechEvent("error", "", 0f, "Network connection interrupted speech recognition.");
                            return;
                        }
                        if (error == SpeechRecognizer.ERROR_AUDIO) {
                            emitSpeechEvent("error", "", 0f, "Microphone audio capture failed.");
                            return;
                        }
                        // Recoverable no-speech / timeout -> keep continuous session alive cleanly
                        new Handler(Looper.getMainLooper()).postDelayed(() -> startSpeechRecognizerOnUi(localeTag), 200L);
                    }
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
                if (localeTag != null && !localeTag.trim().isEmpty()) {
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, localeTag.trim());
                }
                speechRecognizer.startListening(intent);
            } catch (Exception ex) {
                emitSpeechEvent("error", "", 0f, ex.getMessage() != null ? ex.getMessage() : "Speech recognition unavailable");
            }
        });
    }

    private final class GoReflexaNativeBridge {
        @JavascriptInterface
        public String getNotificationPermissionState() {
            try {
                SharedPreferences prefs = getSharedPreferences(PREFS_NOTIF, Context.MODE_PRIVATE);
                boolean hasPrompted = prefs.getBoolean(KEY_NOTIF_PROMPTED, false);
                boolean granted = isNotificationPermissionGranted();
                boolean osEnabled = NotificationManagerCompat.from(MainActivity.this).areNotificationsEnabled();
                boolean canRequest = false;
                String status;
                if (granted) {
                    status = "granted";
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    boolean showRationale = ActivityCompat.shouldShowRequestPermissionRationale(
                            MainActivity.this,
                            Manifest.permission.POST_NOTIFICATIONS
                    );
                    canRequest = !hasPrompted || showRationale;
                    status = canRequest ? "prompt" : "denied";
                } else {
                    status = "denied";
                }

                JSONObject out = new JSONObject();
                out.put("supported", true);
                out.put("sdkInt", Build.VERSION.SDK_INT);
                out.put("granted", granted);
                out.put("notificationsEnabled", osEnabled);
                out.put("status", status);
                out.put("hasPrompted", hasPrompted);
                out.put("canRequest", canRequest);
                return out.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public String requestNotificationPermission() {
            if (isNotificationPermissionGranted()) {
                return "granted";
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                return "settings_required";
            }
            SharedPreferences prefs = getSharedPreferences(PREFS_NOTIF, Context.MODE_PRIVATE);
            boolean hasPrompted = prefs.getBoolean(KEY_NOTIF_PROMPTED, false);
            boolean showRationale = ActivityCompat.shouldShowRequestPermissionRationale(
                    MainActivity.this,
                    Manifest.permission.POST_NOTIFICATIONS
            );
            if (hasPrompted && !showRationale) {
                return "settings_required";
            }
            prefs.edit().putBoolean(KEY_NOTIF_PROMPTED, true).apply();
            runOnUiThread(() -> ActivityCompat.requestPermissions(
                    MainActivity.this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    REQ_POST_NOTIFICATIONS
            ));
            return "requested";
        }

        @JavascriptInterface
        public void openNotificationSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent();
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        intent.setAction(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    } else {
                        intent.setAction(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                    }
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public String getAlarmReadinessState() {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                boolean canFullScreen = Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                        || (nm != null && nm.canUseFullScreenIntent());
                JSONObject out = new JSONObject();
                out.put("supported", true);
                out.put("sdkInt", Build.VERSION.SDK_INT);
                out.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
                out.put("model", Build.MODEL != null ? Build.MODEL : "");
                out.put("notificationsGranted", isNotificationPermissionGranted());
                out.put("canScheduleExactAlarms", HabitAlarmScheduler.canScheduleExactAlarms(MainActivity.this));
                out.put("ignoringBatteryOptimizations", isIgnoringBatteryOptimizationsInternal());
                out.put("canUseFullScreenIntent", canFullScreen);
                out.put("firebaseInitialized", !FirebaseApp.getApps(MainActivity.this).isEmpty());
                return out.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public boolean canScheduleExactAlarms() {
            return HabitAlarmScheduler.canScheduleExactAlarms(MainActivity.this);
        }

        @JavascriptInterface
        public void openExactAlarmSettings() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } else {
                        openNotificationSettings();
                    }
                } catch (Exception e) {
                    openNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public void openFullScreenIntentSettings() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    } else {
                        openNotificationSettings();
                    }
                } catch (Exception e) {
                    openNotificationSettings();
                }
            });
        }

        @JavascriptInterface
        public void openAppDetailsSettings() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                    intent.setData(Uri.parse("package:" + getPackageName()));
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public boolean isIgnoringBatteryOptimizations() {
            return isIgnoringBatteryOptimizationsInternal();
        }

        @JavascriptInterface
        public void openBatteryOptimizationSettings() {
            runOnUiThread(() -> {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                        intent.setData(Uri.parse("package:" + getPackageName()));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    }
                } catch (Exception e) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                        fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(fallback);
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String syncHabitAlarms(String alarmsJsonArray) {
            return HabitAlarmScheduler.syncAlarms(MainActivity.this, alarmsJsonArray);
        }

        @JavascriptInterface
        public void scheduleHabitAlarm(String alarmJson) {
            HabitAlarmScheduler.scheduleSingleAlarm(MainActivity.this, alarmJson);
        }

        @JavascriptInterface
        public void cancelHabitAlarm(String alarmId) {
            HabitAlarmScheduler.cancelAlarm(MainActivity.this, alarmId);
            if (alarmId != null && !alarmId.isEmpty()) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.cancel(HabitAlarmScheduler.stableNotifId(alarmId));
                }
            }
        }

        @JavascriptInterface
        public void stopRingingAlarm(String alarmId) {
            HabitAlarmService.stop(MainActivity.this);
            if (alarmId != null && !alarmId.isEmpty()) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.cancel(HabitAlarmScheduler.stableNotifId(alarmId));
                }
            }
        }

        @JavascriptInterface
        public String syncHabitReminders(String remindersJsonArray) {
            return HabitAlarmScheduler.syncReminders(MainActivity.this, remindersJsonArray);
        }

        @JavascriptInterface
        public void cancelAllHabitReminders() {
            HabitAlarmScheduler.cancelAllReminders(MainActivity.this);
        }

        @JavascriptInterface
        public void startCallRingtone(String callId, String toneId, float volume, boolean vibrate) {
            RingtonePlayerManager.startLoop(
                    MainActivity.this,
                    callId != null ? callId : "incoming-call",
                    toneId != null ? toneId : "reflexa_pulse",
                    false,
                    volume,
                    vibrate
            );
        }

        @JavascriptInterface
        public void startOutgoingRingback(String callId, boolean preferSpeaker) {
            startCallAudio(preferSpeaker);
            RingtonePlayerManager.startOutgoingRingback(MainActivity.this, callId);
        }

        @JavascriptInterface
        public void stopOutgoingRingback() {
            RingtonePlayerManager.stopOutgoingRingback();
        }

        @JavascriptInterface
        public String startCallAudio(boolean preferSpeaker) {
            try {
                AudioManager am = (AudioManager) getApplicationContext().getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    am.setMode(AudioManager.MODE_IN_COMMUNICATION);
                }
            } catch (Exception ignored) {}
            return setSpeakerphone(preferSpeaker);
        }

        @JavascriptInterface
        public String setSpeakerphone(boolean enabled) {
            String label = enabled ? "Speaker" : "Earpiece";
            boolean activeSpeaker = enabled;
            try {
                AudioManager am = (AudioManager) getApplicationContext().getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        AudioDeviceInfo btDev = null;
                        AudioDeviceInfo wiredDev = null;
                        AudioDeviceInfo speakerDev = null;
                        AudioDeviceInfo earpieceDev = null;
                        for (AudioDeviceInfo dev : am.getAvailableCommunicationDevices()) {
                            int type = dev.getType();
                            if (type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || type == AudioDeviceInfo.TYPE_BLE_HEADSET) {
                                btDev = dev;
                            } else if (type == AudioDeviceInfo.TYPE_WIRED_HEADSET || type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES || type == AudioDeviceInfo.TYPE_USB_HEADSET) {
                                wiredDev = dev;
                            } else if (type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                                speakerDev = dev;
                            } else if (type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                                earpieceDev = dev;
                            }
                        }
                        if (enabled && speakerDev != null) {
                            am.setCommunicationDevice(speakerDev);
                            activeSpeaker = true;
                            label = "Speaker";
                        } else if (!enabled && btDev != null) {
                            am.setCommunicationDevice(btDev);
                            activeSpeaker = false;
                            label = "Bluetooth";
                        } else if (!enabled && wiredDev != null) {
                            am.setCommunicationDevice(wiredDev);
                            activeSpeaker = false;
                            label = "Headset";
                        } else if (!enabled && earpieceDev != null) {
                            am.setCommunicationDevice(earpieceDev);
                            activeSpeaker = false;
                            label = "Earpiece";
                        } else {
                            am.setSpeakerphoneOn(enabled);
                        }
                    } else {
                        am.setSpeakerphoneOn(enabled);
                    }
                }
            } catch (Exception ignored) {}
            try {
                JSONObject out = new JSONObject();
                out.put("isSpeakerOn", activeSpeaker);
                out.put("label", label);
                return out.toString();
            } catch (Exception e) {
                return "{\"isSpeakerOn\":" + enabled + ",\"label\":\"" + label + "\"}";
            }
        }

        @JavascriptInterface
        public void stopCallAudio() {
            RingtonePlayerManager.stopOutgoingRingback();
            try {
                AudioManager am = (AudioManager) getApplicationContext().getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        am.clearCommunicationDevice();
                    }
                    am.setSpeakerphoneOn(false);
                    am.setMode(AudioManager.MODE_NORMAL);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void stopCallRingtone(String callId) {
            RingtonePlayerManager.stop();
            if (callId != null && !callId.trim().isEmpty()) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.cancel(Math.abs(callId.trim().hashCode()));
                }
            }
            IncomingCallActivity.broadcastClose(MainActivity.this, callId);
        }

        @JavascriptInterface
        public boolean isNativeRingtonePlaying() {
            return RingtonePlayerManager.isPlaying();
        }

        @JavascriptInterface
        public String consumePendingAlarmActions() {
            return HabitAlarmScheduler.consumePendingActions(MainActivity.this);
        }

        @JavascriptInterface
        public String consumePendingFcmToken() {
            return GoReflexaFirebaseMessagingService.consumePendingFcmToken(MainActivity.this);
        }

        @JavascriptInterface
        public String getLatestFcmToken() {
            return GoReflexaFirebaseMessagingService.getLatestFcmToken(MainActivity.this);
        }

        @JavascriptInterface
        public boolean isFirebaseInitialized() {
            return !FirebaseApp.getApps(MainActivity.this).isEmpty();
        }

        @JavascriptInterface
        public String getAppVersionInfo() {
            try {
                PackageManager pm = getPackageManager();
                String pkg = getPackageName();
                PackageInfo pInfo = pm.getPackageInfo(pkg, 0);
                long versionCode = PackageInfoCompat.getLongVersionCode(pInfo);
                String versionName = pInfo.versionName != null ? pInfo.versionName : "";
                String installerPackage = "";
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                        installerPackage = pm.getInstallSourceInfo(pkg).getInstallingPackageName();
                    } else {
                        installerPackage = pm.getInstallerPackageName(pkg);
                    }
                } catch (Exception ignored) {}
                if (installerPackage == null) installerPackage = "";
                boolean installedFromPlayStore = "com.android.vending".equals(installerPackage);

                JSONObject out = new JSONObject();
                out.put("versionName", versionName);
                out.put("versionCode", versionCode);
                out.put("packageName", pkg);
                out.put("installerPackage", installerPackage);
                out.put("installedFromPlayStore", installedFromPlayStore);
                return out.toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public String getNativeUpdateState() {
            return appUpdateInstaller != null ? appUpdateInstaller.getNativeUpdateStateJson() : "{}";
        }

        @JavascriptInterface
        public boolean hasNativeAppUpdater() {
            return appUpdateInstaller != null;
        }

        @JavascriptInterface
        public boolean canRequestPackageInstalls() {
            return appUpdateInstaller != null && appUpdateInstaller.canRequestPackageInstalls();
        }

        @JavascriptInterface
        public void openUnknownSourcesSettings() {
            if (appUpdateInstaller != null) {
                runOnUiThread(() -> appUpdateInstaller.openUnknownSourcesSettings(MainActivity.this));
            }
        }

        @JavascriptInterface
        public void startNativeApkUpdate(String payloadJson) {
            if (appUpdateInstaller == null) return;
            try {
                JSONObject obj = new JSONObject(payloadJson != null ? payloadJson : "{}");
                String apkUrl = obj.optString("apkUrl", "");
                String sha256 = obj.optString("sha256", "");
                long targetVersionCode = obj.optLong("targetVersionCode", 0);
                String targetVersion = obj.optString("targetVersion", "");
                appUpdateInstaller.startDownloadAndInstall(apkUrl, sha256, targetVersionCode, targetVersion);
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public boolean retryPendingApkInstall() {
            return appUpdateInstaller != null && appUpdateInstaller.retryPendingInstall();
        }

        @JavascriptInterface
        public void cancelNativeApkUpdate() {
            if (appUpdateInstaller != null) {
                appUpdateInstaller.cancel();
            }
        }

        @JavascriptInterface
        public void openPlayStoreUpdate(String fallbackUrl) {
            runOnUiThread(() -> {
                try {
                    Intent marketIntent = new Intent(
                            Intent.ACTION_VIEW,
                            Uri.parse("market://details?id=" + getPackageName())
                    );
                    marketIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(marketIntent);
                } catch (Exception e) {
                    try {
                        String webUrl = (fallbackUrl != null && fallbackUrl.startsWith("https://"))
                                ? fallbackUrl
                                : "https://play.google.com/store/apps/details?id=" + getPackageName();
                        Intent webIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(webUrl));
                        webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(webIntent);
                    } catch (Exception ignored) {}
                }
            });
        }

        @JavascriptInterface
        public String consumePendingDeepLink() {
            String path = pendingDeepLinkPath;
            pendingDeepLinkPath = null;
            return path != null ? path : "";
        }

        @JavascriptInterface
        public void pickCustomAlarmAudio() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("audio/*");
                    intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{
                            "audio/mpeg",
                            "audio/mp4",
                            "audio/m4a",
                            "audio/x-m4a",
                            "audio/aac",
                            "audio/wav",
                            "audio/x-wav",
                            "audio/ogg",
                            "audio/*"
                    });
                    intent.addFlags(
                            Intent.FLAG_GRANT_READ_URI_PERMISSION
                                    | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                    );
                    startActivityForResult(intent, REQ_PICK_CUSTOM_AUDIO);
                } catch (Exception e) {
                    emitCustomAudioPicked("", "", "Unable to open audio picker on this device.");
                }
            });
        }

        @JavascriptInterface
        public boolean verifyCustomAudioUri(String customSoundUri) {
            return RingtonePlayerManager.isCustomUriReadable(MainActivity.this, customSoundUri);
        }

        @JavascriptInterface
        public String previewCustomAlarmAudio(String customSoundUri, float volume, boolean vibrate) {
            try {
                boolean fellBack = RingtonePlayerManager.startLoopWithCustomUri(
                        MainActivity.this,
                        "preview-custom-alarm",
                        "morning_horizon",
                        customSoundUri,
                        true,
                        volume,
                        vibrate
                );
                JSONObject out = new JSONObject();
                out.put("ok", !fellBack);
                out.put("usedFallback", fellBack);
                if (fellBack) {
                    out.put("message", "Selected audio file is unavailable. Playing default GoReflexa alarm sound instead.");
                }
                return out.toString();
            } catch (Exception e) {
                return "{\"ok\":false,\"usedFallback\":true,\"message\":\"Unable to play selected audio file.\"}";
            }
        }

        @JavascriptInterface
        public void stopPreviewAlarmAudio() {
            RingtonePlayerManager.stop();
        }

        // ============================================================
        // Google Play Billing Library v7 Bridge (Android Play Policy)
        // ============================================================

        @JavascriptInterface
        public boolean isGooglePlayBillingAvailable() {
            return playBillingManager != null;
        }

        @JavascriptInterface
        public void loadPlaySubscriptionProducts(String productIdsJson) {
            if (playBillingManager == null) return;
            try {
                JSONArray arr = new JSONArray(productIdsJson != null ? productIdsJson : "[]");
                List<String> ids = new ArrayList<>();
                for (int i = 0; i < arr.length(); i++) {
                    String id = arr.optString(i, "").trim();
                    if (!id.isEmpty()) ids.add(id);
                }
                if (!ids.isEmpty()) {
                    playBillingManager.querySubscriptionProducts(ids);
                }
            } catch (Exception ignored) {}
        }

        @JavascriptInterface
        public void launchPlaySubscriptionPurchase(String productId, String offerToken, String obfuscatedUserId) {
            if (playBillingManager == null || productId == null || productId.trim().isEmpty()) return;
            playBillingManager.launchSubscriptionPurchase(
                    MainActivity.this,
                    productId.trim(),
                    offerToken != null && !offerToken.trim().isEmpty() ? offerToken.trim() : null,
                    obfuscatedUserId != null && !obfuscatedUserId.trim().isEmpty() ? obfuscatedUserId.trim() : null
            );
        }

        @JavascriptInterface
        public void queryPlayActivePurchases() {
            if (playBillingManager == null) return;
            playBillingManager.queryActiveSubscriptions();
        }

        @JavascriptInterface
        public void acknowledgePlayPurchase(String purchaseToken) {
            if (playBillingManager == null || purchaseToken == null || purchaseToken.trim().isEmpty()) return;
            playBillingManager.acknowledgePurchase(purchaseToken.trim());
        }

        @JavascriptInterface
        public void openPlaySubscriptionManagement(String productId) {
            if (playBillingManager == null) return;
            playBillingManager.openSubscriptionManagement(MainActivity.this, productId);
        }

        // ============================================================
        // Official Razorpay Android Standard Checkout SDK Bridge
        // ============================================================

        @JavascriptInterface
        public boolean isRazorpayCheckoutAvailable() {
            return razorpayNativeManager != null;
        }

        @JavascriptInterface
        public boolean openRazorpayCheckout(String optionsJson) {
            if (razorpayNativeManager == null) return false;
            razorpayNativeManager.openCheckout(MainActivity.this, optionsJson);
            return true;
        }

        // ============================================================
        // Native Android SpeechRecognizer Bridge for Voice Only Mode
        // ============================================================

        @JavascriptInterface
        public boolean isNativeSpeechRecognitionAvailable() {
            try {
                return SpeechRecognizer.isRecognitionAvailable(MainActivity.this);
            } catch (Exception ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean hasRecordAudioPermission() {
            return ContextCompat.checkSelfPermission(
                    MainActivity.this,
                    Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void startNativeSpeechRecognition(String localeTag) {
            pendingSpeechLocale = (localeTag != null && !localeTag.trim().isEmpty()) ? localeTag.trim() : "en-US";
            speechListeningDesired = true;
            if (!hasRecordAudioPermission()) {
                ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[]{Manifest.permission.RECORD_AUDIO},
                        REQ_RECORD_AUDIO_VOICE_MODE
                );
                return;
            }
            startSpeechRecognizerOnUi(pendingSpeechLocale);
        }

        @JavascriptInterface
        public void stopNativeSpeechRecognition() {
            speechListeningDesired = false;
            destroySpeechRecognizerOnUi();
        }
    }
}
