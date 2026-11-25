import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IMoodLog extends Document {
  user: mongoose.Types.ObjectId;
  date: string; // YYYY-MM-DD
  mood: number; // 1: Terrible, 2: Bad, 3: Okay, 4: Good, 5: Awesome
  energy: number; // 1 to 5
  sleepHours: number;
  waterGlasses: number;
  tags: string[]; // e.g. 'Calm', 'Productive', 'Stressed', 'Happy'
  note: string; // Reflection note
  createdAt: Date;
  updatedAt: Date;
}

const MoodLogSchema = new Schema<IMoodLog>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    date: {
      type: String,
      required: true,
      index: true,
    },
    mood: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    energy: {
      type: Number,
      default: 3,
      min: 1,
      max: 5,
    },
    sleepHours: {
      type: Number,
      default: 7,
      min: 0,
      max: 24,
    },
    waterGlasses: {
      type: Number,
      default: 8,
      min: 0,
    },
    tags: {
      type: [String],
      default: [],
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
  },
  {
    timestamps: true,
  }
);

// One mood log per user per day
MoodLogSchema.index({ user: 1, date: 1 }, { unique: true });

export const MoodLog: Model<IMoodLog> =
  mongoose.models.MoodLog || mongoose.model<IMoodLog>('MoodLog', MoodLogSchema);
