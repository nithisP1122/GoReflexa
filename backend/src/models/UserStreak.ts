import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IUserStreak extends Document {
  users: mongoose.Types.ObjectId[];
  streakCount: number;
  lastInteractionAt: Date;
  lastInteractedByUser: mongoose.Types.ObjectId;
  expiresAt: Date;
  status: 'active' | 'warning' | 'broken';
  createdAt: Date;
  updatedAt: Date;
}

const UserStreakSchema = new Schema<IUserStreak>(
  {
    users: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    streakCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    lastInteractionAt: {
      type: Date,
      default: Date.now,
    },
    lastInteractedByUser: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['active', 'warning', 'broken'],
      default: 'active',
    },
  },
  {
    timestamps: true,
  }
);

UserStreakSchema.index({ users: 1 });

export const UserStreak: Model<IUserStreak> =
  mongoose.models.UserStreak || mongoose.model<IUserStreak>('UserStreak', UserStreakSchema);
