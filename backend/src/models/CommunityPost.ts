import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICommunityPost extends Document {
  community: mongoose.Types.ObjectId;
  author: mongoose.Types.ObjectId;
  groupType: 'announcement' | 'discussion';
  title?: string;
  content: string;
  mediaUrl?: string;
  mediaType: 'image' | 'video' | 'audio' | 'document' | 'none';
  fileName?: string;
  fileSize?: number;
  replyTo?: mongoose.Types.ObjectId;
  reactions: Array<{ emoji: string; user: mongoose.Types.ObjectId }>;
  likesCount: number;
  commentsCount: number;
  isPinned: boolean;
  pinnedAt?: Date;
  pinnedBy?: mongoose.Types.ObjectId;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CommunityPostSchema = new Schema<ICommunityPost>(
  {
    community: {
      type: Schema.Types.ObjectId,
      ref: 'Community',
      required: true,
      index: true,
    },
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    groupType: {
      type: String,
      enum: ['announcement', 'discussion'],
      default: 'discussion',
      index: true,
    },
    title: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },
    content: {
      type: String,
      default: '',
      maxlength: 10000,
    },
    mediaUrl: {
      type: String,
      default: '',
    },
    mediaType: {
      type: String,
      enum: ['image', 'video', 'audio', 'document', 'none'],
      default: 'none',
    },
    fileName: {
      type: String,
      default: '',
    },
    fileSize: {
      type: Number,
      default: 0,
    },
    replyTo: {
      type: Schema.Types.ObjectId,
      ref: 'CommunityPost',
      default: null,
    },
    reactions: [
      {
        emoji: { type: String, required: true },
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
      },
    ],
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
    isPinned: {
      type: Boolean,
      default: false,
    },
    pinnedAt: {
      type: Date,
      default: null,
    },
    pinnedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isEdited: {
      type: Boolean,
      default: false,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

CommunityPostSchema.index({ community: 1, groupType: 1, createdAt: -1 });
CommunityPostSchema.index({ community: 1, isPinned: 1 });

export const CommunityPost: Model<ICommunityPost> =
  mongoose.models.CommunityPost || mongoose.model<ICommunityPost>('CommunityPost', CommunityPostSchema);

