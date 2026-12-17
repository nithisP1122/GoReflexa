import { Request, Response } from 'express';
import crypto from 'crypto';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { User } from '../models/User';
import { Payment } from '../models/Payment';
import { Notification } from '../models/Notification';
import { sendSuccess, sendError } from '../utils/responseHandler';
import {
  evaluateAccountActivation,
  isDeveloperBypassUser,
} from '../config/developerBypass';
import {
  getGooglePlayBillingConfig,
  verifyGooglePlaySubscriptionPurchase,
  acknowledgeGooglePlaySubscription,
  verifyGooglePlayRtdnToken,
  parseGooglePlayRtdnPayload,
  VerifiedGooglePlaySubscription,
} from '../config/googlePlayBilling';

// GoReflexa Subscription Pricing Structure (INR)
export const INTRODUCTORY_PRICE = 99; // ₹99 total for first 2 months
export const INTRODUCTORY_PAISE = 9900;
export const INTRODUCTORY_DAYS = 60; // 2 months validity

export const REGULAR_PRICE = 199; // ₹199 per month thereafter
export const REGULAR_PAISE = 19900;
export const REGULAR_DAYS = 30; // 1 month validity

export const SUBSCRIPTION_PLAN_NAME = 'GoReflexa Pro Membership';

export const getRazorpayConfig = () => {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const livePaymentsApproved = process.env.RAZORPAY_ALLOW_LIVE_PAYMENTS === 'true';
  const isPlaceholder = (v: string) =>
    !v ||
    v.toLowerCase().includes('placeholder') ||
    v.toLowerCase().includes('your_') ||
    v === 'rzp_test_GoReflexa2026' ||
    v === 'GoReflexa_Secret_2026_xyz';

  const hasValidPair = !isPlaceholder(keyId) && !isPlaceholder(keySecret);
  const isLiveKey = hasValidPair && keyId.startsWith('rzp_live_');
  // Keep test mode enforced until the account holder completes Razorpay verification & explicitly approves live payments
  const liveBlocked = isLiveKey && !livePaymentsApproved;
  const configured = hasValidPair && !liveBlocked;
  const mode: 'live' | 'sandbox' | 'live_pending_approval' | 'unconfigured' = !hasValidPair
    ? 'unconfigured'
    : liveBlocked
    ? 'live_pending_approval'
    : isLiveKey
    ? 'live'
    : 'sandbox';

  return {
    keyId,
    keySecret,
    webhookSecret: isPlaceholder(webhookSecret) ? '' : webhookSecret,
    configured,
    liveBlocked,
    livePaymentsApproved,
    mode,
  };
};

const timingSafeHexEqual = (a: string, b: string): boolean => {
  if (!a || !b || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
};

/**
 * Cryptographically verifies Razorpay Checkout payment signature (HMAC-SHA256).
 * Strictly rejects any missing secret, invalid signature, or simulated/fake signature.
 */
export const verifyRazorpayCheckoutSignature = (
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean => {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return timingSafeHexEqual(expected, signature.trim());
};

/**
 * Cryptographically verifies Razorpay Webhook raw payload signature (HMAC-SHA256).
 */
export const verifyRazorpayWebhookSignature = (
  rawBody: Buffer | string,
  signature: string,
  webhookSecret: string
): boolean => {
  if (!rawBody || !signature || !webhookSecret) return false;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');
  return timingSafeHexEqual(expected, signature.trim());
};

/**
 * Computes new subscription start & end dates cleanly (extending active paid periods,
 * or starting fresh for unpaid/expired accounts).
 */
export const computeSubscriptionWindow = (params: {
  existingStatus?: string;
  existingStartDate?: Date | null;
  existingEndDate?: Date | null;
  isIntroductory: boolean;
  now?: Date;
}): { startDate: Date; endDate: Date; durationDays: number } => {
  const now = params.now || new Date();
  const durationDays = params.isIntroductory ? INTRODUCTORY_DAYS : REGULAR_DAYS;
  const existingEndMs = params.existingEndDate ? new Date(params.existingEndDate).getTime() : 0;

  if (params.existingStatus === 'active' && existingEndMs > now.getTime()) {
    return {
      startDate: params.existingStartDate || now,
      endDate: new Date(existingEndMs + durationDays * 24 * 60 * 60 * 1000),
      durationDays,
    };
  }

  return {
    startDate: now,
    endDate: new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000),
    durationDays,
  };
};

const PRICING_SUMMARY = {
  introductory: {
    price: INTRODUCTORY_PRICE,
    currency: 'INR',
    durationMonths: 2,
    label: '₹99 Total for First 2 Months',
    billingRuleNote: '₹99 one-time payment for the initial 2-month period.',
  },
  regular: {
    price: REGULAR_PRICE,
    currency: 'INR',
    durationMonths: 1,
    label: '₹199 / Month Thereafter',
    billingRuleNote: 'Applies after the 2-month introductory period.',
  },
};

/**
 * GET /api/payment/status
 * Returns verified backend account activation & subscription status, pricing, and gateway readiness.
 */
export const getSubscriptionStatus = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.user!._id);
    if (!user) {
      sendError(res, 'User account not found', 404);
      return;
    }

    const rzpCfg = getRazorpayConfig();
    const playCfg = getGooglePlayBillingConfig();
    const activation = evaluateAccountActivation(user);

    // Sync expired status in DB if subscription end date passed
    if (activation.isExpired && user.subscriptionStatus !== 'expired') {
      user.subscriptionStatus = 'expired';
      await user.save();
    }

    if (activation.isDeveloperBypass) {
      sendSuccess(res, 'Subscription status retrieved', {
        accountStatus: 'activated',
        isActivated: true,
        status: 'active',
        provider: user.subscriptionProvider || null,
        plan: SUBSCRIPTION_PLAN_NAME,
        amountPaid: 0,
        currency: 'INR',
        startDate: user.subscriptionStartDate || user.createdAt || null,
        endDate: null,
        introductoryOfferUsed: true,
        isIntroductoryActive: false,
        introductoryEndDate: null,
        nextBillingAmount: 0,
        nextBillingDate: null,
        autoRenewalConsent: false,
        renewalMethod: 'manual',
        isExpired: false,
        daysRemaining: 0,
        gatewayConfigured: rzpCfg.configured,
        gatewayMode: rzpCfg.mode,
        livePaymentsApproved: rzpCfg.livePaymentsApproved,
        playBillingConfigured: playCfg.configured,
        playPackageName: playCfg.packageName,
        playProductId: playCfg.productId,
        pricing: PRICING_SUMMARY,
      });
      return;
    }

    const now = new Date();
    let daysRemaining = 0;
    if (activation.hasActiveSubscription && user.subscriptionEndDate) {
      const diffMs = new Date(user.subscriptionEndDate).getTime() - now.getTime();
      daysRemaining = diffMs > 0 ? Math.ceil(diffMs / (1000 * 60 * 60 * 24)) : 0;
    }

    const isIntroductoryActive = Boolean(
      activation.hasActiveSubscription &&
        user.introductoryEndDate &&
        new Date(user.introductoryEndDate).getTime() >= now.getTime()
    );

    sendSuccess(res, 'Subscription status retrieved', {
      accountStatus: activation.accountStatus,
      isActivated: activation.isActivated,
      status: activation.effectiveSubscriptionStatus,
      provider: user.subscriptionProvider || null,
      plan: user.subscriptionPlan || SUBSCRIPTION_PLAN_NAME,
      amountPaid: user.subscriptionPrice || INTRODUCTORY_PRICE,
      currency: user.subscriptionCurrency || 'INR',
      startDate: user.subscriptionStartDate || null,
      endDate: user.subscriptionEndDate || null,
      introductoryOfferUsed: Boolean(user.introductoryOfferUsed),
      isIntroductoryActive,
      introductoryEndDate: user.introductoryEndDate || null,
      nextBillingAmount: REGULAR_PRICE,
      nextBillingDate: user.subscriptionEndDate || null,
      autoRenewalConsent: Boolean(user.autoRenewalConsent),
      renewalMethod: user.renewalMethod || 'manual',
      isExpired: activation.isExpired,
      daysRemaining,
      gatewayConfigured: rzpCfg.configured,
      gatewayMode: rzpCfg.mode,
      livePaymentsApproved: rzpCfg.livePaymentsApproved,
      playBillingConfigured: playCfg.configured,
      playPackageName: playCfg.packageName,
      playProductId: playCfg.productId,
      pricing: PRICING_SUMMARY,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve subscription status', 500);
  }
};

/**
 * GET /api/payment/history
 * Returns authenticated user's payment transaction history.
 */
export const getPaymentHistory = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const payments = await Payment.find({ user: user._id })
      .sort({ createdAt: -1 })
      .select('-signature')
      .lean();

    sendSuccess(res, 'Payment history retrieved', { payments });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to retrieve payment history', 500);
  }
};

/**
 * POST /api/payment/create-order
 * Creates a real Razorpay order (sandbox/test or live based on configured backend credentials).
 * Never invents fake gateway credentials or allows unverified payment bypass.
 */
export const createPaymentOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const dbUser = await User.findById(user._id);
    if (!dbUser) {
      sendError(res, 'User not found', 404);
      return;
    }

    if (isDeveloperBypassUser(dbUser)) {
      sendError(res, 'Your account already has active full access and does not require payment.', 400);
      return;
    }

    // Google Play Policy Compliance: Android Play Store builds must use Google Play Billing, never direct Razorpay Checkout
    const reqPlatform = String(req.body?.platform || req.headers?.['x-goreflexa-platform'] || 'web').toLowerCase();
    if (reqPlatform === 'android' || reqPlatform === 'android-play') {
      res.status(400).json({
        success: false,
        code: 'PLAY_BILLING_REQUIRED',
        message: 'Android subscriptions distributed through Google Play must use Google Play Billing.',
      });
      return;
    }

    const rzpCfg = getRazorpayConfig();
    if (rzpCfg.liveBlocked) {
      res.status(503).json({
        success: false,
        code: 'LIVE_PAYMENTS_NOT_APPROVED',
        message:
          'Razorpay live payments are locked in test mode until merchant verification is completed and live payments are explicitly approved.',
      });
      return;
    }
    if (!rzpCfg.configured) {
      res.status(503).json({
        success: false,
        code: 'GATEWAY_NOT_CONFIGURED',
        message:
          'Payment gateway is not configured yet. Razorpay test API credentials must be added on the server before accepting web payments.',
      });
      return;
    }

    const isIntroductory = !dbUser.introductoryOfferUsed;
    const amountInRupees = isIntroductory ? INTRODUCTORY_PRICE : REGULAR_PRICE;
    const amountInPaise = isIntroductory ? INTRODUCTORY_PAISE : REGULAR_PAISE;
    const billingPeriod = isIntroductory
      ? '2 Months (Introductory Offer)'
      : '1 Month (Regular Subscription)';
    const billingRuleNote = isIntroductory
      ? '₹99 total for the first 2 months'
      : '₹199 per month regular renewal';

    const auth = Buffer.from(`${rzpCfg.keyId}:${rzpCfg.keySecret}`).toString('base64');
    const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountInPaise,
        currency: 'INR',
        receipt: `rcpt_${user._id.toString().slice(-6)}_${Date.now()}`,
        notes: {
          userId: user._id.toString(),
          plan: SUBSCRIPTION_PLAN_NAME,
          isIntroductory: String(isIntroductory),
          billingPeriod,
        },
      }),
    });

    const rzpData: any = await rzpResponse.json().catch(() => ({}));
    if (!rzpResponse.ok || !rzpData?.id) {
      console.error('[Payment] Razorpay order creation failed:', {
        status: rzpResponse.status,
        code: rzpData?.error?.code || 'RAZORPAY_ORDER_ERROR',
      });
      sendError(res, 'Unable to initialize Razorpay payment order. Please try again shortly.', 502);
      return;
    }

    const orderId = String(rzpData.id);

    // Standard Razorpay order payload only — settlement goes exclusively to the bank account verified in Razorpay Dashboard.
    await Payment.create({
      user: user._id,
      userName: user.name,
      userEmail: user.email,
      orderId,
      provider: 'razorpay',
      platform: 'web',
      environment: rzpCfg.mode === 'live' ? 'live' : 'sandbox',
      amount: amountInRupees,
      currency: 'INR',
      plan: SUBSCRIPTION_PLAN_NAME,
      status: 'pending',
      isIntroductory,
      isRenewal: !isIntroductory,
      billingPeriod,
      billingRuleNote,
    });

    sendSuccess(res, 'Payment order created successfully', {
      orderId,
      amount: amountInPaise,
      amountInRupees,
      currency: 'INR',
      keyId: rzpCfg.keyId,
      gatewayMode: rzpCfg.mode,
      planName: SUBSCRIPTION_PLAN_NAME,
      isIntroductory,
      billingPeriod,
      billingRuleNote,
      user: {
        name: user.name,
        email: user.email,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to create payment order', 500);
  }
};

/**
 * Atomically marks a Payment record paid and activates/extends the user's subscription.
 * Idempotent: concurrent checkout verify + webhook deliveries will never double-activate.
 */
async function finalizeVerifiedPayment(params: {
  orderId: string;
  paymentId: string;
  signature?: string;
  webhookEventId?: string;
  autoRenewalConsent?: boolean;
}) {
  const { orderId, paymentId, signature, webhookEventId, autoRenewalConsent } = params;

  // Prevent duplicate processing by paymentId across any order
  const existingByPaymentId = await Payment.findOne({ paymentId, status: 'paid' });
  if (existingByPaymentId) {
    return { alreadyProcessed: true as const, payment: existingByPaymentId, user: null };
  }

  // Atomic claim on the orderId (only transitions from created/pending/failed -> paid once)
  const claimedPayment = await Payment.findOneAndUpdate(
    { orderId, status: { $ne: 'paid' } },
    {
      $set: {
        status: 'paid',
        paymentId,
        ...(signature ? { signature } : {}),
        ...(webhookEventId ? { webhookEventId } : {}),
        failureReason: null,
      },
    },
    { new: true }
  );

  if (!claimedPayment) {
    const existingOrder = await Payment.findOne({ orderId });
    if (existingOrder && existingOrder.status === 'paid') {
      return { alreadyProcessed: true as const, payment: existingOrder, user: null };
    }
    return { notFound: true as const, payment: null, user: null };
  }

  const dbUser = await User.findById(claimedPayment.user);
  if (!dbUser) {
    return { notFound: true as const, payment: claimedPayment, user: null };
  }

  const { startDate, endDate, durationDays } = computeSubscriptionWindow({
    existingStatus: dbUser.subscriptionStatus,
    existingStartDate: dbUser.subscriptionStartDate,
    existingEndDate: dbUser.subscriptionEndDate,
    isIntroductory: claimedPayment.isIntroductory,
  });

  claimedPayment.subscriptionStartDate = startDate;
  claimedPayment.subscriptionEndDate = endDate;
  await claimedPayment.save();

  dbUser.subscriptionStatus = 'active';
  dbUser.subscriptionProvider = 'razorpay';
  dbUser.subscriptionPlan = SUBSCRIPTION_PLAN_NAME;
  dbUser.subscriptionPrice = claimedPayment.amount;
  dbUser.subscriptionCurrency = 'INR';
  dbUser.subscriptionStartDate = startDate;
  dbUser.subscriptionEndDate = endDate;
  dbUser.subscriptionOrderId = orderId;

  if (claimedPayment.isIntroductory) {
    dbUser.introductoryOfferUsed = true;
    dbUser.introductoryEndDate = endDate;
  }

  dbUser.nextBillingAmount = REGULAR_PRICE;
  dbUser.nextBillingDate = endDate;

  if (typeof autoRenewalConsent === 'boolean') {
    dbUser.autoRenewalConsent = autoRenewalConsent;
    dbUser.renewalMethod = autoRenewalConsent ? 'auto' : 'manual';
  }

  await dbUser.save();

  const validityText = claimedPayment.isIntroductory ? '2 Months (Introductory Offer)' : '1 Month';
  await Notification.create({
    user: dbUser._id,
    title: 'Subscription Activated',
    message: `Your payment of ₹${claimedPayment.amount} is verified. Your GoReflexa Pro account is now Activated for ${validityText} until ${endDate.toLocaleDateString()}.`,
    type: 'achievement',
  }).catch(() => {});

  return {
    alreadyProcessed: false as const,
    payment: claimedPayment,
    user: dbUser,
    startDate,
    endDate,
    durationDays,
  };
}

/**
 * POST /api/payment/verify
 * Strictly verifies Razorpay HMAC-SHA256 signature on the backend before activating subscription.
 */
export const verifyPayment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, autoRenewalConsent } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      sendError(res, 'Payment verification details are missing.', 400);
      return;
    }

    const rzpCfg = getRazorpayConfig();
    if (!rzpCfg.configured) {
      sendError(res, 'Payment gateway verification secret is not configured on the server.', 503);
      return;
    }

    const payment = await Payment.findOne({ orderId: String(razorpay_order_id).trim() });
    if (!payment) {
      sendError(res, 'Payment record not found for this order ID.', 404);
      return;
    }

    if (payment.user.toString() !== user._id.toString()) {
      sendError(res, 'Unauthorized payment verification attempt.', 403);
      return;
    }

    if (payment.status === 'paid') {
      sendSuccess(res, 'Payment has already been verified and your account is activated.', {
        alreadyProcessed: true,
        accountStatus: 'activated',
        payment: {
          orderId: payment.orderId,
          paymentId: payment.paymentId,
          amount: payment.amount,
          status: payment.status,
          billingPeriod: payment.billingPeriod,
        },
      });
      return;
    }

    const isSignatureValid = verifyRazorpayCheckoutSignature(
      String(razorpay_order_id).trim(),
      String(razorpay_payment_id).trim(),
      String(razorpay_signature).trim(),
      rzpCfg.keySecret
    );

    if (!isSignatureValid) {
      payment.status = 'failed';
      payment.failureReason = 'Invalid Razorpay signature';
      await payment.save();
      sendError(res, 'Invalid payment signature. Subscription was not activated.', 400);
      return;
    }

    const result = await finalizeVerifiedPayment({
      orderId: String(razorpay_order_id).trim(),
      paymentId: String(razorpay_payment_id).trim(),
      signature: String(razorpay_signature).trim(),
      autoRenewalConsent,
    });

    if (result.notFound || !result.payment) {
      sendError(res, 'Unable to complete payment activation.', 404);
      return;
    }

    if (result.alreadyProcessed) {
      sendSuccess(res, 'Payment was already verified.', {
        alreadyProcessed: true,
        accountStatus: 'activated',
        payment: {
          orderId: result.payment.orderId,
          paymentId: result.payment.paymentId,
          amount: result.payment.amount,
          status: result.payment.status,
          billingPeriod: result.payment.billingPeriod,
        },
      });
      return;
    }

    sendSuccess(res, 'Payment verified and account activated successfully!', {
      accountStatus: 'activated',
      subscription: {
        status: 'active',
        plan: SUBSCRIPTION_PLAN_NAME,
        amountPaid: result.payment.amount,
        currency: 'INR',
        startDate: result.startDate,
        endDate: result.endDate,
        daysRemaining: result.durationDays,
        isIntroductory: result.payment.isIntroductory,
        introductoryEndDate: result.user?.introductoryEndDate,
        nextBillingAmount: REGULAR_PRICE,
        nextBillingDate: result.endDate,
        autoRenewalConsent: result.user?.autoRenewalConsent,
        renewalMethod: result.user?.renewalMethod,
      },
      payment: {
        orderId: result.payment.orderId,
        paymentId: result.payment.paymentId,
        amount: result.payment.amount,
        status: result.payment.status,
        billingPeriod: result.payment.billingPeriod,
      },
    });
  } catch (error: any) {
    sendError(res, error.message || 'Payment verification failed', 500);
  }
};

/**
 * POST /api/payment/webhook
 * Official Razorpay Webhook endpoint with strict HMAC-SHA256 verification and idempotency.
 */
export const handleRazorpayWebhook = async (req: Request, res: Response): Promise<void> => {
  try {
    const rzpCfg = getRazorpayConfig();
    if (!rzpCfg.webhookSecret) {
      res.status(503).json({ success: false, message: 'Razorpay webhook secret is not configured.' });
      return;
    }

    const signature = String(req.headers['x-razorpay-signature'] || '').trim();
    const rawBody: Buffer | string = (req as any).rawBody || JSON.stringify(req.body || {});
    if (!verifyRazorpayWebhookSignature(rawBody, signature, rzpCfg.webhookSecret)) {
      res.status(400).json({ success: false, message: 'Invalid webhook signature.' });
      return;
    }

    const event = String(req.body?.event || '');
    const eventId = String(req.headers['x-razorpay-event-id'] || '').trim();
    const paymentEntity = req.body?.payload?.payment?.entity;
    const orderEntity = req.body?.payload?.order?.entity;
    const orderId = String(paymentEntity?.order_id || orderEntity?.id || '').trim();
    const paymentId = String(paymentEntity?.id || '').trim();

    if (eventId) {
      const duplicateEvent = await Payment.findOne({ webhookEventId: eventId }).lean();
      if (duplicateEvent) {
        res.status(200).json({ success: true, duplicate: true });
        return;
      }
    }

    if (
      (event === 'payment.captured' || event === 'order.paid' || event === 'subscription.charged') &&
      orderId &&
      paymentId
    ) {
      await finalizeVerifiedPayment({
        orderId,
        paymentId,
        webhookEventId: eventId || undefined,
      });
    } else if ((event === 'payment.failed' || event === 'subscription.halted') && orderId) {
      await Payment.findOneAndUpdate(
        { orderId, status: { $in: ['created', 'pending'] } },
        {
          $set: {
            status: 'failed',
            failureReason:
              paymentEntity?.error_description || paymentEntity?.error_reason || 'Payment failed at gateway',
            ...(eventId ? { webhookEventId: eventId } : {}),
          },
        }
      );
    } else if (event === 'subscription.cancelled' || event === 'subscription.completed') {
      const targetUserId =
        req.body?.payload?.subscription?.entity?.notes?.userId ||
        paymentEntity?.notes?.userId ||
        orderEntity?.notes?.userId;
      if (targetUserId) {
        await User.findByIdAndUpdate(targetUserId, {
          $set: {
            autoRenewalConsent: false,
            renewalMethod: 'manual',
          },
        }).catch(() => {});
      }
    } else if (event === 'refund.created') {
      const refundEntity = req.body?.payload?.refund?.entity;
      const refundedPaymentId = String(refundEntity?.payment_id || '').trim();
      if (refundedPaymentId) {
        await Payment.findOneAndUpdate(
          { paymentId: refundedPaymentId },
          {
            $set: {
              failureReason: 'Refund initiated via Razorpay',
              ...(eventId ? { webhookEventId: eventId } : {}),
            },
          }
        ).catch(() => {});
      }
    }

    res.status(200).json({ success: true, received: true });
  } catch (error: any) {
    console.error('[Payment] Webhook error:', error?.message || 'Unknown error');
    res.status(500).json({ success: false, message: 'Webhook processing error.' });
  }
};

/**
 * POST /api/payment/renewal-consent
 * Configures the renewal method (manual or auto) with explicit user consent.
 */
export const updateRenewalConsent = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { autoRenewalConsent, renewalMethod } = req.body;

    const dbUser = await User.findById(user._id);
    if (!dbUser) {
      sendError(res, 'User record not found', 404);
      return;
    }

    if (typeof autoRenewalConsent === 'boolean') {
      dbUser.autoRenewalConsent = autoRenewalConsent;
      dbUser.renewalMethod = autoRenewalConsent ? renewalMethod || 'auto' : 'manual';
    } else if (renewalMethod) {
      dbUser.renewalMethod = renewalMethod === 'auto' ? 'auto' : 'manual';
      dbUser.autoRenewalConsent = dbUser.renewalMethod === 'auto';
    }

    await dbUser.save();

    sendSuccess(res, 'Renewal preferences updated successfully', {
      autoRenewalConsent: dbUser.autoRenewalConsent,
      renewalMethod: dbUser.renewalMethod,
      nextBillingAmount: REGULAR_PRICE,
      nextBillingDate: dbUser.subscriptionEndDate,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update renewal consent', 500);
  }
};

/**
 * POST /api/payment/cancel-subscription
 * Cancels future auto-renewal while preserving paid access through the end of the current period.
 */
export const cancelSubscriptionAutoRenewal = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const dbUser = await User.findById(req.user!._id);
    if (!dbUser) {
      sendError(res, 'User record not found', 404);
      return;
    }

    dbUser.autoRenewalConsent = false;
    dbUser.renewalMethod = 'manual';
    await dbUser.save();

    sendSuccess(res, 'Automatic renewal cancelled. Your current access remains active until your billing period ends.', {
      autoRenewalConsent: false,
      renewalMethod: 'manual',
      endDate: dbUser.subscriptionEndDate,
    });
  } catch (error: any) {
    sendError(res, error.message || 'Failed to update subscription cancellation preference', 500);
  }
};

/**
 * POST /api/payment/fail
 * Records payment cancellation or gateway rejection cleanly (never activates subscription).
 */
export const recordPaymentFailure = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { razorpay_order_id, reason, status } = req.body;
    const nextStatus = status === 'cancelled' ? 'cancelled' : 'failed';

    if (razorpay_order_id) {
      await Payment.findOneAndUpdate(
        { orderId: String(razorpay_order_id).trim(), user: user._id, status: { $in: ['created', 'pending'] } },
        {
          $set: {
            status: nextStatus,
            failureReason: reason || (nextStatus === 'cancelled' ? 'Payment cancelled by user' : 'Payment failed at gateway'),
            ...(nextStatus === 'cancelled' ? { cancelledAt: new Date() } : {}),
          },
        }
      );
    }

    sendSuccess(res, `Payment recorded as ${nextStatus}`);
  } catch (error: any) {
    sendError(res, error.message || 'Failed to record payment status', 500);
  }
};

/**
 * Shared idempotent applicator for a server-verified Google Play Subscription V2 state.
 * Handles activation, renewal, pending, cancellation, expiration, and duplicate prevention.
 */
export async function applyVerifiedGooglePlaySubscription(params: {
  dbUser: any;
  purchaseToken: string;
  verified: VerifiedGooglePlaySubscription;
  webhookEventId?: string;
}) {
  const { dbUser, purchaseToken, verified, webhookEventId } = params;
  const orderId = verified.latestOrderId || `gp_${crypto.createHash('sha256').update(purchaseToken).digest('hex').slice(0, 20)}`;
  const environment: 'sandbox' | 'live' = verified.isTestPurchase ? 'sandbox' : 'live';

  if (verified.isPending) {
    await Payment.findOneAndUpdate(
      { orderId },
      {
        $setOnInsert: {
          user: dbUser._id,
          userName: dbUser.name,
          userEmail: dbUser.email,
          orderId,
          provider: 'google_play',
          platform: 'android',
          environment,
          purchaseToken,
          googlePlayProductId: verified.productId,
          googlePlayOrderId: verified.latestOrderId || orderId,
          amount: dbUser.introductoryOfferUsed ? REGULAR_PRICE : INTRODUCTORY_PRICE,
          currency: 'INR',
          plan: SUBSCRIPTION_PLAN_NAME,
          isIntroductory: !dbUser.introductoryOfferUsed,
          isRenewal: Boolean(dbUser.introductoryOfferUsed),
          billingPeriod: 'Google Play Subscription',
          billingRuleNote: 'Managed via Google Play Billing',
        },
        $set: {
          status: 'pending',
          ...(webhookEventId ? { webhookEventId } : {}),
        },
      },
      { upsert: true, new: true }
    );
    return { state: 'pending' as const, orderId, alreadyProcessed: false };
  }

  if (verified.isActiveNow && verified.expiryTime) {
    // Idempotency check by latest Google Play order ID (prevents duplicate activation on retries/RTDN)
    const existingPaid = await Payment.findOne({ orderId, status: 'paid' });
    const startDate = verified.startTime || dbUser.subscriptionStartDate || new Date();
    const endDate = verified.expiryTime;

    if (!existingPaid) {
      const isIntroductory = !dbUser.introductoryOfferUsed;
      await Payment.findOneAndUpdate(
        { orderId },
        {
          $setOnInsert: {
            user: dbUser._id,
            userName: dbUser.name,
            userEmail: dbUser.email,
            orderId,
            provider: 'google_play',
            platform: 'android',
            environment,
            purchaseToken,
            googlePlayProductId: verified.productId,
            googlePlayOrderId: verified.latestOrderId || orderId,
            amount: isIntroductory ? INTRODUCTORY_PRICE : REGULAR_PRICE,
            currency: 'INR',
            plan: SUBSCRIPTION_PLAN_NAME,
            isIntroductory,
            isRenewal: !isIntroductory,
            billingPeriod: 'Google Play Subscription',
            billingRuleNote: verified.isTestPurchase
              ? 'Google Play License Test Subscription'
              : 'Managed via Google Play Billing',
          },
          $set: {
            status: 'paid',
            paymentId: verified.latestOrderId || orderId,
            subscriptionStartDate: startDate,
            subscriptionEndDate: endDate,
            failureReason: null,
            ...(webhookEventId ? { webhookEventId } : {}),
          },
        },
        { upsert: true, new: true }
      );
    }

    dbUser.subscriptionStatus = 'active';
    dbUser.subscriptionProvider = 'google_play';
    dbUser.subscriptionPlan = SUBSCRIPTION_PLAN_NAME;
    dbUser.subscriptionCurrency = 'INR';
    dbUser.subscriptionStartDate = startDate;
    dbUser.subscriptionEndDate = endDate;
    dbUser.subscriptionOrderId = orderId;
    dbUser.googlePlayPurchaseToken = purchaseToken;
    dbUser.googlePlayProductId = verified.productId;
    dbUser.introductoryOfferUsed = true;
    dbUser.autoRenewalConsent = verified.autoRenewEnabled;
    dbUser.renewalMethod = verified.autoRenewEnabled ? 'auto' : 'manual';
    dbUser.nextBillingDate = verified.autoRenewEnabled ? endDate : null;
    await dbUser.save();

    if (!existingPaid) {
      await Notification.create({
        user: dbUser._id,
        title: 'Subscription Activated',
        message: `Your Google Play subscription is verified. Your GoReflexa Pro account is now Activated until ${endDate.toLocaleDateString()}.`,
        type: 'achievement',
      }).catch(() => {});
    }

    return {
      state: 'active' as const,
      orderId,
      alreadyProcessed: Boolean(existingPaid),
      startDate,
      endDate,
      autoRenewEnabled: verified.autoRenewEnabled,
      isCanceled: verified.isCanceled,
    };
  }

  // Expired, revoked, on-hold, or paused
  dbUser.subscriptionStatus = 'expired';
  dbUser.autoRenewalConsent = false;
  dbUser.renewalMethod = 'manual';
  if (verified.expiryTime) {
    dbUser.subscriptionEndDate = verified.expiryTime;
  }
  await dbUser.save();

  await Payment.findOneAndUpdate(
    { orderId, status: { $in: ['created', 'pending'] } },
    {
      $set: {
        status: 'expired',
        failureReason: `Google Play state: ${verified.subscriptionState}`,
        ...(webhookEventId ? { webhookEventId } : {}),
      },
    }
  ).catch(() => {});

  return { state: 'expired' as const, orderId, alreadyProcessed: false };
}

/**
 * POST /api/payment/google-play/verify
 * Verifies an Android Google Play Billing purchase token directly with Google Play Developer API
 * before activating GoReflexa Pro. Never activates on client trust alone.
 */
export const verifyGooglePlayPurchase = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const user = req.user!;
    const { purchaseToken, productId, packageName } = req.body;

    const cleanToken = typeof purchaseToken === 'string' ? purchaseToken.trim() : '';
    const cleanProductId = typeof productId === 'string' ? productId.trim() : '';

    if (!cleanToken || !cleanProductId) {
      sendError(res, 'Google Play purchaseToken and productId are required.', 400);
      return;
    }

    const playCfg = getGooglePlayBillingConfig();
    if (!playCfg.configured) {
      res.status(503).json({
        success: false,
        code: 'PLAY_BILLING_NOT_CONFIGURED',
        message:
          'Google Play Billing server verification is not configured yet. Add the Google Play Service Account credentials on the server.',
      });
      return;
    }

    const dbUser = await User.findById(user._id);
    if (!dbUser) {
      sendError(res, 'User not found.', 404);
      return;
    }

    if (isDeveloperBypassUser(dbUser)) {
      sendError(res, 'Your account already has active full access and does not require a subscription.', 400);
      return;
    }

    // Prevent purchase-token replay across different user accounts
    const tokenOwner = await User.findOne({
      googlePlayPurchaseToken: cleanToken,
      _id: { $ne: dbUser._id },
    }).lean();
    if (tokenOwner) {
      res.status(409).json({
        success: false,
        code: 'PURCHASE_TOKEN_OWNED_BY_OTHER_USER',
        message: 'This Google Play subscription is already linked to another GoReflexa account.',
      });
      return;
    }

    const verified = await verifyGooglePlaySubscriptionPurchase({
      packageName: packageName || playCfg.packageName,
      purchaseToken: cleanToken,
      productId: cleanProductId,
      cfg: playCfg,
    });

    const applied = await applyVerifiedGooglePlaySubscription({
      dbUser,
      purchaseToken: cleanToken,
      verified,
    });

    if (applied.state === 'pending') {
      res.status(202).json({
        success: true,
        code: 'PAYMENT_PENDING',
        message: 'Your Google Play payment is pending confirmation. Access will activate automatically once cleared.',
        data: {
          accountStatus: evaluateAccountActivation(dbUser).accountStatus,
          subscriptionState: verified.subscriptionState,
        },
      });
      return;
    }

    if (applied.state !== 'active') {
      sendError(
        res,
        `Google Play subscription is not active (${verified.subscriptionState}). Account was not activated.`,
        400
      );
      return;
    }

    // Acknowledge unacknowledged subscription server-side so Google Play does not auto-refund after 3 days
    let acknowledged = verified.acknowledged;
    if (!acknowledged) {
      acknowledged = await acknowledgeGooglePlaySubscription({
        packageName: packageName || playCfg.packageName,
        productId: verified.productId,
        purchaseToken: cleanToken,
        developerPayload: `user:${dbUser._id.toString()}`,
        cfg: playCfg,
      }).catch(() => false);
    }

    sendSuccess(
      res,
      applied.alreadyProcessed
        ? 'Google Play subscription is already verified and active.'
        : 'Google Play subscription verified and account activated!',
      {
        alreadyProcessed: applied.alreadyProcessed,
        acknowledged,
        accountStatus: 'activated',
        provider: 'google_play',
        subscription: {
          status: 'active',
          provider: 'google_play',
          productId: verified.productId,
          startDate: applied.startDate,
          endDate: applied.endDate,
          autoRenewalConsent: applied.autoRenewEnabled,
          isCanceled: applied.isCanceled,
          isTestPurchase: verified.isTestPurchase,
        },
      }
    );
  } catch (error: any) {
    console.error('[PlayBilling] Verification error:', error?.message || 'Unknown error');
    sendError(res, error?.message || 'Google Play subscription verification failed.', 502);
  }
};

/**
 * POST /api/payment/google-play/rtdn
 * Google Cloud Pub/Sub Real-Time Developer Notifications (RTDN) webhook for
 * subscription renewals, cancellations, grace periods, expirations, and revocations.
 */
export const handleGooglePlayRtdn = async (req: Request, res: Response): Promise<void> => {
  try {
    const playCfg = getGooglePlayBillingConfig();
    if (!playCfg.rtdnToken) {
      res.status(503).json({ success: false, message: 'Google Play RTDN webhook token is not configured.' });
      return;
    }

    const providedToken =
      String(req.headers['x-google-play-rtdn-token'] || '').trim() ||
      String((req.query as any)?.token || '').trim();
    if (!verifyGooglePlayRtdnToken(providedToken, playCfg.rtdnToken)) {
      res.status(401).json({ success: false, message: 'Invalid Google Play RTDN verification token.' });
      return;
    }

    const parsed = parseGooglePlayRtdnPayload(req.body);
    if (!parsed) {
      res.status(400).json({ success: false, message: 'Malformed Google Play RTDN Pub/Sub payload.' });
      return;
    }

    if (parsed.isTestNotification) {
      res.status(200).json({ success: true, testNotification: true });
      return;
    }

    if (parsed.messageId) {
      const duplicate = await Payment.findOne({ webhookEventId: `rtdn_${parsed.messageId}` }).lean();
      if (duplicate) {
        res.status(200).json({ success: true, duplicate: true });
        return;
      }
    }

    const subNotif = parsed.subscriptionNotification;
    if (!subNotif?.purchaseToken) {
      res.status(200).json({ success: true, ignored: true });
      return;
    }

    const dbUser = await User.findOne({ googlePlayPurchaseToken: subNotif.purchaseToken });
    if (!dbUser) {
      // Acknowledge Pub/Sub delivery so Google doesn't retry indefinitely for unknown/pre-link tokens
      res.status(200).json({ success: true, userLinked: false });
      return;
    }

    if (!playCfg.configured) {
      res.status(503).json({ success: false, message: 'Google Play Billing server credentials are not configured.' });
      return;
    }

    const verified = await verifyGooglePlaySubscriptionPurchase({
      packageName: parsed.packageName || playCfg.packageName,
      purchaseToken: subNotif.purchaseToken,
      productId: subNotif.subscriptionId || playCfg.productId,
      cfg: playCfg,
    });

    // Notification type 12 = SUBSCRIPTION_REVOKED (immediate revocation)
    if (subNotif.notificationType === 12) {
      verified.isActiveNow = false;
      verified.isExpiredOrRevoked = true;
      verified.autoRenewEnabled = false;
    }

    await applyVerifiedGooglePlaySubscription({
      dbUser,
      purchaseToken: subNotif.purchaseToken,
      verified,
      webhookEventId: parsed.messageId ? `rtdn_${parsed.messageId}` : undefined,
    });

    res.status(200).json({ success: true, processed: true, notificationType: subNotif.notificationType });
  } catch (error: any) {
    console.error('[PlayBilling] RTDN webhook error:', error?.message || 'Unknown error');
    res.status(500).json({ success: false, message: 'Google Play RTDN processing error.' });
  }
};
