import { Capacitor } from '@capacitor/core';

export interface PlayPricingPhase {
  formattedPrice: string;
  priceCurrencyCode: string;
  priceAmountMicros: number;
  billingPeriod: string;
  billingCycleCount: number;
  recurrenceMode: number;
}

export interface PlaySubscriptionOffer {
  basePlanId: string;
  offerId: string;
  offerToken: string;
  pricingPhases: PlayPricingPhase[];
}

export interface PlayProductDetails {
  productId: string;
  title: string;
  name: string;
  description: string;
  offers: PlaySubscriptionOffer[];
}

export interface PlayPurchaseRecord {
  productId: string;
  purchaseToken: string;
  orderId: string;
  packageName: string;
  purchaseTime: number;
  purchaseState: number; // 1 = PURCHASED, 2 = PENDING
  isAcknowledged: boolean;
  isAutoRenewing: boolean;
}

export interface PlayBillingEvent {
  type:
    | 'products_loaded'
    | 'purchase_updated'
    | 'purchases_queried'
    | 'purchase_cancelled'
    | 'already_owned'
    | 'purchase_acknowledged'
    | 'purchase_error'
    | 'billing_unavailable'
    | 'product_not_found'
    | 'offer_unavailable';
  billingAvailable?: boolean;
  responseCode?: number;
  message?: string;
  products?: PlayProductDetails[];
  purchase?: PlayPurchaseRecord;
  purchases?: PlayPurchaseRecord[];
  ok?: boolean;
}

const getBridge = (): any => {
  if (typeof window === 'undefined') return null;
  return (window as any).GoReflexaNative || null;
};

/**
 * Returns true when running inside the GoReflexa Android app.
 * Per Google Play policy, Android apps distributed on Google Play must use
 * Google Play Billing rather than direct third-party web checkout (Razorpay).
 */
export const isAndroidPlayBillingPlatform = (): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      return true;
    }
  } catch {}
  const bridge = getBridge();
  return Boolean(bridge && typeof bridge.isGooglePlayBillingAvailable === 'function' && bridge.isGooglePlayBillingAvailable());
};

export const loadPlaySubscriptionProducts = (productIds: string[]): boolean => {
  const bridge = getBridge();
  if (!bridge || typeof bridge.loadPlaySubscriptionProducts !== 'function') return false;
  try {
    bridge.loadPlaySubscriptionProducts(JSON.stringify(productIds));
    return true;
  } catch {
    return false;
  }
};

export const launchPlaySubscriptionPurchase = (
  productId: string,
  offerToken?: string,
  obfuscatedUserId?: string
): boolean => {
  const bridge = getBridge();
  if (!bridge || typeof bridge.launchPlaySubscriptionPurchase !== 'function') return false;
  try {
    bridge.launchPlaySubscriptionPurchase(productId, offerToken || '', obfuscatedUserId || '');
    return true;
  } catch {
    return false;
  }
};

export const queryPlayActivePurchases = (): boolean => {
  const bridge = getBridge();
  if (!bridge || typeof bridge.queryPlayActivePurchases !== 'function') return false;
  try {
    bridge.queryPlayActivePurchases();
    return true;
  } catch {
    return false;
  }
};

export const acknowledgePlayPurchase = (purchaseToken: string): boolean => {
  const bridge = getBridge();
  if (!bridge || typeof bridge.acknowledgePlayPurchase !== 'function') return false;
  try {
    bridge.acknowledgePlayPurchase(purchaseToken);
    return true;
  } catch {
    return false;
  }
};

export const openPlaySubscriptionManagement = (productId?: string): void => {
  const bridge = getBridge();
  if (bridge && typeof bridge.openPlaySubscriptionManagement === 'function') {
    try {
      bridge.openPlaySubscriptionManagement(productId || '');
      return;
    } catch {}
  }
  if (typeof window !== 'undefined') {
    window.open('https://play.google.com/store/account/subscriptions', '_blank', 'noopener,noreferrer');
  }
};

export const subscribePlayBillingEvents = (
  listener: (event: PlayBillingEvent) => void
): (() => void) => {
  if (typeof window === 'undefined') return () => {};
  const handler = (evt: Event) => {
    const custom = evt as CustomEvent<PlayBillingEvent>;
    if (custom?.detail) {
      listener(custom.detail);
    }
  };
  window.addEventListener('goreflexa_play_billing_event', handler as EventListener);
  return () => {
    window.removeEventListener('goreflexa_play_billing_event', handler as EventListener);
  };
};
