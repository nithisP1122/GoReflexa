import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICommunityMember extends Document {
  community: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  role: 'creator' | 'admin' | 'moderator' | 'member';
  status: 'active' | 'pending' | 'banned';
  canPostAnnouncements: boolean;
  isMuted: boolean;
  lastReadDiscussionAt?: Date;
  lastReadAnnouncementsAt?: Date;
  joinedAt: Date;
}

const CommunityMemberSchema = new Schema<ICommunityMember>(
  {
    community: {
      type: Schema.Types.ObjectId,
      ref: 'Community',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['creator', 'admin', 'moderator', 'member'],
      default: 'member',
    },
    status: {
      type: String,
      enum: ['active', 'pending', 'banned'],
      default: 'active',
    },
    canPostAnnouncements: {
      type: Boolean,
      default: false,
    },
    isMuted: {
      type: Boolean,
      default: false,
    },
    lastReadDiscussionAt: {
      type: Date,
      default: null,
    },
    lastReadAnnouncementsAt: {
      type: Date,
      default: null,
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

CommunityMemberSchema.index({ community: 1, user: 1 }, { unique: true });

export const CommunityMember: Model<ICommunityMember> =
  mongoose.models.CommunityMember || mongoose.model<ICommunityMember>('CommunityMember', CommunityMemberSchema);
