import crypto from 'crypto';
import { Router, Request, Response } from 'express';
import { executeSchedulerTick } from '../utils/scheduler';
import { sendSuccess, sendError } from '../utils/responseHandler';

const router = Router();

const isPlaceholderSecret = (val: string): boolean => {
  const lower = val.toLowerCase();
  return (
    lower.startsWith('your_') ||
    lower.includes('example') ||
    lower.includes('placeholder') ||
    lower.includes('changeme')
  );
};

const timingSafeSecretEquals = (provided: string, expected: string): boolean => {
  const providedBuf = Buffer.from(provided, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
};

/**
 * Endpoint invoked by Vercel Cron (Authorization: Bearer <CRON_SECRET>)
 * or authorized administrative triggers.
 * Strictly requires CRON_SECRET and fails closed when unconfigured.
 */
const handleCronJob = async (req: Request, res: Response) => {
  try {
    const cronSecret = (process.env.CRON_SECRET || '').trim();
    if (!cronSecret || isPlaceholderSecret(cronSecret)) {
      console.error('[CronRoute] Blocked cron invocation: CRON_SECRET is not configured.');
      sendError(res, 'Cron scheduler authentication is not configured', 503);
      return;
    }

    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
    const providedToken = bearerMatch ? bearerMatch[1].trim() : '';

    if (!providedToken || !timingSafeSecretEquals(providedToken, cronSecret)) {
      sendError(res, 'Unauthorized: Invalid or missing CRON_SECRET', 401);
      return;
    }

    const forcedTimezone = (req.query.timezone as string) || undefined;
    const results = await executeSchedulerTick(forcedTimezone);

    sendSuccess(res, 'Scheduler cron executed successfully', {
      timestamp: new Date().toISOString(),
      ...results,
    });
  } catch (error: any) {
    console.error('[CronRoute] Error executing cron scheduler:', error.message);
    sendError(res, error.message || 'Internal cron error', 500);
  }
};

router.get('/habit-scheduler', handleCronJob);
router.post('/habit-scheduler', handleCronJob);

export default router;
