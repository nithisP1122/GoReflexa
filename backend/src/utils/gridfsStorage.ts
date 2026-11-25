import mongoose from 'mongoose';
import { connectDB } from '../config/db';

let gridFSBucket: mongoose.mongo.GridFSBucket | null = null;
let cachedDb: any = null;

/**
 * Returns the initialized MongoDB GridFSBucket instance.
 * Recreates bucket safely if Mongoose connection reconnects.
 */
export const getGridFSBucket = async (): Promise<mongoose.mongo.GridFSBucket> => {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }
  if (!mongoose.connection.db) {
    throw new Error('Database connection is not initialized');
  }
  if (!gridFSBucket || cachedDb !== mongoose.connection.db) {
    cachedDb = mongoose.connection.db;
    gridFSBucket = new mongoose.mongo.GridFSBucket(mongoose.connection.db, {
      bucketName: 'media',
    });
  }
  return gridFSBucket;
};

export interface GridFSUploadResult {
  id: string;
  url: string;
  filename: string;
  bytes: number;
  contentType: string;
}

/**
 * Stores a binary buffer directly into MongoDB GridFS.
 * Completely eliminates local filesystem writes on Vercel.
 */
export const uploadBufferToGridFS = async (
  buffer: Buffer,
  options: {
    filename?: string;
    mimetype?: string;
    folder?: string;
  }
): Promise<GridFSUploadResult> => {
  const bucket = await getGridFSBucket();
  const fileId = new mongoose.Types.ObjectId();
  const cleanFilename = options.filename
    ? options.filename.replace(/[^a-zA-Z0-9_.-]/g, '_')
    : `file_${Date.now()}`;
  const contentType = options.mimetype || 'application/octet-stream';

  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStreamWithId(fileId, cleanFilename, {
      contentType,
      metadata: {
        folder: options.folder || 'general',
        uploadedAt: new Date(),
        size: buffer.length,
      },
    });

    uploadStream.on('error', (err) => {
      console.error('[GridFS] Upload stream error:', err);
      reject(err);
    });

    uploadStream.on('finish', () => {
      resolve({
        id: fileId.toString(),
        url: `/api/storage/${fileId.toString()}`,
        filename: cleanFilename,
        bytes: buffer.length,
        contentType,
      });
    });

    uploadStream.end(buffer);
  });
};

/**
 * Retrieves file metadata from GridFS.
 */
export const getGridFSFileMetadata = async (id: string): Promise<any | null> => {
  const bucket = await getGridFSBucket();
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return null;
  }
  const objectId = new mongoose.Types.ObjectId(id);
  const files = await bucket.find({ _id: objectId }).toArray();
  return files.length > 0 ? files[0] : null;
};

/**
 * Deletes a file and its chunks from GridFS.
 */
export const deleteGridFSFile = async (id: string): Promise<boolean> => {
  try {
    const bucket = await getGridFSBucket();
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return false;
    }
    const objectId = new mongoose.Types.ObjectId(id);
    await bucket.delete(objectId);
    return true;
  } catch (err: any) {
    console.error(`[GridFS] Delete error for id ${id}:`, err.message);
    return false;
  }
};
