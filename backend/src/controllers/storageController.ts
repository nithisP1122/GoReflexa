import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { getGridFSBucket, getGridFSFileMetadata } from '../utils/gridfsStorage';
import { sendError } from '../utils/responseHandler';

type SupportedImageFormat = 'webp' | 'avif' | 'jpeg';

const ALLOWED_WIDTHS = new Set([240, 320, 480, 640, 720, 960, 1200]);
const MAX_THUMB_CACHE_BYTES = 32 * 1024 * 1024;
const thumbCache = new Map<string, { buffer: Buffer; contentType: string; bytes: number }>();
let thumbCacheBytes = 0;

let sharpLoader: any = undefined;
function getSharp(): any {
  if (sharpLoader !== undefined) return sharpLoader;
  try {
    // Dynamically loaded so serverless targets remain resilient if sharp native addon is unavailable
    sharpLoader = require('sharp');
  } catch {
    sharpLoader = null;
  }
  return sharpLoader;
}

function setCachedThumb(key: string, buffer: Buffer, contentType: string): void {
  if (buffer.length > 3 * 1024 * 1024) return;
  while (thumbCacheBytes + buffer.length > MAX_THUMB_CACHE_BYTES && thumbCache.size > 0) {
    const oldestKey = thumbCache.keys().next().value;
    if (!oldestKey) break;
    const evicted = thumbCache.get(oldestKey);
    if (evicted) thumbCacheBytes -= evicted.bytes;
    thumbCache.delete(oldestKey);
  }
  thumbCache.set(key, { buffer, contentType, bytes: buffer.length });
  thumbCacheBytes += buffer.length;
}

/**
 * GET /api/storage/:id
 * Streams binary media directly from MongoDB GridFS with Range, ETag caching,
 * and optional responsive image resizing + WebP/AVIF transcoding (`?w=640&fmt=webp`).
 */
export const getFile = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : String(rawId || '');

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid media identifier format', 400);
      return;
    }

    const rawW = parseInt(String(req.query.w || ''), 10);
    const requestedWidth = ALLOWED_WIDTHS.has(rawW) ? rawW : 0;
    const rawFmt = String(req.query.fmt || '').trim().toLowerCase();
    const acceptHeader = String(req.headers.accept || '').toLowerCase();
    const requestedFormat: SupportedImageFormat | null =
      rawFmt === 'avif' || rawFmt === 'webp' || rawFmt === 'jpeg'
        ? rawFmt
        : requestedWidth > 0
        ? acceptHeader.includes('image/avif')
          ? 'avif'
          : acceptHeader.includes('image/webp')
          ? 'webp'
          : 'jpeg'
        : null;

    const variantSuffix =
      requestedWidth > 0 && requestedFormat ? `-w${requestedWidth}-${requestedFormat}` : '';
    const etag = `"${id}${variantSuffix}"`;
    const ifNoneMatch = req.headers['if-none-match'];
    if (
      typeof ifNoneMatch === 'string' &&
      ifNoneMatch
        .split(',')
        .map((t) => t.trim())
        .some((tag) => tag === etag || tag === `W/${etag}` || tag === '*')
    ) {
      res.setHeader('ETag', etag);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Access-Control-Allow-Origin', '*');
      if (variantSuffix) res.setHeader('Vary', 'Accept');
      res.status(304).end();
      return;
    }

    // Fast path for pre-transformed responsive thumbnail cache hits
    const cacheKey = variantSuffix ? `${id}${variantSuffix}` : '';
    if (cacheKey && req.method !== 'HEAD') {
      const cached = thumbCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', cached.contentType);
        res.setHeader('ETag', etag);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Vary', 'Accept');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Length', String(cached.bytes));
        res.status(200).send(cached.buffer);
        return;
      }
    }

    const objectId = new mongoose.Types.ObjectId(id);
    const bucket = await getGridFSBucket();
    const files = await bucket.find({ _id: objectId }).toArray();

    if (!files || files.length === 0) {
      sendError(res, 'Media file not found in storage', 404);
      return;
    }

    const file = files[0];
    const contentType = file.contentType || 'application/octet-stream';
    const fileSize = file.length;

    const canTransformImage =
      Boolean(variantSuffix) &&
      req.method === 'GET' &&
      contentType.startsWith('image/') &&
      !contentType.includes('gif') &&
      !contentType.includes('svg') &&
      fileSize <= 12 * 1024 * 1024 &&
      getSharp() !== null;

    if (canTransformImage) {
      try {
        const sharpFn = getSharp();
        const chunks: Buffer[] = [];
        await new Promise<void>((resolve, reject) => {
          const stream = bucket.openDownloadStream(objectId);
          stream.on('data', (c: Buffer) => chunks.push(c));
          stream.on('end', () => resolve());
          stream.on('error', (err: Error) => reject(err));
        });
        const rawBuffer = Buffer.concat(chunks);
        let pipeline = sharpFn(rawBuffer, { failOn: 'none' })
          .rotate()
          .resize({ width: requestedWidth, withoutEnlargement: true, fit: 'inside' });

        let outMime = 'image/jpeg';
        if (requestedFormat === 'avif') {
          pipeline = pipeline.avif({ quality: 58, effort: 2 });
          outMime = 'image/avif';
        } else if (requestedFormat === 'webp') {
          pipeline = pipeline.webp({ quality: 80 });
          outMime = 'image/webp';
        } else {
          pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true });
          outMime = 'image/jpeg';
        }

        const outBuffer: Buffer = await pipeline.toBuffer();
        setCachedThumb(cacheKey, outBuffer, outMime);

        res.setHeader('Content-Type', outMime);
        res.setHeader('ETag', etag);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Vary', 'Accept');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Content-Length', String(outBuffer.length));
        res.status(200).send(outBuffer);
        return;
      } catch {
        // Fall back to streaming the original asset intact if transform fails
      }
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('ETag', `"${id}"`);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range, If-None-Match');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, ETag');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename || 'media'}"`);

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', fileSize);
      res.status(200).end();
      return;
    }

    const rangeHeader = req.headers.range;
    if (rangeHeader && fileSize > 0) {
      const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
      if (match) {
        let start = match[1] ? parseInt(match[1], 10) : 0;
        let end = match[2] ? parseInt(match[2], 10) : fileSize - 1;

        if (isNaN(start) || start < 0) start = 0;
        if (isNaN(end) || end >= fileSize) end = fileSize - 1;

        if (start > end) {
          res.setHeader('Content-Range', `bytes */${fileSize}`);
          res.status(416).json({ success: false, message: 'Requested Range Not Satisfiable' });
          return;
        }

        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
        res.setHeader('Content-Length', chunkSize);

        const downloadStream = bucket.openDownloadStream(objectId, {
          start,
          end: end + 1,
        });

        downloadStream.on('error', (err) => {
          console.error('[Storage Stream Error]:', err.message);
          if (!res.headersSent) {
            sendError(res, 'Error streaming media', 500);
          }
        });

        downloadStream.pipe(res);
        return;
      }
    }

    res.status(200);
    res.setHeader('Content-Length', fileSize);

    const downloadStream = bucket.openDownloadStream(objectId);
    downloadStream.on('error', (err) => {
      console.error('[Storage Stream Error]:', err.message);
      if (!res.headersSent) {
        sendError(res, 'Error streaming media', 500);
      }
    });

    downloadStream.pipe(res);
  } catch (error: any) {
    console.error('[Storage Error]:', error);
    if (!res.headersSent) {
      sendError(res, error.message || 'Storage error', 500);
    }
  }
};

/**
 * GET /api/storage/meta/:id
 * Returns file metadata in JSON format.
 */
export const getFileMetadata = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : String(rawId || '');
    const meta = await getGridFSFileMetadata(id);
    if (!meta) {
      sendError(res, 'File metadata not found', 404);
      return;
    }
    res.status(200).json({
      success: true,
      data: {
        id: meta._id,
        filename: meta.filename,
        contentType: meta.contentType,
        length: meta.length,
        uploadDate: meta.uploadDate,
        metadata: meta.metadata,
      },
    });
  } catch (err: any) {
    sendError(res, err.message || 'Failed to retrieve metadata', 500);
  }
};
