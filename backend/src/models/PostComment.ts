import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IPostComment extends Document {
  post: mongoose.Types.ObjectId;
  user: mongoose.Types.ObjectId;
  text: string;
  replyTo?: mongoose.Types.ObjectId | null;
  likesCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const PostCommentSchema = new Schema<IPostComment>(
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
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    replyTo: {
      type: Schema.Types.ObjectId,
      ref: 'PostComment',
      default: null,
    },
    likesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

PostCommentSchema.index({ post: 1, createdAt: 1 });

export const PostComment: Model<IPostComment> =
  mongoose.models.PostComment || mongoose.model<IPostComment>('PostComment', PostCommentSchema);
