import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IAlarm extends Document {
  user: mongoose.Types.ObjectId;
  title: string;
  note?: string;
  date?: string; // YYYY-MM-DD for one-time or start date
  time: string; // HH:mm (24-hour)
  timezone?: string; // IANA timezone e.g. 'Asia/Kolkata', 'America/Los_Angeles'
  scheduledAt: Date;
  repeatDays: string[]; // e.g. ['Mon', 'Tue', ...] or empty for one-time
  isEnabled: boolean;
  sound: 'chime' | 'bell' | 'pulse' | 'gentle' | 'classic';
  lastTriggeredAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const AlarmSchema = new Schema<IAlarm>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Alarm title is required'],
      trim: true,
      maxlength: 120,
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    date: {
      type: String,
      default: '',
      trim: true,
    },
    time: {
      type: String,
      required: [true, 'Alarm time is required'],
      trim: true,
    },
    timezone: {
      type: String,
      default: 'Asia/Kolkata',
      trim: true,
    },
    scheduledAt: {
      type: Date,
      required: true,
      index: true,
    },
    repeatDays: {
      type: [String],
      default: [],
    },
    isEnabled: {
      type: Boolean,
      default: true,
      index: true,
    },
    sound: {
      type: String,
      enum: ['chime', 'bell', 'pulse', 'gentle', 'classic'],
      default: 'chime',
    },
    lastTriggeredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

AlarmSchema.index({ user: 1, scheduledAt: 1 });
AlarmSchema.index({ isEnabled: 1, scheduledAt: 1 });

export const Alarm: Model<IAlarm> =
  mongoose.models.Alarm || mongoose.model<IAlarm>('Alarm', AlarmSchema);
