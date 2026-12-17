package com.goreflexa.app;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

/**
 * Thread-safe singleton ringtone & habit alarm player preventing duplicate playback.
 * Supports both built-in GoReflexa tones (res/raw) and user-selected Android SAF
 * custom audio URIs (MP3, M4A, AAC, WAV, OGG), with automatic fallback to the
 * default GoReflexa alarm sound on AudioAttributes.USAGE_ALARM if a custom file
 * becomes unavailable.
 */
public final class RingtonePlayerManager {
    private static final String TAG = "GoReflexaRingtone";
    private static MediaPlayer mediaPlayer;
    private static Vibrator vibrator;
    private static String activeKey;

    private RingtonePlayerManager() {}

    /**
     * Checks whether a persisted Android content:// or file:// URI is still readable.
     */
    public static boolean isCustomUriReadable(Context context, String customSoundUri) {
        if (context == null || customSoundUri == null || customSoundUri.trim().isEmpty()) {
            return false;
        }
        AssetFileDescriptor afd = null;
        try {
            Uri uri = Uri.parse(customSoundUri.trim());
            afd = context.getContentResolver().openAssetFileDescriptor(uri, "r");
            return afd != null;
        } catch (Exception e) {
            return false;
        } finally {
            if (afd != null) {
                try {
                    afd.close();
                } catch (Exception ignored) {}
            }
        }
    }

    public static synchronized void startLoop(
            Context context,
            String key,
            String toneId,
            boolean isAlarm,
            float volume,
            boolean enableVibration
    ) {
        startLoopWithCustomUri(context, key, toneId, null, isAlarm, volume, enableVibration);
    }

    /**
     * Starts looping alarm or call ringtone playback.
     * @return true if a requested customSoundUri could not be played and fell back to default alarm audio.
     */
    public static synchronized boolean startLoopWithCustomUri(
            Context context,
            String key,
            String toneId,
            String customSoundUri,
            boolean isAlarm,
            float volume,
            boolean enableVibration
    ) {
        if (key != null && key.equals(activeKey) && mediaPlayer != null && mediaPlayer.isPlaying()) {
            return false; // Prevent duplicate playback for the same call/alarm
        }
        stop();

        boolean fellBackFromCustom = false;
        boolean audioStarted = false;
        float clampedVol = Math.max(0.05f, Math.min(1.0f, volume));

        AudioAttributes audioAttrs = new AudioAttributes.Builder()
                .setUsage(isAlarm
                        ? AudioAttributes.USAGE_ALARM
                        : AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

        // 1. Try user-selected custom phone audio URI first (if provided)
        if (volume > 0f && customSoundUri != null && !customSoundUri.trim().isEmpty()) {
            try {
                Uri uri = Uri.parse(customSoundUri.trim());
                MediaPlayer customPlayer = new MediaPlayer();
                customPlayer.setAudioAttributes(audioAttrs);
                customPlayer.setDataSource(context, uri);
                customPlayer.setLooping(true);
                customPlayer.setVolume(clampedVol, clampedVol);
                customPlayer.prepare();
                customPlayer.start();
                mediaPlayer = customPlayer;
                activeKey = key;
                audioStarted = true;
            } catch (Exception e) {
                Log.w(TAG, "Custom alarm audio URI unavailable; falling back to default GoReflexa alarm sound: " + e.getMessage());
                fellBackFromCustom = true;
                releaseMediaPlayerOnly();
            }
        }

        // 2. Built-in GoReflexa tone (or fallback if custom audio failed/missing)
        if (volume > 0f && !audioStarted) {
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

            Uri soundUri;
            if (resId != 0) {
                soundUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + resId);
            } else {
                // Never use a regular notification chime for an alarm; use TYPE_ALARM
                soundUri = RingtoneManager.getDefaultUri(
                        isAlarm ? RingtoneManager.TYPE_ALARM : RingtoneManager.TYPE_RINGTONE
                );
            }

            if (soundUri != null) {
                try {
                    mediaPlayer = new MediaPlayer();
                    mediaPlayer.setAudioAttributes(audioAttrs);
                    mediaPlayer.setDataSource(context, soundUri);
                    mediaPlayer.setLooping(true);
                    mediaPlayer.setVolume(clampedVol, clampedVol);
                    mediaPlayer.prepare();
                    mediaPlayer.start();
                    activeKey = key;
                } catch (Exception ignored) {
                    releaseMediaPlayerOnly();
                }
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

        return fellBackFromCustom;
    }

    private static void releaseMediaPlayerOnly() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
                mediaPlayer.reset();
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }
    }

    public static synchronized void stop() {
        activeKey = null;
        releaseMediaPlayerOnly();
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
            vibrator = null;
        }
    }
}
