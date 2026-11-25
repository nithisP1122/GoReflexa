import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IGoalRoadmap extends Document {
  goal: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  version: number;
  summary: string;
  overallDuration: string;
  expectedCompletionDate: Date;
  dailyCommitmentMinutes: number;
  milestonesCount: number;
  tasksCount: number;
  status: 'active' | 'superseded' | 'archived';
  rawDraft?: any;
  createdAt: Date;
  updatedAt: Date;
}

const GoalRoadmapSchema = new Schema<IGoalRoadmap>(
  {
    goal: {
      type: Schema.Types.ObjectId,
      ref: 'Goal',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    summary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 3000,
    },
    overallDuration: {
      type: String,
      default: '',
      trim: true,
    },
    expectedCompletionDate: {
      type: Date,
      required: true,
    },
    dailyCommitmentMinutes: {
      type: Number,
      default: 60,
    },
    milestonesCount: {
      type: Number,
      default: 0,
    },
    tasksCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['active', 'superseded', 'archived'],
      default: 'active',
      index: true,
    },
    rawDraft: {
      type: Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

GoalRoadmapSchema.index({ goal: 1, version: -1 });

export const GoalRoadmap: Model<IGoalRoadmap> =
  mongoose.models.GoalRoadmap ||
  mongoose.model<IGoalRoadmap>('GoalRoadmap', GoalRoadmapSchema);

export default GoalRoadmap;
