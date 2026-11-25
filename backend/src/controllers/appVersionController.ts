import { Request, Response } from 'express';
import { AppRelease, DEFAULT_APP_RELEASE } from '../models/AppRelease';

/**
 * @desc    Get the latest application release configuration
 * @route   GET /api/app-version/latest
 * @access  Public (No authentication required)
 */
export const getLatestRelease = async (req: Request, res: Response): Promise<void> => {
  try {
    const latest = await AppRelease.findOne({ isActive: true }).sort({ latestVersionCode: -1 }).lean();

    if (latest) {
      res.status(200).json({
        success: true,
        data: {
          latestVersion: latest.latestVersion,
          latestVersionCode: latest.latestVersionCode,
          apkUrl: latest.apkUrl,
          releaseNotes: latest.releaseNotes,
          mandatoryUpdate: latest.mandatoryUpdate,
          minimumSupportedVersionCode: latest.minimumSupportedVersionCode,
          fileSize: latest.fileSize || '3.67 MB',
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

/**
 * @desc    Seed or update the latest application release in MongoDB
 * @route   POST /api/app-version/set-release
 * @access  Admin / System
 */
export const setReleaseConfig = async (req: Request, res: Response): Promise<void> => {
  try {
    const {
      latestVersion,
      latestVersionCode,
      apkUrl,
      releaseNotes,
      mandatoryUpdate,
      minimumSupportedVersionCode,
      fileSize,
      sha256,
    } = req.body;

    if (!latestVersion || !latestVersionCode || !apkUrl) {
      res.status(400).json({
        success: false,
        message: 'latestVersion, latestVersionCode, and apkUrl are required.',
      });
      return;
    }

    const release = await AppRelease.findOneAndUpdate(
      { latestVersionCode },
      {
        latestVersion,
        latestVersionCode,
        apkUrl,
        releaseNotes: releaseNotes || DEFAULT_APP_RELEASE.releaseNotes,
        mandatoryUpdate: !!mandatoryUpdate,
        minimumSupportedVersionCode: minimumSupportedVersionCode || 1,
        fileSize: fileSize || '3.67 MB',
        sha256: sha256 || '',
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
