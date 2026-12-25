import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IHabitCompletion extends Document {
  habit: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  date: string; // Format: YYYY-MM-DD
  completedAt: Date;
  xpAwarded: number;
  proof?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const HabitCompletionSchema = new Schema<IHabitCompletion>(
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
    date: {
      type: String,
      required: true,
      index: true,
    },
    completedAt: {
      type: Date,
      default: Date.now,
    },
    xpAwarded: {
      type: Number,
      default: 50,
    },
    proof: {
      type: Schema.Types.ObjectId,
      ref: 'ProofSubmission',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate completion on the exact same date for the habit
HabitCompletionSchema.index({ habit: 1, date: 1 }, { unique: true });
HabitCompletionSchema.index({ user: 1, date: 1 });
HabitCompletionSchema.index({ user: 1, completedAt: -1 });

export const HabitCompletion: Model<IHabitCompletion> =
  mongoose.models.HabitCompletion || mongoose.model<IHabitCompletion>('HabitCompletion', HabitCompletionSchema);
