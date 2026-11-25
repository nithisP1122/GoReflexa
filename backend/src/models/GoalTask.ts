import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ITaskResource {
  title: string;
  url: string;
  type?: string; // 'article' | 'video' | 'documentation' | 'book' | 'exercise'
}

export interface IGoalTask extends Document {
  goal: mongoose.Types.ObjectId;
  roadmap: mongoose.Types.ObjectId;
  milestone: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  title: string;
  description: string;
  estimatedMinutes: number;
  priority: 'high' | 'medium' | 'low';
  scheduledDate: Date;
  deadline: Date;
  status: 'pending' | 'completed' | 'skipped' | 'postponed';
  completedAt?: Date;
  skippedReason?: string;
  postponedTo?: Date;
  notes?: string;
  resources: ITaskResource[];
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const TaskResourceSchema = new Schema<ITaskResource>(
  {
    title: { type: String, required: true },
    url: { type: String, required: true },
    type: { type: String, default: 'link' },
  },
  { _id: false }
);

const GoalTaskSchema = new Schema<IGoalTask>(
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
    milestone: {
      type: Schema.Types.ObjectId,
      ref: 'GoalMilestone',
      required: true,
      index: true,
    },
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
      maxlength: 250,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    estimatedMinutes: {
      type: Number,
      default: 45,
      min: 5,
    },
    priority: {
      type: String,
      enum: ['high', 'medium', 'low'],
      default: 'medium',
      index: true,
    },
    scheduledDate: {
      type: Date,
      required: true,
      index: true,
    },
    deadline: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'completed', 'skipped', 'postponed'],
      default: 'pending',
      index: true,
    },
    completedAt: {
      type: Date,
    },
    skippedReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    postponedTo: {
      type: Date,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    resources: [TaskResourceSchema],
    order: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

GoalTaskSchema.index({ user: 1, scheduledDate: 1, status: 1 });
GoalTaskSchema.index({ goal: 1, scheduledDate: 1 });

export const GoalTask: Model<IGoalTask> =
  mongoose.models.GoalTask || mongoose.model<IGoalTask>('GoalTask', GoalTaskSchema);

export default GoalTask;
