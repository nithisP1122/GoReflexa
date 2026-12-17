package com.goreflexa.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Native Android high-priority FCM handler for GoReflexa:
 * - Incoming 1-to-1 audio/video calls & group audio/video calls (with Accept/Decline + user ringtone)
 * - Direct messages, friend requests, huddle invitations & habit reminders
 * - Loud habit alarms (with Snooze/Dismiss)
 * - Automatic FCM token rotation persistence & live WebView sync
 */
public class GoReflexaFirebaseMessagingService extends FirebaseMessagingService {
    private static final String TAG = "GoReflexaFCM";
    private static final String PREFS_FCM = "goreflexa_fcm_prefs";
    private static final String KEY_PENDING_TOKEN = "pending_fcm_token";
    private static final String KEY_LATEST_TOKEN = "latest_fcm_token";

    public static final String CHANNEL_VOICE_CALLS = "goreflexa_voice_calls_v2";
    public static final String CHANNEL_VIDEO_CALLS = "goreflexa_video_calls_v2";
    public static final String CHANNEL_MESSAGES = "goreflexa_messages_v2";
    public static final String CHANNEL_ALARMS = "goreflexa_alarms_v2";
    public static final String CHANNEL_ALARMS_SILENT = "goreflexa_alarms_v3";
    public static final String CHANNEL_REMINDERS = "goreflexa_reminders_v2";
    public static final String CHANNEL_MISSED_CALLS = "goreflexa_missed_calls_v2";

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        createChannel(nm, CHANNEL_VOICE_CALLS, "Voice Calls",
                "High-priority incoming voice call alerts with Accept and Decline controls",
                NotificationManager.IMPORTANCE_HIGH, null, AudioAttributes.USAGE_NOTIFICATION_RINGTONE);
        createChannel(nm, CHANNEL_VIDEO_CALLS, "Video Calls",
                "High-priority incoming video call alerts with Accept and Decline controls",
                NotificationManager.IMPORTANCE_HIGH, null, AudioAttributes.USAGE_NOTIFICATION_RINGTONE);
        createChannel(nm, CHANNEL_MESSAGES, "Messages & Friends",
                "Instant direct message, huddle invitation, and friend request alerts",
                NotificationManager.IMPORTANCE_HIGH, null, AudioAttributes.USAGE_NOTIFICATION);
        Uri alarmUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/raw/tone_morning_horizon");
        createChannel(nm, CHANNEL_ALARMS, "Habit Alarms (Fallback)",
                "Scheduled habit alarm notifications with default alarm sound",
                NotificationManager.IMPORTANCE_HIGH, alarmUri, AudioAttributes.USAGE_ALARM);
        // Silent-channel companion for HabitAlarmService / FCM data-only alarms so
        // RingtonePlayerManager plays the user's exact selected alarm tone on USAGE_ALARM without double audio
        createSilentAlarmChannel(nm, CHANNEL_ALARMS_SILENT, "Habit Alarms",
                "Loud scheduled habit alarms with custom sound, Snooze, and Dismiss controls");
        createChannel(nm, CHANNEL_REMINDERS, "Habit Reminders",
                "Scheduled habit and daily proof window reminders",
                NotificationManager.IMPORTANCE_HIGH, null, AudioAttributes.USAGE_NOTIFICATION);
        createChannel(nm, CHANNEL_MISSED_CALLS, "Missed Calls",
                "Missed audio and video call alerts",
                NotificationManager.IMPORTANCE_DEFAULT, null, AudioAttributes.USAGE_NOTIFICATION);
    }

    public static String consumePendingFcmToken(Context ctx) {
        if (ctx == null) return "";
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_FCM, Context.MODE_PRIVATE);
        String token = prefs.getString(KEY_PENDING_TOKEN, "");
        if (token != null && !token.isEmpty()) {
            prefs.edit().remove(KEY_PENDING_TOKEN).apply();
            return token;
        }
        return "";
    }

    public static String getLatestFcmToken(Context ctx) {
        if (ctx == null) return "";
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_FCM, Context.MODE_PRIVATE);
        return prefs.getString(KEY_LATEST_TOKEN, "");
    }

    @Override
    public void onNewToken(@NonNull String token) {
        super.onNewToken(token);
        if (token == null || token.trim().isEmpty()) return;
        Log.i(TAG, "FCM token refreshed natively; persisting for backend sync");
        SharedPreferences prefs = getSharedPreferences(PREFS_FCM, Context.MODE_PRIVATE);
        prefs.edit()
                .putString(KEY_PENDING_TOKEN, token.trim())
                .putString(KEY_LATEST_TOKEN, token.trim())
                .apply();
        MainActivity.notifyFcmTokenRefreshed(token.trim());
    }

    private static void createChannel(
            NotificationManager nm,
            String id,
            String name,
            String description,
            int importance,
            Uri customSound,
            int audioUsage
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(id, name, importance);
        channel.setDescription(description);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.enableLights(true);
        channel.setLightColor(Color.parseColor("#A63D46"));
        channel.enableVibration(true);
        if (customSound != null) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(audioUsage)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            channel.setSound(customSound, attrs);
        }
        nm.createNotificationChannel(channel);
    }

    private static void createSilentAlarmChannel(
            NotificationManager nm,
            String id,
            String name,
            String description
    ) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationChannel channel = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(description);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.enableLights(true);
        channel.setLightColor(Color.parseColor("#A63D46"));
        channel.enableVibration(true);
        channel.setSound(null, null);
        channel.setBypassDnd(true);
        nm.createNotificationChannel(channel);
    }

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        ensureChannels(this);
        Map<String, String> data = remoteMessage.getData();
        String type = data.getOrDefault("notificationType", data.getOrDefault("type", ""));

        if ("incoming_call".equals(type) || "voice_call".equals(type) || "video_call".equals(type)) {
            handleIncomingCall(data);
        } else if ("call_cancelled".equals(type) || "missed_call".equals(type)) {
            String callId = data.getOrDefault("callId", data.getOrDefault("roomId", ""));
            RingtonePlayerManager.stop();
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && !callId.isEmpty()) {
                nm.cancel(Math.abs(callId.hashCode()));
            }
            if ("missed_call".equals(type)) {
                showStandardNotification(
                        CHANNEL_MISSED_CALLS,
                        data.getOrDefault("title", "Missed Call"),
                        data.getOrDefault("body", "You missed a call on GoReflexa."),
                        data.getOrDefault("url", "/messages?tab=calls"),
                        Math.abs(("missed-" + callId).hashCode())
                );
            }
        } else if ("alarm".equals(type)) {
            handleHabitAlarm(data);
        } else {
            String title = data.get("title");
            String body = data.get("body");
            if ((title == null || title.isEmpty()) && remoteMessage.getNotification() != null) {
                title = remoteMessage.getNotification().getTitle();
                body = remoteMessage.getNotification().getBody();
            }
            boolean isHabitReminder = "habit".equals(type)
                    || "habit_reminder".equals(type)
                    || "proof_reminder".equals(type)
                    || "streak_reminder".equals(type);
            String defaultChannel = isHabitReminder ? CHANNEL_REMINDERS : CHANNEL_MESSAGES;
            String channel = data.getOrDefault("channelId", defaultChannel);
            String defaultUrl = isHabitReminder
                    ? "/habits"
                    : ("message".equals(type)
                            ? "/messages"
                            : ("friend_request".equals(type) ? "/friends?tab=received" : "/notifications"));
            String url = data.getOrDefault("url", defaultUrl);

            String dedupeKey = data.get("notificationId");
            if (dedupeKey == null || dedupeKey.isEmpty()) {
                dedupeKey = data.get("messageId");
            }
            if (dedupeKey == null || dedupeKey.isEmpty()) {
                dedupeKey = data.get("conversationId");
            }
            if (dedupeKey == null || dedupeKey.isEmpty()) {
                dedupeKey = type + "-" + (title != null ? title : "") + "-" + System.currentTimeMillis();
            }
            int notifId = 500000 + (Math.abs(dedupeKey.hashCode()) % 150000);
            showStandardNotification(
                    channel,
                    title != null && !title.isEmpty() ? title : "GoReflexa",
                    body != null ? body : "",
                    url,
                    notifId
            );
        }
    }

    private void handleIncomingCall(Map<String, String> data) {
        String callId = data.getOrDefault("callId", "");
        String roomId = data.getOrDefault("roomId", "");
        boolean isGroup = "true".equalsIgnoreCase(data.get("isGroupCall")) || !roomId.isEmpty();
        String callKey = isGroup && !roomId.isEmpty() ? roomId : callId;
        String callType = data.getOrDefault("callType", "voice");
        String callerName = data.getOrDefault("callerName", data.getOrDefault("title", "GoReflexa User"));
        String title = data.getOrDefault("title",
                isGroup ? "Incoming Group " + ("video".equals(callType) ? "Video" : "Voice") + " Call"
                        : "Incoming " + ("video".equals(callType) ? "Video" : "Voice") + " Call");
        String defaultCallBody = "video".equals(callType)
                ? callerName + " is starting a video call."
                : callerName + " is calling you.";
        String body = data.getOrDefault("body", defaultCallBody);
        String ringtoneId = data.getOrDefault("ringtoneId", "video".equals(callType) ? "cherry_bloom" : "reflexa_pulse");
        float volume = 0.85f;
        try {
            if (data.containsKey("ringtoneVolume")) volume = Float.parseFloat(data.get("ringtoneVolume"));
        } catch (Exception ignored) {}
        boolean vibrate = !"false".equalsIgnoreCase(data.get("ringtoneVibrate"));

        int notifId = Math.abs(callKey.isEmpty() ? (int) System.currentTimeMillis() : callKey.hashCode());
        String channelId = "video".equals(callType) ? CHANNEL_VIDEO_CALLS : CHANNEL_VOICE_CALLS;

        // Play user's selected ringtone in a single non-duplicating loop
        RingtonePlayerManager.startLoop(this, callKey, ringtoneId, false, volume, vibrate);

        Intent acceptIntent = new Intent(this, CallActionReceiver.class);
        acceptIntent.setAction(CallActionReceiver.ACTION_ACCEPT);
        acceptIntent.putExtra("callId", callId);
        acceptIntent.putExtra("roomId", roomId);
        acceptIntent.putExtra("isGroup", isGroup);
        acceptIntent.putExtra("notifId", notifId);
        PendingIntent acceptPi = PendingIntent.getBroadcast(
                this, notifId + 1, acceptIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent declineIntent = new Intent(this, CallActionReceiver.class);
        declineIntent.setAction(CallActionReceiver.ACTION_DECLINE);
        declineIntent.putExtra("callId", callId);
        declineIntent.putExtra("roomId", roomId);
        declineIntent.putExtra("isGroup", isGroup);
        declineIntent.putExtra("notifId", notifId);
        PendingIntent declinePi = PendingIntent.getBroadcast(
                this, notifId + 2, declineIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent fullScreenIntent = new Intent(this, IncomingCallActivity.class);
        fullScreenIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        fullScreenIntent.putExtra("callId", callId);
        fullScreenIntent.putExtra("roomId", roomId);
        fullScreenIntent.putExtra("isGroup", isGroup);
        fullScreenIntent.putExtra("callerName", callerName);
        fullScreenIntent.putExtra("callType", callType);
        fullScreenIntent.putExtra("notifId", notifId);
        PendingIntent fullScreenPi = PendingIntent.getActivity(
                this, notifId + 3, fullScreenIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(android.R.drawable.sym_call_incoming)
                .setColor(Color.parseColor("#A63D46"))
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setTimeoutAfter(45_000)
                .setContentIntent(acceptPi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Decline", declinePi)
                .addAction(android.R.drawable.sym_action_call, isGroup ? "Join" : "Accept", acceptPi);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            // Only attach Full-Screen Intent where Android permits it (Android 14+ requires explicit grant)
            boolean allowFullScreen = Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                    || nm.canUseFullScreenIntent();
            if (allowFullScreen) {
                builder.setFullScreenIntent(fullScreenPi, true);
            }
            nm.notify(notifId, builder.build());
        }
    }

    private void handleHabitAlarm(Map<String, String> data) {
        String alarmId = data.getOrDefault("alarmId", String.valueOf(System.currentTimeMillis()));
        // Avoid duplicate ringing if native AlarmManager already fired this alarm
        if (HabitAlarmScheduler.wasRecentlyTriggered(this, alarmId)) {
            return;
        }
        HabitAlarmScheduler.recordTriggered(this, alarmId);

        String title = data.getOrDefault("title", "Habit Alarm");
        String body = data.getOrDefault("body", "It's time for your scheduled habit.");
        String soundId = data.get("alarmSound");
        if (soundId == null || soundId.trim().isEmpty()) {
            soundId = data.getOrDefault("sound", "morning_horizon");
        }
        float volume = 1.0f;
        try {
            if (data.containsKey("volume")) {
                volume = Float.parseFloat(data.get("volume"));
            }
        } catch (Exception ignored) {}
        boolean vibrate = !"false".equalsIgnoreCase(data.get("vibrate"));

        // Retrieve stored custom ringtone URI and name for this alarm (falling back to FCM data if provided)
        String[] storedCustom = HabitAlarmScheduler.getStoredCustomSound(this, alarmId);
        String customSoundUri = storedCustom[0] != null && !storedCustom[0].isEmpty()
                ? storedCustom[0]
                : data.getOrDefault("customSoundUri", "");
        String customSoundName = storedCustom[1] != null && !storedCustom[1].isEmpty()
                ? storedCustom[1]
                : data.getOrDefault("customSoundName", "");

        HabitAlarmScheduler.cacheLastTriggeredMeta(this, alarmId, soundId, customSoundUri, customSoundName);
        HabitAlarmReceiver.triggerAlarmPresentation(
                this,
                alarmId,
                title,
                body,
                soundId,
                customSoundUri,
                customSoundName,
                volume,
                vibrate
        );
    }

    private void showStandardNotification(String channelId, String title, String body, String url, int notifId) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("deepLinkUrl", url);
        PendingIntent openPi = PendingIntent.getActivity(
                this, notifId, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        int iconRes = getResources().getIdentifier("ic_stat_goreflexa", "drawable", getPackageName());
        if (iconRes == 0) {
            iconRes = android.R.drawable.ic_dialog_info;
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(iconRes)
                .setColor(Color.parseColor("#A63D46"))
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE)
                .setAutoCancel(true)
                .setContentIntent(openPi);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifId, builder.build());
        }
    }
}
