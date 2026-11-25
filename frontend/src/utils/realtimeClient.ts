import Pusher from 'pusher-js';
import { resolveApiBaseUrl } from '../services/api';

export interface RealtimeSubscription {
  on: (event: string, callback: (data: any) => void) => void;
  off: (event: string, callback?: (data: any) => void) => void;
  disconnect: () => void;
}

const isRealConfigValue = (val?: string): boolean => {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (/^your_/i.test(trimmed)) return false;
  if (/example|placeholder|changeme|<.+>/i.test(trimmed)) return false;
  return true;
};

const getRealtimeApiBase = (): string => {
  const envUrl = process.env.NEXT_PUBLIC_API_URL;
  if (envUrl && !envUrl.includes('localhost')) {
    return resolveApiBaseUrl(envUrl);
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'app.goreflexa.com' ||
      window.location.hostname.endsWith('goreflexa.com'))
  ) {
    return 'https://api.goreflexa.com/api';
  }
  return resolveApiBaseUrl(envUrl || 'http://localhost:5000/api');
};

type EventCallback = (data: any) => void;

interface SharedBus {
  key: string;
  refCount: number;
  listeners: Map<string, Set<EventCallback>>;
  eventSource: EventSource | null;
  pusher: Pusher | null;
  channel: any;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  closed: boolean;
  boundSseEvents: Set<string>;
}

const KNOWN_EVENTS = [
  'connected',
  'call_incoming',
  'call_accepted',
  'call_rejected',
  'call_ended',
  'call_renegotiate',
  'ice_candidate',
  'new_message',
  'messages_read',
  'message_deleted',
  'message_reaction',
  'typing',
  'new_notification',
  'alarm_triggered',
  'user_status',
];

const sharedBuses = new Map<string, SharedBus>();

function emitToBus(bus: SharedBus, event: string, data: any) {
  const set = bus.listeners.get(event);
  if (!set || set.size === 0) return;
  for (const cb of Array.from(set)) {
    try {
      cb(data);
    } catch (err) {
      console.error(`[RealtimeClient] Error in handler for "${event}":`, err);
    }
  }
}

function attachSseListener(bus: SharedBus, event: string) {
  if (!bus.eventSource || bus.boundSseEvents.has(event)) return;
  bus.boundSseEvents.add(event);
  bus.eventSource.addEventListener(event, (e: any) => {
    let parsed: any = e.data;
    try {
      parsed = JSON.parse(e.data);
    } catch {
      // keep raw string
    }
    emitToBus(bus, event, parsed);
  });
}

function connectSse(bus: SharedBus, token: string, attempt = 0) {
  if (bus.closed || typeof window === 'undefined' || !('EventSource' in window)) return;
  if (bus.eventSource) {
    try {
      bus.eventSource.close();
    } catch {
      // ignore
    }
    bus.eventSource = null;
  }
  bus.boundSseEvents.clear();

  const apiBase = getRealtimeApiBase();
  const sseUrl = `${apiBase}/realtime/events?token=${encodeURIComponent(token)}`;
  const es = new EventSource(sseUrl);
  bus.eventSource = es;

  // Bind all known events + any dynamically registered events
  const eventsToBind = Array.from(new Set([...KNOWN_EVENTS, ...Array.from(bus.listeners.keys())]));
  for (const ev of eventsToBind) {
    attachSseListener(bus, ev);
  }

  es.onopen = () => {
    attempt = 0;
  };

  es.onerror = () => {
    if (bus.closed) return;
    try {
      es.close();
    } catch {
      // ignore
    }
    bus.eventSource = null;
    if (bus.reconnectTimer) clearTimeout(bus.reconnectTimer);
    const delay = Math.min(15000, 1000 * Math.pow(1.6, Math.min(attempt, 6)));
    bus.reconnectTimer = setTimeout(() => {
      if (!bus.closed && bus.refCount > 0) {
        const freshToken = localStorage.getItem('token') || token;
        if (freshToken) {
          connectSse(bus, freshToken, attempt + 1);
        }
      }
    }, delay);
  };
}

function getOrCreateBus(userId: string, token: string): SharedBus {
  const key = `${userId}:${token.slice(-12)}`;
  const existing = sharedBuses.get(key);
  if (existing && !existing.closed) {
    existing.refCount += 1;
    return existing;
  }

  const bus: SharedBus = {
    key,
    refCount: 1,
    listeners: new Map(),
    eventSource: null,
    pusher: null,
    channel: null,
    reconnectTimer: null,
    closed: false,
    boundSseEvents: new Set(),
  };

  const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
  const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER || 'ap2';

  if (isRealConfigValue(pusherKey) && typeof window !== 'undefined') {
    const apiBase = getRealtimeApiBase();
    const pusher = new Pusher(pusherKey!.trim(), {
      cluster: pusherCluster,
      forceTLS: true,
      authEndpoint: `${apiBase}/realtime/pusher/auth`,
      auth: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    });
    const channelName = `private-user-${userId}`;
    const channel = pusher.subscribe(channelName);

    // Bind global event dispatcher on channel
    channel.bind_global((eventName: string, data: any) => {
      if (!eventName.startsWith('pusher:')) {
        emitToBus(bus, eventName, data);
      }
    });

    bus.pusher = pusher;
    bus.channel = channel;
  } else if (typeof window !== 'undefined' && 'EventSource' in window) {
    connectSse(bus, token);
  }

  sharedBuses.set(key, bus);
  return bus;
}

function releaseBus(bus: SharedBus) {
  bus.refCount = Math.max(0, bus.refCount - 1);
  if (bus.refCount > 0) return;

  bus.closed = true;
  if (bus.reconnectTimer) {
    clearTimeout(bus.reconnectTimer);
    bus.reconnectTimer = null;
  }
  if (bus.eventSource) {
    try {
      bus.eventSource.close();
    } catch {
      // ignore
    }
    bus.eventSource = null;
  }
  if (bus.pusher) {
    try {
      bus.channel?.unbind_all();
      bus.pusher.disconnect();
    } catch {
      // ignore
    }
    bus.pusher = null;
    bus.channel = null;
  }
  bus.listeners.clear();
  sharedBuses.delete(bus.key);
}

/**
 * Universal Realtime Client for GoReflexa.
 * Shares one authenticated Pusher private channel (or auto-reconnecting SSE stream) per user session.
 */
export const createRealtimeSubscription = (
  userId: string,
  token?: string | null
): RealtimeSubscription => {
  if (typeof window === 'undefined' || !userId || !token) {
    return {
      on: () => {},
      off: () => {},
      disconnect: () => {},
    };
  }

  const bus = getOrCreateBus(userId, token);
  const localBindings: Array<{ event: string; callback: EventCallback }> = [];
  let disconnected = false;

  return {
    on: (event: string, callback: EventCallback) => {
      if (disconnected) return;
      if (!bus.listeners.has(event)) {
        bus.listeners.set(event, new Set());
      }
      bus.listeners.get(event)!.add(callback);
      localBindings.push({ event, callback });

      // Ensure SSE EventSource is subscribed to custom events added after connect
      if (bus.eventSource) {
        attachSseListener(bus, event);
      }
    },
    off: (event: string, callback?: EventCallback) => {
      const set = bus.listeners.get(event);
      if (!set) return;
      if (callback) {
        set.delete(callback);
      } else {
        set.clear();
      }
    },
    disconnect: () => {
      if (disconnected) return;
      disconnected = true;
      for (const { event, callback } of localBindings) {
        bus.listeners.get(event)?.delete(callback);
      }
      localBindings.length = 0;
      releaseBus(bus);
    },
  };
};
