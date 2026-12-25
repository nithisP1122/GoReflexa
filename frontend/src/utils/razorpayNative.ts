'use client';

export interface NativeRazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  retry?: {
    enabled?: boolean;
    max_count?: number;
  };
}

export interface NativeRazorpayEventDetail {
  type: 'success' | 'cancelled' | 'failed';
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  orderId?: string;
  code?: number;
  message?: string;
}

function getNativeBridge(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).GoReflexaNative || null;
}

export function isNativeRazorpayAvailable(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openRazorpayCheckout !== 'function') return false;
  try {
    if (typeof bridge.isRazorpayCheckoutAvailable === 'function') {
      return Boolean(bridge.isRazorpayCheckoutAvailable());
    }
    return true;
  } catch {
    return false;
  }
}

export function openNativeRazorpayCheckout(options: NativeRazorpayOptions): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openRazorpayCheckout !== 'function') return false;
  try {
    const result = bridge.openRazorpayCheckout(JSON.stringify(options));
    // Native bridge returns true on modern APK; undefined only on legacy void bridge; null indicates detached bridge
    return result === true || result === undefined;
  } catch {
    return false;
  }
}

export function subscribeNativeRazorpayEvents(
  listener: (detail: NativeRazorpayEventDetail) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (evt: Event) => {
    const custom = evt as CustomEvent<NativeRazorpayEventDetail>;
    if (custom?.detail) {
      listener(custom.detail);
    }
  };
  window.addEventListener('goreflexa_razorpay_event', handler);
  return () => window.removeEventListener('goreflexa_razorpay_event', handler);
}
