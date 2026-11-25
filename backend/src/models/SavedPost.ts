import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ISavedPost extends Document {
  user: mongoose.Types.ObjectId;
  post: mongoose.Types.ObjectId;
  createdAt: Date;
}

const SavedPostSchema = new Schema<ISavedPost>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    post: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

SavedPostSchema.index({ user: 1, post: 1 }, { unique: true });
SavedPostSchema.index({ user: 1, createdAt: -1 });

export const SavedPost: Model<ISavedPost> =
  mongoose.models.SavedPost || mongoose.model<ISavedPost>('SavedPost', SavedPostSchema);
