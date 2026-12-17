package com.goreflexa.app;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.util.Log;
import androidx.annotation.Nullable;

/**
 * Dedicated Foreground Service (mediaPlayback) that keeps scheduled Habit Alarm audio,
 * vibration, and lock-screen notification alive on Android 12–15 even when the app was
 * swiped away from recents or the screen is locked.
 */
public class HabitAlarmService extends Service {
    private static final String TAG = "GoReflexaAlarmSvc";
    public static final String ACTION_START_ALARM = "com.goreflexa.app.ACTION_START_ALARM_SERVICE";
    public static final String ACTION_STOP_ALARM = "com.goreflexa.app.ACTION_STOP_ALARM_SERVICE";
    private static final long MAX_RING_DURATION_MS = 5 * 60_000L; // 5-minute safety auto-stop

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable autoStopRunnable = () -> {
        Log.i(TAG, "Auto-stopping habit alarm service after max ring duration");
        stopAlarmAndSelf();
    };

    public static void stop(Context context) {
        if (context == null) return;
        RingtonePlayerManager.stop();
        try {
            Intent stopIntent = new Intent(context, HabitAlarmService.class);
            stopIntent.setAction(ACTION_STOP_ALARM);
            context.stopService(stopIntent);
        } catch (Exception ignored) {}
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP_ALARM.equals(intent.getAction())) {
            stopAlarmAndSelf();
            return START_NOT_STICKY;
        }

        String alarmId = intent.getStringExtra("alarmId");
        if (alarmId == null || alarmId.isEmpty()) {
            alarmId = String.valueOf(System.currentTimeMillis());
        }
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

        int notifId = HabitAlarmScheduler.stableNotifId(alarmId);
        Notification notification = HabitAlarmReceiver.buildAlarmNotification(
                this,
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

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(notifId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(notifId, notification);
            }
        } catch (Exception e) {
            Log.w(TAG, "startForeground failed in HabitAlarmService: " + e.getMessage());
            stopSelf();
            return START_NOT_STICKY;
        }

        RingtonePlayerManager.startLoopWithCustomUri(
                this, "alarm-" + alarmId, sound, customSoundUri, true, volume, vibrate
        );

        handler.removeCallbacks(autoStopRunnable);
        handler.postDelayed(autoStopRunnable, MAX_RING_DURATION_MS);

        return START_NOT_STICKY;
    }

    private void stopAlarmAndSelf() {
        handler.removeCallbacks(autoStopRunnable);
        RingtonePlayerManager.stop();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(autoStopRunnable);
        RingtonePlayerManager.stop();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
