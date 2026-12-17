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
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Lock-screen full-screen Habit Alarm UI allowing immediate Snooze or Dismiss
 * without needing to unlock the phone or wait for the WebView to boot.
 */
public class AlarmRingingActivity extends Activity {
    private String alarmId;
    private String alarmTitle;
    private String alarmNote;
    private String alarmSound;
    private String alarmCustomSoundUri;
    private String alarmCustomSoundName;
    private float alarmVolume;
    private boolean alarmVibrate;
    private int notifId;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
        );

        bindIntent(getIntent());
        renderUi();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        bindIntent(intent);
        renderUi();
    }

    private void bindIntent(Intent intent) {
        alarmId = intent.getStringExtra("alarmId");
        alarmTitle = intent.getStringExtra("title");
        alarmNote = intent.getStringExtra("note");
        alarmSound = intent.getStringExtra("sound");
        alarmCustomSoundUri = intent.getStringExtra("customSoundUri");
        alarmCustomSoundName = intent.getStringExtra("customSoundName");
        alarmVolume = intent.getFloatExtra("volume", 1.0f);
        alarmVibrate = intent.getBooleanExtra("vibrate", true);
        notifId = intent.getIntExtra("notifId", HabitAlarmScheduler.stableNotifId(alarmId));
    }

    private void renderUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0B0B0C"));
        root.setPadding(64, 96, 64, 96);

        TextView badge = new TextView(this);
        badge.setText("GOREFLEXA HABIT ALARM");
        badge.setTextColor(Color.parseColor("#A63D46"));
        badge.setTextSize(13f);
        badge.setGravity(Gravity.CENTER);
        root.addView(badge);

        TextView clock = new TextView(this);
        clock.setText(new SimpleDateFormat("hh:mm a", Locale.getDefault()).format(new Date()));
        clock.setTextColor(Color.WHITE);
        clock.setTextSize(42f);
        clock.setPadding(0, 20, 0, 16);
        clock.setGravity(Gravity.CENTER);
        root.addView(clock);

        TextView titleView = new TextView(this);
        titleView.setText(alarmTitle != null && !alarmTitle.isEmpty() ? alarmTitle : "Habit Alarm");
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(24f);
        titleView.setPadding(0, 8, 0, 12);
        titleView.setGravity(Gravity.CENTER);
        root.addView(titleView);

        TextView noteView = new TextView(this);
        noteView.setText(alarmNote != null && !alarmNote.isEmpty()
                ? alarmNote
                : "It's time for your scheduled habit.");
        noteView.setTextColor(Color.parseColor("#8A8D93"));
        noteView.setTextSize(15f);
        noteView.setPadding(0, 0, 0, alarmCustomSoundName != null && !alarmCustomSoundName.trim().isEmpty() ? 16 : 72);
        noteView.setGravity(Gravity.CENTER);
        root.addView(noteView);

        if (alarmCustomSoundName != null && !alarmCustomSoundName.trim().isEmpty()) {
            TextView songView = new TextView(this);
            songView.setText("Sound: " + alarmCustomSoundName.trim());
            songView.setTextColor(Color.parseColor("#E5A3A9"));
            songView.setTextSize(12f);
            songView.setPadding(0, 0, 0, 56);
            songView.setGravity(Gravity.CENTER);
            root.addView(songView);
        }

        LinearLayout btnRow = new LinearLayout(this);
        btnRow.setOrientation(LinearLayout.HORIZONTAL);
        btnRow.setGravity(Gravity.CENTER);

        Button snoozeBtn = new Button(this);
        snoozeBtn.setText("Snooze 5m");
        snoozeBtn.setBackgroundColor(Color.parseColor("#1A1A1D"));
        snoozeBtn.setTextColor(Color.WHITE);
        snoozeBtn.setPadding(48, 28, 48, 28);
        snoozeBtn.setOnClickListener(v -> dispatchAction(AlarmActionReceiver.ACTION_SNOOZE));
        btnRow.addView(snoozeBtn);

        TextView spacer = new TextView(this);
        spacer.setWidth(28);
        btnRow.addView(spacer);

        Button dismissBtn = new Button(this);
        dismissBtn.setText("Dismiss");
        dismissBtn.setBackgroundColor(Color.parseColor("#A63D46"));
        dismissBtn.setTextColor(Color.WHITE);
        dismissBtn.setPadding(56, 28, 56, 28);
        dismissBtn.setOnClickListener(v -> dispatchAction(AlarmActionReceiver.ACTION_DISMISS));
        btnRow.addView(dismissBtn);

        root.addView(btnRow);
        setContentView(root);
    }

    private void dispatchAction(String action) {
        Intent i = new Intent(this, AlarmActionReceiver.class);
        i.setAction(action);
        i.putExtra("alarmId", alarmId);
        i.putExtra("title", alarmTitle);
        i.putExtra("note", alarmNote);
        i.putExtra("sound", alarmSound);
        i.putExtra("customSoundUri", alarmCustomSoundUri != null ? alarmCustomSoundUri : "");
        i.putExtra("customSoundName", alarmCustomSoundName != null ? alarmCustomSoundName : "");
        i.putExtra("volume", alarmVolume);
        i.putExtra("vibrate", alarmVibrate);
        i.putExtra("notifId", notifId);
        i.putExtra("skipLaunch", true);
        sendBroadcast(i);
        finish();
    }
}
