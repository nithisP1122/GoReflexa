import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { Alarm } from '../models/Alarm';
import { sendSuccess, sendError } from '../utils/responseHandler';
import { dispatchNotification } from '../utils/notificationDispatcher';
import {
  computeZonedNextOccurrence,
  getZonedDateTimeParts,
  normalizeTimezone,
} from '../utils/timeUtils';

const VALID_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const VALID_SOUNDS = [
  'reflexa_pulse',
  'cherry_bloom',
  'morning_horizon',
  'velvet_chime',
  'crystal_cascade',
  'focus_beacon',
  'zen_gong',
  'crimson_echo',
  'sunrise_anthem',
  'classic_bell',
  'chime',
  'bell',
  'pulse',
  'gentle',
  'classic',
];

const sanitizeCustomSoundUri = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Accept Android SAF content:// or file:// URIs only (reject javascript: or arbitrary schemes)
  if (!/^(content|file):\/\/[^\s]{3,1000}$/i.test(trimmed)) return '';
  return trimmed.slice(0, 1024);
};

const sanitizeCustomSoundName = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 200);
};

const computeNextOccurrence = (
  dateStr: string | undefined,
  timeStr: string,
  repeatDays: string[],
  timezone: string = 'Asia/Kolkata'
): { scheduledAt: Date; dateStr: string } => {
  const result = computeZonedNextOccurrence({
    dateStr,
    timeStr,
    repeatDays,
    timezone,
  });
  return { scheduledAt: result.scheduledAt, dateStr: result.dateStr };
};

// GET /api/alarms - List current user's alarms
export const getAlarms = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const alarms = await Alarm.find({ user: req.user!._id })
      .sort({ isEnabled: -1, scheduledAt: 1 })
      .lean();
    sendSuccess(res, 'Alarms retrieved successfully', { alarms });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to fetch alarms', 500);
  }
};

// POST /api/alarms - Create a new alarm
export const createAlarm = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const {
      title,
      note = '',
      date = '',
      time,
      timezone,
      scheduledAt,
      repeatDays = [],
      isEnabled = true,
      sound = 'morning_horizon',
      customSoundUri = '',
      customSoundName = '',
      volume = 1.0,
      vibrate = true,
    } = req.body;
    const cleanTimezone = normalizeTimezone(
      typeof timezone === 'string' && timezone.trim().length > 0
        ? timezone.trim()
        : (req.user as any)?.timezone || 'Asia/Kolkata'
    );

    if (!title || !String(title).trim()) {
      sendError(res, 'Alarm title is required', 400);
      return;
    }

    const cleanRepeat = Array.isArray(repeatDays)
      ? repeatDays.filter((d: any) => VALID_DAYS.includes(String(d)))
      : [];

    const cleanSound = VALID_SOUNDS.includes(sound) ? sound : 'morning_horizon';
    const cleanCustomSoundUri = sanitizeCustomSoundUri(customSoundUri);
    const cleanCustomSoundName = cleanCustomSoundUri ? sanitizeCustomSoundName(customSoundName) : '';
    const cleanVolume = typeof volume === 'number' && !Number.isNaN(volume) ? Math.max(0.1, Math.min(1, volume)) : 1.0;
    const cleanVibrate = vibrate !== false;

    const hasValidScheduledAt = Boolean(scheduledAt && !isNaN(new Date(scheduledAt).getTime()));
    let normalizedTime = time ? String(time).trim() : '';
    let normalizedDate = date ? String(date).trim() : '';

    if (!normalizedTime && hasValidScheduledAt) {
      const zonedParts = getZonedDateTimeParts(new Date(scheduledAt), cleanTimezone);
      normalizedTime = zonedParts.timeStr;
      if (!normalizedDate) {
        normalizedDate = zonedParts.dateStr;
      }
    }

    if (!normalizedTime || !/^\d{2}:\d{2}$/.test(normalizedTime)) {
      sendError(res, 'Valid time in HH:mm format or scheduledAt timestamp is required', 400);
      return;
    }

    let finalScheduledAt: Date;
    if (hasValidScheduledAt) {
      finalScheduledAt = new Date(scheduledAt);
      if (!normalizedDate) {
        normalizedDate = getZonedDateTimeParts(finalScheduledAt, cleanTimezone).dateStr;
      }
    } else {
      const computed = computeNextOccurrence(normalizedDate, normalizedTime, cleanRepeat, cleanTimezone);
      finalScheduledAt = computed.scheduledAt;
      if (!normalizedDate) {
        normalizedDate = computed.dateStr;
      }
    }

    const alarm = await Alarm.create({
      user: req.user!._id,
      title: String(title).trim().slice(0, 120),
      note: String(note || '').trim().slice(0, 300),
      date: normalizedDate,
      time: normalizedTime,
      timezone: cleanTimezone,
      scheduledAt: finalScheduledAt,
      repeatDays: cleanRepeat,
      isEnabled: Boolean(isEnabled),
      sound: cleanSound,
      customSoundUri: cleanCustomSoundUri,
      customSoundName: cleanCustomSoundName,
      volume: cleanVolume,
      vibrate: cleanVibrate,
    });

    sendSuccess(res, 'Alarm created successfully', { alarm }, 201);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create alarm', 500);
  }
};

// PUT /api/alarms/:id - Edit an existing alarm
export const updateAlarm = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const alarmId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(alarmId)) {
      sendError(res, 'Invalid alarm ID', 400);
      return;
    }

    const alarm = await Alarm.findOne({ _id: alarmId, user: req.user!._id });
    if (!alarm) {
      sendError(res, 'Alarm not found', 404);
      return;
    }

    const { title, note, date, time, timezone, scheduledAt, repeatDays, isEnabled, sound, customSoundUri, customSoundName, volume, vibrate } = req.body;

    if (title !== undefined) {
      if (!String(title).trim()) {
        sendError(res, 'Alarm title cannot be empty', 400);
        return;
      }
      alarm.title = String(title).trim().slice(0, 120);
    }
    if (note !== undefined) alarm.note = String(note || '').trim().slice(0, 300);
    if (date !== undefined) alarm.date = String(date || '').trim();
    if (time !== undefined) {
      if (!/^\d{2}:\d{2}$/.test(String(time).trim())) {
        sendError(res, 'Valid time in HH:mm format is required', 400);
        return;
      }
      alarm.time = String(time).trim();
    }
    if (repeatDays !== undefined && Array.isArray(repeatDays)) {
      alarm.repeatDays = repeatDays.filter((d: any) => VALID_DAYS.includes(String(d)));
    }
    if (sound !== undefined && VALID_SOUNDS.includes(sound)) {
      alarm.sound = sound;
    }
    if (customSoundUri !== undefined) {
      const cleanUri = sanitizeCustomSoundUri(customSoundUri);
      alarm.customSoundUri = cleanUri;
      alarm.customSoundName = cleanUri
        ? sanitizeCustomSoundName(customSoundName !== undefined ? customSoundName : alarm.customSoundName)
        : '';
    } else if (customSoundName !== undefined && alarm.customSoundUri) {
      alarm.customSoundName = sanitizeCustomSoundName(customSoundName);
    }
    if (typeof volume === 'number' && !Number.isNaN(volume)) {
      alarm.volume = Math.max(0.1, Math.min(1, volume));
    }
    if (typeof vibrate === 'boolean') {
      alarm.vibrate = vibrate;
    }
    if (typeof timezone === 'string' && timezone.trim().length > 0) {
      alarm.timezone = normalizeTimezone(timezone.trim());
    }
    if (typeof isEnabled === 'boolean') {
      alarm.isEnabled = isEnabled;
    }

    const activeTz = normalizeTimezone(alarm.timezone || (req.user as any)?.timezone || 'Asia/Kolkata');
    alarm.timezone = activeTz;

    if (scheduledAt && !isNaN(new Date(scheduledAt).getTime())) {
      alarm.scheduledAt = new Date(scheduledAt);
      if (time === undefined) {
        alarm.time = getZonedDateTimeParts(alarm.scheduledAt, activeTz).timeStr;
      }
      if (date === undefined) {
        alarm.date = getZonedDateTimeParts(alarm.scheduledAt, activeTz).dateStr;
      }
    } else if (date !== undefined || time !== undefined || repeatDays !== undefined || timezone !== undefined) {
      const computed = computeNextOccurrence(alarm.date, alarm.time, alarm.repeatDays, activeTz);
      alarm.scheduledAt = computed.scheduledAt;
      alarm.date = computed.dateStr;
    }

    await alarm.save();
    sendSuccess(res, 'Alarm updated successfully', { alarm });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update alarm', 500);
  }
};

// PATCH /api/alarms/:id/toggle - Enable or disable an alarm
export const toggleAlarm = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const alarmId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(alarmId)) {
      sendError(res, 'Invalid alarm ID', 400);
      return;
    }

    const alarm = await Alarm.findOne({ _id: alarmId, user: req.user!._id });
    if (!alarm) {
      sendError(res, 'Alarm not found', 404);
      return;
    }

    const nextEnabled =
      typeof req.body?.isEnabled === 'boolean' ? req.body.isEnabled : !alarm.isEnabled;
    alarm.isEnabled = nextEnabled;

    // If re-enabling a past alarm, optionally accept new scheduledAt or advance it in user's timezone
    const activeTz = normalizeTimezone(alarm.timezone || (req.user as any)?.timezone || 'Asia/Kolkata');
    if (nextEnabled && req.body?.scheduledAt && !isNaN(new Date(req.body.scheduledAt).getTime())) {
      alarm.scheduledAt = new Date(req.body.scheduledAt);
    } else if (nextEnabled && alarm.scheduledAt.getTime() < Date.now() && alarm.repeatDays.length > 0) {
      const computed = computeNextOccurrence('', alarm.time, alarm.repeatDays, activeTz);
      alarm.scheduledAt = computed.scheduledAt;
      alarm.date = computed.dateStr;
    }

    await alarm.save();
    sendSuccess(res, `Alarm ${alarm.isEnabled ? 'enabled' : 'disabled'}`, { alarm });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to toggle alarm', 500);
  }
};

// POST /api/alarms/:id/acknowledge - Mark triggered (and snooze or reschedule if recurring)
export const acknowledgeAlarm = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const alarmId = String(req.params.id);
    const { action = 'dismiss', snoozeMinutes = 5 } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(alarmId)) {
      sendError(res, 'Invalid alarm ID', 400);
      return;
    }

    const alarm = await Alarm.findOne({ _id: alarmId, user: req.user!._id });
    if (!alarm) {
      sendError(res, 'Alarm not found', 404);
      return;
    }

    alarm.lastTriggeredAt = new Date();

    const activeTz = normalizeTimezone(alarm.timezone || (req.user as any)?.timezone || 'Asia/Kolkata');
    if (action === 'snooze') {
      const mins = Math.min(60, Math.max(1, Number(snoozeMinutes) || 5));
      alarm.scheduledAt = new Date(Date.now() + mins * 60 * 1000);
      alarm.isEnabled = true;
    } else if (alarm.repeatDays && alarm.repeatDays.length > 0) {
      const computed = computeNextOccurrence('', alarm.time, alarm.repeatDays, activeTz);
      alarm.scheduledAt = computed.scheduledAt;
      alarm.date = computed.dateStr;
      alarm.isEnabled = true;
    } else {
      alarm.isEnabled = false;
    }

    await alarm.save();

    // Record acknowledged alarm history (skipPush so dismissing/snoozing never fires a duplicate push)
    const minuteBucket = Math.floor(Date.now() / 60000);
    await dispatchNotification({
      userId: req.user!._id,
      title: `Alarm: ${alarm.title}`,
      message: alarm.note || `Scheduled alarm for ${alarm.time} acknowledged.`,
      type: 'alarm',
      url: '/habits?panel=alarms',
      metadata: { alarmId: alarm._id.toString(), action },
      dedupeKey: `alarm-${alarm._id}-${minuteBucket}`,
      dedupeWindowMs: 60000,
      skipPush: true,
    });

    sendSuccess(res, action === 'snooze' ? 'Alarm snoozed' : 'Alarm dismissed', { alarm });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to acknowledge alarm', 500);
  }
};

// DELETE /api/alarms/:id - Delete an alarm
export const deleteAlarm = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const alarmId = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(alarmId)) {
      sendError(res, 'Invalid alarm ID', 400);
      return;
    }

    const deleted = await Alarm.findOneAndDelete({ _id: alarmId, user: req.user!._id });
    if (!deleted) {
      sendError(res, 'Alarm not found', 404);
      return;
    }

    sendSuccess(res, 'Alarm deleted successfully', { alarmId });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to delete alarm', 500);
  }
};
