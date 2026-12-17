package com.goreflexa.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/**
 * Handles Snooze and Dismiss actions from native Android Habit Alarm notifications
 * and the lock-screen AlarmRingingActivity.
 */
public class AlarmActionReceiver extends BroadcastReceiver {
    public static final String ACTION_SNOOZE = "com.goreflexa.app.ACTION_SNOOZE_ALARM";
    public static final String ACTION_DISMISS = "com.goreflexa.app.ACTION_DISMISS_ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;

        String action = intent.getAction();
        String alarmId = intent.getStringExtra("alarmId");
        String title = intent.getStringExtra("title");
        String note = intent.getStringExtra("note");
        String sound = intent.getStringExtra("sound");
        String customSoundUri = intent.getStringExtra("customSoundUri");
        String customSoundName = intent.getStringExtra("customSoundName");
        float volume = intent.getFloatExtra("volume", 1.0f);
        boolean vibrate = intent.getBooleanExtra("vibrate", true);
        int notifId = intent.getIntExtra("notifId", HabitAlarmScheduler.stableNotifId(alarmId));
        boolean skipLaunch = intent.getBooleanExtra("skipLaunch", false);

        // Immediately silence alarm audio, stop Foreground Service, and clear the ongoing notification
        HabitAlarmService.stop(context);
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && notifId != 0) {
            nm.cancel(notifId);
        }

        boolean isSnooze = ACTION_SNOOZE.equals(action);
        String op = isSnooze ? "snooze" : "dismiss";

        if (alarmId != null && !alarmId.isEmpty()) {
            if (isSnooze) {
                // Schedule a 5-minute snooze natively right away, preserving customSoundUri/customSoundName
                HabitAlarmScheduler.scheduleSnooze(
                        context,
                        alarmId,
                        title,
                        note,
                        sound,
                        customSoundUri,
                        customSoundName,
                        volume,
                        vibrate,
                        5
                );
            } else {
                HabitAlarmScheduler.clearLastTriggeredMeta(context, alarmId);
            }
            // Queue action for backend reconciliation on next app resume
            HabitAlarmScheduler.enqueuePendingAction(context, alarmId, op);
        }

        // Only launch MainActivity when triggered outside the lock-screen activity and when desired;
        // dismissing from lock screen stops ringing cleanly without forcing unlock.
        if (!skipLaunch && !isSnooze) {
            try {
                Intent launch = new Intent(context, MainActivity.class);
                launch.setAction(Intent.ACTION_VIEW);
                launch.setData(Uri.parse(
                        "https://app.goreflexa.com/habits?panel=alarms&alarmId="
                                + (alarmId != null ? alarmId : "")
                                + "&alarmAction="
                                + op
                ));
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                context.startActivity(launch);
            } catch (Exception ignored) {
                // Non-fatal if background activity launch is restricted on Android 10+
            }
        }
    }
}
