import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICalendarEvent extends Document {
  user: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: 'event' | 'habit' | 'goal' | 'reminder' | 'personal';
  startDate: Date;
  endDate: Date;
  isAllDay: boolean;
  color: string;
  createdAt: Date;
  updatedAt: Date;
}

const CalendarEventSchema = new Schema<ICalendarEvent>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    category: {
      type: String,
      enum: ['event', 'habit', 'goal', 'reminder', 'personal'],
      default: 'event',
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    isAllDay: {
      type: Boolean,
      default: false,
    },
    color: {
      type: String,
      default: '#203D30',
    },
  },
  {
    timestamps: true,
  }
);

CalendarEventSchema.index({ user: 1, startDate: 1 });

export const CalendarEvent: Model<ICalendarEvent> =
  mongoose.models.CalendarEvent || mongoose.model<ICalendarEvent>('CalendarEvent', CalendarEventSchema);
