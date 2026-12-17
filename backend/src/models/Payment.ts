import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPayment extends Document {
  user: mongoose.Types.ObjectId;
  userName: string;
  userEmail: string;
  orderId: string;
  paymentId?: string;
  signature?: string;
  provider: 'razorpay' | 'google_play';
  platform: 'web' | 'android';
  environment: 'sandbox' | 'live';
  purchaseToken?: string | null;
  googlePlayProductId?: string | null;
  googlePlayOrderId?: string | null;
  amount: number;
  currency: string;
  plan: string;
  status: 'created' | 'paid' | 'failed' | 'pending' | 'cancelled' | 'expired';
  subscriptionStartDate?: Date;
  subscriptionEndDate?: Date;
  isIntroductory: boolean;
  isRenewal: boolean;
  billingPeriod: string;
  billingRuleNote?: string;
  failureReason?: string;
  cancelledAt?: Date | null;
  webhookEventId?: string | null;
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
    provider: {
      type: String,
      enum: ['razorpay', 'google_play'],
      default: 'razorpay',
      index: true,
    },
    platform: {
      type: String,
      enum: ['web', 'android'],
      default: 'web',
    },
    environment: {
      type: String,
      enum: ['sandbox', 'live'],
      default: 'sandbox',
    },
    purchaseToken: {
      type: String,
      default: null,
      index: true,
    },
    googlePlayProductId: {
      type: String,
      default: null,
    },
    googlePlayOrderId: {
      type: String,
      default: null,
      index: true,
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
      enum: ['created', 'paid', 'failed', 'pending', 'cancelled', 'expired'],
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
    failureReason: {
      type: String,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    webhookEventId: {
      type: String,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

PaymentSchema.index({ status: 1, createdAt: -1 });
PaymentSchema.index({ user: 1, createdAt: -1 });

export const Payment: Model<IPayment> =
  mongoose.models.Payment || mongoose.model<IPayment>('Payment', PaymentSchema);
