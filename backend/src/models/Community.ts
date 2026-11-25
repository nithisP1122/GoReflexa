import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICommunity extends Document {
  name: string;
  slug: string;
  description: string;
  category: string;
  avatar: string;
  coverImage: string;
  creator: mongoose.Types.ObjectId;
  isPublic: boolean;
  isPrivate: boolean;
  membersCount: number;
  postsCount: number;
  rules: string[];
  tags: string[];
  huddleCode: string;
  inviteCode: string;
  inviteExpiresAt?: Date | null;
  inviteCreatedAt?: Date | null;
  inviteMaxUses?: number;
  inviteUsesCount?: number;
  allowMemberDiscussions: boolean;
  moderatorCanAnnounce: boolean;
  requireApproval: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CommunitySchema = new Schema<ICommunity>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      default: 'General',
    },
    avatar: {
      type: String,
      default: '',
    },
    coverImage: {
      type: String,
      default: '',
    },
    creator: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    isPublic: {
      type: Boolean,
      default: false, // Default is OFF: friends-only discovery
      index: true,
    },
    isPrivate: {
      type: Boolean,
      default: true,
      index: true,
    },
    membersCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    postsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    rules: {
      type: [String],
      default: ['Be respectful and encouraging', 'Stay on-topic and supportive', 'No spam or unsolicited ads'],
    },
    tags: {
      type: [String],
      default: [],
    },
    huddleCode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      index: true,
    },
    inviteCode: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      index: true,
    },
    inviteExpiresAt: {
      type: Date,
      default: null,
    },
    inviteCreatedAt: {
      type: Date,
      default: Date.now,
    },
    inviteMaxUses: {
      type: Number,
      default: 0, // 0 = unlimited
      min: 0,
    },
    inviteUsesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    allowMemberDiscussions: {
      type: Boolean,
      default: true,
    },
    moderatorCanAnnounce: {
      type: Boolean,
      default: false,
    },
    requireApproval: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

CommunitySchema.index({ category: 1 });
CommunitySchema.index({ tags: 1 });
CommunitySchema.index({ isPublic: 1, creator: 1 });

export const Community: Model<ICommunity> =
  mongoose.models.Community || mongoose.model<ICommunity>('Community', CommunitySchema);
