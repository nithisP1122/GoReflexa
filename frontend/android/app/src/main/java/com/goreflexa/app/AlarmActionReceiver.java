package com.goreflexa.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/**
 * Handles Snooze and Dismiss actions from native Android Habit Alarm notifications.
 */
public class AlarmActionReceiver extends BroadcastReceiver {
    public static final String ACTION_SNOOZE = "com.goreflexa.app.ACTION_SNOOZE_ALARM";
    public static final String ACTION_DISMISS = "com.goreflexa.app.ACTION_DISMISS_ALARM";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        String alarmId = intent.getStringExtra("alarmId");
        int notifId = intent.getIntExtra("notifId", 0);

        RingtonePlayerManager.stop();
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && notifId != 0) {
            nm.cancel(notifId);
        }

        String op = ACTION_SNOOZE.equals(action) ? "snooze" : "dismiss";
        Intent launch = new Intent(context, MainActivity.class);
        launch.setAction(Intent.ACTION_VIEW);
        launch.setData(Uri.parse("https://app.goreflexa.com/habits?panel=alarms&alarmId=" + (alarmId != null ? alarmId : "") + "&alarmAction=" + op));
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        context.startActivity(launch);
    }
}
