// GoReflexa Service Worker for Cross-Platform Web Push (Windows Chrome/Edge & iOS Safari PWA)
const CACHE_NAME = 'goreflexa-static-v13';

const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
  '/apple-touch-icon.png',
  '/logo-full.png',
  '/logo-emblem.png',
  '/icon.svg',
];

self.addEventListener('install', (event) => {
  const hasActiveWorker = Boolean(self.registration && self.registration.active);
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('[SW] Pre-caching warning:', err);
      });
    })
  );
  // First-time install can activate immediately; updates wait until user confirms or app reloads cleanly
  if (!hasActiveWorker) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME && key !== 'goreflexa-push-diag-v1') {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Safe Caching Fetch Handler:
// NEVER cache API responses, private user data, authorization headers, or upload requests.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // 1. Only process GET requests; POST, PUT, DELETE, PATCH always go to network
  if (req.method !== 'GET') {
    return;
  }

  // 2. Strict bypass: version manifest, SW script, API endpoints, WebSocket, Pusher, WebRTC, Media uploads
  if (
    url.pathname === '/version.json' ||
    url.pathname === '/sw.js' ||
    url.pathname.startsWith('/api') ||
    url.hostname.includes('api.goreflexa.com') ||
    url.pathname.includes('/socket.io') ||
    url.hostname.includes('pusher.com') ||
    url.pathname.includes('/companion-verify') ||
    req.headers.has('Authorization')
  ) {
    return; // Pass through directly to network
  }

  // 3. Static assets: Cache-First with network background refresh (Stale-While-Revalidate)
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.css') ||
    url.pathname.endsWith('.js');

  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetchPromise = fetch(req)
          .then((networkRes) => {
            if (networkRes && networkRes.status === 200) {
              const resClone = networkRes.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
            }
            return networkRes;
          })
          .catch(() => cached);

        return cached || fetchPromise;
      })
    );
    return;
  }

  // 4. HTML Navigation: Network-First with cached fallback
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => {
        return caches.match(req).then((cached) => {
          return cached || caches.match('/');
        });
      })
    );
  }
});

// Handle explicit SKIP_WAITING from WebUpdateNotification
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Handle incoming Web Push notifications from backend
self.addEventListener('push', (event) => {
  let data = {};
  if (event.data) {
    try {
      data = event.data.json();
    } catch (e) {
      data = { title: 'GoReflexa Notification', body: event.data.text() };
    }
  }

  const title = data.title || 'GoReflexa';
  const notificationData = data.data || { url: '/dashboard' };
  const notifType =
    notificationData.type || notificationData.notificationType || data.type || '';
  const isIncomingCall =
    notifType === 'incoming_call' ||
    notifType === 'voice_call' ||
    notifType === 'video_call';
  const isMissedCall = notifType === 'missed_call';

  const isAlarm = notifType === 'alarm';

  let actions = isMissedCall ? [] : data.actions || [];
  if (isIncomingCall && (!actions || actions.length === 0)) {
    actions = [
      { action: 'answer', title: 'Answer' },
      { action: 'reject', title: 'Decline' },
    ];
  } else if (isAlarm && (!actions || actions.length === 0)) {
    actions = [
      { action: 'snooze', title: 'Snooze 5m' },
      { action: 'dismiss', title: 'Dismiss' },
    ];
  }

  const options = {
    body: data.body || 'You have an update from GoReflexa.',
    icon: data.icon || '/icon-192.png',
    badge: data.badge || '/icon-192.png',
    image: data.image,
    tag:
      data.tag ||
      (notificationData.callId
        ? `call-${notificationData.callId}`
        : notificationData.conversationId
        ? `chat-${notificationData.conversationId}`
        : 'goreflexa-push'),
    renotify: true,
    silent: data.silent === true,
    data: notificationData,
    vibrate:
      data.vibrate ||
      (isIncomingCall
        ? [300, 200, 300, 200, 500]
        : isAlarm
        ? [400, 200, 400, 200, 600]
        : [120, 60, 120]),
    requireInteraction: isMissedCall
      ? false
      : !!data.requireInteraction || isIncomingCall || isAlarm,
    actions: actions,
  };
  if (data.sound) {
    options.sound = data.sound;
  }

  event.waitUntil(
    (async () => {
      // Record real push event receipt metadata in SW CacheStorage for diagnostics (no secrets)
      try {
        const logCache = await caches.open('goreflexa-push-diag-v1');
        const prevRes = await logCache.match('/__push_receipts__');
        const prevList = prevRes ? await prevRes.json().catch(() => []) : [];
        const entry = {
          title,
          body: options.body,
          tag: options.tag,
          type: notifType,
          silent: options.silent,
          sound: options.sound || null,
          url: notificationData.url || null,
          receivedAt: new Date().toISOString(),
        };
        const nextList = [...prevList.slice(-19), entry];
        await logCache.put(
          '/__push_receipts__',
          new Response(JSON.stringify(nextList), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      } catch {}

      const windowClients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const convId = notificationData.conversationId;
      const senderId = notificationData.senderId;
      const isChatPush =
        notificationData.type === 'chat_message' || data.type === 'message';

      const isActivelyViewing = windowClients.some((client) => {
        const isFocused = client.focused || client.visibilityState === 'visible';
        if (!isFocused) return false;
        const url = client.url || '';
        if (convId && url.includes(convId)) return true;
        if (senderId && url.includes(`user=${senderId}`)) return true;
        return false;
      });

      if (isActivelyViewing && isChatPush) {
        return;
      }

      return self.registration.showNotification(title, options);
    })()
  );
});

// Handle browser-initiated push subscription rotation cleanly
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'PUSH_SUBSCRIPTION_CHANGED' });
        });
      })
      .catch(() => {})
  );
});

// Handle notification clicks & action buttons
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const action = event.action;
  const notifData = event.notification.data || {};
  const callId = notifData.callId;
  const roomId = notifData.roomId;
  const isGroupCall = notifData.isGroupCall === 'true' || Boolean(roomId);

  if (action === 'reject') {
    if (isGroupCall && roomId) {
      event.waitUntil(
        fetch(`/api/calls/group/${roomId}/decline`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }).catch(() => {})
      );
    } else if (callId) {
      event.waitUntil(
        fetch('/api/calls/reject', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callId, reason: 'declined' }),
        }).catch((err) => console.warn('[SW] Reject call error:', err))
      );
    }
    return;
  }

  let targetPath = notifData.url || '/messages';
  if (action === 'answer') {
    if (isGroupCall && roomId) {
      targetPath = `/messages?groupRoomId=${roomId}&action=join`;
    } else if (callId) {
      targetPath = `/messages?callId=${callId}&action=answer`;
    }
  } else if ((action === 'snooze' || action === 'dismiss') && notifData.alarmId) {
    targetPath = `/habits?panel=alarms&alarmId=${notifData.alarmId}&alarmAction=${action}`;
  }
  const resolvedUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (let i = 0; i < windowClients.length; i++) {
          const client = windowClients[i];
          if ('focus' in client) {
            if ('navigate' in client) {
              return client.navigate(resolvedUrl).then(() => client.focus()).catch(() => client.focus());
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(resolvedUrl);
        }
      })
  );
});
