package com.goreflexa.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * Thread-safe singleton ringtone & habit alarm player preventing duplicate playback.
 * Respects Android system volume, Silent Mode, and Do Not Disturb settings.
 */
public final class RingtonePlayerManager {
    private static MediaPlayer mediaPlayer;
    private static Vibrator vibrator;
    private static String activeKey;

    private RingtonePlayerManager() {}

    public static synchronized void startLoop(
            Context context,
            String key,
            String toneId,
            boolean isAlarm,
            float volume,
            boolean enableVibration
    ) {
        if (key != null && key.equals(activeKey) && mediaPlayer != null && mediaPlayer.isPlaying()) {
            return; // Prevent duplicate ringtone playback for the same call/alarm
        }
        stop();

        String safeTone = (toneId != null && toneId.matches("^[a-z0-9_]+$"))
                ? toneId
                : (isAlarm ? "morning_horizon" : "reflexa_pulse");
        String resName = safeTone.startsWith("tone_") ? safeTone : "tone_" + safeTone;
        int resId = context.getResources().getIdentifier(resName, "raw", context.getPackageName());
        if (resId == 0) {
            resId = context.getResources().getIdentifier(
                    isAlarm ? "tone_morning_horizon" : "tone_reflexa_pulse",
                    "raw",
                    context.getPackageName()
            );
        }

        if (resId != 0 && volume > 0f) {
            try {
                Uri soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + resId);
                mediaPlayer = new MediaPlayer();
                mediaPlayer.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(isAlarm
                                ? AudioAttributes.USAGE_ALARM
                                : AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
                mediaPlayer.setDataSource(context, soundUri);
                mediaPlayer.setLooping(true);
                float clampedVol = Math.max(0.05f, Math.min(1.0f, volume));
                mediaPlayer.setVolume(clampedVol, clampedVol);
                mediaPlayer.prepare();
                mediaPlayer.start();
                activeKey = key;
            } catch (Exception ignored) {
                stop();
            }
        }

        if (enableVibration) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    vibrator = vm != null ? vm.getDefaultVibrator() : null;
                } else {
                    vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (vibrator != null && vibrator.hasVibrator()) {
                    long[] pattern = isAlarm ? new long[]{0, 450, 200, 450, 250} : new long[]{0, 350, 250, 350, 600};
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                    } else {
                        vibrator.vibrate(pattern, 0);
                    }
                }
            } catch (Exception ignored) {}
        }
    }

    public static synchronized void stop() {
        activeKey = null;
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
            vibrator = null;
        }
    }
}
