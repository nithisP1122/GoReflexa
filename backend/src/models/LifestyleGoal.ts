import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IGoalHistoryItem {
  date: string; // YYYY-MM-DD
  value: number;
  completed: boolean;
}

export interface ILifestyleGoal extends Document {
  user: mongoose.Types.ObjectId;
  title: string;
  category: 'fitness' | 'water' | 'workout' | 'nutrition' | 'mindfulness' | 'custom';
  targetValue: number;
  currentValue: number;
  unit: string; // e.g. 'steps', 'glasses', 'mins', 'km', 'cal'
  frequency: 'daily' | 'weekly';
  history: IGoalHistoryItem[];
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const GoalHistoryItemSchema = new Schema<IGoalHistoryItem>(
  {
    date: { type: String, required: true },
    value: { type: Number, default: 0 },
    completed: { type: Boolean, default: false },
  },
  { _id: false }
);

const LifestyleGoalSchema = new Schema<ILifestyleGoal>(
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
      maxlength: 100,
    },
    category: {
      type: String,
      enum: ['fitness', 'water', 'workout', 'nutrition', 'mindfulness', 'custom'],
      default: 'fitness',
    },
    targetValue: {
      type: Number,
      required: true,
      min: 1,
    },
    currentValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    unit: {
      type: String,
      required: true,
      trim: true,
      default: 'units',
    },
    frequency: {
      type: String,
      enum: ['daily', 'weekly'],
      default: 'daily',
    },
    history: {
      type: [GoalHistoryItemSchema],
      default: [],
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

LifestyleGoalSchema.index({ user: 1, isArchived: 1 });

export const LifestyleGoal: Model<ILifestyleGoal> =
  mongoose.models.LifestyleGoal || mongoose.model<ILifestyleGoal>('LifestyleGoal', LifestyleGoalSchema);
