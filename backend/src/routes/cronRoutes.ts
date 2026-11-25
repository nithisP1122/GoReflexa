import { Router, Request, Response } from 'express';
import { executeSchedulerTick } from '../utils/scheduler';
import { sendSuccess, sendError } from '../utils/responseHandler';

const router = Router();

/**
 * Endpoint invoked by Vercel Cron (schedule: "* / 10 * * * *")
 * or manual administrative trigger.
 * Protected by CRON_SECRET token.
 */
const handleCronJob = async (req: Request, res: Response) => {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = req.headers.authorization;
    const isVercelCron = !!req.headers['x-vercel-cron'];

    if (cronSecret) {
      const token = authHeader?.replace(/^Bearer\s+/i, '');
      if (token !== cronSecret && !isVercelCron) {
        sendError(res, 'Unauthorized: Invalid CRON_SECRET', 401);
        return;
      }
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
