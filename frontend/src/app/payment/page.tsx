'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import {
  paymentService,
  SubscriptionStatus,
  PaymentHistoryItem,
} from '../../services/paymentService';
import { isAccountActivatedUser } from '../../utils/roleUtils';
import {
  isNativeRazorpayAvailable,
  openNativeRazorpayCheckout,
  subscribeNativeRazorpayEvents,
} from '../../utils/razorpayNative';
import {
  Check,
  ShieldCheck,
  CreditCard,
  Clock,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  LogOut,
  ArrowRight,
  Receipt,
  Calendar,
  Lock,
  ArrowLeft,
  Settings,
  Smartphone,
  Building2,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { Capacitor } from '@capacitor/core';
import { BrandLogo } from '../../components/BrandLogo';

declare global {
  interface Window {
    Razorpay: any;
  }
}

interface VerifiedConfirmation {
  orderId: string;
  paymentId: string;
  amount: number;
  currency: string;
  plan: string;
  paymentMethod?: string | null;
  billingPeriod: string;
  startDate?: string | null;
  endDate?: string | null;
  transactionTimestamp: string;
}

type PaymentUiState = 'idle' | 'processing' | 'pending' | 'success' | 'cancelled' | 'failed';

function PaymentContent() {
  const { user, isAuthenticated, isLoading, logout, refreshUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason');
  const rawNext = searchParams.get('next');
  const nextPath = rawNext && rawNext.startsWith('/') ? rawNext : '/dashboard';

  const [subStatus, setSubStatus] = useState<SubscriptionStatus | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [paymentUiState, setPaymentUiState] = useState<PaymentUiState>('idle');
  const [confirmation, setConfirmation] = useState<VerifiedConfirmation | null>(null);
  const [savingManage, setSavingManage] = useState(false);
  const [manageFeedback, setManageFeedback] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [autoRenewalConsent, setAutoRenewalConsent] = useState(false);
  const [isNativeAndroidRzp, setIsNativeAndroidRzp] = useState(false);
  const [isLegacyCapacitorWithoutRzp, setIsLegacyCapacitorWithoutRzp] = useState(false);

  const activeOrderIdRef = useRef<string>('');
  const autoRenewalRef = useRef<boolean>(autoRenewalConsent);

  useEffect(() => {
    autoRenewalRef.current = autoRenewalConsent;
  }, [autoRenewalConsent]);

  useEffect(() => {
    const hasNativeBridge = isNativeRazorpayAvailable();
    setIsNativeAndroidRzp(hasNativeBridge);
    setIsLegacyCapacitorWithoutRzp(Capacitor.isNativePlatform() && !hasNativeBridge);
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Load Razorpay Standard Checkout script ONLY on Web (native Android uses official Razorpay Android SDK)
  useEffect(() => {
    if (isNativeAndroidRzp || isNativeRazorpayAvailable()) return;
    if (typeof window !== 'undefined' && window.Razorpay) return;

    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) return;

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);
  }, [isNativeAndroidRzp]);

  const loadData = useCallback(async () => {
    try {
      setLoadingStatus(true);
      const [statusRes, historyRes] = await Promise.all([
        paymentService.getSubscriptionStatus(),
        paymentService.getPaymentHistory().catch(() => ({ success: false, data: { payments: [] } })),
      ]);

      if (statusRes.success && statusRes.data) {
        setSubStatus(statusRes.data);
        setAutoRenewalConsent(Boolean(statusRes.data.autoRenewalConsent));
      }

      if (historyRes.success && historyRes.data) {
        setPaymentHistory(historyRes.data.payments || []);
      }
    } catch (err) {
      console.error('Failed to load subscription status:', err);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated, loadData]);

  // Shared server-side HMAC-SHA256 verification handler used by BOTH Web & Native Android SDK
  const verifyRazorpayResultOnBackend = useCallback(
    async (payload: {
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }) => {
      setPaymentUiState('processing');
      setStatusMessage('Verifying payment cryptographically with GoReflexa server...');

      try {
        const verifyRes = await paymentService.verifyPayment({
          ...payload,
          autoRenewalConsent: autoRenewalRef.current,
        });

        if (verifyRes.success && verifyRes.data?.pending) {
          setPaymentUiState('pending');
          setStatusMessage(
            verifyRes.message ||
              'Payment is pending confirmation from your bank or UPI app. Your account will activate automatically once settled.'
          );
          await loadData();
          return;
        }

        if (verifyRes.success) {
          const p = verifyRes.data?.payment || {};
          const s = verifyRes.data?.subscription || {};
          setConfirmation({
            orderId: p.orderId || payload.razorpay_order_id,
            paymentId: p.paymentId || payload.razorpay_payment_id,
            amount: Number(p.amount || s.amountPaid || 0),
            currency: p.currency || 'INR',
            plan: p.plan || s.plan || 'GoReflexa Pro Membership',
            paymentMethod: p.paymentMethod || null,
            billingPeriod: p.billingPeriod || 'Subscription Period',
            startDate: s.startDate || null,
            endDate: s.endDate || null,
            transactionTimestamp: p.transactionTimestamp || new Date().toISOString(),
          });
          setPaymentUiState('success');
          setStatusMessage('Payment verified and your GoReflexa account is now Active!');
          await refreshUser();
          await loadData();
        } else {
          setPaymentUiState('failed');
          setStatusMessage(verifyRes.message || 'Payment verification failed. Subscription was not activated.');
          await loadData();
        }
      } catch (err: any) {
        setPaymentUiState('failed');
        setStatusMessage(
          err?.response?.data?.message ||
            'Payment verification failed on the server. If money was debited, it will reconcile automatically via webhook.'
        );
        await loadData();
      }
    },
    [loadData, refreshUser]
  );

  // Subscribe to native Razorpay Android SDK events when running inside Capacitor Android app
  useEffect(() => {
    if (!isNativeAndroidRzp || !isAuthenticated) return;

    const unsub = subscribeNativeRazorpayEvents(async (evt) => {
      if (
        evt.type === 'success' &&
        evt.razorpay_order_id &&
        evt.razorpay_payment_id &&
        evt.razorpay_signature
      ) {
        await verifyRazorpayResultOnBackend({
          razorpay_order_id: evt.razorpay_order_id,
          razorpay_payment_id: evt.razorpay_payment_id,
          razorpay_signature: evt.razorpay_signature,
        });
        return;
      }

      const orderId = evt.orderId || activeOrderIdRef.current;
      if (evt.type === 'cancelled') {
        setPaymentUiState('cancelled');
        setStatusMessage(
          evt.message || 'Payment was cancelled before completion. Your account status was not changed.'
        );
        if (orderId) {
          paymentService
            .recordPaymentFailure(orderId, evt.message || 'User cancelled Android Razorpay checkout', 'cancelled')
            .then(() => loadData())
            .catch(() => {});
        }
        return;
      }

      setPaymentUiState('failed');
      setStatusMessage(evt.message || 'Payment failed in Razorpay Checkout. Please try again.');
      if (orderId) {
        paymentService
          .recordPaymentFailure(orderId, evt.message || 'Payment failed in Android Razorpay checkout', 'failed')
          .then(() => loadData())
          .catch(() => {});
      }
    });

    return unsub;
  }, [isNativeAndroidRzp, isAuthenticated, verifyRazorpayResultOnBackend, loadData]);

  const isActivated = Boolean(subStatus?.isActivated ?? isAccountActivatedUser(user));
  const isIntroductoryEligible = !subStatus?.introductoryOfferUsed;
  const isExpired = !isActivated && (Boolean(subStatus?.isExpired) || reason === 'expired');
  const gatewayConfigured = subStatus?.gatewayConfigured !== false;
  const gatewayMode = subStatus?.gatewayMode || 'unconfigured';
  const isTestMode = gatewayMode === 'sandbox';
  const payableAmount = isIntroductoryEligible ? 99 : 199;
  const billingLabel = isIntroductoryEligible
    ? '2 Months (Introductory Offer)'
    : '1 Month (Standard Renewal)';

  const handlePayment = async () => {
    setStatusMessage(null);
    setManageFeedback(null);
    setConfirmation(null);
    setPaymentUiState('processing');

    try {
      const isRenewal = !isIntroductoryEligible;
      const useNativeAndroidRzp = isNativeAndroidRzp || isNativeRazorpayAvailable();
      const platform: 'web' | 'android' = useNativeAndroidRzp ? 'android' : 'web';
      const orderRes = await paymentService.createPaymentOrder(isRenewal, platform);

      if (!orderRes.success || !orderRes.data) {
        throw new Error('Failed to create Razorpay order on the server.');
      }

      const { orderId, amount, currency, keyId, user: orderUser } = orderRes.data;
      activeOrderIdRef.current = orderId;

      const checkoutOptions = {
        key: keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '',
        amount,
        currency,
        name: 'GoReflexa',
        description: isIntroductoryEligible
          ? 'GoReflexa Pro · ₹99 Introductory (First 2 Months)'
          : 'GoReflexa Pro · ₹199 Monthly Renewal',
        order_id: orderId,
        prefill: {
          name: orderUser?.name || user?.name || '',
          email: orderUser?.email || user?.email || '',
        },
        theme: {
          color: '#174F4B',
        },
        retry: {
          enabled: true,
          max_count: 2,
        },
      };

      // Android Capacitor App -> Official Razorpay Android Standard Checkout SDK
      if (useNativeAndroidRzp) {
        const opened = openNativeRazorpayCheckout(checkoutOptions);
        if (!opened) {
          await paymentService
            .recordPaymentFailure(orderId, 'Native Razorpay Android SDK failed to open', 'failed')
            .catch(() => {});
          setPaymentUiState('failed');
          setStatusMessage('Unable to launch Razorpay Checkout on this device. Please try again.');
        }
        return;
      }

      // Web -> Official Razorpay Standard Checkout JS (UPI, Cards, Net Banking, Wallets)
      if (typeof window === 'undefined' || !window.Razorpay) {
        await paymentService
          .recordPaymentFailure(orderId, 'Razorpay checkout script failed to load', 'failed')
          .catch(() => {});
        setPaymentUiState('failed');
        setStatusMessage('Razorpay Checkout could not load. Check your internet connection and retry.');
        return;
      }

      const rzp = new window.Razorpay({
        ...checkoutOptions,
        handler: async (response: any) => {
          await verifyRazorpayResultOnBackend({
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });
        },
        modal: {
          ondismiss: () => {
            setPaymentUiState('cancelled');
            setStatusMessage('Payment was cancelled before completion. Your account status was not changed.');
            paymentService
              .recordPaymentFailure(orderId, 'User cancelled web Razorpay checkout', 'cancelled')
              .then(() => loadData())
              .catch(() => {});
          },
        },
      });

      rzp.on('payment.failed', (resp: any) => {
        const desc = resp?.error?.description || 'Payment was declined by your bank or payment gateway.';
        setPaymentUiState('failed');
        setStatusMessage(desc);
        paymentService
          .recordPaymentFailure(orderId, desc, 'failed')
          .then(() => loadData())
          .catch(() => {});
      });

      rzp.open();
    } catch (err: any) {
      setPaymentUiState('failed');
      setStatusMessage(
        err?.response?.data?.message || err?.message || 'Unable to start Razorpay payment right now.'
      );
    }
  };

  const handleToggleAutoRenewal = async (nextConsent: boolean) => {
    try {
      setSavingManage(true);
      setManageFeedback(null);
      setStatusMessage(null);
      const res = await paymentService.updateRenewalConsent({
        autoRenewalConsent: nextConsent,
        renewalMethod: nextConsent ? 'auto' : 'manual',
      });
      if (res.success) {
        setAutoRenewalConsent(nextConsent);
        setManageFeedback(
          nextConsent
            ? 'Automatic renewal preference saved.'
            : 'Switched to manual renewal. You will not be billed automatically.'
        );
        await loadData();
      }
    } catch (err: any) {
      setPaymentUiState('failed');
      setStatusMessage(err?.response?.data?.message || 'Failed to update renewal setting.');
    } finally {
      setSavingManage(false);
    }
  };

  const handleCancelAutoRenewal = async () => {
    try {
      setSavingManage(true);
      setManageFeedback(null);
      setStatusMessage(null);
      const res = await paymentService.cancelSubscriptionAutoRenewal();
      if (res.success) {
        setAutoRenewalConsent(false);
        setManageFeedback(res.message);
        await loadData();
      }
    } catch (err: any) {
      setPaymentUiState('failed');
      setStatusMessage(err?.response?.data?.message || 'Failed to cancel automatic renewal.');
    } finally {
      setSavingManage(false);
    }
  };

  const contextMessage =
    reason === 'add_habit'
      ? 'Activate your GoReflexa account to create and track new habits.'
      : reason === 'friends'
      ? 'Activate your GoReflexa account to search for friends and connect across the community.'
      : reason === 'expired'
      ? 'Your previous subscription has ended. Renew at ₹199/month to reactivate your account.'
      : null;

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-white flex flex-col justify-between font-sans selection:bg-[#174F4B] selection:text-white">
      <header className="border-b border-[#E3DDD0] bg-[#F5F0E6]/90 px-4 sm:px-8 py-3.5 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-1.5 text-xs font-semibold text-[#48565C] hover:text-[#263746] hover:border-[#174F4B] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>
            <BrandLogo linkHref="/dashboard" size="md" hideTextOnMobile />
          </div>

          <div className="flex items-center space-x-2.5 sm:space-x-3">
            {isTestMode && (
              <span
                data-testid="razorpay-test-mode-badge"
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#FFB547]/40 bg-[#FFB547]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#FFB547]"
              >
                Razorpay Test Mode
              </span>
            )}
            <span
              data-testid="payment-account-status-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                isActivated
                  ? 'bg-[#174F4B]/15 border-[#174F4B]/40 text-[#174F4B]'
                  : 'bg-[#FAF7F0] border-[#174F4B]/40 text-[#174F4B]'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isActivated ? 'bg-[#174F4B]' : 'bg-[#174F4B]'}`} />
              <span>{isActivated ? 'Active' : 'Paused'}</span>
            </span>
            <button
              onClick={logout}
              className="flex items-center space-x-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-1.5 text-xs font-bold text-[#48565C] hover:text-[#174F4B] hover:bg-[#DCE7DF]/55 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-8">
        <div className="max-w-2xl w-full space-y-6">
          {/* PAYMENT CONFIRMATION RECEIPT SCREEN (Shown after backend HMAC verification succeeds) */}
          {paymentUiState === 'success' && confirmation && (
            <div
              data-testid="payment-confirmation-screen"
              className="rounded-3xl border border-[#174F4B]/45 bg-[#FAF7F0] p-6 sm:p-8 shadow-2xl space-y-5 animate-in fade-in"
            >
              <div className="flex items-center gap-3.5 border-b border-[#E3DDD0] pb-4">
                <div className="h-12 w-12 rounded-2xl bg-[#174F4B]/15 border border-[#174F4B]/35 flex items-center justify-center text-[#174F4B] shrink-0">
                  <CheckCircle2 className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#263746]">
                    Payment Confirmed &amp; Account Active
                  </h2>
                  <p className="text-xs text-[#174F4B] font-semibold mt-0.5">
                    Cryptographically verified via Razorpay &bull; Full access unlocked
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Amount Paid</span>
                  <span className="text-base font-black text-[#263746] mt-0.5 block">
                    ₹{confirmation.amount} {confirmation.currency}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Plan &amp; Period</span>
                  <span className="text-sm font-bold text-[#263746] mt-0.5 block">
                    {confirmation.billingPeriod}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Razorpay Payment ID</span>
                  <span className="text-xs font-mono font-bold text-[#174F4B] mt-0.5 block truncate">
                    {confirmation.paymentId}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Order ID</span>
                  <span className="text-xs font-mono font-semibold text-[#263746] mt-0.5 block truncate">
                    {confirmation.orderId}
                  </span>
                </div>
                {confirmation.endDate && (
                  <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5 sm:col-span-2 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-[#48565C] block">Active Until</span>
                      <span className="text-sm font-bold text-[#263746] mt-0.5 block">
                        {new Date(confirmation.endDate).toLocaleDateString([], {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    {confirmation.paymentMethod && (
                      <span className="rounded-full border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-1 text-[11px] font-bold uppercase text-[#174F4B]">
                        {confirmation.paymentMethod}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => router.push(nextPath)}
                  data-testid="payment-continue-btn"
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] px-6 py-3 text-sm font-extrabold text-white transition cursor-pointer"
                >
                  <span>Continue to GoReflexa</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* PENDING PAYMENT STATE */}
          {paymentUiState === 'pending' && statusMessage && (
            <div
              data-testid="payment-pending-banner"
              className="flex items-start space-x-3 rounded-2xl border border-[#FFB547]/45 bg-[#FAF7F0] p-4 text-xs text-[#FFB547] shadow-lg"
            >
              <Clock className="h-5 w-5 text-[#FFB547] shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold text-sm">Payment Pending Confirmation</p>
                <p className="font-medium text-[#E5C98B] mt-0.5 leading-relaxed">{statusMessage}</p>
              </div>
            </div>
          )}

          {/* CANCELLED PAYMENT STATE */}
          {paymentUiState === 'cancelled' && statusMessage && (
            <div
              data-testid="payment-cancelled-banner"
              className="flex items-start space-x-3 rounded-2xl border border-[#FFB547]/40 bg-[#FAF7F0] p-4 text-xs text-[#174F4B] shadow-lg"
            >
              <AlertTriangle className="h-5 w-5 text-[#FFB547] shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold text-sm text-[#263746]">Payment Cancelled</p>
                <p className="font-medium text-[#48565C] mt-0.5">{statusMessage}</p>
              </div>
            </div>
          )}

          {/* FAILED PAYMENT STATE */}
          {paymentUiState === 'failed' && statusMessage && (
            <div
              data-testid="payment-failed-banner"
              className="flex items-start space-x-3 rounded-2xl border border-[#174F4B]/50 bg-[#FAF7F0] p-4 text-xs text-[#174F4B] shadow-lg"
            >
              <XCircle className="h-5 w-5 text-[#174F4B] shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold text-sm text-[#263746]">Payment Failed</p>
                <p className="font-medium text-[#174F4B] mt-0.5">{statusMessage}</p>
              </div>
            </div>
          )}

          {contextMessage && !isActivated && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#174F4B]/40 bg-[#FAF7F0] p-4 text-xs text-[#174F4B] shadow-lg">
              <Sparkles className="h-5 w-5 text-[#174F4B] flex-shrink-0" />
              <span className="font-semibold leading-relaxed">{contextMessage}</span>
            </div>
          )}

          {isExpired && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#FFB547]/40 bg-[#FAF7F0] p-4 text-xs font-bold text-[#FFB547] shadow-lg">
              <Clock className="h-5 w-5 text-[#FFB547] flex-shrink-0" />
              <div>
                <p className="font-extrabold text-sm">Subscription Expired</p>
                <p className="font-medium text-[#48565C] mt-0.5">
                  Your previous subscription has ended. All your habits, messages, and friendships are preserved. Renew at ₹199/month to reactivate your account.
                </p>
              </div>
            </div>
          )}

          {manageFeedback && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#174F4B]/40 bg-[#FAF7F0] p-4 text-xs font-semibold text-[#174F4B] shadow-lg">
              <CheckCircle2 className="h-5 w-5 text-[#174F4B] flex-shrink-0" />
              <span>{manageFeedback}</span>
            </div>
          )}

          {/* MANAGE SUBSCRIPTION CARD (Shown when account is Active) */}
          {isActivated && (
            <div
              data-testid="manage-subscription-card"
              className="rounded-3xl border border-[#174F4B]/35 bg-[#FAF7F0] p-6 shadow-xl space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DDD0] pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[#174F4B]/15 border border-[#174F4B]/30 flex items-center justify-center text-[#174F4B] shrink-0">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-[#263746]">Manage Subscription</h2>
                    <p className="text-xs text-[#48565C]">
                      {subStatus?.plan || 'GoReflexa Membership'} &bull; Account Active
                    </p>
                  </div>
                </div>
                <Link
                  href="/profile"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2 text-xs font-bold text-white transition shrink-0"
                >
                  <span>View Profile</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Account Status</span>
                  <span className="text-sm font-bold text-[#174F4B] mt-0.5 block">Active</span>
                </div>
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Current Period Ends</span>
                  <span className="text-sm font-bold text-[#263746] mt-0.5 block">
                    {subStatus?.endDate
                      ? new Date(subStatus.endDate).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'Active'}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5">
                  <span className="text-[11px] text-[#48565C] block">Renewal Method</span>
                  <span className="text-sm font-bold text-[#263746] mt-0.5 capitalize block">
                    {autoRenewalConsent ? 'Automatic (₹199/mo)' : 'Manual Renewal'}
                  </span>
                </div>
              </div>

              {subStatus?.endDate && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={savingManage}
                    onClick={() => handleToggleAutoRenewal(!autoRenewalConsent)}
                    className="rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] hover:border-[#174F4B] px-4 py-2 text-xs font-semibold text-[#263746] transition cursor-pointer disabled:opacity-50"
                  >
                    {autoRenewalConsent ? 'Switch to Manual Renewal' : 'Enable Auto-Renewal'}
                  </button>
                  {autoRenewalConsent && (
                    <button
                      type="button"
                      disabled={savingManage}
                      onClick={handleCancelAutoRenewal}
                      className="rounded-xl border border-[#174F4B]/40 bg-[#174F4B]/10 hover:bg-[#174F4B]/20 px-4 py-2 text-xs font-semibold text-[#174F4B] transition cursor-pointer disabled:opacity-50"
                    >
                      Cancel Auto-Renewal
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MAIN SUBSCRIPTION PLAN & ORDER SUMMARY CARD */}
          <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-6">
            <div className="absolute top-0 right-0 bg-[#174F4B] text-white px-4 py-1 text-[11px] font-black uppercase tracking-wider rounded-bl-2xl shadow-sm">
              {isIntroductoryEligible ? 'Introductory Offer' : 'Official Membership'}
            </div>

            <div>
              <div className="flex items-center space-x-2 text-[#174F4B] font-extrabold text-xs uppercase tracking-wider">
                <ShieldCheck className="h-4 w-4" />
                <span>GoReflexa Membership</span>
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold font-serif text-[#263746] tracking-tight">
                Activate Your GoReflexa Account
              </h1>
              <p className="text-xs sm:text-sm text-[#48565C] mt-1 leading-relaxed">
                Unlock unlimited habit creation, friend discovery, proof verification, social feeds, and private Huddles across both Web and Android.
              </p>
            </div>

            {/* Pricing & Order Summary */}
            <div
              data-testid="payment-order-summary"
              className="rounded-2xl border border-[#E3DDD0] bg-[#DCE7DF]/55 p-4 sm:p-5 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E3DDD0]">
                <div>
                  <div className="inline-flex items-center space-x-1.5 rounded-full bg-[#174F4B]/15 border border-[#174F4B]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#174F4B] mb-1.5">
                    <Sparkles className="h-3 w-3" />
                    <span>{billingLabel}</span>
                  </div>
                  <div className="flex items-baseline space-x-2">
                    <span className="text-4xl sm:text-5xl font-black text-[#263746] tracking-tight">
                      ₹{payableAmount}
                    </span>
                    <span className="text-xs sm:text-sm font-bold text-[#48565C]">
                      {isIntroductoryEligible ? 'total for first 2 months' : 'per month'}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#48565C] mt-1">
                    {isIntroductoryEligible
                      ? '₹99 one-time payment for the initial 60-day period (₹49.50/month equivalent).'
                      : 'Standard monthly billing period (30 days full access).'}
                  </p>
                </div>

                {isIntroductoryEligible && (
                  <div className="text-right sm:self-center shrink-0">
                    <span className="inline-block rounded-xl bg-[#174F4B]/15 border border-[#174F4B]/30 px-3 py-1.5 text-xs font-black text-[#174F4B]">
                      Save 75% on 2 Months
                    </span>
                  </div>
                )}
              </div>

              {/* Order Summary Breakdown */}
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between text-[#48565C]">
                  <span>Plan</span>
                  <span className="font-semibold text-[#263746]">GoReflexa Membership</span>
                </div>
                <div className="flex items-center justify-between text-[#48565C]">
                  <span>Billing Period</span>
                  <span className="font-semibold text-[#263746]">{billingLabel}</span>
                </div>
                {isIntroductoryEligible && (
                  <div className="flex items-center justify-between text-[#48565C]">
                    <span>Renewal Rate After 2 Months</span>
                    <span className="font-semibold text-[#263746]">₹199 / month</span>
                  </div>
                )}
                <div className="flex items-center justify-between border-t border-[#E3DDD0] pt-2 text-sm">
                  <span className="font-extrabold text-[#263746]">Total Due Today</span>
                  <span className="font-black text-[#263746]">₹{payableAmount}.00 INR</span>
                </div>
              </div>

              {/* Supported Razorpay Payment Methods */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E3DDD0] text-[11px] text-[#48565C]">
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-1">
                  <Smartphone className="h-3 w-3 text-[#174F4B]" />
                  <span>UPI</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-1">
                  <CreditCard className="h-3 w-3 text-[#174F4B]" />
                  <span>Cards</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-1">
                  <Building2 className="h-3 w-3 text-[#174F4B]" />
                  <span>Net Banking</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-1">
                  <Wallet className="h-3 w-3 text-[#174F4B]" />
                  <span>Wallets</span>
                </span>
              </div>
            </div>

            {/* Benefits */}
            <div className="space-y-3 pt-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#48565C]">
                Included with Your Active Account
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-medium text-[#263746]">
                {[
                  'Unlimited Daily, Weekly & Monthly Habit Creation',
                  'Friend Search, Discovery & Friend Requests',
                  'Custom Habit Alarm Sounds & Lock-Screen Alerts',
                  'Photo, Note & Video Proof Verification',
                  'Social Feed, Curved Moments & Camera Filters',
                  'Huddle Community Chat, Voice & Video Calls',
                  'Honor Points, Levels & Companion Guidance',
                  'Consistent Active Access on Web & Android',
                ].map((feat) => (
                  <div key={feat} className="flex items-center space-x-2.5">
                    <div className="flex h-4 w-4 items-center justify-center rounded-full bg-[#174F4B]/20 text-[#174F4B] shrink-0">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </div>
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            {!isActivated && (
              <>
                <div className="rounded-2xl border border-[#E3DDD0] bg-[#DCE7DF]/55 p-3.5 sm:p-4 space-y-2">
                  <label className="flex items-start space-x-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoRenewalConsent}
                      onChange={(e) => setAutoRenewalConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#E3DDD0] bg-[#FAF7F0] text-[#174F4B] focus:ring-[#174F4B] cursor-pointer"
                    />
                    <div className="text-xs leading-relaxed">
                      <span className="font-bold text-[#263746]">Renewal Preference</span>
                      <p className="text-[11px] text-[#48565C] mt-0.5">
                        {autoRenewalConsent
                          ? 'Opt in to automatic renewal at ₹199/month after the initial 2 months. You can switch to manual renewal anytime.'
                          : 'Default: Manual renewal. You will not be charged automatically; after 2 months you choose whether to renew at ₹199/month.'}
                      </p>
                    </div>
                  </label>
                </div>

                {isLegacyCapacitorWithoutRzp && !loadingStatus && (
                  <div
                    data-testid="legacy-apk-upi-notice"
                    className="rounded-2xl border border-[#FFB547]/40 bg-[#F5F0E6] p-3.5 text-xs text-[#FFB547] flex items-start gap-2.5"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Your current Android app build does not include the native Razorpay UPI SDK, so WebView checkout may display only Cards and Net Banking. Update to GoReflexa v1.0.4+ for native UPI (Google Pay, PhonePe, Paytm).
                    </span>
                  </div>
                )}

                {!gatewayConfigured && !loadingStatus && (
                  <div
                    data-testid="gateway-unconfigured-notice"
                    className="rounded-2xl border border-[#FFB547]/40 bg-[#F5F0E6] p-3.5 text-xs text-[#FFB547] flex items-start gap-2.5"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      {gatewayMode === 'live_pending_approval'
                        ? 'Live Razorpay payments remain locked in test mode until merchant verification and live approval are completed.'
                        : 'Razorpay payment gateway is not configured on the server yet. Checkout will be available once server payment settings are enabled.'}
                    </span>
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  <button
                    type="button"
                    data-testid="payment-checkout-btn"
                    onClick={handlePayment}
                    disabled={paymentUiState === 'processing' || paymentUiState === 'success' || !gatewayConfigured}
                    className="w-full flex items-center justify-center space-x-2 rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] px-6 py-4 text-sm sm:text-base font-extrabold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
                  >
                    <CreditCard className="h-5 w-5" />
                    <span>
                      {paymentUiState === 'processing'
                        ? 'Connecting to Razorpay...'
                        : isIntroductoryEligible
                        ? 'Pay ₹99 via Razorpay (2 Months)'
                        : 'Pay ₹199 via Razorpay (1 Month)'}
                    </span>
                    <ArrowRight className="h-4 w-4 ml-1" />
                  </button>
                </div>
              </>
            )}

            <div className="flex items-center justify-center space-x-2 text-[11px] text-[#48565C] pt-1 text-center">
              <Lock className="h-3.5 w-3.5 text-[#48565C] shrink-0" />
              <span>
                {isNativeAndroidRzp || isNativeRazorpayAvailable()
                  ? 'Powered by Official Razorpay Android SDK (UPI, Cards, Net Banking, Wallets). Verified server-side via HMAC-SHA256.'
                  : 'Powered by Razorpay Standard Checkout (UPI, Cards, Net Banking, Wallets). Verified server-side via HMAC-SHA256.'}
              </span>
            </div>
          </div>

          {/* PAYMENT HISTORY */}
          {paymentHistory.length > 0 && (
            <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center space-x-2 text-[#263746]">
                <Receipt className="h-4 w-4 text-[#174F4B]" />
                <h3 className="text-sm font-bold">Payment History</h3>
              </div>

              <div className="space-y-2">
                {paymentHistory.map((item) => {
                  const statusTone =
                    item.status === 'paid'
                      ? 'bg-[#174F4B]/15 border-[#174F4B]/30 text-[#174F4B]'
                      : item.status === 'pending' || item.status === 'created'
                      ? 'bg-[#FFB547]/15 border-[#FFB547]/30 text-[#FFB547]'
                      : 'bg-[#174F4B]/15 border-[#174F4B]/30 text-[#174F4B]';
                  return (
                    <div
                      key={item._id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-[#DCE7DF]/55 border border-[#E3DDD0] text-xs gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                          <span className="font-extrabold text-[#263746]">₹{item.amount}</span>
                          <span className="text-[#48565C]">&bull; {item.billingPeriod}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${statusTone}`}>
                            {item.status}
                          </span>
                          {item.refundStatus && item.refundStatus !== 'none' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[#FFB547]/40 bg-[#FFB547]/10 text-[#FFB547] capitalize">
                              Refund: {item.refundStatus}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#48565C] font-mono mt-0.5 truncate">
                          Order: {item.orderId} {item.paymentId ? `| Pay ID: ${item.paymentId}` : ''}
                        </p>
                      </div>

                      <div className="text-right text-[11px] text-[#48565C] shrink-0">
                        <div className="flex items-center space-x-1">
                          <Calendar className="h-3 w-3 text-[#48565C]" />
                          <span>
                            {new Date(item.createdAt).toLocaleDateString([], {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-[#E3DDD0] bg-[#F5F0E6] py-4 text-center text-xs text-[#48565C]">
        <p>&copy; 2026 GoReflexa. All rights reserved.</p>
      </footer>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
        </div>
      }
    >
      <PaymentContent />
    </React.Suspense>
  );
}
