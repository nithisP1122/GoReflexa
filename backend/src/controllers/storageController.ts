import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { getGridFSBucket, getGridFSFileMetadata } from '../utils/gridfsStorage';
import { sendError } from '../utils/responseHandler';

/**
 * GET /api/storage/:id
 * Streams binary media directly from MongoDB GridFS with Range and caching support.
 */
export const getFile = async (req: Request, res: Response): Promise<void> => {
  try {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : String(rawId || '');

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      sendError(res, 'Invalid media identifier format', 400);
      return;
    }

    // Fast 304 Not Modified path: GridFS files are content-immutable per ObjectId,
    // so warm browser/WebView cache revalidation avoids MongoDB metadata + chunk reads entirely.
    const etag = `"${id}"`;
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
      res.status(304).end();
      return;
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

    // Standard media headers
    res.setHeader('Content-Type', contentType);
    res.setHeader('ETag', etag);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range, If-None-Match');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges, ETag');
    res.setHeader('Content-Disposition', `inline; filename="${file.filename || 'media'}"`);

    // Handle HEAD request (inspect headers without body)
    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', fileSize);
      res.status(200).end();
      return;
    }

    // Handle HTTP Range requests for video/audio seeking and mobile streaming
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

    // Full content response (200 OK)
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
