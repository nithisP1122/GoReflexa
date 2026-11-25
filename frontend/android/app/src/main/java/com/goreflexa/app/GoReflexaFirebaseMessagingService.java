package com.goreflexa.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Native Android high-priority FCM handler for GoReflexa:
 * - Incoming 1-to-1 audio/video calls & group audio/video calls (with Accept/Decline + user ringtone)
 * - Direct messages & friend requests
 * - Loud habit alarms (with Snooze/Dismiss)
 */
public class GoReflexaFirebaseMessagingService extends FirebaseMessagingService {

    public static final String CHANNEL_VOICE_CALLS = "goreflexa_voice_calls_v2";
    public static final String CHANNEL_VIDEO_CALLS = "goreflexa_video_calls_v2";
    public static final String CHANNEL_MESSAGES = "goreflexa_messages_v2";
    public static final String CHANNEL_ALARMS = "goreflexa_alarms_v2";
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
                "Instant direct message and friend request alerts",
                NotificationManager.IMPORTANCE_HIGH, null, AudioAttributes.USAGE_NOTIFICATION);
        Uri alarmUri = Uri.parse("android.resource://" + ctx.getPackageName() + "/raw/tone_morning_horizon");
        createChannel(nm, CHANNEL_ALARMS, "Habit Alarms",
                "Loud scheduled habit alarms with Snooze and Dismiss controls",
                NotificationManager.IMPORTANCE_HIGH, alarmUri, AudioAttributes.USAGE_ALARM);
        createChannel(nm, CHANNEL_REMINDERS, "Habit Reminders",
                "Scheduled habit and daily proof window reminders",
                NotificationManager.IMPORTANCE_HIGH, null, AudioAttributes.USAGE_NOTIFICATION);
        createChannel(nm, CHANNEL_MISSED_CALLS, "Missed Calls",
                "Missed audio and video call alerts",
                NotificationManager.IMPORTANCE_DEFAULT, null, AudioAttributes.USAGE_NOTIFICATION);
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
                        data.getOrDefault("url", "/messages"),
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
            String channel = data.getOrDefault("channelId", CHANNEL_MESSAGES);
            String url = data.getOrDefault("url", "/notifications");
            int notifId = Math.abs((data.getOrDefault("conversationId", String.valueOf(System.currentTimeMillis()))).hashCode());
            showStandardNotification(channel, title != null ? title : "GoReflexa", body != null ? body : "", url, notifId);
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
                isGroup ? "Incoming Group " + ("video".equals(callType) ? "Video" : "Audio") + " Call"
                        : "Incoming " + ("video".equals(callType) ? "Video" : "Voice") + " Call");
        String body = data.getOrDefault("body", callerName + " is calling you...");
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
        String title = data.getOrDefault("title", "GoReflexa Habit Alarm");
        String body = data.getOrDefault("body", "Time for your scheduled GoReflexa habit.");
        String soundId = data.getOrDefault("alarmSound", "morning_horizon");
        int notifId = Math.abs(("alarm-" + alarmId).hashCode());

        RingtonePlayerManager.startLoop(this, "alarm-" + alarmId, soundId, true, 1.0f, true);

        Intent snoozeIntent = new Intent(this, AlarmActionReceiver.class);
        snoozeIntent.setAction(AlarmActionReceiver.ACTION_SNOOZE);
        snoozeIntent.putExtra("alarmId", alarmId);
        snoozeIntent.putExtra("notifId", notifId);
        PendingIntent snoozePi = PendingIntent.getBroadcast(
                this, notifId + 1, snoozeIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent dismissIntent = new Intent(this, AlarmActionReceiver.class);
        dismissIntent.setAction(AlarmActionReceiver.ACTION_DISMISS);
        dismissIntent.putExtra("alarmId", alarmId);
        dismissIntent.putExtra("notifId", notifId);
        PendingIntent dismissPi = PendingIntent.getBroadcast(
                this, notifId + 2, dismissIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ALARMS)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setColor(Color.parseColor("#A63D46"))
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .addAction(android.R.drawable.ic_menu_recent_history, "Snooze 5m", snoozePi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Dismiss", dismissPi);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifId, builder.build());
        }
    }

    private void showStandardNotification(String channelId, String title, String body, String url, int notifId) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        openIntent.putExtra("deepLinkUrl", url);
        PendingIntent openPi = PendingIntent.getActivity(
                this, notifId, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, channelId)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setColor(Color.parseColor("#A63D46"))
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setContentIntent(openPi);

        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(notifId, builder.build());
        }
    }
}
