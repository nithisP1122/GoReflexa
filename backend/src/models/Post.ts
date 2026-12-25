import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPostMedia {
  url: string;
  type: 'image' | 'video' | 'audio';
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  trimStartSec?: number;
  trimEndSec?: number;
}

export interface IPost extends Document {
  user: mongoose.Types.ObjectId;
  postType: 'photo' | 'video' | 'note' | 'voice' | 'live';
  caption: string;
  media: IPostMedia[];
  hashtags: string[];
  taggedUsers: mongoose.Types.ObjectId[];
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  habitRef?: mongoose.Types.ObjectId | null;
  location?: string;
  isArchived: boolean;
  isReported: boolean;
  isPublic: boolean;
  visibility?: 'friends' | 'private' | 'custom';
  customAudience?: mongoose.Types.ObjectId[];
  scheduledAt?: Date | null;
  status?: 'published' | 'scheduled';
  createdAt: Date;
  updatedAt: Date;
}

const PostMediaSchema = new Schema<IPostMedia>(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['image', 'video', 'audio'], default: 'image' },
    thumbnailUrl: { type: String, default: '' },
    width: { type: Number },
    height: { type: Number },
    trimStartSec: { type: Number },
    trimEndSec: { type: Number },
  },
  { _id: false }
);

const PostSchema = new Schema<IPost>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    postType: {
      type: String,
      enum: ['photo', 'video', 'note', 'voice', 'live'],
      default: 'photo',
      index: true,
    },
    caption: {
      type: String,
      default: '',
      trim: true,
      maxlength: 2200,
    },
    media: {
      type: [PostMediaSchema],
      default: [],
    },
    hashtags: {
      type: [String],
      default: [],
      index: true,
    },
    taggedUsers: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    likesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commentsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    sharesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    habitRef: {
      type: Schema.Types.ObjectId,
      ref: 'Habit',
      default: null,
    },
    location: {
      type: String,
      default: '',
      trim: true,
    },
    isPublic: {
      type: Boolean,
      default: false,
      index: true,
    },
    visibility: {
      type: String,
      enum: ['friends', 'private', 'custom'],
      default: 'friends',
      index: true,
    },
    customAudience: {
      type: [{ type: Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    scheduledAt: {
      type: Date,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ['published', 'scheduled'],
      default: 'published',
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    isReported: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

PostSchema.index({ user: 1, createdAt: -1 });
PostSchema.index({ createdAt: -1 });
PostSchema.index({ hashtags: 1, isArchived: 1, createdAt: -1, _id: -1 });
PostSchema.index({ isPublic: 1, isArchived: 1, createdAt: -1 });
PostSchema.index({ user: 1, isArchived: 1, createdAt: -1, _id: -1 });
PostSchema.index({ user: 1, isArchived: 1, visibility: 1, createdAt: -1, _id: -1 });
PostSchema.index({ isArchived: 1, visibility: 1, user: 1, createdAt: -1, _id: -1 });
PostSchema.index({ user: 1, isPublic: 1, isArchived: 1, createdAt: -1 });
PostSchema.index({ status: 1, scheduledAt: 1 });

export const Post: Model<IPost> =
  mongoose.models.Post || mongoose.model<IPost>('Post', PostSchema);
