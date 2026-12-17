import { v2 as cloudinary } from 'cloudinary';
import { uploadBufferToGridFS } from './gridfsStorage';

const isPlaceholderValue = (val?: string): boolean => {
  if (!val) return true;
  const v = val.trim().toLowerCase();
  return !v || v.startsWith('your_') || v.includes('example') || v.includes('<') || v === 'sample';
};

// Initialize Cloudinary if real credentials are present
const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;

export const isCloudinaryConfigured = (): boolean => {
  return !isPlaceholderValue(cloudName) && !isPlaceholderValue(apiKey) && !isPlaceholderValue(apiSecret);
};

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  console.log('[Storage] Cloudinary initialized for persistent cloud storage.');
} else {
  console.log('[Storage] Cloudinary not configured; using MongoDB GridFS for persistent serverless storage.');
}

export interface UploadResult {
  url: string;
  provider: 'cloudinary' | 'gridfs';
  bytes?: number;
  format?: string;
  publicId?: string;
  width?: number;
  height?: number;
}

export interface UploadOptions {
  folder: 'profiles' | 'covers' | 'messages' | 'proofs/photos' | 'proofs/videos' | string;
  filename?: string;
  mimetype?: string;
}

/**
 * Uploads a file buffer to persistent cloud storage.
 * If Cloudinary is configured, streams to Cloudinary.
 * Otherwise, stores directly in MongoDB GridFS, ensuring permanent persistence in Vercel serverless.
 * Completely eliminates fragile local filesystem writes (e.g. /var/task/uploads).
 */
export const uploadBufferToStorage = async (
  buffer: Buffer,
  options: UploadOptions
): Promise<UploadResult> => {
  // 1. Cloudinary upload path (if configured)
  if (isCloudinaryConfigured()) {
    return new Promise((resolve, reject) => {
      const isVideo = options.mimetype?.startsWith('video/');
      const isImage = options.mimetype?.startsWith('image/');
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: `goreflexa/${options.folder}`,
          resource_type: isVideo ? 'video' : isImage ? 'image' : 'auto',
          unique_filename: true,
          overwrite: false,
        },
        (error, result) => {
          if (error || !result) {
            return reject(error || new Error('Failed to upload file to Cloudinary'));
          }
          resolve({
            url: result.secure_url,
            provider: 'cloudinary',
            bytes: result.bytes,
            format: result.format,
            publicId: result.public_id,
            width: typeof result.width === 'number' ? result.width : undefined,
            height: typeof result.height === 'number' ? result.height : undefined,
          });
        }
      );
      uploadStream.end(buffer);
    });
  }

  // 2. MongoDB GridFS persistent storage (Serverless production)
  try {
    const gridRes = await uploadBufferToGridFS(buffer, {
      filename: options.filename,
      mimetype: options.mimetype,
      folder: options.folder,
    });

    return {
      url: gridRes.url,
      provider: 'gridfs',
      bytes: gridRes.bytes,
      format: options.mimetype ? options.mimetype.split('/')[1] : 'jpg',
      publicId: gridRes.id,
    };
  } catch (gridError: any) {
    console.error('[Storage] MongoDB GridFS upload failure:', gridError.message);
    throw new Error(`Failed to store image in database: ${gridError.message}`);
  }
};
