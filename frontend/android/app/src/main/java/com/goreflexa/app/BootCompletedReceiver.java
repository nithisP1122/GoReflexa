package com.goreflexa.app;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restores all persisted GoReflexa habit alarms after device reboot, app update,
 * or exact-alarm permission grant so alarms survive restarts cleanly.
 */
public class BootCompletedReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                || AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)) {
            GoReflexaFirebaseMessagingService.ensureChannels(context);
            HabitAlarmScheduler.rescheduleAll(context);
        }
    }
}
