package com.goreflexa.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * Lock-screen full-screen incoming call screen (invoked only when Android permits USE_FULL_SCREEN_INTENT).
 */
public class IncomingCallActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );
        }

        String callId = getIntent().getStringExtra("callId");
        String roomId = getIntent().getStringExtra("roomId");
        boolean isGroup = getIntent().getBooleanExtra("isGroup", false);
        String callerName = getIntent().getStringExtra("callerName");
        String callType = getIntent().getStringExtra("callType");
        int notifId = getIntent().getIntExtra("notifId", 0);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0B0B0C"));
        root.setPadding(64, 96, 64, 96);

        TextView subtitle = new TextView(this);
        subtitle.setText(isGroup
                ? ("Incoming Group " + ("video".equals(callType) ? "Video" : "Audio") + " Call")
                : ("Incoming " + ("video".equals(callType) ? "Video" : "Audio") + " Call"));
        subtitle.setTextColor(Color.parseColor("#34D399"));
        subtitle.setTextSize(15f);
        subtitle.setGravity(Gravity.CENTER);
        root.addView(subtitle);

        TextView title = new TextView(this);
        title.setText(callerName != null && !callerName.isEmpty() ? callerName : "GoReflexa Call");
        title.setTextColor(Color.WHITE);
        title.setTextSize(28f);
        title.setPadding(0, 24, 0, 80);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.CENTER);

        Button declineBtn = new Button(this);
        declineBtn.setText("Decline");
        declineBtn.setBackgroundColor(Color.parseColor("#A63D46"));
        declineBtn.setTextColor(Color.WHITE);
        declineBtn.setPadding(48, 28, 48, 28);
        declineBtn.setOnClickListener(v -> {
            Intent i = new Intent(this, CallActionReceiver.class);
            i.setAction(CallActionReceiver.ACTION_DECLINE);
            i.putExtra("callId", callId);
            i.putExtra("roomId", roomId);
            i.putExtra("isGroup", isGroup);
            i.putExtra("notifId", notifId);
            sendBroadcast(i);
            finish();
        });
        btnRow.addView(declineBtn);

        Button acceptBtn = new Button(this);
        acceptBtn.setText(isGroup ? "Join Call" : "Accept");
        acceptBtn.setBackgroundColor(Color.parseColor("#059669"));
        acceptBtn.setTextColor(Color.WHITE);
        acceptBtn.setPadding(48, 28, 48, 28);
        acceptBtn.setOnClickListener(v -> {
            Intent i = new Intent(this, CallActionReceiver.class);
            i.setAction(CallActionReceiver.ACTION_ACCEPT);
            i.putExtra("callId", callId);
            i.putExtra("roomId", roomId);
            i.putExtra("isGroup", isGroup);
            i.putExtra("notifId", notifId);
            sendBroadcast(i);
            finish();
        });
        btnRow.addView(acceptBtn);

        root.addView(btnRow);
        setContentView(root);
    }
}
