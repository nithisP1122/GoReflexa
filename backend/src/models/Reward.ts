import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IReward extends Document {
  title: string;
  description: string;
  costXP: number;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'platinum';
  category: 'badge' | 'perk' | 'theme' | 'title';
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const RewardSchema = new Schema<IReward>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    costXP: {
      type: Number,
      required: true,
      default: 200,
      min: 0,
    },
    icon: {
      type: String,
      default: 'Gift',
    },
    tier: {
      type: String,
      enum: ['bronze', 'silver', 'gold', 'platinum'],
      default: 'bronze',
    },
    category: {
      type: String,
      enum: ['badge', 'perk', 'theme', 'title'],
      default: 'badge',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Reward: Model<IReward> = mongoose.models.Reward || mongoose.model<IReward>('Reward', RewardSchema);
