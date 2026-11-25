import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IGoalMilestone extends Document {
  goal: mongoose.Types.ObjectId;
  roadmap: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  order: number;
  monthNumber: number;
  title: string;
  description: string;
  targetDate: Date;
  completionCriteria: string;
  status: 'pending' | 'in_progress' | 'completed';
  progressPercentage: number;
  totalTasks: number;
  completedTasks: number;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const GoalMilestoneSchema = new Schema<IGoalMilestone>(
  {
    goal: {
      type: Schema.Types.ObjectId,
      ref: 'Goal',
      required: true,
      index: true,
    },
    roadmap: {
      type: Schema.Types.ObjectId,
      ref: 'GoalRoadmap',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    order: {
      type: Number,
      required: true,
      default: 1,
    },
    monthNumber: {
      type: Number,
      required: true,
      default: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    targetDate: {
      type: Date,
      required: true,
    },
    completionCriteria: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed'],
      default: 'pending',
      index: true,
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
    },
    completedTasks: {
      type: Number,
      default: 0,
    },
    completedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

GoalMilestoneSchema.index({ goal: 1, order: 1 });

export const GoalMilestone: Model<IGoalMilestone> =
  mongoose.models.GoalMilestone ||
  mongoose.model<IGoalMilestone>('GoalMilestone', GoalMilestoneSchema);

export default GoalMilestone;
