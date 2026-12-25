import { z } from 'zod';

export const createHabitSchema = z.object({
  // Step 1: Basic Details
  name: z.string().min(2, 'Habit name must be at least 2 characters').max(120, 'Name cannot exceed 120 characters'),
  description: z.string().max(500, 'Description cannot exceed 500 characters').optional().default(''),
  category: z.string().min(1, 'Category is required'),

  // Step 2: Schedule
  schedule: z.object({
    frequency: z.enum(['daily', 'weekly', 'monthly', 'one_day']),
    daysOfWeek: z.array(z.string()).default([]),
    monthlyDates: z.array(z.coerce.number().min(1).max(31)).default([]),
    startTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid start time (HH:mm)'),
    endTime: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Invalid end time (HH:mm)'),
    startDate: z.any().optional(),
    endDate: z.any().nullable().optional(),
    scheduledDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid scheduled date (YYYY-MM-DD)')
      .nullable()
      .optional(),
  }),
});

export const updateHabitSchema = createHabitSchema.partial();
