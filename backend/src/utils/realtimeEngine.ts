import { Response } from 'express';
import Pusher from 'pusher';

const isPlaceholderValue = (val?: string): boolean => {
  if (!val) return true;
  const v = val.trim().toLowerCase();
  return !v || v.startsWith('your_') || v.includes('example') || v.includes('<');
};

let pusherInstance: Pusher | null = null;
if (
  !isPlaceholderValue(process.env.PUSHER_APP_ID) &&
  !isPlaceholderValue(process.env.PUSHER_KEY) &&
  !isPlaceholderValue(process.env.PUSHER_SECRET)
) {
  try {
    pusherInstance = new Pusher({
      appId: process.env.PUSHER_APP_ID!,
      key: process.env.PUSHER_KEY!,
      secret: process.env.PUSHER_SECRET!,
      cluster: process.env.PUSHER_CLUSTER || 'ap2',
      useTLS: true,
    });
    console.log('[Realtime] Pusher Channels initialized with authenticated private channels.');
  } catch (err: any) {
    console.warn('[Realtime] Could not initialize Pusher:', err.message);
  }
} else {
  console.log('[Realtime] Pusher credentials not configured; using authenticated SSE stream.');
}

export const getPusherInstance = () => pusherInstance;

export interface BackgroundTaskResult {
  scheduled: boolean;
  via: 'waitUntil' | 'node' | 'untracked-serverless';
  promise: Promise<void>;
}

let warnedMissingWaitUntil = false;

/**
 * Schedules non-critical background work so Vercel Serverless Functions keep it alive
 * after sending the HTTP response (via @vercel/request-context waitUntil when available),
 * while staying non-blocking on standard Node/Express servers.
 *
 * Returns `{ scheduled, via, promise }` so callers on serverless runtimes without
 * `waitUntil` can fall back to a bounded await instead of risking silent termination.
 */
export const runBackgroundTask = (
  task: Promise<unknown>,
  label = 'background'
): BackgroundTaskResult => {
  const safeTask: Promise<void> = Promise.resolve(task)
    .then(() => undefined)
    .catch((err: any) => {
      console.warn(`[Background:${label}] Non-fatal error:`, err?.message || err);
    });

  try {
    const reqCtxSymbol = Symbol.for('@vercel/request-context');
    const reqCtx = (globalThis as any)[reqCtxSymbol]?.get?.();
    if (reqCtx && typeof reqCtx.waitUntil === 'function') {
      reqCtx.waitUntil(safeTask);
      return { scheduled: true, via: 'waitUntil', promise: safeTask };
    }
  } catch {
    // Fall through to environment check below
  }

  if (!process.env.VERCEL) {
    return { scheduled: true, via: 'node', promise: safeTask };
  }

  if (!warnedMissingWaitUntil) {
    warnedMissingWaitUntil = true;
    console.warn(
      '[Background] @vercel/request-context waitUntil unavailable on this Vercel runtime; falling back to bounded inline await.'
    );
  }
  return { scheduled: false, via: 'untracked-serverless', promise: safeTask };
};

class RealtimeEngine {
  private clients: Map<string, Set<Response>> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  constructor() {
    if (!process.env.VERCEL) {
      this.startHeartbeat();
    }
  }

  private startHeartbeat(): void {
    if (this.heartbeatInterval) return;
    this.heartbeatInterval = setInterval(() => {
      this.clients.forEach((resSet) => {
        resSet.forEach((res) => {
          try {
            res.write(': heartbeat\n\n');
          } catch {
            // Client disconnected abruptly
          }
        });
      });
    }, 20000);
    if (this.heartbeatInterval && typeof this.heartbeatInterval.unref === 'function') {
      this.heartbeatInterval.unref();
    }
  }

  public registerClient(userId: string, res: Response): void {
    const key = userId.toString();
    if (!this.clients.has(key)) {
      this.clients.set(key, new Set());
    }
    this.clients.get(key)!.add(res);
    this.sendToClient(res, 'connected', { userId: key, timestamp: new Date().toISOString() });
  }

  public removeClient(userId: string, res: Response): void {
    const key = userId.toString();
    const resSet = this.clients.get(key);
    if (resSet) {
      resSet.delete(res);
      if (resSet.size === 0) {
        this.clients.delete(key);
      }
    }
  }

  public isUserOnline(userId: string): boolean {
    const set = this.clients.get(userId.toString());
    return !!set && set.size > 0;
  }

  public getOnlineUserIds(): string[] {
    return Array.from(this.clients.keys());
  }

  public sendToUser(userId: string, event: string, data: any): boolean {
    const targetId = userId.toString();

    // 1. Managed Serverless Delivery via authenticated Pusher Private Channel
    if (pusherInstance) {
      runBackgroundTask(
        pusherInstance.trigger(`private-user-${targetId}`, event, data),
        `pusher:${event}`
      );
    }

    // 2. Authenticated SSE delivery (Local development & long-lived server)
    const resSet = this.clients.get(targetId);
    if (!resSet || resSet.size === 0) {
      return !!pusherInstance;
    }

    resSet.forEach((res) => {
      this.sendToClient(res, event, data);
    });
    return true;
  }

  /**
   * Sends a realtime event to a user, delivering immediately to local SSE streams
   * and awaiting Pusher delivery up to `maxWaitMs` (keeping it alive via waitUntil
   * if Pusher takes longer) so fast chat ACKs are never stalled by third-party latency.
   */
  public async sendToUserAsync(
    userId: string,
    event: string,
    data: any,
    maxWaitMs = 350
  ): Promise<boolean> {
    const targetId = userId.toString();

    // 1. Immediate SSE delivery for connected local clients
    const resSet = this.clients.get(targetId);
    let deliveredSse = false;
    if (resSet && resSet.size > 0) {
      resSet.forEach((res) => {
        this.sendToClient(res, event, data);
      });
      deliveredSse = true;
    }

    // 2. Managed Pusher Private Channel delivery with bounded wait + background completion
    if (pusherInstance) {
      const triggerPromise = pusherInstance
        .trigger(`private-user-${targetId}`, event, data)
        .then(() => true)
        .catch((err) => {
          console.warn(
            `[Realtime] Pusher delivery error to private-user-${targetId}:`,
            err?.message || err
          );
          return false;
        });

      const bg = runBackgroundTask(triggerPromise, `pusher:${event}`);
      const effectiveWaitMs =
        bg.via === 'untracked-serverless' ? Math.max(maxWaitMs, 1500) : maxWaitMs;

      if (effectiveWaitMs > 0) {
        let timer: NodeJS.Timeout | undefined;
        try {
          await Promise.race([
            triggerPromise,
            new Promise<void>((resolve) => {
              timer = setTimeout(resolve, effectiveWaitMs);
              if (timer && typeof timer.unref === 'function') timer.unref();
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      }
      return true;
    }

    return deliveredSse;
  }

  public sendToCommunity(communityId: string, event: string, data: any): void {
    const commId = communityId.toString();

    if (pusherInstance) {
      pusherInstance.trigger(`private-community-${commId}`, event, data).catch((err) => {
        console.warn(`[Realtime] Pusher delivery error to private-community-${commId}:`, err.message);
      });
    }

    // Local SSE broadcast
    this.broadcast(`community:${commId}:${event}`, data);
  }

  public broadcast(event: string, data: any): void {
    if (pusherInstance) {
      pusherInstance.trigger('global-channel', event, data).catch((err) => {
        console.warn('[Realtime] Pusher broadcast error:', err.message);
      });
    }

    this.clients.forEach((resSet) => {
      resSet.forEach((res) => {
        this.sendToClient(res, event, data);
      });
    });
  }

  private sendToClient(res: Response, event: string, data: any): void {
    try {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
      if (typeof (res as any).flush === 'function') {
        (res as any).flush();
      }
    } catch {
      // Stream error handled on disconnect
    }
  }
}

export const realtimeEngine = new RealtimeEngine();
