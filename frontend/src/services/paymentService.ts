import api from './api';

export interface SubscriptionPricingTier {
  price: number;
  currency: string;
  durationMonths: number;
  label: string;
  billingRuleNote: string;
}

export interface SubscriptionStatus {
  accountStatus: 'activated' | 'deactivated';
  isActivated: boolean;
  status: 'unpaid' | 'active' | 'expired';
  provider?: 'razorpay' | 'google_play' | null;
  plan: string;
  amountPaid: number;
  currency: string;
  startDate: string | null;
  endDate: string | null;
  introductoryOfferUsed: boolean;
  isIntroductoryActive: boolean;
  introductoryEndDate: string | null;
  nextBillingAmount: number;
  nextBillingDate: string | null;
  autoRenewalConsent: boolean;
  renewalMethod: 'manual' | 'auto';
  isExpired: boolean;
  daysRemaining: number;
  gatewayConfigured?: boolean;
  gatewayMode?: 'live' | 'sandbox' | 'live_pending_approval' | 'unconfigured';
  livePaymentsApproved?: boolean;
  playBillingConfigured?: boolean;
  playPackageName?: string;
  playProductId?: string;
  pricing: {
    introductory: SubscriptionPricingTier;
    regular: SubscriptionPricingTier;
  };
}

export interface PaymentOrderResponse {
  orderId: string;
  amount: number;
  amountInRupees: number;
  currency: string;
  keyId: string;
  gatewayMode?: 'sandbox' | 'live';
  platform?: 'web' | 'android';
  planName: string;
  isIntroductory: boolean;
  billingPeriod: string;
  billingRuleNote: string;
  user: {
    name: string;
    email: string;
  };
}

export interface PaymentVerifyPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
  autoRenewalConsent?: boolean;
}

export interface PaymentHistoryItem {
  _id: string;
  orderId: string;
  paymentId?: string;
  provider?: 'razorpay' | 'google_play';
  platform?: 'web' | 'android';
  environment?: 'sandbox' | 'live';
  amount: number;
  currency: string;
  plan: string;
  paymentMethod?: string | null;
  status: 'created' | 'paid' | 'failed' | 'pending' | 'cancelled' | 'expired' | 'refunded';
  refundStatus?: 'none' | 'initiated' | 'processed' | 'failed';
  refundId?: string | null;
  refundAmount?: number;
  refundedAt?: string | null;
  isIntroductory: boolean;
  isRenewal: boolean;
  billingPeriod: string;
  billingRuleNote?: string;
  failureReason?: string;
  subscriptionStartDate?: string;
  subscriptionEndDate?: string;
  createdAt: string;
}

export const paymentService = {
  // Fetch current user's subscription details, pricing, and next billing
  getSubscriptionStatus: async (): Promise<{ success: boolean; data: SubscriptionStatus }> => {
    const res = await api.get('/payment/status');
    return res.data;
  },

  // Fetch past payments and invoices
  getPaymentHistory: async (): Promise<{ success: boolean; data: { payments: PaymentHistoryItem[] } }> => {
    const res = await api.get('/payment/history');
    return res.data;
  },

  // Create Razorpay Order on backend for Web or Native Android app (₹99 intro 2-months, or ₹199 monthly renewal)
  createPaymentOrder: async (
    isRenewal = false,
    platform: 'web' | 'android' = 'web'
  ): Promise<{ success: boolean; data: PaymentOrderResponse }> => {
    const res = await api.post('/payment/create-order', { isRenewal, platform });
    return res.data;
  },

  // Verify web Razorpay payment signature and activate subscription
  verifyPayment: async (payload: PaymentVerifyPayload): Promise<{ success: boolean; message: string; data?: any }> => {
    const res = await api.post('/payment/verify', payload);
    return res.data;
  },

  // Verify Android Google Play Billing purchase token on backend and activate subscription
  verifyGooglePlayPurchase: async (payload: {
    purchaseToken: string;
    productId: string;
    packageName?: string;
  }): Promise<{ success: boolean; message: string; code?: string; data?: any }> => {
    const res = await api.post('/payment/google-play/verify', payload);
    return res.data;
  },

  // Update configurable renewal method (manual or auto) with explicit consent
  updateRenewalConsent: async (payload: { autoRenewalConsent: boolean; renewalMethod?: 'manual' | 'auto' }): Promise<{ success: boolean; data: any }> => {
    const res = await api.post('/payment/renewal-consent', payload);
    return res.data;
  },

  // Cancel future auto-renewal while preserving remaining paid validity
  cancelSubscriptionAutoRenewal: async (): Promise<{ success: boolean; message: string; data?: any }> => {
    const res = await api.post('/payment/cancel-subscription');
    return res.data;
  },

  // Record payment cancellation or failure at gateway
  recordPaymentFailure: async (
    orderId: string,
    reason?: string,
    status: 'failed' | 'cancelled' = 'failed'
  ): Promise<{ success: boolean }> => {
    const res = await api.post('/payment/fail', { razorpay_order_id: orderId, reason, status });
    return res.data;
  },
};
