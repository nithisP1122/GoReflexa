import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IAdminAction extends Document {
  admin: mongoose.Types.ObjectId;
  adminName: string;
  adminEmail: string;
  adminAvatar?: string;
  actionType: string; // e.g. 'Reviewed Habit Submission'
  actionDate: Date;
  relatedUser?: mongoose.Types.ObjectId;
  relatedUserName?: string;
  relatedHabit?: mongoose.Types.ObjectId;
  relatedHabitName?: string;
  reviewStatus: 'Approved' | 'Rejected' | 'Pending';
  rejectionReason?: string;
  submissionId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AdminActionSchema = new Schema<IAdminAction>(
  {
    admin: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    adminName: {
      type: String,
      required: true,
    },
    adminEmail: {
      type: String,
      required: true,
    },
    adminAvatar: {
      type: String,
      default: '',
    },
    actionType: {
      type: String,
      required: true,
      default: 'Reviewed Habit Submission',
    },
    actionDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    relatedUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    relatedUserName: {
      type: String,
      default: '',
    },
    relatedHabit: {
      type: Schema.Types.ObjectId,
      ref: 'Habit',
      default: null,
    },
    relatedHabitName: {
      type: String,
      default: '',
    },
    reviewStatus: {
      type: String,
      enum: ['Approved', 'Rejected', 'Pending'],
      required: true,
      default: 'Approved',
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    submissionId: {
      type: Schema.Types.ObjectId,
      ref: 'ProofSubmission',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

AdminActionSchema.index({ actionDate: -1 });

export const AdminAction: Model<IAdminAction> =
  mongoose.models.AdminAction || mongoose.model<IAdminAction>('AdminAction', AdminActionSchema);
