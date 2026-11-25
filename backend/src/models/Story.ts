import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IStoryViewer {
  user: mongoose.Types.ObjectId;
  viewedAt: Date;
}

export interface IStoryReaction {
  user: mongoose.Types.ObjectId;
  emoji: string;
  createdAt: Date;
}

export interface IStory extends Document {
  user: mongoose.Types.ObjectId;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  privacy: 'public' | 'friends';
  viewers: IStoryViewer[];
  reactions: IStoryReaction[];
  expiresAt: Date;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const StorySchema = new Schema<IStory>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    mediaUrl: {
      type: String,
      required: true,
    },
    mediaType: {
      type: String,
      enum: ['image', 'video'],
      default: 'image',
    },
    caption: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    privacy: {
      type: String,
      enum: ['public', 'friends'],
      default: 'friends',
    },
    viewers: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        viewedAt: { type: Date, default: Date.now },
      },
    ],
    reactions: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        emoji: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

// Query indexes for active stories
StorySchema.index({ user: 1, expiresAt: 1, isDeleted: 1 });
StorySchema.index({ expiresAt: 1, isDeleted: 1 });

export const Story: Model<IStory> =
  mongoose.models.Story || mongoose.model<IStory>('Story', StorySchema);
