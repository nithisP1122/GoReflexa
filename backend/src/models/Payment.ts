import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPayment extends Document {
  user: mongoose.Types.ObjectId;
  userName: string;
  userEmail: string;
  orderId: string;
  paymentId?: string;
  signature?: string;
  amount: number;
  currency: string;
  plan: string;
  status: 'created' | 'paid' | 'failed' | 'pending';
  subscriptionStartDate?: Date;
  subscriptionEndDate?: Date;
  isIntroductory: boolean;
  isRenewal: boolean;
  billingPeriod: string;
  billingRuleNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<IPayment>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    userName: {
      type: String,
      required: true,
    },
    userEmail: {
      type: String,
      required: true,
      index: true,
    },
    orderId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    paymentId: {
      type: String,
      default: null,
      index: true,
    },
    signature: {
      type: String,
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      default: 99,
    },
    currency: {
      type: String,
      required: true,
      default: 'INR',
    },
    plan: {
      type: String,
      required: true,
      default: 'GoReflexa Pro Membership',
    },
    status: {
      type: String,
      enum: ['created', 'paid', 'failed', 'pending'],
      default: 'created',
      index: true,
    },
    subscriptionStartDate: {
      type: Date,
      default: null,
    },
    subscriptionEndDate: {
      type: Date,
      default: null,
    },
    isIntroductory: {
      type: Boolean,
      default: false,
    },
    isRenewal: {
      type: Boolean,
      default: false,
    },
    billingPeriod: {
      type: String,
      default: '2 Months (Introductory Offer)',
    },
    billingRuleNote: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>('Payment', PaymentSchema);
