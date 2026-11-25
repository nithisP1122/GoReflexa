import mongoose, { Document, Schema, Model } from 'mongoose';

export interface IAppRelease extends Document {
  latestVersion: string;
  latestVersionCode: number;
  apkUrl: string;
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
      default: '3.67 MB',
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
  latestVersion: '1.0.2',
  latestVersionCode: 3,
  apkUrl: 'https://goreflexa.com/downloads/GoReflexa-v1.0.2-release.apk',
  releaseNotes: 'GoReflexa v1.0.2 includes Android native push notification audio channels, exact deep link chat navigation, and automatic in-app updates.',
  mandatoryUpdate: false,
  minimumSupportedVersionCode: 1,
  fileSize: '3.67 MB',
};

export const AppRelease: Model<IAppRelease> =
  mongoose.models.AppRelease || mongoose.model<IAppRelease>('AppRelease', AppReleaseSchema);

export default AppRelease;
