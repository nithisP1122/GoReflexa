import mongoose, { Document, Schema, Model } from 'mongoose';

export type ActivityCategory =
  | 'habit'
  | 'streak'
  | 'honor_score'
  | 'social'
  | 'account'
  | 'platform';

export interface IActivityLog extends Document {
  user: mongoose.Types.ObjectId;
  category: ActivityCategory;
  actionType: string;
  title: string;
  description: string;
  badgeText?: string;
  url?: string;
  dedupeKey?: string;
  localDate?: string;
  metadata?: Record<string, any>;
  occurredAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ActivityLogSchema = new Schema<IActivityLog>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ['habit', 'streak', 'honor_score', 'social', 'account', 'platform'],
      required: true,
      index: true,
    },
    actionType: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    badgeText: {
      type: String,
      trim: true,
      default: '',
    },
    url: {
      type: String,
      trim: true,
      default: '',
    },
    dedupeKey: {
      type: String,
      trim: true,
    },
    localDate: {
      type: String,
      trim: true,
      default: '',
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    occurredAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

ActivityLogSchema.index({ user: 1, occurredAt: -1 });
ActivityLogSchema.index({ user: 1, category: 1, occurredAt: -1 });
ActivityLogSchema.index(
  { user: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
);

export const ActivityLog: Model<IActivityLog> =
  mongoose.models.ActivityLog || mongoose.model<IActivityLog>('ActivityLog', ActivityLogSchema);
