import mongoose, { Document, Schema, Model } from 'mongoose';

export type AppDistributionChannel = 'apk' | 'play_store' | 'hybrid';
export type AppUpdateType = 'flexible' | 'immediate';

export interface IAppRelease extends Document {
  packageId: string;
  latestVersion: string;
  latestVersionCode: number;
  apkUrl: string;
  playStoreUrl?: string;
  distributionChannel: AppDistributionChannel;
  updateType: AppUpdateType;
  releaseNotes: string;
  mandatoryUpdate: boolean;
  minimumSupportedVersionCode: number;
  isActive: boolean;
  publishedAt: Date;
  fileSize?: string;
  sha256?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AppReleaseSchema = new Schema<IAppRelease>(
  {
    packageId: {
      type: String,
      default: 'com.goreflexa.app',
      trim: true,
    },
    latestVersion: {
      type: String,
      required: true,
      trim: true,
    },
    latestVersionCode: {
      type: Number,
      required: true,
      index: true,
    },
    apkUrl: {
      type: String,
      required: true,
      trim: true,
    },
    playStoreUrl: {
      type: String,
      default: 'https://play.google.com/store/apps/details?id=com.goreflexa.app',
      trim: true,
    },
    distributionChannel: {
      type: String,
      enum: ['apk', 'play_store', 'hybrid'],
      default: 'apk',
    },
    updateType: {
      type: String,
      enum: ['flexible', 'immediate'],
      default: 'flexible',
    },
    releaseNotes: {
      type: String,
      required: true,
      default: 'Bug fixes, performance improvements, and notification enhancements.',
    },
    mandatoryUpdate: {
      type: Boolean,
      default: false,
    },
    minimumSupportedVersionCode: {
      type: Number,
      default: 1,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
    },
    fileSize: {
      type: String,
      default: '4.86 MB',
    },
    sha256: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Fallback default release configuration if DB is empty or during cold start
export const DEFAULT_APP_RELEASE = {
  packageId: 'com.goreflexa.app',
  latestVersion: '1.0.6',
  latestVersionCode: 106,
  apkUrl: 'https://app.goreflexa.com/downloads/GoReflexa-v1.0.6-release.apk',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.goreflexa.app',
  distributionChannel: 'apk' as AppDistributionChannel,
  updateType: 'flexible' as AppUpdateType,
  releaseNotes:
    'GoReflexa v1.0.6 permanently fixes repeated update prompts with OS-verified install state across restarts and reboots, adds Asia/Kolkata automatic one-day habit expiry while preserving history and recurring schedules, and includes Phase 1 startup, feed, and messaging performance optimizations.',
  mandatoryUpdate: false,
  minimumSupportedVersionCode: 1,
  fileSize: '5.98 MB',
  sha256: 'b0ef933aa573d9e0a69c4f8df88bf18b04ddfc6b171ec665f3e2d3e92c5c96bb',
};

export const AppRelease: Model<IAppRelease> =
  mongoose.models.AppRelease || mongoose.model<IAppRelease>('AppRelease', AppReleaseSchema);

export default AppRelease;
