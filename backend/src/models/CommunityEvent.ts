import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICommunityEvent extends Document {
  community: mongoose.Types.ObjectId;
  title: string;
  description: string;
  type: 'challenge' | 'meetup' | 'habit_sprint';
  startDate: Date;
  endDate: Date;
  participants: mongoose.Types.ObjectId[];
  targetHabit?: string;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityEventSchema = new Schema<ICommunityEvent>(
  {
    community: {
      type: Schema.Types.ObjectId,
      ref: 'Community',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    type: {
      type: String,
      enum: ['challenge', 'meetup', 'habit_sprint'],
      default: 'challenge',
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    targetHabit: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

CommunityEventSchema.index({ community: 1, startDate: 1 });

export const CommunityEvent: Model<ICommunityEvent> =
  mongoose.models.CommunityEvent || mongoose.model<ICommunityEvent>('CommunityEvent', CommunityEventSchema);
