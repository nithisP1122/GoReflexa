package com.goreflexa.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

/**
 * Native Android BroadcastReceiver triggered directly by AlarmManager.setAlarmClock()
 * at the exact scheduled habit alarm time — even when the screen is locked, the app is
 * backgrounded, or the app has been swiped away from recents.
 */
public class HabitAlarmReceiver extends BroadcastReceiver {
    private static final String TAG = "GoReflexaAlarmRecv";
    public static final String ACTION_TRIGGER_HABIT_ALARM = "com.goreflexa.app.ACTION_TRIGGER_HABIT_ALARM";
    public static final String ACTION_TRIGGER_HABIT_REMINDER = "com.goreflexa.app.ACTION_TRIGGER_HABIT_REMINDER";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;

        PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        PowerManager.WakeLock wakeLock = null;
        if (pm != null) {
            try {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "GoReflexa:HabitAlarmWakeLock");
                wakeLock.acquire(15_000L);
            } catch (Exception ignored) {}
        }

        try {
            GoReflexaFirebaseMessagingService.ensureChannels(context);

            if (ACTION_TRIGGER_HABIT_REMINDER.equals(intent.getAction())) {
                String reminderId = intent.getStringExtra("reminderId");
                if (reminderId == null || reminderId.isEmpty()) return;
                String dedupeKey = "rem-" + reminderId;
                if (HabitAlarmScheduler.wasRecentlyTriggered(context, dedupeKey)) {
                    return;
                }
                HabitAlarmScheduler.recordTriggered(context, dedupeKey);

                String title = intent.getStringExtra("title");
                if (title == null || title.trim().isEmpty()) title = "Habit Reminder";
                String body = intent.getStringExtra("body");
                if (body == null || body.trim().isEmpty()) body = "It's time to prepare for your habit.";
                String url = intent.getStringExtra("url");
                if (url == null || url.trim().isEmpty()) url = "/habits";

                int notifId = HabitAlarmScheduler.stableReminderNotifId(reminderId);
                Intent openIntent = new Intent(context, MainActivity.class);
                openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                openIntent.putExtra("deepLinkUrl", url);
                PendingIntent openPi = PendingIntent.getActivity(
                        context, notifId, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

                int iconRes = context.getResources().getIdentifier("ic_stat_goreflexa", "drawable", context.getPackageName());
                if (iconRes == 0) iconRes = android.R.drawable.ic_popup_reminder;

                NotificationCompat.Builder builder = new NotificationCompat.Builder(
                        context,
                        GoReflexaFirebaseMessagingService.CHANNEL_REMINDERS
                )
                        .setSmallIcon(iconRes)
                        .setColor(Color.parseColor("#174F4B"))
                        .setContentTitle(title)
                        .setContentText(body)
                        .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                        .setPriority(NotificationCompat.PRIORITY_HIGH)
                        .setCategory(NotificationCompat.CATEGORY_REMINDER)
                        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                        .setDefaults(NotificationCompat.DEFAULT_SOUND | NotificationCompat.DEFAULT_VIBRATE)
                        .setAutoCancel(true)
                        .setContentIntent(openPi);

                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) {
                    nm.notify(notifId, builder.build());
                }
                HabitAlarmScheduler.handlePostReminderTrigger(context, reminderId);
                return;
            }

            String alarmId = intent.getStringExtra("alarmId");
            if (alarmId == null || alarmId.isEmpty()) {
                alarmId = String.valueOf(System.currentTimeMillis());
            }

            // Prevent duplicate firing if native AlarmManager and backup FCM arrive together
            if (HabitAlarmScheduler.wasRecentlyTriggered(context, alarmId)) {
                return;
            }
            HabitAlarmScheduler.recordTriggered(context, alarmId);

            String title = intent.getStringExtra("title");
            if (title == null || title.trim().isEmpty()) {
                title = "Habit Alarm";
            }
            String note = intent.getStringExtra("note");
            if (note == null || note.trim().isEmpty()) {
                note = "It's time for your scheduled habit.";
            }
            String sound = intent.getStringExtra("sound");
            if (sound == null || sound.trim().isEmpty()) {
                sound = "morning_horizon";
            }
            String customSoundUri = intent.getStringExtra("customSoundUri");
            String customSoundName = intent.getStringExtra("customSoundName");
            float volume = intent.getFloatExtra("volume", 1.0f);
            boolean vibrate = intent.getBooleanExtra("vibrate", true);

            // Cache custom ringtone metadata before handlePostTrigger removes one-shot alarms from SharedPreferences
            HabitAlarmScheduler.cacheLastTriggeredMeta(context, alarmId, sound, customSoundUri, customSoundName);

            triggerAlarmPresentation(
                    context, alarmId, title, note, sound, customSoundUri, customSoundName, volume, vibrate
            );

            // Advance repeating alarm or clear one-shot alarm from SharedPreferences
            HabitAlarmScheduler.handlePostTrigger(context, alarmId);
        } finally {
            if (wakeLock != null && wakeLock.isHeld()) {
                try {
                    wakeLock.release();
                } catch (Exception ignored) {}
            }
        }
    }

    /**
     * Shared presentation helper used by both HabitAlarmReceiver (local AlarmManager)
     * and GoReflexaFirebaseMessagingService (backup high-priority data-only FCM).
     * Starts HabitAlarmService (Foreground Service) so Android 12–15 does not freeze
     * looping alarm audio after BroadcastReceiver.onReceive() returns.
     */
    public static void triggerAlarmPresentation(
            Context context,
            String alarmId,
            String title,
            String note,
            String sound,
            float volume,
            boolean vibrate
    ) {
        triggerAlarmPresentation(context, alarmId, title, note, sound, null, null, volume, vibrate);
    }

    public static void triggerAlarmPresentation(
            Context context,
            String alarmId,
            String title,
            String note,
            String sound,
            String customSoundUri,
            String customSoundName,
            float volume,
            boolean vibrate
    ) {
        GoReflexaFirebaseMessagingService.ensureChannels(context);
        int notifId = HabitAlarmScheduler.stableNotifId(alarmId);

        try {
            Intent svc = new Intent(context, HabitAlarmService.class);
            svc.setAction(HabitAlarmService.ACTION_START_ALARM);
            svc.putExtra("alarmId", alarmId);
            svc.putExtra("title", title);
            svc.putExtra("note", note);
            svc.putExtra("sound", sound);
            svc.putExtra("customSoundUri", customSoundUri != null ? customSoundUri : "");
            svc.putExtra("customSoundName", customSoundName != null ? customSoundName : "");
            svc.putExtra("volume", volume);
            svc.putExtra("vibrate", vibrate);
            ContextCompat.startForegroundService(context, svc);
            return;
        } catch (Exception e) {
            Log.w(TAG, "Foreground service start unavailable, using direct notification fallback: " + e.getMessage());
        }

        // Fallback if Android restricts background FGS start: still ring & show alarm notification
        RingtonePlayerManager.startLoopWithCustomUri(
                context, "alarm-" + alarmId, sound, customSoundUri, true, volume, vibrate
        );
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            Notification notification = buildAlarmNotification(
                    context,
                    alarmId,
                    title,
                    note,
                    sound,
                    customSoundUri,
                    customSoundName,
                    volume,
                    vibrate,
                    notifId
            );
            nm.notify(notifId, notification);
        }
    }

    public static Notification buildAlarmNotification(
            Context context,
            String alarmId,
            String title,
            String note,
            String sound,
            String customSoundUri,
            String customSoundName,
            float volume,
            boolean vibrate,
            int notifId
    ) {
        Intent snoozeIntent = new Intent(context, AlarmActionReceiver.class);
        snoozeIntent.setAction(AlarmActionReceiver.ACTION_SNOOZE);
        snoozeIntent.putExtra("alarmId", alarmId);
        snoozeIntent.putExtra("title", title);
        snoozeIntent.putExtra("note", note);
        snoozeIntent.putExtra("sound", sound);
        snoozeIntent.putExtra("customSoundUri", customSoundUri != null ? customSoundUri : "");
        snoozeIntent.putExtra("customSoundName", customSoundName != null ? customSoundName : "");
        snoozeIntent.putExtra("volume", volume);
        snoozeIntent.putExtra("vibrate", vibrate);
        snoozeIntent.putExtra("notifId", notifId);
        PendingIntent snoozePi = PendingIntent.getBroadcast(
                context,
                notifId + 1,
                snoozeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent dismissIntent = new Intent(context, AlarmActionReceiver.class);
        dismissIntent.setAction(AlarmActionReceiver.ACTION_DISMISS);
        dismissIntent.putExtra("alarmId", alarmId);
        dismissIntent.putExtra("notifId", notifId);
        PendingIntent dismissPi = PendingIntent.getBroadcast(
                context,
                notifId + 2,
                dismissIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent ringScreenIntent = new Intent(context, AlarmRingingActivity.class);
        ringScreenIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        ringScreenIntent.putExtra("alarmId", alarmId);
        ringScreenIntent.putExtra("title", title);
        ringScreenIntent.putExtra("note", note);
        ringScreenIntent.putExtra("sound", sound);
        ringScreenIntent.putExtra("customSoundUri", customSoundUri != null ? customSoundUri : "");
        ringScreenIntent.putExtra("customSoundName", customSoundName != null ? customSoundName : "");
        ringScreenIntent.putExtra("volume", volume);
        ringScreenIntent.putExtra("vibrate", vibrate);
        ringScreenIntent.putExtra("notifId", notifId);
        PendingIntent fullScreenPi = PendingIntent.getActivity(
                context,
                notifId + 3,
                ringScreenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        String displayTitle = (title == null || title.trim().isEmpty() || title.trim().equalsIgnoreCase("Habit Alarm"))
                ? "Habit Alarm"
                : (title.startsWith("Habit Alarm:") ? title : ("Habit Alarm: " + title));

        NotificationCompat.Builder builder = new NotificationCompat.Builder(
                context,
                GoReflexaFirebaseMessagingService.CHANNEL_ALARMS_SILENT
        )
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setColor(Color.parseColor("#174F4B"))
                .setContentTitle(displayTitle)
                .setContentText(note)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(fullScreenPi)
                .addAction(android.R.drawable.ic_menu_recent_history, "Snooze 5m", snoozePi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Dismiss", dismissPi);

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            boolean allowFullScreen = Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE
                    || nm.canUseFullScreenIntent();
            if (allowFullScreen) {
                builder.setFullScreenIntent(fullScreenPi, true);
            }
        }
        return builder.build();
    }
}
