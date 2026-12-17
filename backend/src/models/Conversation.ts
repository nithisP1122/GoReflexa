import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IConversation extends Document {
  participants: mongoose.Types.ObjectId[];
  lastMessage?: {
    text: string;
    sender: mongoose.Types.ObjectId;
    createdAt: Date;
    isRead: boolean;
  };
  unreadCount: Map<string, number>;
  clearedAt: Map<string, Date>;
  hiddenFor: mongoose.Types.ObjectId[];
  isBlocked: boolean;
  blockedBy?: mongoose.Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    lastMessage: {
      text: { type: String, default: '' },
      sender: { type: Schema.Types.ObjectId, ref: 'User' },
      createdAt: { type: Date, default: Date.now },
      isRead: { type: Boolean, default: false },
    },
    unreadCount: {
      type: Map,
      of: Number,
      default: {},
    },
    clearedAt: {
      type: Map,
      of: Date,
      default: {},
    },
    hiddenFor: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    isBlocked: {
      type: Boolean,
      default: false,
    },
    blockedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

ConversationSchema.index({ participants: 1 });
ConversationSchema.index({ participants: 1, updatedAt: -1 });
ConversationSchema.index({ updatedAt: -1 });

export const Conversation: Model<IConversation> =
  mongoose.models.Conversation || mongoose.model<IConversation>('Conversation', ConversationSchema);
