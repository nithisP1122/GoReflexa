package com.goreflexa.app;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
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
    private static final long CALL_MAX_RING_MS = 50_000L;
    private static MediaPlayer mediaPlayer;
    private static Vibrator vibrator;
    private static String activeKey;
    private static AudioManager audioManager;
    private static AudioFocusRequest audioFocusRequest;
    private static final Handler safetyHandler = new Handler(Looper.getMainLooper());
    private static final Runnable safetyStopRunnable = RingtonePlayerManager::stop;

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
     * Plays a dedicated, realistic dual-ring outgoing telephone ringback ("Ring... Ring... pause")
     * on AudioAttributes.USAGE_VOICE_COMMUNICATION (STREAM_VOICE_CALL) so it routes accurately
     * between earpiece, speakerphone, and Bluetooth headset and stays separate from incoming ringtones.
     */
    public static synchronized void startOutgoingRingback(Context context, String callId) {
        if (context == null) return;
        String key = "outgoing-" + (callId != null && !callId.isEmpty() ? callId : "active");
        if (key.equals(activeKey) && mediaPlayer != null && mediaPlayer.isPlaying()) {
            return;
        }
        stop();

        int resId = context.getResources().getIdentifier(
                "tone_outgoing_ringback",
                "raw",
                context.getPackageName()
        );
        if (resId == 0) {
            Log.w(TAG, "tone_outgoing_ringback raw resource missing");
            return;
        }

        Uri ringbackUri = Uri.parse("android.resource://" + context.getPackageName() + "/" + resId);
        AudioAttributes voiceAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build();

        requestPlaybackAudioFocus(context, voiceAttrs, false);
        startMediaPlayerWithUri(context, ringbackUri, voiceAttrs, 0.85f, key);

        safetyHandler.removeCallbacks(safetyStopRunnable);
        safetyHandler.postDelayed(safetyStopRunnable, CALL_MAX_RING_MS);
    }

    public static synchronized void stopOutgoingRingback() {
        if (activeKey != null && activeKey.startsWith("outgoing-")) {
            stop();
        }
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

        requestPlaybackAudioFocus(context, audioAttrs, isAlarm);

        // 1. Try user-selected custom phone audio URI first (if provided)
        if (volume > 0f && customSoundUri != null && !customSoundUri.trim().isEmpty()) {
            try {
                Uri uri = Uri.parse(customSoundUri.trim());
                MediaPlayer customPlayer = new MediaPlayer();
                customPlayer.setAudioAttributes(audioAttrs);
                customPlayer.setWakeMode(context.getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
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

        // 2. Built-in GoReflexa continuous ringtone (or system default TYPE_RINGTONE/TYPE_ALARM fallback)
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

            Uri primaryUri = resId != 0
                    ? Uri.parse("android.resource://" + context.getPackageName() + "/" + resId)
                    : RingtoneManager.getDefaultUri(isAlarm ? RingtoneManager.TYPE_ALARM : RingtoneManager.TYPE_RINGTONE);
            Uri fallbackUri = RingtoneManager.getDefaultUri(
                    isAlarm ? RingtoneManager.TYPE_ALARM : RingtoneManager.TYPE_RINGTONE
            );

            audioStarted = startMediaPlayerWithUri(context, primaryUri, audioAttrs, clampedVol, key);
            if (!audioStarted && fallbackUri != null && !fallbackUri.equals(primaryUri)) {
                Log.w(TAG, "Primary ringtone failed; falling back to system default ringtone");
                audioStarted = startMediaPlayerWithUri(context, fallbackUri, audioAttrs, clampedVol, key);
            }
        }

        if (!isAlarm) {
            safetyHandler.removeCallbacks(safetyStopRunnable);
            safetyHandler.postDelayed(safetyStopRunnable, CALL_MAX_RING_MS);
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

    private static boolean startMediaPlayerWithUri(
            Context context,
            Uri soundUri,
            AudioAttributes audioAttrs,
            float clampedVol,
            String key
    ) {
        if (soundUri == null) return false;
        try {
            MediaPlayer player = new MediaPlayer();
            player.setAudioAttributes(audioAttrs);
            player.setWakeMode(context.getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
            player.setDataSource(context, soundUri);
            player.setLooping(true);
            player.setVolume(clampedVol, clampedVol);
            player.setOnErrorListener((mp, what, extra) -> {
                Log.w(TAG, "MediaPlayer error what=" + what + " extra=" + extra);
                return false;
            });
            player.prepare();
            player.start();
            mediaPlayer = player;
            activeKey = key;
            if (audioManager != null) {
                int usage = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ? audioAttrs.getUsage() : -1;
                int stream = usage == AudioAttributes.USAGE_ALARM
                        ? AudioManager.STREAM_ALARM
                        : (usage == AudioAttributes.USAGE_VOICE_COMMUNICATION
                                ? AudioManager.STREAM_VOICE_CALL
                                : AudioManager.STREAM_RING);
                int streamVol = audioManager.getStreamVolume(stream);
                int streamMax = audioManager.getStreamMaxVolume(stream);
                Log.i(TAG, "Started continuous audio loop uri=" + soundUri.getLastPathSegment()
                        + " stream=" + stream
                        + " streamVol=" + streamVol + "/" + streamMax
                        + " ringerMode=" + audioManager.getRingerMode());
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Failed to start MediaPlayer for " + soundUri + ": " + e.getMessage());
            releaseMediaPlayerOnly();
            return false;
        }
    }

    private static void requestPlaybackAudioFocus(Context context, AudioAttributes attrs, boolean isAlarm) {
        try {
            audioManager = (AudioManager) context.getApplicationContext().getSystemService(Context.AUDIO_SERVICE);
            if (audioManager == null) return;
            int focusGain = AudioManager.AUDIOFOCUS_GAIN_TRANSIENT;
            int streamType = AudioManager.STREAM_RING;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && attrs != null) {
                if (attrs.getUsage() == AudioAttributes.USAGE_ALARM) {
                    focusGain = AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE;
                    streamType = AudioManager.STREAM_ALARM;
                } else if (attrs.getUsage() == AudioAttributes.USAGE_VOICE_COMMUNICATION) {
                    focusGain = AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK;
                    streamType = AudioManager.STREAM_VOICE_CALL;
                }
            } else if (isAlarm) {
                focusGain = AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE;
                streamType = AudioManager.STREAM_ALARM;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest = new AudioFocusRequest.Builder(focusGain)
                        .setAudioAttributes(attrs)
                        .setWillPauseWhenDucked(false)
                        .build();
                audioManager.requestAudioFocus(audioFocusRequest);
            } else {
                audioManager.requestAudioFocus(
                        null,
                        streamType,
                        focusGain
                );
            }
        } catch (Exception ignored) {}
    }

    private static void abandonPlaybackAudioFocus() {
        try {
            if (audioManager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                    audioFocusRequest = null;
                } else {
                    audioManager.abandonAudioFocus(null);
                }
            }
        } catch (Exception ignored) {}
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

    public static synchronized boolean isPlaying() {
        try {
            return mediaPlayer != null && mediaPlayer.isPlaying();
        } catch (Exception ignored) {
            return false;
        }
    }

    public static synchronized boolean isPlayingKey(String key) {
        if (key == null || key.isEmpty()) return isPlaying();
        return key.equals(activeKey) && isPlaying();
    }

    public static synchronized void stop() {
        safetyHandler.removeCallbacks(safetyStopRunnable);
        activeKey = null;
        releaseMediaPlayerOnly();
        abandonPlaybackAudioFocus();
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
            vibrator = null;
        }
    }
}
