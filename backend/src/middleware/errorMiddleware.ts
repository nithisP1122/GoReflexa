import { Request, Response, NextFunction } from 'express';
import { sendError } from '../utils/responseHandler';

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';

  // Multer error handling (file size limits, unexpected fields)
  if (err.name === 'MulterError' || err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'File exceeds the maximum upload limit of 15MB. Please choose a smaller image or video.';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = `Unexpected upload form field: ${err.field}. Please check your upload request.`;
    } else {
      message = `Upload validation failed: ${err.message}`;
    }
  }

  // Multer file filter rejection
  if (err.message && err.message.includes('Unsupported file format')) {
    statusCode = 400;
    message = err.message;
  }

  // Mongoose duplicate key
  if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyValue || {})[0] || 'record';
    message = `A ${field} with this value already exists or was already recorded for this period.`;
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    const details = Object.values(err.errors || {}).map((e: any) => e.message);
    message = details.join(', ');
  }

  // CastError (invalid ObjectId)
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Resource not found with specified identifier: ${err.value}`;
  }

  console.error(`[Error Handler] ${req.method} ${req.originalUrl}:`, err);

  const origin = req.headers.origin as string;
  if (origin && !res.getHeader('Access-Control-Allow-Origin')) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }

  sendError(res, message, statusCode, process.env.NODE_ENV === 'development' ? err.stack : undefined);
};
