import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ICallIceCandidate {
  senderId: string;
  candidate: any;
  createdAt: Date;
}

export interface ICallLog extends Document {
  caller: mongoose.Types.ObjectId;
  receiver: mongoose.Types.ObjectId;
  callType: 'voice' | 'video';
  status: 'ringing' | 'connected' | 'completed' | 'missed' | 'rejected' | 'busy' | 'cancelled' | 'failed';
  duration: number; // in seconds
  offer?: any;
  answer?: any;
  iceCandidates?: ICallIceCandidate[];
  startedAt?: Date | null;
  endedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const CallLogSchema = new Schema<ICallLog>(
  {
    caller: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    receiver: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    callType: {
      type: String,
      enum: ['voice', 'video'],
      required: true,
    },
    status: {
      type: String,
      enum: ['ringing', 'connected', 'completed', 'missed', 'rejected', 'busy', 'cancelled', 'failed'],
      default: 'ringing',
      index: true,
    },
    duration: {
      type: Number,
      default: 0,
    },
    offer: {
      type: Schema.Types.Mixed,
      default: null,
    },
    answer: {
      type: Schema.Types.Mixed,
      default: null,
    },
    iceCandidates: {
      type: [
        {
          senderId: { type: String, required: true },
          candidate: { type: Schema.Types.Mixed, required: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    startedAt: {
      type: Date,
      default: null,
    },
    endedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

CallLogSchema.index({ caller: 1, createdAt: -1 });
CallLogSchema.index({ receiver: 1, createdAt: -1 });
CallLogSchema.index({ status: 1, createdAt: -1 });

export const CallLog: Model<ICallLog> =
  mongoose.models.CallLog || mongoose.model<ICallLog>('CallLog', CallLogSchema);
