import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPostLike extends Document {
  post: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  createdAt: Date;
}

const PostLikeSchema = new Schema<IPostLike>(
  {
    post: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

PostLikeSchema.index({ post: 1, user: 1 }, { unique: true });
PostLikeSchema.index({ user: 1, post: 1 });

export const PostLike: Model<IPostLike> =
  mongoose.models.PostLike || mongoose.model<IPostLike>('PostLike', PostLikeSchema);
