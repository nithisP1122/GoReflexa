import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IAdminInvitation extends Document {
  codeHash: string;
  codePrefix: string;
  invitedEmail: string;
  role: 'admin';
  status: 'pending' | 'used' | 'expired' | 'revoked';
  expiresAt: Date;
  createdBy?: mongoose.Types.ObjectId;
  createdByName?: string;
  createdByEmail?: string;
  usedAt?: Date;
  usedBy?: mongoose.Types.ObjectId;
  usedByEmail?: string;
  revokedAt?: Date;
  revokedBy?: mongoose.Types.ObjectId;
  revokedByEmail?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AdminInvitationSchema = new Schema<IAdminInvitation>(
  {
    codeHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    codePrefix: {
      type: String,
      required: true,
    },
    invitedEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['admin'],
      default: 'admin',
    },
    status: {
      type: String,
      enum: ['pending', 'used', 'expired', 'revoked'],
      default: 'pending',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdByName: {
      type: String,
      default: 'System Super-Admin',
    },
    createdByEmail: {
      type: String,
      default: 'admin@goreflexa.com',
    },
    usedAt: {
      type: Date,
      default: null,
    },
    usedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    usedByEmail: {
      type: String,
      default: null,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    revokedByEmail: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const AdminInvitation: Model<IAdminInvitation> =
  mongoose.models.AdminInvitation ||
  mongoose.model<IAdminInvitation>('AdminInvitation', AdminInvitationSchema);
