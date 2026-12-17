import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IGroupCallParticipant {
  user: mongoose.Types.ObjectId;
  name: string;
  username: string;
  avatar: string;
  status: 'invited' | 'joined' | 'left' | 'declined';
  isMuted: boolean;
  isVideoOff: boolean;
  joinedAt?: Date;
  leftAt?: Date;
  lastSeenAt: Date;
}

export interface IGroupCallSignal {
  _id?: mongoose.Types.ObjectId;
  from: mongoose.Types.ObjectId;
  to: mongoose.Types.ObjectId;
  type: 'offer' | 'answer' | 'ice';
  payload: any;
  createdAt: Date;
}

export interface IGroupCall extends Document {
  roomId: string;
  title: string;
  community?: mongoose.Types.ObjectId | null;
  host: mongoose.Types.ObjectId;
  callType: 'voice' | 'video';
  status: 'active' | 'ended';
  invitedUsers: mongoose.Types.ObjectId[];
  participants: IGroupCallParticipant[];
  signals: IGroupCallSignal[];
  startedAt: Date;
  endedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const GroupCallParticipantSchema = new Schema<IGroupCallParticipant>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, default: '' },
    username: { type: String, default: '' },
    avatar: { type: String, default: '' },
    status: {
      type: String,
      enum: ['invited', 'joined', 'left', 'declined'],
      default: 'invited',
    },
    isMuted: { type: Boolean, default: false },
    isVideoOff: { type: Boolean, default: false },
    joinedAt: { type: Date },
    leftAt: { type: Date },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const GroupCallSignalSchema = new Schema<IGroupCallSignal>(
  {
    from: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['offer', 'answer', 'ice'], required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const GroupCallSchema = new Schema<IGroupCall>(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    title: { type: String, default: 'Group Call', trim: true, maxlength: 120 },
    community: { type: Schema.Types.ObjectId, ref: 'Community', default: null, index: true },
    host: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    callType: { type: String, enum: ['voice', 'video'], default: 'video' },
    status: { type: String, enum: ['active', 'ended'], default: 'active', index: true },
    invitedUsers: [{ type: Schema.Types.ObjectId, ref: 'User', index: true }],
    participants: { type: [GroupCallParticipantSchema], default: [] },
    signals: { type: [GroupCallSignalSchema], default: [] },
    startedAt: { type: Date, default: Date.now },
    endedAt: { type: Date },
  },
  { timestamps: true }
);

GroupCallSchema.index({ status: 1, invitedUsers: 1, updatedAt: -1 });
GroupCallSchema.index({ status: 1, invitedUsers: 1, createdAt: -1 });

export const GroupCall: Model<IGroupCall> =
  mongoose.models.GroupCall || mongoose.model<IGroupCall>('GroupCall', GroupCallSchema);
