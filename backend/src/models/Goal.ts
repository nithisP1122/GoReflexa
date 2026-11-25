import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IGoal extends Document {
  user: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: string;
  targetDate: Date;
  startDate: Date;
  durationMonths: number;
  dailyTimeMinutes: number;
  status: 'active' | 'completed' | 'paused' | 'archived';
  activeRoadmap?: mongoose.Types.ObjectId;
  currentMilestone?: mongoose.Types.ObjectId;
  progressPercentage: number;
  totalTasks: number;
  completedTasks: number;
  pendingTasks: number;
  missedTasks: number;
  conversationId?: mongoose.Types.ObjectId;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const GoalSchema = new Schema<IGoal>(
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
      maxlength: 2000,
    },
    category: {
      type: String,
      default: 'career',
      trim: true,
      index: true,
    },
    targetDate: {
      type: Date,
      required: true,
      index: true,
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    durationMonths: {
      type: Number,
      default: 1,
      min: 0.1,
    },
    dailyTimeMinutes: {
      type: Number,
      default: 60,
      min: 5,
      max: 1440,
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'paused', 'archived'],
      default: 'active',
      index: true,
    },
    activeRoadmap: {
      type: Schema.Types.ObjectId,
      ref: 'GoalRoadmap',
    },
    currentMilestone: {
      type: Schema.Types.ObjectId,
      ref: 'GoalMilestone',
    },
    progressPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    totalTasks: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedTasks: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingTasks: {
      type: Number,
      default: 0,
      min: 0,
    },
    missedTasks: {
      type: Number,
      default: 0,
      min: 0,
    },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'AIConversation',
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

GoalSchema.index({ user: 1, status: 1 });
GoalSchema.index({ user: 1, targetDate: 1 });

export const Goal: Model<IGoal> =
  mongoose.models.Goal || mongoose.model<IGoal>('Goal', GoalSchema);

export default Goal;
