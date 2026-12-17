package com.goreflexa.app;

import android.Manifest;
import android.util.Log;
import com.capacitorjs.plugins.pushnotifications.PushNotificationsPlugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.google.firebase.FirebaseApp;

/**
 * Defensive wrapper around Capacitor's PushNotificationsPlugin.
 *
 * Re-declares the official POST_NOTIFICATIONS ("receive") permission annotation
 * so checkPermissions() / requestPermissions() always return { receive: ... }.
 *
 * When google-services.json is bundled, delegates 100% identically to PushNotificationsPlugin.
 * When google-services.json is absent (e.g. local debug build without Firebase credentials),
 * prevents PushNotificationsPlugin.register() from throwing an uncaught IllegalStateException.
 */
@CapacitorPlugin(
    name = "PushNotifications",
    permissions = {
        @Permission(
            strings = { Manifest.permission.POST_NOTIFICATIONS },
            alias = "receive"
        )
    }
)
public class SafePushNotificationsPlugin extends PushNotificationsPlugin {
    private static final String TAG = "GoReflexaPushPlugin";

    @Override
    @PluginMethod
    public void register(PluginCall call) {
        if (FirebaseApp.getApps(getContext()).isEmpty()) {
            Log.w(TAG, "Skipping PushNotifications.register(): FirebaseApp is not initialized (google-services.json missing).");
            call.reject("Firebase is not configured in this APK build (google-services.json missing).");
            return;
        }
        super.register(call);
    }
}
