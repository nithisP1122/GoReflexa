import mongoose, { Document, Schema, Model } from 'mongoose';

export type NotificationType =
  | 'habit'
  | 'achievement'
  | 'level_up'
  | 'reward'
  | 'system'
  | 'social'
  | 'message'
  | 'incoming_call'
  | 'missed_call'
  | 'rejected_call'
  | 'voice_call'
  | 'video_call'
  | 'like'
  | 'comment'
  | 'follow'
  | 'follow_request'
  | 'friend_request'
  | 'friend_accepted'
  | 'huddle_invite'
  | 'proof_submitted'
  | 'proof_approved'
  | 'proof_rejected'
  | 'alarm'
  | 'story_reaction'
  | 'community'
  | 'goal';

export interface INotification extends Document {
  user: mongoose.Types.ObjectId;
  sender?: mongoose.Types.ObjectId | null;
  title: string;
  message: string;
  type: NotificationType;
  url?: string;
  dedupeKey?: string;
  isRead: boolean;
  metadata?: any;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: [
        'habit',
        'achievement',
        'level_up',
        'reward',
        'system',
        'social',
        'message',
        'incoming_call',
        'missed_call',
        'rejected_call',
        'voice_call',
        'video_call',
        'like',
        'comment',
        'follow',
        'follow_request',
        'friend_request',
        'friend_accepted',
        'huddle_invite',
        'proof_submitted',
        'proof_approved',
        'proof_rejected',
        'alarm',
        'story_reaction',
        'community',
        'goal',
      ],
      default: 'system',
    },
    url: {
      type: String,
      default: '',
      trim: true,
    },
    dedupeKey: {
      type: String,
      default: '',
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
  },
  {
    timestamps: true,
  }
);

NotificationSchema.index({ user: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ user: 1, type: 1, isRead: 1, createdAt: -1 });
NotificationSchema.index({ user: 1, type: 1, createdAt: -1 });
NotificationSchema.index({ user: 1, dedupeKey: 1, createdAt: -1 });

export const Notification: Model<INotification> =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', NotificationSchema);
