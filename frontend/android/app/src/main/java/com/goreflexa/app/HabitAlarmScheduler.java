package com.goreflexa.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;
import java.util.TimeZone;

/**
 * Native Android Habit Alarm Scheduler & Persistence Store.
 *
 * Guarantees reliable habit alarm triggering even when the screen is locked,
 * the app is in the background, the device enters Doze mode, or the app is
 * swiped away / device is rebooted:
 * - Persists enabled alarm definitions (including wall-clock time & IANA timezone) in SharedPreferences.
 * - Uses AlarmManager.setAlarmClock() (Doze-exempt, wakes CPU & screen) when exact
 *   alarms are permitted, with safe fallbacks so SecurityException never crashes.
 * - Computes repeating weekday occurrences using explicit wall-clock HH:mm + TimeZone
 *   so DST transitions and snoozes never shift a repeating alarm's schedule.
 * - Deduplicates triggers across native AlarmManager + backup FCM push.
 * - Tracks pending Snooze/Dismiss actions performed while the WebView is closed.
 */
public final class HabitAlarmScheduler {
    private static final String TAG = "GoReflexaAlarmSched";
    private static final String PREFS_NAME = "goreflexa_habit_alarms_v1";
    private static final String KEY_ALARMS_JSON = "alarms_json";
    private static final String KEY_REMINDERS_JSON = "reminders_json";
    private static final String KEY_PENDING_ACTIONS = "pending_actions_json";
    private static final String KEY_RECENT_PREFIX = "recent_trigger_";
    private static final String KEY_LAST_META_PREFIX = "last_triggered_meta_";
    private static final long DEDUPE_WINDOW_MS = 90_000L;

    private HabitAlarmScheduler() {}

    public static int stableNotifId(String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return 777001;
        return 700000 + (Math.abs(alarmId.hashCode()) % 200000);
    }

    public static int stableReminderNotifId(String reminderId) {
        if (reminderId == null || reminderId.isEmpty()) return 610001;
        return 600000 + (Math.abs(reminderId.hashCode()) % 90000);
    }

    public static boolean canScheduleExactAlarms(Context context) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            return am.canScheduleExactAlarms();
        }
        return true;
    }

    public static synchronized boolean wasRecentlyTriggered(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return false;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        long last = prefs.getLong(KEY_RECENT_PREFIX + alarmId, 0L);
        return last > 0L && (System.currentTimeMillis() - last) < DEDUPE_WINDOW_MS;
    }

    public static synchronized void recordTriggered(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putLong(KEY_RECENT_PREFIX + alarmId, System.currentTimeMillis()).apply();
    }

    /**
     * Caches the custom ringtone metadata of an alarm as it fires so one-shot alarms
     * removed by handlePostTrigger() still retain their custom sound when snoozed
     * or if a backup FCM alarm trigger queries stored metadata.
     */
    public static synchronized void cacheLastTriggeredMeta(
            Context context,
            String alarmId,
            String sound,
            String customSoundUri,
            String customSoundName
    ) {
        if (context == null || alarmId == null || alarmId.trim().isEmpty()) return;
        try {
            JSONObject meta = new JSONObject();
            meta.put("sound", sound != null ? sound : "morning_horizon");
            meta.put("customSoundUri", customSoundUri != null ? customSoundUri : "");
            meta.put("customSoundName", customSoundName != null ? customSoundName : "");
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putString(KEY_LAST_META_PREFIX + alarmId.trim(), meta.toString()).apply();
        } catch (Exception ignored) {}
    }

    public static synchronized void clearLastTriggeredMeta(Context context, String alarmId) {
        if (context == null || alarmId == null || alarmId.trim().isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().remove(KEY_LAST_META_PREFIX + alarmId.trim()).apply();
    }

    /**
     * Retrieves the stored custom sound URI and display name for an alarm ID from
     * active SharedPreferences storage (or the recently-triggered one-shot cache).
     * Returns a 2-element array: [customSoundUri, customSoundName].
     */
    public static synchronized String[] getStoredCustomSound(Context context, String alarmId) {
        String[] result = new String[]{"", ""};
        if (context == null || alarmId == null || alarmId.trim().isEmpty()) return result;
        String cleanId = alarmId.trim();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray stored = readStoredArray(prefs);
        for (int i = 0; i < stored.length(); i++) {
            JSONObject existing = stored.optJSONObject(i);
            if (existing != null && cleanId.equals(existing.optString("id"))) {
                result[0] = existing.optString("customSoundUri", "");
                result[1] = existing.optString("customSoundName", "");
                return result;
            }
        }
        String rawMeta = prefs.getString(KEY_LAST_META_PREFIX + cleanId, null);
        if (rawMeta != null && !rawMeta.isEmpty()) {
            try {
                JSONObject meta = new JSONObject(rawMeta);
                result[0] = meta.optString("customSoundUri", "");
                result[1] = meta.optString("customSoundName", "");
            } catch (Exception ignored) {}
        }
        return result;
    }

    /**
     * Replaces persisted alarm list with the latest list from the backend/app,
     * cancels removed or disabled alarms, and schedules all enabled future alarms.
     * Returns a JSON status object: { ok, scheduledCount, exactAlarmAllowed, error }.
     */
    public static synchronized String syncAlarms(Context context, String alarmsJsonArray) {
        boolean exactAllowed = canScheduleExactAlarms(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray previous = readStoredArray(prefs);
        JSONArray incoming;
        try {
            incoming = new JSONArray(alarmsJsonArray != null ? alarmsJsonArray : "[]");
        } catch (Exception e) {
            Log.w(TAG, "Invalid alarms JSON passed to syncAlarms: " + e.getMessage());
            return buildSyncResult(false, 0, exactAllowed, "Invalid alarm schedule payload");
        }

        Set<String> activeIds = new HashSet<>();
        JSONArray normalizedList = new JSONArray();
        long now = System.currentTimeMillis();
        int scheduledCount = 0;

        for (int i = 0; i < incoming.length(); i++) {
            JSONObject obj = incoming.optJSONObject(i);
            if (obj == null) continue;
            String id = obj.optString("id", obj.optString("_id", "")).trim();
            if (id.isEmpty()) continue;

            boolean isEnabled = obj.optBoolean("isEnabled", true);
            long triggerAtMs = obj.optLong("scheduledAtMs", 0L);
            String timeStr = obj.optString("time", "").trim();
            String timezoneId = obj.optString("timezone", "").trim();
            if (timezoneId.isEmpty()) {
                timezoneId = TimeZone.getDefault().getID();
            }

            if (!isEnabled || triggerAtMs <= 0L) {
                cancelAlarmInternal(context, id);
                continue;
            }

            // If a repeating alarm's stored timestamp is in the past, advance it cleanly
            JSONArray repeatDays = obj.optJSONArray("repeatDays");
            if (triggerAtMs <= now - 5_000L) {
                if (repeatDays != null && repeatDays.length() > 0) {
                    triggerAtMs = computeNextRepeatMs(triggerAtMs, timeStr, timezoneId, repeatDays, now);
                } else {
                    cancelAlarmInternal(context, id);
                    continue;
                }
            }

            try {
                JSONObject clean = new JSONObject();
                clean.put("id", id);
                clean.put("title", obj.optString("title", "Habit Alarm"));
                clean.put("note", obj.optString("note", ""));
                clean.put("sound", obj.optString("sound", "morning_horizon"));
                clean.put("customSoundUri", obj.optString("customSoundUri", ""));
                clean.put("customSoundName", obj.optString("customSoundName", ""));
                clean.put("volume", obj.optDouble("volume", 1.0));
                clean.put("vibrate", obj.optBoolean("vibrate", true));
                clean.put("isEnabled", true);
                clean.put("scheduledAtMs", triggerAtMs);
                clean.put("time", timeStr);
                clean.put("timezone", timezoneId);
                clean.put("repeatDays", repeatDays != null ? repeatDays : new JSONArray());

                normalizedList.put(clean);
                activeIds.add(id);
                if (scheduleAlarmInternal(context, clean)) {
                    scheduledCount++;
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed normalizing alarm " + id + ": " + e.getMessage());
            }
        }

        // Cancel any previously persisted alarm that was deleted or disabled
        for (int i = 0; i < previous.length(); i++) {
            JSONObject old = previous.optJSONObject(i);
            if (old == null) continue;
            String oldId = old.optString("id", "").trim();
            if (!oldId.isEmpty() && !activeIds.contains(oldId)) {
                cancelAlarmInternal(context, oldId);
            }
        }

        prefs.edit().putString(KEY_ALARMS_JSON, normalizedList.toString()).apply();
        return buildSyncResult(true, scheduledCount, exactAllowed, null);
    }

    private static String buildSyncResult(boolean ok, int scheduledCount, boolean exactAllowed, String error) {
        try {
            JSONObject out = new JSONObject();
            out.put("ok", ok);
            out.put("scheduledCount", scheduledCount);
            out.put("exactAlarmAllowed", exactAllowed);
            if (error != null) {
                out.put("error", error);
            }
            return out.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"scheduledCount\":0,\"exactAlarmAllowed\":false,\"error\":\"Serialization error\"}";
        }
    }

    /**
     * Schedules or updates a single alarm and persists it.
     */
    public static synchronized void scheduleSingleAlarm(Context context, String alarmJson) {
        if (alarmJson == null || alarmJson.trim().isEmpty()) return;
        try {
            JSONObject obj = new JSONObject(alarmJson);
            String id = obj.optString("id", obj.optString("_id", "")).trim();
            if (id.isEmpty()) return;

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray stored = readStoredArray(prefs);
            JSONArray next = new JSONArray();
            for (int i = 0; i < stored.length(); i++) {
                JSONObject item = stored.optJSONObject(i);
                if (item != null && !id.equals(item.optString("id"))) {
                    next.put(item);
                }
            }

            if (obj.optBoolean("isEnabled", true) && obj.optLong("scheduledAtMs", 0L) > 0L) {
                next.put(obj);
            }
            syncAlarms(context, next.toString());
        } catch (Exception e) {
            Log.w(TAG, "scheduleSingleAlarm error: " + e.getMessage());
        }
    }

    /**
     * Cancels a specific alarm from AlarmManager and removes it from persistence.
     */
    public static synchronized void cancelAlarm(Context context, String alarmId) {
        if (alarmId == null || alarmId.trim().isEmpty()) return;
        cancelAlarmInternal(context, alarmId.trim());
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray stored = readStoredArray(prefs);
        JSONArray next = new JSONArray();
        for (int i = 0; i < stored.length(); i++) {
            JSONObject item = stored.optJSONObject(i);
            if (item != null && !alarmId.equals(item.optString("id"))) {
                next.put(item);
            }
        }
        prefs.edit()
                .putString(KEY_ALARMS_JSON, next.toString())
                .remove(KEY_LAST_META_PREFIX + alarmId.trim())
                .apply();
    }

    /**
     * Schedules a native snooze (default 5 minutes) directly from Android when
     * Snooze is tapped on the lock screen or notification tray even if the app is closed.
     * Preserves original wall-clock time, timezone, and custom ringtone URI/name for
     * both repeating and one-shot alarms.
     */
    public static synchronized void scheduleSnooze(
            Context context,
            String alarmId,
            String title,
            String note,
            String sound,
            float volume,
            boolean vibrate,
            int snoozeMinutes
    ) {
        scheduleSnooze(context, alarmId, title, note, sound, null, null, volume, vibrate, snoozeMinutes);
    }

    public static synchronized void scheduleSnooze(
            Context context,
            String alarmId,
            String title,
            String note,
            String sound,
            String customSoundUri,
            String customSoundName,
            float volume,
            boolean vibrate,
            int snoozeMinutes
    ) {
        if (alarmId == null || alarmId.isEmpty()) return;
        int mins = Math.max(1, Math.min(60, snoozeMinutes));
        long snoozeAtMs = System.currentTimeMillis() + (mins * 60_000L);
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray stored = readStoredArray(prefs);
            JSONArray repeatDays = new JSONArray();
            String preservedTime = "";
            String preservedTimezone = TimeZone.getDefault().getID();
            String preservedCustomUri = customSoundUri != null ? customSoundUri.trim() : "";
            String preservedCustomName = customSoundName != null ? customSoundName.trim() : "";

            for (int i = 0; i < stored.length(); i++) {
                JSONObject existing = stored.optJSONObject(i);
                if (existing != null && alarmId.equals(existing.optString("id"))) {
                    if (existing.has("repeatDays")) {
                        repeatDays = existing.optJSONArray("repeatDays");
                    }
                    if (existing.has("time")) {
                        preservedTime = existing.optString("time", "");
                    }
                    if (existing.has("timezone") && !existing.optString("timezone", "").isEmpty()) {
                        preservedTimezone = existing.optString("timezone");
                    }
                    if (preservedCustomUri.isEmpty() && existing.has("customSoundUri")) {
                        preservedCustomUri = existing.optString("customSoundUri", "");
                    }
                    if (preservedCustomName.isEmpty() && existing.has("customSoundName")) {
                        preservedCustomName = existing.optString("customSoundName", "");
                    }
                    if ((title == null || title.isEmpty()) && existing.has("title")) {
                        title = existing.optString("title", "Habit Alarm");
                    }
                    if ((note == null || note.isEmpty()) && existing.has("note")) {
                        note = existing.optString("note", "");
                    }
                    if ((sound == null || sound.isEmpty()) && existing.has("sound")) {
                        sound = existing.optString("sound", "morning_horizon");
                    }
                    break;
                }
            }

            // Fallback to cached last-triggered metadata for one-shot alarms cleared by handlePostTrigger
            if (preservedCustomUri.isEmpty()) {
                String[] cachedSound = getStoredCustomSound(context, alarmId);
                if (cachedSound[0] != null && !cachedSound[0].isEmpty()) {
                    preservedCustomUri = cachedSound[0];
                    if (preservedCustomName.isEmpty()) {
                        preservedCustomName = cachedSound[1] != null ? cachedSound[1] : "";
                    }
                }
            }

            JSONObject snoozed = new JSONObject();
            snoozed.put("id", alarmId);
            snoozed.put("title", title != null && !title.isEmpty() ? title : "Habit Alarm");
            snoozed.put("note", note != null ? note : "");
            snoozed.put("sound", sound != null && !sound.isEmpty() ? sound : "morning_horizon");
            snoozed.put("customSoundUri", preservedCustomUri);
            snoozed.put("customSoundName", preservedCustomName);
            snoozed.put("volume", volume);
            snoozed.put("vibrate", vibrate);
            snoozed.put("isEnabled", true);
            snoozed.put("scheduledAtMs", snoozeAtMs);
            snoozed.put("time", preservedTime);
            snoozed.put("timezone", preservedTimezone);
            snoozed.put("repeatDays", repeatDays != null ? repeatDays : new JSONArray());

            scheduleSingleAlarm(context, snoozed.toString());
        } catch (Exception e) {
            Log.w(TAG, "scheduleSnooze error: " + e.getMessage());
        }
    }

    /**
     * Called after an alarm fires natively: reschedules next repeat occurrence or clears one-shot.
     */
    public static synchronized void handlePostTrigger(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray stored = readStoredArray(prefs);
        JSONArray next = new JSONArray();
        long now = System.currentTimeMillis();

        for (int i = 0; i < stored.length(); i++) {
            JSONObject item = stored.optJSONObject(i);
            if (item == null) continue;
            if (!alarmId.equals(item.optString("id"))) {
                next.put(item);
                continue;
            }
            JSONArray repeatDays = item.optJSONArray("repeatDays");
            if (repeatDays != null && repeatDays.length() > 0) {
                long prevMs = item.optLong("scheduledAtMs", now);
                String timeStr = item.optString("time", "");
                String timezoneId = item.optString("timezone", TimeZone.getDefault().getID());
                long nextMs = computeNextRepeatMs(prevMs, timeStr, timezoneId, repeatDays, now + 60_000L);
                try {
                    item.put("scheduledAtMs", nextMs);
                    next.put(item);
                    scheduleAlarmInternal(context, item);
                } catch (Exception e) {
                    Log.w(TAG, "Failed rescheduling repeat alarm: " + e.getMessage());
                }
            }
        }

        prefs.edit().putString(KEY_ALARMS_JSON, next.toString()).apply();
    }

    /**
     * Re-registers all persisted enabled alarms and exact habit reminders with AlarmManager
     * (used after reboot, app update, or SCHEDULE_EXACT_ALARM grant).
     */
    public static synchronized void rescheduleAll(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String rawAlarms = prefs.getString(KEY_ALARMS_JSON, "[]");
        syncAlarms(context, rawAlarms);
        String rawReminders = prefs.getString(KEY_REMINDERS_JSON, "[]");
        syncReminders(context, rawReminders);
    }

    /**
     * Synchronizes habit reminder slots (1h before & 10m before) natively via AlarmManager
     * setExactAndAllowWhileIdle() so 5:00 PM habits reliably remind at 4:00 PM and 4:50 PM
     * even when locked, backgrounded, offline, or closed.
     */
    public static synchronized String syncReminders(Context context, String remindersJsonArray) {
        boolean exactAllowed = canScheduleExactAlarms(context);
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray previous = readJsonArrayKey(prefs, KEY_REMINDERS_JSON);
        JSONArray incoming;
        try {
            incoming = new JSONArray(remindersJsonArray != null ? remindersJsonArray : "[]");
        } catch (Exception e) {
            return buildSyncResult(false, 0, exactAllowed, "Invalid reminder payload");
        }

        Set<String> activeIds = new HashSet<>();
        JSONArray normalizedList = new JSONArray();
        long now = System.currentTimeMillis();
        int scheduledCount = 0;

        for (int i = 0; i < incoming.length(); i++) {
            JSONObject obj = incoming.optJSONObject(i);
            if (obj == null) continue;
            String id = obj.optString("id", "").trim();
            if (id.isEmpty()) continue;

            int hour = obj.optInt("hour", -1);
            int minute = obj.optInt("minute", -1);
            if (hour < 0 || hour > 23 || minute < 0 || minute > 59) continue;

            String timezoneId = obj.optString("timezone", "").trim();
            if (timezoneId.isEmpty()) timezoneId = TimeZone.getDefault().getID();

            String frequency = obj.optString("frequency", "daily").trim().toLowerCase();
            JSONArray daysOfWeek = obj.optJSONArray("daysOfWeek");
            JSONArray monthlyDates = obj.optJSONArray("monthlyDates");
            long triggerAtMs = computeNextReminderMs(hour, minute, timezoneId, frequency, daysOfWeek, monthlyDates, now + 1000L);
            if (triggerAtMs <= now) continue;

            try {
                JSONObject clean = new JSONObject();
                clean.put("id", id);
                clean.put("habitId", obj.optString("habitId", ""));
                clean.put("title", obj.optString("title", "Habit Reminder"));
                clean.put("body", obj.optString("body", "Time to prepare for your habit."));
                clean.put("hour", hour);
                clean.put("minute", minute);
                clean.put("timezone", timezoneId);
                clean.put("frequency", frequency);
                clean.put("daysOfWeek", daysOfWeek != null ? daysOfWeek : new JSONArray());
                clean.put("monthlyDates", monthlyDates != null ? monthlyDates : new JSONArray());
                clean.put("scheduledAtMs", triggerAtMs);
                clean.put("url", obj.optString("url", "/habits"));

                normalizedList.put(clean);
                activeIds.add(id);
                if (scheduleReminderInternal(context, clean)) {
                    scheduledCount++;
                }
            } catch (Exception e) {
                Log.w(TAG, "Failed normalizing reminder " + id + ": " + e.getMessage());
            }
        }

        for (int i = 0; i < previous.length(); i++) {
            JSONObject old = previous.optJSONObject(i);
            if (old == null) continue;
            String oldId = old.optString("id", "").trim();
            if (!oldId.isEmpty() && !activeIds.contains(oldId)) {
                cancelReminderInternal(context, oldId);
            }
        }

        prefs.edit().putString(KEY_REMINDERS_JSON, normalizedList.toString()).apply();
        return buildSyncResult(true, scheduledCount, exactAllowed, null);
    }

    public static synchronized void cancelAllReminders(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray previous = readJsonArrayKey(prefs, KEY_REMINDERS_JSON);
        for (int i = 0; i < previous.length(); i++) {
            JSONObject old = previous.optJSONObject(i);
            if (old != null) {
                String oldId = old.optString("id", "").trim();
                if (!oldId.isEmpty()) cancelReminderInternal(context, oldId);
            }
        }
        prefs.edit().putString(KEY_REMINDERS_JSON, "[]").apply();
    }

    public static synchronized void handlePostReminderTrigger(Context context, String reminderId) {
        if (reminderId == null || reminderId.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        JSONArray stored = readJsonArrayKey(prefs, KEY_REMINDERS_JSON);
        JSONArray next = new JSONArray();
        long minFutureMs = System.currentTimeMillis() + 60_000L;

        for (int i = 0; i < stored.length(); i++) {
            JSONObject item = stored.optJSONObject(i);
            if (item == null) continue;
            if (!reminderId.equals(item.optString("id"))) {
                next.put(item);
                continue;
            }
            int hour = item.optInt("hour", -1);
            int minute = item.optInt("minute", -1);
            String tzId = item.optString("timezone", TimeZone.getDefault().getID());
            String freq = item.optString("frequency", "daily");
            long nextMs = computeNextReminderMs(
                    hour,
                    minute,
                    tzId,
                    freq,
                    item.optJSONArray("daysOfWeek"),
                    item.optJSONArray("monthlyDates"),
                    minFutureMs
            );
            try {
                item.put("scheduledAtMs", nextMs);
                next.put(item);
                scheduleReminderInternal(context, item);
            } catch (Exception ignored) {}
        }
        prefs.edit().putString(KEY_REMINDERS_JSON, next.toString()).apply();
    }

    private static boolean scheduleReminderInternal(Context context, JSONObject rem) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        String id = rem.optString("id");
        long triggerAtMs = Math.max(System.currentTimeMillis() + 500L, rem.optLong("scheduledAtMs"));
        Intent intent = new Intent(context, HabitAlarmReceiver.class);
        intent.setAction(HabitAlarmReceiver.ACTION_TRIGGER_HABIT_REMINDER);
        intent.putExtra("reminderId", id);
        intent.putExtra("habitId", rem.optString("habitId", ""));
        intent.putExtra("title", rem.optString("title", "Habit Reminder"));
        intent.putExtra("body", rem.optString("body", "Time to prepare for your habit."));
        intent.putExtra("url", rem.optString("url", "/habits"));
        PendingIntent op = PendingIntent.getBroadcast(
                context,
                stableReminderNotifId(id),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        am.cancel(op);
        try {
            if (canScheduleExactAlarms(context) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, op);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, op);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, op);
            }
            return true;
        } catch (SecurityException se) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, op);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private static void cancelReminderInternal(Context context, String reminderId) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, HabitAlarmReceiver.class);
        intent.setAction(HabitAlarmReceiver.ACTION_TRIGGER_HABIT_REMINDER);
        PendingIntent pi = PendingIntent.getBroadcast(
                context,
                stableReminderNotifId(reminderId),
                intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    private static long computeNextReminderMs(
            int hour,
            int minute,
            String timezoneId,
            String frequency,
            JSONArray daysOfWeek,
            JSONArray monthlyDates,
            long minFutureMs
    ) {
        TimeZone tz = (timezoneId != null && !timezoneId.trim().isEmpty())
                ? TimeZone.getTimeZone(timezoneId.trim())
                : TimeZone.getDefault();
        if ("weekly".equals(frequency) && daysOfWeek != null && daysOfWeek.length() > 0) {
            Calendar base = Calendar.getInstance(tz);
            base.setTimeInMillis(minFutureMs);
            base.set(Calendar.HOUR_OF_DAY, hour);
            base.set(Calendar.MINUTE, minute);
            return computeNextRepeatMs(base.getTimeInMillis(), hour + ":" + (minute < 10 ? "0" + minute : minute), tz.getID(), daysOfWeek, minFutureMs);
        }
        if ("monthly".equals(frequency) && monthlyDates != null && monthlyDates.length() > 0) {
            Set<Integer> allowedDates = new HashSet<>();
            for (int i = 0; i < monthlyDates.length(); i++) {
                int d = monthlyDates.optInt(i, -1);
                if (d >= 1 && d <= 31) allowedDates.add(d);
            }
            if (!allowedDates.isEmpty()) {
                Calendar check = Calendar.getInstance(tz);
                check.setTimeInMillis(minFutureMs);
                for (int offset = 0; offset <= 62; offset++) {
                    Calendar c = (Calendar) check.clone();
                    c.add(Calendar.DAY_OF_YEAR, offset);
                    c.set(Calendar.HOUR_OF_DAY, hour);
                    c.set(Calendar.MINUTE, minute);
                    c.set(Calendar.SECOND, 0);
                    c.set(Calendar.MILLISECOND, 0);
                    if (allowedDates.contains(c.get(Calendar.DAY_OF_MONTH)) && c.getTimeInMillis() > minFutureMs) {
                        return c.getTimeInMillis();
                    }
                }
            }
        }
        Calendar cal = Calendar.getInstance(tz);
        cal.setTimeInMillis(minFutureMs);
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= minFutureMs) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
        }
        return cal.getTimeInMillis();
    }

    private static JSONArray readJsonArrayKey(SharedPreferences prefs, String key) {
        try {
            return new JSONArray(prefs.getString(key, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static synchronized void enqueuePendingAction(Context context, String alarmId, String action) {
        if (alarmId == null || alarmId.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        try {
            JSONArray arr = new JSONArray(prefs.getString(KEY_PENDING_ACTIONS, "[]"));
            JSONObject entry = new JSONObject();
            entry.put("alarmId", alarmId);
            entry.put("action", action);
            entry.put("timestamp", System.currentTimeMillis());
            arr.put(entry);
            prefs.edit().putString(KEY_PENDING_ACTIONS, arr.toString()).apply();
        } catch (Exception ignored) {}
    }

    public static synchronized String consumePendingActions(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_PENDING_ACTIONS, "[]");
        prefs.edit().putString(KEY_PENDING_ACTIONS, "[]").apply();
        return raw;
    }

    private static boolean scheduleAlarmInternal(Context context, JSONObject alarm) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;

        String id = alarm.optString("id");
        long triggerAtMs = alarm.optLong("scheduledAtMs");
        if (triggerAtMs < System.currentTimeMillis() + 500L) {
            triggerAtMs = System.currentTimeMillis() + 500L;
        }

        PendingIntent operation = buildAlarmPendingIntent(context, alarm);
        am.cancel(operation);

        try {
            if (canScheduleExactAlarms(context)) {
                // setAlarmClock() is the gold standard on Android for user-visible alarms:
                // exempt from Doze mode, delivers exact timing, and wakes locked devices reliably.
                Intent showIntent = new Intent(context, MainActivity.class);
                showIntent.putExtra("deepLinkUrl", "/habits?panel=alarms");
                showIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                PendingIntent showPi = PendingIntent.getActivity(
                        context,
                        stableNotifId(id) + 5,
                        showIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                );
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showPi);
                am.setAlarmClock(info, operation);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, operation);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, operation);
            }
            return true;
        } catch (SecurityException se) {
            Log.w(TAG, "Exact alarm permission denied; falling back to setAndAllowWhileIdle", se);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, operation);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, operation);
            }
            return true;
        } catch (Exception e) {
            Log.w(TAG, "Failed scheduling alarm " + id + ": " + e.getMessage());
            return false;
        }
    }

    private static void cancelAlarmInternal(Context context, String alarmId) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent intent = new Intent(context, HabitAlarmReceiver.class);
        intent.setAction(HabitAlarmReceiver.ACTION_TRIGGER_HABIT_ALARM);
        PendingIntent pi = PendingIntent.getBroadcast(
                context,
                stableNotifId(alarmId),
                intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE
        );
        if (pi != null) {
            am.cancel(pi);
            pi.cancel();
        }
    }

    private static PendingIntent buildAlarmPendingIntent(Context context, JSONObject alarm) {
        String id = alarm.optString("id");
        Intent intent = new Intent(context, HabitAlarmReceiver.class);
        intent.setAction(HabitAlarmReceiver.ACTION_TRIGGER_HABIT_ALARM);
        intent.putExtra("alarmId", id);
        intent.putExtra("title", alarm.optString("title", "Habit Alarm"));
        intent.putExtra("note", alarm.optString("note", ""));
        intent.putExtra("sound", alarm.optString("sound", "morning_horizon"));
        intent.putExtra("customSoundUri", alarm.optString("customSoundUri", ""));
        intent.putExtra("customSoundName", alarm.optString("customSoundName", ""));
        intent.putExtra("volume", (float) alarm.optDouble("volume", 1.0));
        intent.putExtra("vibrate", alarm.optBoolean("vibrate", true));
        intent.putExtra("scheduledAtMs", alarm.optLong("scheduledAtMs", 0L));
        return PendingIntent.getBroadcast(
                context,
                stableNotifId(id),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    private static JSONArray readStoredArray(SharedPreferences prefs) {
        try {
            return new JSONArray(prefs.getString(KEY_ALARMS_JSON, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static long computeNextRepeatMs(
            long baseMs,
            String timeStr,
            String timezoneId,
            JSONArray repeatDays,
            long minFutureMs
    ) {
        Set<Integer> allowedDays = new HashSet<>();
        for (int i = 0; i < repeatDays.length(); i++) {
            String d = repeatDays.optString(i, "").trim().toLowerCase();
            if (d.startsWith("sun")) allowedDays.add(Calendar.SUNDAY);
            else if (d.startsWith("mon")) allowedDays.add(Calendar.MONDAY);
            else if (d.startsWith("tue")) allowedDays.add(Calendar.TUESDAY);
            else if (d.startsWith("wed")) allowedDays.add(Calendar.WEDNESDAY);
            else if (d.startsWith("thu")) allowedDays.add(Calendar.THURSDAY);
            else if (d.startsWith("fri")) allowedDays.add(Calendar.FRIDAY);
            else if (d.startsWith("sat")) allowedDays.add(Calendar.SATURDAY);
        }

        TimeZone tz = (timezoneId != null && !timezoneId.trim().isEmpty())
                ? TimeZone.getTimeZone(timezoneId.trim())
                : TimeZone.getDefault();

        int hour = -1;
        int minute = -1;
        if (timeStr != null && timeStr.matches("^\\d{1,2}:\\d{2}$")) {
            String[] parts = timeStr.split(":");
            try {
                int parsedH = Integer.parseInt(parts[0]);
                int parsedM = Integer.parseInt(parts[1]);
                if (parsedH >= 0 && parsedH <= 23 && parsedM >= 0 && parsedM <= 59) {
                    hour = parsedH;
                    minute = parsedM;
                }
            } catch (Exception ignored) {}
        }

        if (hour < 0 || minute < 0) {
            Calendar baseCal = Calendar.getInstance(tz);
            baseCal.setTimeInMillis(baseMs);
            hour = baseCal.get(Calendar.HOUR_OF_DAY);
            minute = baseCal.get(Calendar.MINUTE);
        }

        Calendar candidate = Calendar.getInstance(tz);
        candidate.setTimeInMillis(minFutureMs);
        candidate.set(Calendar.HOUR_OF_DAY, hour);
        candidate.set(Calendar.MINUTE, minute);
        candidate.set(Calendar.SECOND, 0);
        candidate.set(Calendar.MILLISECOND, 0);

        if (allowedDays.isEmpty()) {
            if (candidate.getTimeInMillis() <= minFutureMs) {
                candidate.add(Calendar.DAY_OF_YEAR, 1);
                candidate.set(Calendar.HOUR_OF_DAY, hour);
                candidate.set(Calendar.MINUTE, minute);
            }
            return candidate.getTimeInMillis();
        }

        for (int offset = 0; offset < 8; offset++) {
            Calendar check = (Calendar) candidate.clone();
            check.add(Calendar.DAY_OF_YEAR, offset);
            // Explicitly re-apply wall-clock HH:mm after adding days so DST transitions stay exact
            check.set(Calendar.HOUR_OF_DAY, hour);
            check.set(Calendar.MINUTE, minute);
            check.set(Calendar.SECOND, 0);
            check.set(Calendar.MILLISECOND, 0);
            if (allowedDays.contains(check.get(Calendar.DAY_OF_WEEK))
                    && check.getTimeInMillis() > minFutureMs) {
                return check.getTimeInMillis();
            }
        }
        candidate.add(Calendar.DAY_OF_YEAR, 1);
        candidate.set(Calendar.HOUR_OF_DAY, hour);
        candidate.set(Calendar.MINUTE, minute);
        return candidate.getTimeInMillis();
    }
}
