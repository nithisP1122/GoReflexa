import { Request, Response } from 'express';
import { AppRelease, DEFAULT_APP_RELEASE } from '../models/AppRelease';

/**
 * @desc    Get the latest application release configuration
 * @route   GET /api/app-version/latest
 * @access  Public (No authentication required)
 */
export const getLatestRelease = async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const latest = await AppRelease.findOne({ isActive: true }).sort({ latestVersionCode: -1 }).lean();

    if (latest) {
      const mandatory = Boolean(latest.mandatoryUpdate);
      res.status(200).json({
        success: true,
        data: {
          packageId: latest.packageId || 'com.goreflexa.app',
          latestVersion: latest.latestVersion,
          latestVersionCode: latest.latestVersionCode,
          apkUrl: latest.apkUrl,
          playStoreUrl:
            latest.playStoreUrl || 'https://play.google.com/store/apps/details?id=com.goreflexa.app',
          distributionChannel: latest.distributionChannel || 'apk',
          updateType: mandatory ? 'immediate' : latest.updateType || 'flexible',
          releaseNotes: latest.releaseNotes,
          mandatoryUpdate: mandatory,
          minimumSupportedVersionCode: latest.minimumSupportedVersionCode || 1,
          fileSize: latest.fileSize || '3.67 MB',
          sha256: latest.sha256 || '',
          publishedAt: latest.publishedAt,
        },
      });
      return;
    }

    // Return default configured release if no DB entry exists
    res.status(200).json({
      success: true,
      data: {
        ...DEFAULT_APP_RELEASE,
        publishedAt: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error('Error fetching latest app version:', error);
    // Even on DB error, return valid default release to ensure clients never fail
    res.status(200).json({
      success: true,
      data: {
        ...DEFAULT_APP_RELEASE,
        publishedAt: new Date().toISOString(),
      },
    });
  }
};

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256_REGEX = /^[a-fA-F0-9]{64}$/;

/**
 * @desc    Seed or update the latest application release in MongoDB (Admin Only)
 * @route   POST /api/app-version/set-release
 * @access  Private / Admin
 */
export const setReleaseConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      packageId,
      latestVersion,
      latestVersionCode,
      apkUrl,
      playStoreUrl,
      distributionChannel,
      updateType,
      releaseNotes,
      mandatoryUpdate,
      minimumSupportedVersionCode,
      fileSize,
      sha256,
    } = req.body;

    const cleanVersion = String(latestVersion || '').trim();
    const parsedCode = Number(latestVersionCode);
    const cleanApkUrl = String(apkUrl || '').trim();
    const cleanSha256 = String(sha256 || '').trim().toLowerCase();
    const cleanPackageId = String(packageId || 'com.goreflexa.app').trim();

    if (!cleanVersion || !Number.isInteger(parsedCode) || parsedCode <= 0 || !cleanApkUrl) {
      res.status(400).json({
        success: false,
        message: 'latestVersion, positive integer latestVersionCode, and apkUrl are required.',
      });
      return;
    }

    if (!SEMVER_REGEX.test(cleanVersion)) {
      res.status(400).json({
        success: false,
        message: 'latestVersion must follow semantic versioning (e.g. 1.0.4).',
      });
      return;
    }

    if (!cleanApkUrl.startsWith('https://')) {
      res.status(400).json({
        success: false,
        message: 'apkUrl must use HTTPS for secure verified Android updates.',
      });
      return;
    }

    if (cleanPackageId !== 'com.goreflexa.app') {
      res.status(400).json({
        success: false,
        message: 'packageId must match com.goreflexa.app to preserve user data during in-place updates.',
      });
      return;
    }

    if (cleanSha256 && !SHA256_REGEX.test(cleanSha256)) {
      res.status(400).json({
        success: false,
        message: 'sha256 must be a valid 64-character hexadecimal SHA-256 digest.',
      });
      return;
    }

    const validChannel =
      distributionChannel === 'play_store' || distributionChannel === 'hybrid' ? distributionChannel : 'apk';
    const isMandatory = Boolean(mandatoryUpdate);
    const resolvedUpdateType = isMandatory ? 'immediate' : updateType === 'immediate' ? 'immediate' : 'flexible';

    const release = await AppRelease.findOneAndUpdate(
      { latestVersionCode: parsedCode },
      {
        packageId: cleanPackageId,
        latestVersion: cleanVersion,
        latestVersionCode: parsedCode,
        apkUrl: cleanApkUrl,
        playStoreUrl:
          String(playStoreUrl || '').trim() ||
          'https://play.google.com/store/apps/details?id=com.goreflexa.app',
        distributionChannel: validChannel,
        updateType: resolvedUpdateType,
        releaseNotes: releaseNotes || DEFAULT_APP_RELEASE.releaseNotes,
        mandatoryUpdate: isMandatory,
        minimumSupportedVersionCode: Number(minimumSupportedVersionCode) || 1,
        fileSize: fileSize || '3.67 MB',
        sha256: cleanSha256,
        isActive: true,
        publishedAt: new Date(),
      },
      { upsert: true, new: true }
    );

    res.status(200).json({
      success: true,
      message: 'App release configuration updated successfully',
      data: release,
    });
  } catch (error: any) {
    console.error('Error setting app release config:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Internal server error',
    });
  }
};
