import mongoose, { Document, Schema, Model } from 'mongoose';

export type ReminderType = '1_hour' | '10_mins' | '30_mins';
export type ActiveReminderType = '1_hour' | '10_mins';
export type ReminderStatus = 'pending' | 'sent' | 'cancelled' | 'skipped';

export interface IHabitReminder extends Document {
  habit: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  occurrenceDate: string; // YYYY-MM-DD in user's timezone
  reminderType: ReminderType; // '1_hour' (60m before) or '10_mins' (10m before)
  scheduledTime: Date; // UTC timestamp when reminder should fire
  habitStartTime: string; // HH:mm format (local time)
  status: ReminderStatus;
  sentAt?: Date;
  dedupKey: string; // ${habitId}_${occurrenceDate}_${reminderType}
  createdAt: Date;
  updatedAt: Date;
}

const HabitReminderSchema = new Schema<IHabitReminder>(
  {
    habit: {
      type: Schema.Types.ObjectId,
      ref: 'Habit',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    occurrenceDate: {
      type: String,
      required: true,
      index: true,
    },
    reminderType: {
      type: String,
      enum: ['1_hour', '10_mins', '30_mins'],
      required: true,
    },
    scheduledTime: {
      type: Date,
      required: true,
      index: true,
    },
    habitStartTime: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'sent', 'cancelled', 'skipped'],
      default: 'pending',
      index: true,
    },
    sentAt: {
      type: Date,
    },
    dedupKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound indexes for fast query lookups
HabitReminderSchema.index({ status: 1, scheduledTime: 1 });
HabitReminderSchema.index({ habit: 1, occurrenceDate: 1 });
HabitReminderSchema.index({ user: 1, occurrenceDate: 1 });

export const HabitReminder: Model<IHabitReminder> =
  mongoose.models.HabitReminder || mongoose.model<IHabitReminder>('HabitReminder', HabitReminderSchema);
