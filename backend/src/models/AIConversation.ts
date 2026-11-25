import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IAICoachMessage {
  _id?: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  roadmapDraft?: any; // Structured roadmap draft proposal if generated
  timestamp: Date;
}

export interface IAIConversation extends Document {
  user: mongoose.Types.ObjectId;
  goal?: mongoose.Types.ObjectId;
  title: string;
  category?: string;
  messages: IAICoachMessage[];
  status: 'active' | 'archived';
  createdAt: Date;
  updatedAt: Date;
}

const AICoachMessageSchema = new Schema<IAICoachMessage>(
  {
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    roadmapDraft: {
      type: Schema.Types.Mixed,
      default: null,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const AIConversationSchema = new Schema<IAIConversation>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    goal: {
      type: Schema.Types.ObjectId,
      ref: 'Goal',
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
      default: 'New Goal Conversation',
    },
    category: {
      type: String,
      trim: true,
      default: 'general',
    },
    messages: [AICoachMessageSchema],
    status: {
      type: String,
      enum: ['active', 'archived'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

AIConversationSchema.index({ user: 1, createdAt: -1 });

export const AIConversation: Model<IAIConversation> =
  mongoose.models.AIConversation ||
  mongoose.model<IAIConversation>('AIConversation', AIConversationSchema);

export default AIConversation;
