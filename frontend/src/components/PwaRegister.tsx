'use client';

import { useEffect } from 'react';

export function PwaRegister() {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    let activeRegistration: ServiceWorkerRegistration | null = null;

    const registerSw = () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          activeRegistration = registration;
          if (registration.waiting) {
            window.dispatchEvent(
              new CustomEvent('goreflexa_sw_update_waiting', {
                detail: { worker: registration.waiting },
              })
            );
          }
          registration.onupdatefound = () => {
            const installingWorker = registration.installing;
            if (installingWorker) {
              installingWorker.onstatechange = () => {
                if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  window.dispatchEvent(
                    new CustomEvent('goreflexa_sw_update_waiting', {
                      detail: { worker: installingWorker },
                    })
                  );
                }
              };
            }
          };
          registration.update().catch(() => {});
        })
        .catch((err) => {
          console.warn('[PWA] Service worker registration failed:', err);
        });
    };

    if (document.readyState === 'complete' || document.readyState === 'interactive') {
      registerSw();
    } else {
      window.addEventListener('load', registerSw, { once: true });
    }

    let lastSwUpdateAt = Date.now();
    const triggerUpdateCheck = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (now - lastSwUpdateAt < 300_000) return;
        lastSwUpdateAt = now;
        activeRegistration?.update().catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', triggerUpdateCheck);
    window.addEventListener('focus', triggerUpdateCheck);

    return () => {
      window.removeEventListener('load', registerSw);
      document.removeEventListener('visibilitychange', triggerUpdateCheck);
      window.removeEventListener('focus', triggerUpdateCheck);
    };
  }, []);

  return null;
}

export default PwaRegister;
