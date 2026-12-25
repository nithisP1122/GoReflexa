import mongoose, { Document, Schema, Model } from 'mongoose';

export type ContactQueryStatus = 'new' | 'in_progress' | 'resolved';

export interface IContactQuery extends Document {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  status: ContactQueryStatus;
  adminNotes: string;
  source: string;
  ipAddressHash?: string;
  notificationSent: boolean;
  notificationSentAt?: Date | null;
  notificationProvider?: 'resend' | 'smtp' | null;
  notificationMessageId?: string | null;
  lastUpdatedBy?: mongoose.Types.ObjectId | null;
  lastUpdatedByName?: string;
  repliedAt?: Date | null;
  lastReplySubject?: string | null;
  lastReplyMessage?: string | null;
  lastRepliedByName?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ContactQuerySchema = new Schema<IContactQuery>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 200,
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    status: {
      type: String,
      enum: ['new', 'in_progress', 'resolved'],
      default: 'new',
      index: true,
    },
    adminNotes: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    source: {
      type: String,
      trim: true,
      default: 'Website Contact Form',
    },
    ipAddressHash: {
      type: String,
      default: '',
      select: false,
    },
    notificationSent: {
      type: Boolean,
      default: false,
    },
    notificationSentAt: {
      type: Date,
      default: null,
    },
    notificationProvider: {
      type: String,
      enum: ['resend', 'smtp', null],
      default: null,
    },
    notificationMessageId: {
      type: String,
      default: null,
    },
    lastUpdatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastUpdatedByName: {
      type: String,
      default: '',
    },
    repliedAt: {
      type: Date,
      default: null,
    },
    lastReplySubject: {
      type: String,
      default: null,
    },
    lastReplyMessage: {
      type: String,
      default: null,
    },
    lastRepliedByName: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ContactQuerySchema.index({ status: 1, createdAt: -1 });
ContactQuerySchema.index({ createdAt: -1 });

export const ContactQuery: Model<IContactQuery> =
  mongoose.models.ContactQuery ||
  mongoose.model<IContactQuery>('ContactQuery', ContactQuerySchema);
