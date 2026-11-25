import api from './api';

export interface SubscriptionPricingTier {
  price: number;
  currency: string;
  durationMonths: number;
  label: string;
  billingRuleNote: string;
}

export interface SubscriptionStatus {
  status: 'unpaid' | 'active' | 'expired';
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
  isAdmin: boolean;
  isDeveloper?: boolean;
  isSuperAdmin?: boolean;
  isBypassed?: boolean;
  developmentTestMode?: boolean;
  role?: string;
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
  amount: number;
  currency: string;
  plan: string;
  status: 'created' | 'paid' | 'failed' | 'pending';
  isIntroductory: boolean;
  isRenewal: boolean;
  billingPeriod: string;
  billingRuleNote?: string;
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

  // Create Razorpay Order (₹99 for introductory 2-months, or ₹199 for monthly renewal)
  createPaymentOrder: async (isRenewal = false): Promise<{ success: boolean; data: PaymentOrderResponse }> => {
    const res = await api.post('/payment/create-order', { isRenewal });
    return res.data;
  },

  // Verify payment signature and activate subscription
  verifyPayment: async (payload: PaymentVerifyPayload): Promise<{ success: boolean; message: string; data?: any }> => {
    const res = await api.post('/payment/verify', payload);
    return res.data;
  },

  // Update configurable renewal method (manual or auto) with explicit consent
  updateRenewalConsent: async (payload: { autoRenewalConsent: boolean; renewalMethod?: 'manual' | 'auto' }): Promise<{ success: boolean; data: any }> => {
    const res = await api.post('/payment/renewal-consent', payload);
    return res.data;
  },

  // Record payment cancellation or failure at gateway
  recordPaymentFailure: async (orderId: string, reason?: string): Promise<{ success: boolean }> => {
    const res = await api.post('/payment/fail', { razorpay_order_id: orderId, reason });
    return res.data;
  },
};
