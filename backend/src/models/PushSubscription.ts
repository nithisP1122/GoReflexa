import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPushSubscription extends Document {
  user: mongoose.Types.ObjectId;
  endpoint?: string;
  keys?: {
    p256dh: string;
    auth: string;
  };
  deviceToken?: string;
  platform?: 'web' | 'android' | 'ios';
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PushSubscriptionSchema = new Schema<IPushSubscription>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    endpoint: {
      type: String,
      default: '',
      trim: true,
    },
    keys: {
      p256dh: {
        type: String,
        default: '',
        trim: true,
      },
      auth: {
        type: String,
        default: '',
        trim: true,
      },
    },
    deviceToken: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    platform: {
      type: String,
      enum: ['web', 'android', 'ios'],
      default: 'web',
    },
    userAgent: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

PushSubscriptionSchema.index({ user: 1, endpoint: 1 });

export const PushSubscription: Model<IPushSubscription> =
  mongoose.models.PushSubscription ||
  mongoose.model<IPushSubscription>('PushSubscription', PushSubscriptionSchema);
