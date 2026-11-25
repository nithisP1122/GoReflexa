import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IFeedNote extends Document {
  user: mongoose.Types.ObjectId;
  text: string;
  mood?: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const FeedNoteSchema = new Schema<IFeedNote>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    text: {
      type: String,
      required: [true, 'Note text is required'],
      trim: true,
      maxlength: 200,
    },
    mood: {
      type: String,
      default: '',
      trim: true,
      maxlength: 20,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

FeedNoteSchema.index({ user: 1, expiresAt: -1 });

export const FeedNote: Model<IFeedNote> =
  mongoose.models.FeedNote || mongoose.model<IFeedNote>('FeedNote', FeedNoteSchema);
