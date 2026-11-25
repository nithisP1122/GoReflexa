import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IContentReport extends Document {
  reporter: mongoose.Types.ObjectId;
  targetType: 'post' | 'story' | 'comment' | 'community' | 'user';
  targetId: mongoose.Types.ObjectId;
  reason: string;
  description: string;
  status: 'pending' | 'resolved' | 'dismissed';
  resolvedBy?: mongoose.Types.ObjectId | null;
  resolutionNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ContentReportSchema = new Schema<IContentReport>(
  {
    reporter: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    targetType: {
      type: String,
      enum: ['post', 'story', 'comment', 'community', 'user'],
      required: true,
      index: true,
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['pending', 'resolved', 'dismissed'],
      default: 'pending',
      index: true,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolutionNotes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

ContentReportSchema.index({ status: 1, createdAt: -1 });

export const ContentReport: Model<IContentReport> =
  mongoose.models.ContentReport || mongoose.model<IContentReport>('ContentReport', ContentReportSchema);
