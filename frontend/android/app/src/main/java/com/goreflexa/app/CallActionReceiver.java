package com.goreflexa.app;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

/**
 * Handles Accept and Decline notification actions for 1-to-1 and Group Calls.
 * Immediately halts native ringtone & vibration and cancels the incoming call notification.
 */
public class CallActionReceiver extends BroadcastReceiver {
    public static final String ACTION_ACCEPT = "com.goreflexa.app.ACTION_ACCEPT_CALL";
    public static final String ACTION_DECLINE = "com.goreflexa.app.ACTION_DECLINE_CALL";

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        String callId = intent.getStringExtra("callId");
        String roomId = intent.getStringExtra("roomId");
        boolean isGroup = intent.getBooleanExtra("isGroup", false);
        int notifId = intent.getIntExtra("notifId", 0);

        RingtonePlayerManager.stop();
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null && notifId != 0) {
            nm.cancel(notifId);
        }
        String callKey = isGroup && roomId != null && !roomId.isEmpty() ? roomId : callId;
        IncomingCallActivity.broadcastClose(context, callKey);

        if (ACTION_ACCEPT.equals(action)) {
            String targetPath = isGroup && roomId != null && !roomId.isEmpty()
                    ? "https://app.goreflexa.com/messages?groupRoomId=" + roomId + "&action=join"
                    : "https://app.goreflexa.com/messages?callId=" + (callId != null ? callId : "") + "&action=answer";
            Intent launch = new Intent(context, MainActivity.class);
            launch.setAction(Intent.ACTION_VIEW);
            launch.setData(Uri.parse(targetPath));
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            context.startActivity(launch);
        } else if (ACTION_DECLINE.equals(action)) {
            String declinePath = isGroup && roomId != null && !roomId.isEmpty()
                    ? "https://app.goreflexa.com/messages?groupRoomId=" + roomId + "&action=decline"
                    : "https://app.goreflexa.com/messages?callId=" + (callId != null ? callId : "") + "&action=decline";
            Intent launch = new Intent(context, MainActivity.class);
            launch.setAction(Intent.ACTION_VIEW);
            launch.setData(Uri.parse(declinePath));
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            context.startActivity(launch);
        }
    }
}
