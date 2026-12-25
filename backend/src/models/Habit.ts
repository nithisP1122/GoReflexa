import mongoose, { Document, Schema, Model } from 'mongoose';

export type FrequencyType = 'daily' | 'weekly' | 'monthly' | 'one_day';
export type HabitLifecycleStatus = 'active' | 'completed' | 'expired';

export interface IHabitSchedule {
  frequency: FrequencyType;
  daysOfWeek: string[]; // e.g. ['Monday', 'Wednesday', 'Friday']
  monthlyDates: number[]; // e.g. [1, 15, 28]
  startTime: string; // HH:mm format
  endTime: string;   // HH:mm format
  startDate: Date;
  endDate?: Date | null;
  scheduledDate?: string | null; // YYYY-MM-DD in user timezone (used by one_day habits)
}

export interface IHabit extends Document {
  user: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  category: string;
  schedule: IHabitSchedule;
  lifecycleStatus: HabitLifecycleStatus;
  expiredAt?: Date | null;
  completedAt?: Date | null;
  currentStreak: number;
  longestStreak: number;
  totalCompletions: number;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const HabitScheduleSchema = new Schema<IHabitSchedule>(
  {
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'one_day'],
      required: true,
      default: 'daily',
    },
    daysOfWeek: {
      type: [String],
      default: [],
    },
    monthlyDates: {
      type: [Number],
      default: [],
    },
    startTime: {
      type: String,
      default: '08:00',
    },
    endTime: {
      type: String,
      default: '09:00',
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
      default: null,
    },
    scheduledDate: {
      type: String,
      default: null,
    },
  },
  { _id: false }
);

const HabitSchema = new Schema<IHabit>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Please provide habit name'],
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    category: {
      type: String,
      required: [true, 'Please select a habit category'],
      trim: true,
      default: 'General',
    },
    schedule: {
      type: HabitScheduleSchema,
      required: true,
    },
    lifecycleStatus: {
      type: String,
      enum: ['active', 'completed', 'expired'],
      default: 'active',
      index: true,
    },
    expiredAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    currentStreak: {
      type: Number,
      default: 0,
    },
    longestStreak: {
      type: Number,
      default: 0,
    },
    totalCompletions: {
      type: Number,
      default: 0,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

HabitSchema.index({ user: 1, isArchived: 1, createdAt: -1 });
HabitSchema.index({ user: 1, isArchived: 1, lifecycleStatus: 1, createdAt: -1 });

export const Habit: Model<IHabit> = mongoose.models.Habit || mongoose.model<IHabit>('Habit', HabitSchema);
