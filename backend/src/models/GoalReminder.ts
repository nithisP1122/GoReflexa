import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IGoalReminder extends Document {
  user: mongoose.Types.ObjectId;
  goal: mongoose.Types.ObjectId;
  task?: mongoose.Types.ObjectId;
  milestone?: mongoose.Types.ObjectId;
  type: 'daily_task' | 'milestone' | 'deadline';
  reminderTime: Date;
  title: string;
  message: string;
  isSent: boolean;
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const GoalReminderSchema = new Schema<IGoalReminder>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    goal: {
      type: Schema.Types.ObjectId,
      ref: 'Goal',
      required: true,
      index: true,
    },
    task: {
      type: Schema.Types.ObjectId,
      ref: 'GoalTask',
      index: true,
    },
    milestone: {
      type: Schema.Types.ObjectId,
      ref: 'GoalMilestone',
      index: true,
    },
    type: {
      type: String,
      enum: ['daily_task', 'milestone', 'deadline'],
      required: true,
      index: true,
    },
    reminderTime: {
      type: Date,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    isSent: {
      type: Boolean,
      default: false,
      index: true,
    },
    sentAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

GoalReminderSchema.index({ user: 1, reminderTime: 1, isSent: 1 });

export const GoalReminder: Model<IGoalReminder> =
  mongoose.models.GoalReminder ||
  mongoose.model<IGoalReminder>('GoalReminder', GoalReminderSchema);

export default GoalReminder;
