import api from './api';
import { HabitSchedule } from '../types';

export const habitService = {
  createHabit: async (data: {
    name: string;
    description?: string;
    category: string;
    schedule: HabitSchedule;
  }) => {
    const res = await api.post('/habits', data);
    return res.data;
  },

  getMyHabits: async (params?: { category?: string; search?: string; status?: string }) => {
    const res = await api.get('/habits', { params });
    return res.data;
  },

  getHabitById: async (id: string) => {
    const res = await api.get(`/habits/${id}`);
    return res.data;
  },

  updateHabit: async (id: string, data: any) => {
    const res = await api.put(`/habits/${id}`, data);
    return res.data;
  },

  deleteHabit: async (id: string) => {
    const res = await api.delete(`/habits/${id}`);
    return res.data;
  },

  getCalendarData: async (year?: number, month?: number) => {
    const res = await api.get('/habits/calendar', { params: { year, month } });
    return res.data;
  },

  submitProof: async (formData: FormData) => {
    const res = await api.post('/proofs', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },

  getMyProofs: async () => {
    const res = await api.get('/proofs/my-proofs');
    return res.data;
  },
};
