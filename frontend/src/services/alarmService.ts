import api from './api';

export interface AlarmItem {
  _id: string;
  userId: string;
  title: string;
  note?: string;
  date?: string;
  time?: string;
  scheduledAt: string; // ISO date string
  timezone?: string;
  repeatDays: string[];
  isEnabled: boolean;
  sound: string;
  customSoundUri?: string;
  customSoundName?: string;
  volume?: number;
  vibrate?: boolean;
  lastTriggeredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAlarmPayload {
  title: string;
  note?: string;
  date?: string;
  time?: string;
  scheduledAt: string;
  timezone?: string;
  repeatDays?: string[];
  isEnabled?: boolean;
  sound?: string;
  customSoundUri?: string;
  customSoundName?: string;
  volume?: number;
  vibrate?: boolean;
}

const getBrowserTimezone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
  } catch {
    return 'Asia/Kolkata';
  }
};

export const alarmService = {
  getAlarms: async (): Promise<AlarmItem[]> => {
    const res = await api.get('/alarms');
    return res.data?.data?.alarms || [];
  },

  createAlarm: async (payload: CreateAlarmPayload): Promise<AlarmItem> => {
    const res = await api.post('/alarms', {
      ...payload,
      timezone: payload.timezone || getBrowserTimezone(),
    });
    return res.data?.data?.alarm;
  },

  updateAlarm: async (id: string, payload: Partial<CreateAlarmPayload>): Promise<AlarmItem> => {
    const res = await api.patch(`/alarms/${id}`, {
      ...payload,
      timezone: payload.timezone || getBrowserTimezone(),
    });
    return res.data?.data?.alarm;
  },

  toggleAlarm: async (id: string, isEnabled?: boolean): Promise<AlarmItem> => {
    const res = await api.patch(`/alarms/${id}/toggle`, isEnabled === undefined ? {} : { isEnabled });
    return res.data?.data?.alarm;
  },

  deleteAlarm: async (id: string): Promise<void> => {
    await api.delete(`/alarms/${id}`);
  },

  acknowledgeAlarm: async (id: string, action: 'dismiss' | 'snooze', snoozeMinutes = 5): Promise<AlarmItem> => {
    const res = await api.post(`/alarms/${id}/acknowledge`, { action, snoozeMinutes });
    return res.data?.data?.alarm;
  },
};
