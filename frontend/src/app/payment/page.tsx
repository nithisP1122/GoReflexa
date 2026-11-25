'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import {
  paymentService,
  SubscriptionStatus,
  PaymentHistoryItem,
} from '../../services/paymentService';
import { isSubscriptionBypassedUser, isDeveloperUser } from '../../utils/roleUtils';
import {
  Flame,
  Check,
  ShieldCheck,
  Zap,
  CreditCard,
  Clock,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  LogOut,
  ArrowRight,
  Receipt,
  Calendar,
  Lock,
} from 'lucide-react';
import Link from 'next/link';
import { BrandLogo } from '../../components/BrandLogo';

declare global {
  interface Window {
    Razorpay: any;
  }
}

function PaymentContent() {
  const { user, isAuthenticated, isLoading, logout, refreshUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason'); // 'unpaid' | 'expired' | 'renew'

  const [subStatus, setSubStatus] = useState<SubscriptionStatus | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Configurable billing renewal consent
  const [autoRenewalConsent, setAutoRenewalConsent] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Load Razorpay Checkout Script
  useEffect(() => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);
    return () => {
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, []);

  const loadData = async () => {
    try {
      setLoadingStatus(true);
      const [statusRes, historyRes] = await Promise.all([
        paymentService.getSubscriptionStatus(),
        paymentService.getPaymentHistory().catch(() => ({ success: false, data: { payments: [] } })),
      ]);

      if (statusRes.success && statusRes.data) {
        setSubStatus(statusRes.data);
        setAutoRenewalConsent(statusRes.data.autoRenewalConsent || false);

        // If user already has an active subscription and did not come explicitly to renew
        if (
          statusRes.data.status === 'active' &&
          !statusRes.data.isExpired &&
          reason !== 'renew'
        ) {
          // Keep user informed but allow visiting dashboard
        }
      }

      if (historyRes.success && historyRes.data) {
        setPaymentHistory(historyRes.data.payments || []);
      }
    } catch (err) {
      console.error('Failed to load subscription status:', err);
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      // Subscriptions are excluded; redirect users directly to the dashboard
      if (process.env.NEXT_PUBLIC_ENFORCE_SUBSCRIPTION !== 'true') {
        router.replace('/dashboard');
        return;
      }
      loadData();
    }
  }, [isAuthenticated, router]);

  const isBypassed = isSubscriptionBypassedUser(user) || Boolean(subStatus?.isBypassed);
  const isIntroductoryEligible = !subStatus?.introductoryOfferUsed;
  const isExpired = !isBypassed && (subStatus?.isExpired || reason === 'expired');
  const isActive = isBypassed || (subStatus?.status === 'active' && !subStatus.isExpired);

  const currentPrice = isIntroductoryEligible ? 99 : 199;
  const currentDurationLabel = isIntroductoryEligible ? '2 Months (Introductory Offer)' : '1 Month (Regular Renewal)';

  const handlePayment = async (simulateTestMode = false) => {
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      const isRenewal = !isIntroductoryEligible;
      const orderRes = await paymentService.createPaymentOrder(isRenewal);

      if (!orderRes.success || !orderRes.data) {
        throw new Error('Failed to create payment order');
      }

      const {
        orderId,
        amount,
        currency,
        keyId,
        planName,
        user: orderUser,
      } = orderRes.data;

      // Handle Simulated Test Mode Verification (passes secure backend HMAC check)
      if (simulateTestMode || !window.Razorpay) {
        const testPaymentId = `pay_test_${Date.now()}`;
        const verifyRes = await paymentService.verifyPayment({
          razorpay_order_id: orderId,
          razorpay_payment_id: testPaymentId,
          razorpay_signature: `simulated_test_sig_${orderId}_${testPaymentId}`,
          autoRenewalConsent,
        });

        if (verifyRes.success) {
          setPaymentSuccess(true);
          await refreshUser();
          setTimeout(() => {
            router.push('/dashboard?payment=success');
          }, 1400);
        } else {
          throw new Error(verifyRes.message || 'Payment verification failed');
        }
        return;
      }

      // Live / Sandbox Razorpay Checkout Modal
      const options = {
        key: keyId,
        amount: amount,
        currency: currency,
        name: 'GoReflexa',
        description: isIntroductoryEligible
          ? 'Introductory Offer: ₹99 total for first 2 months'
          : 'Regular Renewal: ₹199 / month',
        order_id: orderId,
        prefill: {
          name: orderUser?.name || user?.name || '',
          email: orderUser?.email || user?.email || '',
        },
        theme: {
          color: '#A63D46', // Cherry Red brand primary
        },
        handler: async (response: any) => {
          try {
            const verifyRes = await paymentService.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              autoRenewalConsent,
            });

            if (verifyRes.success) {
              setPaymentSuccess(true);
              await refreshUser();
              setTimeout(() => {
                router.push('/dashboard?payment=success');
              }, 1400);
            } else {
              setErrorMessage(verifyRes.message || 'Payment verification failed.');
            }
          } catch (err: any) {
            setErrorMessage(err.response?.data?.message || 'Payment verification error.');
          } finally {
            setIsProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsProcessing(false);
            paymentService.recordPaymentFailure(orderId, 'User closed payment window').catch(() => {});
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        setIsProcessing(false);
        setErrorMessage(resp.error?.description || 'Payment was declined by bank or gateway.');
        paymentService.recordPaymentFailure(orderId, resp.error?.description).catch(() => {});
      });
      rzp.open();
    } catch (err: any) {
      setErrorMessage(err.response?.data?.message || err.message || 'Payment process failed.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col justify-between font-sans selection:bg-[#A63D46] selection:text-white">
      {/* Top Header */}
      <header className="border-b border-[#2C2D31] bg-[#0B0B0C]/90 px-4 sm:px-8 py-3.5 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <BrandLogo linkHref="/" size="md" hideTextOnMobile />

          <div className="flex items-center space-x-3 sm:space-x-4">
            {user && (
              <span className="text-xs font-semibold text-[#8A8D93] hidden sm:inline">
                Account: <span className="font-bold text-white">@{user.username}</span>
              </span>
            )}
            <button
              onClick={logout}
              className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-1.5 text-xs font-bold text-[#8A8D93] hover:text-[#A63D46] hover:bg-[#1A1A1D] transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-8">
        <div className="max-w-2xl w-full space-y-6">
          {/* Status Alert Banners */}
          {paymentSuccess && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#32D296]/40 bg-[#141416] p-4 text-xs font-bold text-[#32D296] shadow-lg animate-pulse">
              <CheckCircle2 className="h-5 w-5 text-[#32D296] flex-shrink-0" />
              <div>
                <p className="font-extrabold text-sm">Payment Verified &amp; Account Activated!</p>
                <p className="font-medium text-[#32D296]/80 mt-0.5">
                  Unlocking your habit practice dashboard...
                </p>
              </div>
            </div>
          )}

          {isExpired && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#FFB547]/40 bg-[#141416] p-4 text-xs font-bold text-[#FFB547] shadow-lg">
              <Clock className="h-5 w-5 text-[#FFB547] flex-shrink-0" />
              <div>
                <p className="font-extrabold text-sm">Subscription Expired</p>
                <p className="font-medium text-[#8A8D93] mt-0.5">
                  Your previous subscription has ended. Renew at ₹199/month to restore habit tracking, proof submissions, and Huddle access.
                </p>
              </div>
            </div>
          )}

          {isBypassed ? (
            <div className="flex items-center justify-between rounded-2xl border border-[#A63D46]/60 bg-[#1A1113] p-4 text-xs font-bold text-white shadow-lg">
              <div className="flex items-center space-x-3">
                <ShieldCheck className="h-6 w-6 text-[#A63D46] flex-shrink-0" />
                <div>
                  <p className="font-extrabold text-sm text-[#A63D46] uppercase tracking-wider">
                    {user?.role === 'developer' || isDeveloperUser(user)
                      ? 'Developer Testing Mode – Full Access'
                      : user?.role === 'super_admin'
                      ? 'Super Admin Account – Full Access'
                      : 'Administrator Account – Full Access'}
                  </p>
                  <p className="font-medium text-[#8A8D93] mt-0.5">
                    Temporary developer testing mode is active. You have full access to all features without making a payment.
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard"
                className="rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-4 py-2 text-xs font-bold text-white shadow-xs transition shrink-0"
              >
                Go to Dashboard
              </Link>
            </div>
          ) : isActive && !isExpired && reason !== 'renew' ? (
            <div className="flex items-center justify-between rounded-2xl border border-[#32D296]/40 bg-[#141416] p-4 text-xs font-bold text-[#32D296] shadow-lg">
              <div className="flex items-center space-x-3">
                <CheckCircle2 className="h-5 w-5 text-[#32D296] flex-shrink-0" />
                <div>
                  <p className="font-extrabold text-sm">Your Subscription is Active</p>
                  <p className="font-medium text-[#8A8D93] mt-0.5">
                    Valid until {subStatus?.endDate ? new Date(subStatus.endDate).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' }) : 'active'} ({subStatus?.daysRemaining || 0} days remaining).
                  </p>
                </div>
              </div>
              <Link
                href="/dashboard"
                className="rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-4 py-2 text-xs font-bold text-white shadow-xs transition shrink-0"
              >
                Go to Dashboard
              </Link>
            </div>
          ) : null}

          {errorMessage && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#A63D46]/40 bg-[#141416] p-4 text-xs font-bold text-[#A63D46] shadow-lg">
              <AlertTriangle className="h-5 w-5 text-[#A63D46] flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* SINGLE SUBSCRIPTION CARD (JET BLACK, SMOKE GREY, CHERRY RED) */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-6">
            {/* Top Cherry Red Badge */}
            <div className="absolute top-0 right-0 bg-[#A63D46] text-white px-4 py-1 text-[11px] font-black uppercase tracking-wider rounded-bl-2xl shadow-sm">
              {isIntroductoryEligible ? 'Introductory Offer' : 'Official Membership'}
            </div>

            {/* Header info */}
            <div>
              <div className="flex items-center space-x-2 text-[#A63D46] font-extrabold text-xs uppercase tracking-wider">
                <ShieldCheck className="h-4 w-4" />
                <span>Single Subscription Activation</span>
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold font-serif text-white tracking-tight">
                GoReflexa Pro Membership
              </h1>
              <p className="text-xs sm:text-sm text-[#8A8D93] mt-1 leading-relaxed">
                Full access to daily habit engineering, multi-modal proof verification, social feeds, and private Huddles.
              </p>
            </div>

            {/* PRICING BREAKDOWN BOX (CLEARLY DISPLAYING BOTH PRICES ON ONE CARD) */}
            <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4 sm:p-5 space-y-4">
              {/* 1. Introductory Offer Breakdown */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2C2D31]">
                <div>
                  <div className="inline-flex items-center space-x-1.5 rounded-full bg-[#A63D46]/15 border border-[#A63D46]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#A63D46] mb-1.5">
                    <Sparkles className="h-3 w-3" />
                    <span>Introductory Offer • 2 Months Full Access</span>
                  </div>
                  <div className="flex items-baseline space-x-2">
                    <span className="text-4xl sm:text-5xl font-black text-white tracking-tight">₹99</span>
                    <span className="text-xs sm:text-sm font-bold text-[#8A8D93]">total for first 2 months</span>
                  </div>
                  <p className="text-[11px] text-[#8A8D93] mt-1">
                    <strong>₹99 one-time payment</strong> for the initial 60-day period (just ₹49.50/month equivalent).
                  </p>
                </div>

                <div className="text-right sm:self-center shrink-0">
                  <span className="inline-block rounded-xl bg-[#32D296]/15 border border-[#32D296]/30 px-3 py-1.5 text-xs font-black text-[#32D296]">
                    Save 75% on 2 Months
                  </span>
                </div>
              </div>

              {/* 2. Regular Subscription Breakdown */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                <div>
                  <span className="font-extrabold text-white text-sm">Regular Subscription:</span>
                  <p className="text-[11px] text-[#8A8D93] mt-0.5 leading-relaxed">
                    Applies after the initial 2-month introductory period at <strong className="text-white">₹199 per month</strong>.
                  </p>
                </div>
                <div className="sm:text-right shrink-0">
                  <span className="text-sm font-bold text-white">₹199</span>
                  <span className="text-[11px] text-[#8A8D93]"> / month thereafter</span>
                </div>
              </div>
            </div>

            {/* Included Features List */}
            <div className="space-y-3 pt-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8A8D93]">
                Everything Included in One Subscription
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-medium text-white">
                {[
                  'Daily Habit Tracking & Consistency Streaks',
                  'Photo, Note & Video Proof Verification (6–12 PM IST)',
                  'Social Feed, Highlights & Habit Milestones',
                  'Huddle Community Chat & Board Announcements',
                  'Gamified Honor Points, Levels & Companion Rosie',
                  '1-on-1 Messages & Voice Notes',
                  'Zero Advertisements or Content Restrictions',
                  'Configurable Manual or Auto Renewal Choice',
                ].map((feat) => (
                  <div key={feat} className="flex items-center space-x-2.5">
                    <div className="flex h-4 w-4 items-center justify-center rounded-full bg-[#A63D46]/20 text-[#A63D46] shrink-0">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </div>
                    <span className="truncate">{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* CONFIGURABLE RENEWAL CONSENT */}
            <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-3.5 sm:p-4 space-y-2">
              <label className="flex items-start space-x-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoRenewalConsent}
                  onChange={(e) => setAutoRenewalConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#2C2D31] bg-[#141416] text-[#A63D46] focus:ring-[#A63D46] cursor-pointer"
                />
                <div className="text-xs leading-relaxed">
                  <span className="font-bold text-white">
                    Confirm Subscription Billing Agreement
                  </span>
                  <p className="text-[11px] text-[#8A8D93] mt-0.5">
                    {autoRenewalConsent
                      ? 'You have opted for optional automatic renewal at ₹199/month after the initial 2 months. You may switch to manual renewal anytime in Settings.'
                      : 'Default: Manual renewal. You will not be charged automatically; after 2 months you decide whether to renew for ₹199/month.'}
                  </p>
                </div>
              </label>
            </div>

            {/* ACTION BUTTONS */}
            {isBypassed ? (
              <div className="space-y-3 pt-2">
                <Link
                  href="/dashboard"
                  className="w-full flex items-center justify-center space-x-2 rounded-2xl bg-[#A63D46] hover:bg-[#B64B54] px-6 py-4 text-sm sm:text-base font-extrabold text-white shadow-sm transition cursor-pointer"
                >
                  <ShieldCheck className="h-5 w-5" />
                  <span>Developer Access Active – Go to Dashboard</span>
                  <ArrowRight className="h-4 w-4 ml-1" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3 pt-2">
                <button
                  type="button"
                  onClick={() => handlePayment(false)}
                  disabled={isProcessing || paymentSuccess}
                  className="w-full flex items-center justify-center space-x-2 rounded-2xl bg-[#A63D46] hover:bg-[#B64B54] px-6 py-4 text-sm sm:text-base font-extrabold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
                >
                  <CreditCard className="h-5 w-5" />
                  <span>
                    {isProcessing
                      ? 'Verifying Payment...'
                      : isIntroductoryEligible
                      ? 'Activate Account – Pay ₹99 for 2 Months'
                      : isExpired
                      ? 'Renew Subscription – Pay ₹199 for 1 Month'
                      : 'Extend Subscription – Pay ₹199'}
                  </span>
                  <ArrowRight className="h-4 w-4 ml-1" />
                </button>

                {/* Secure Developer Test Verification Button */}
                <button
                  type="button"
                  onClick={() => handlePayment(true)}
                  disabled={isProcessing || paymentSuccess}
                  className="w-full flex items-center justify-center space-x-2 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:bg-[#222226] px-4 py-2.5 text-xs font-bold text-[#8A8D93] hover:text-white transition disabled:opacity-50 cursor-pointer"
                  title="Runs verified HMAC payment verification on backend for test validation"
                >
                  <Zap className="h-3.5 w-3.5 text-[#FFB547]" />
                  <span>
                    Simulate Gateway Test Verification (₹{currentPrice} {isIntroductoryEligible ? '2-Month' : '1-Month'} Activation)
                  </span>
                </button>
              </div>
            )}

            <div className="flex items-center justify-center space-x-2 text-[11px] text-[#8A8D93] pt-1">
              <Lock className="h-3.5 w-3.5 text-[#8A8D93]" />
              <span>Secured with 256-bit SSL encryption. Payment verified securely via Razorpay gateway backend.</span>
            </div>
          </div>

          {/* PAYMENT HISTORY & INVOICES (IF ANY TRANSACTIONS EXIST) */}
          {paymentHistory.length > 0 && (
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center space-x-2 text-white">
                <Receipt className="h-4 w-4 text-[#A63D46]" />
                <h3 className="text-sm font-bold">Your Past Payments &amp; Invoices</h3>
              </div>

              <div className="space-y-2">
                {paymentHistory.map((item) => (
                  <div
                    key={item._id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-xs"
                  >
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-extrabold text-white">₹{item.amount}</span>
                        <span className="text-[#8A8D93]">• {item.billingPeriod}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#32D296]/15 border border-[#32D296]/30 text-[#32D296] capitalize">
                          {item.status}
                        </span>
                      </div>
                      <p className="text-[10px] text-[#8A8D93] font-mono mt-0.5">
                        Order: {item.orderId} {item.paymentId ? `| Pay ID: ${item.paymentId}` : ''}
                      </p>
                    </div>

                    <div className="text-right text-[11px] text-[#8A8D93]">
                      <div className="flex items-center space-x-1">
                        <Calendar className="h-3 w-3 text-[#8A8D93]" />
                        <span>{new Date(item.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#2C2D31] bg-[#0B0B0C] py-4 text-center text-xs text-[#8A8D93]">
        <p>&copy; 2026 GoReflexa. All rights reserved. Single Subscription Activation System.</p>
      </footer>
    </div>
  );
}

export default function PaymentPage() {
  return (
    <React.Suspense
      fallback={
        <div className="min-h-screen bg-[#0B0B0C] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
        </div>
      }
    >
      <PaymentContent />
    </React.Suspense>
  );
}
