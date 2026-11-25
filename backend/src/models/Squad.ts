import mongoose, { Document, Schema, Model } from 'mongoose';

export type SquadRole = 'leader' | 'co-leader' | 'member';

export interface ISquadMember {
  user: mongoose.Types.ObjectId;
  role: SquadRole;
  joinedAt: Date;
}

export interface ISquadActivity {
  user: mongoose.Types.ObjectId;
  action: string;
  timestamp: Date;
}

export interface ISquadStats {
  level: number;
  xp: number;
  totalHabitsCompleted: number;
  activeStreak: number;
  honorPoints: number;
}

export interface ISquad extends Document {
  name: string;
  tag: string;
  emblem: string;
  banner: string;
  description: string;
  motto: string;
  leader: mongoose.Types.ObjectId;
  members: ISquadMember[];
  joinCode: string;
  isPrivate: boolean;
  stats: ISquadStats;
  activity: ISquadActivity[];
  createdAt: Date;
  updatedAt: Date;
}

const SquadMemberSchema = new Schema<ISquadMember>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['leader', 'co-leader', 'member'],
      default: 'member',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const SquadActivitySchema = new Schema<ISquadActivity>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const SquadStatsSchema = new Schema<ISquadStats>(
  {
    level: { type: Number, default: 1, min: 1 },
    xp: { type: Number, default: 0, min: 0 },
    totalHabitsCompleted: { type: Number, default: 0, min: 0 },
    activeStreak: { type: Number, default: 0, min: 0 },
    honorPoints: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const SquadSchema = new Schema<ISquad>(
  {
    name: {
      type: String,
      required: [true, 'Squad name is required'],
      trim: true,
      minlength: [3, 'Squad name must be at least 3 characters'],
      maxlength: [35, 'Squad name cannot exceed 35 characters'],
      unique: true,
    },
    tag: {
      type: String,
      required: [true, 'Squad tag is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'Squad tag must be at least 2 characters'],
      maxlength: [6, 'Squad tag cannot exceed 6 characters'],
    },
    emblem: {
      type: String,
      default: 'shield-fire',
      enum: ['shield-fire', 'falcon', 'phoenix', 'wolf', 'crown', 'star', 'sword', 'dragon'],
    },
    banner: {
      type: String,
      default: 'reflexa-blue',
    },
    description: {
      type: String,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    motto: {
      type: String,
      default: '',
      maxlength: [100, 'Motto cannot exceed 100 characters'],
    },
    leader: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    members: {
      type: [SquadMemberSchema],
      default: [],
    },
    joinCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    stats: {
      type: SquadStatsSchema,
      default: () => ({}),
    },
    activity: {
      type: [SquadActivitySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

SquadSchema.index({ 'members.user': 1 });

export const Squad: Model<ISquad> =
  mongoose.models.Squad || mongoose.model<ISquad>('Squad', SquadSchema);
