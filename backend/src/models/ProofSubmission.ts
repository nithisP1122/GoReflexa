import mongoose, { Document, Schema, Model } from 'mongoose';

export type ProofType = 'photo' | 'note' | 'video';
export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface IProofSubmission extends Document {
  user: mongoose.Types.ObjectId;
  habit: mongoose.Types.ObjectId;
  completion?: mongoose.Types.ObjectId;
  occurrenceDate: string; // YYYY-MM-DD
  proofType: ProofType;
  mediaUrl?: string;
  note?: string;
  fileSize?: number;
  mimeType?: string;
  status: ReviewStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ProofSubmissionSchema = new Schema<IProofSubmission>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    habit: {
      type: Schema.Types.ObjectId,
      ref: 'Habit',
      required: true,
      index: true,
    },
    completion: {
      type: Schema.Types.ObjectId,
      ref: 'HabitCompletion',
      default: null,
    },
    occurrenceDate: {
      type: String,
      required: true,
      index: true,
      default: () => new Date().toISOString().split('T')[0],
    },
    proofType: {
      type: String,
      enum: ['photo', 'note', 'video'],
      required: [true, 'Proof type is required (photo, note, or video)'],
    },
    mediaUrl: {
      type: String,
      default: '',
    },
    note: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    mimeType: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

ProofSubmissionSchema.index({ user: 1, createdAt: -1 });
ProofSubmissionSchema.index({ status: 1, createdAt: -1 });
ProofSubmissionSchema.index({ user: 1, occurrenceDate: 1, createdAt: -1 });
ProofSubmissionSchema.index({ habit: 1, occurrenceDate: 1, status: 1 });

export const ProofSubmission: Model<IProofSubmission> =
  mongoose.models.ProofSubmission || mongoose.model<IProofSubmission>('ProofSubmission', ProofSubmissionSchema);
