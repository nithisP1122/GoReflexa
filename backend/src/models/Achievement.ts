import mongoose, { Document, Schema, Model } from 'mongoose';

export type AchievementCategory = 'streak' | 'habits' | 'proofs' | 'level' | 'special';

export interface IAchievement extends Document {
  key: string;
  title: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  criteriaType: 'streak_days' | 'total_habits' | 'total_proofs' | 'reach_level' | 'first_completion';
  targetValue: number;
  xpReward: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AchievementSchema = new Schema<IAchievement>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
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
    icon: {
      type: String,
      default: 'Trophy',
    },
    category: {
      type: String,
      enum: ['streak', 'habits', 'proofs', 'level', 'special'],
      default: 'habits',
    },
    criteriaType: {
      type: String,
      enum: ['streak_days', 'total_habits', 'total_proofs', 'reach_level', 'first_completion'],
      required: true,
    },
    targetValue: {
      type: Number,
      required: true,
      default: 1,
    },
    xpReward: {
      type: Number,
      required: true,
      default: 100,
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

export const Achievement: Model<IAchievement> =
  mongoose.models.Achievement || mongoose.model<IAchievement>('Achievement', AchievementSchema);
