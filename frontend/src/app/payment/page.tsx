'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../context/AuthContext';
import {
  paymentService,
  SubscriptionStatus,
  PaymentHistoryItem,
} from '../../services/paymentService';
import { isAccountActivatedUser } from '../../utils/roleUtils';
import {
  isAndroidPlayBillingPlatform,
  loadPlaySubscriptionProducts,
  launchPlaySubscriptionPurchase,
  queryPlayActivePurchases,
  acknowledgePlayPurchase,
  openPlaySubscriptionManagement,
  subscribePlayBillingEvents,
  PlayProductDetails,
  PlayPurchaseRecord,
} from '../../utils/playBilling';
import {
  Check,
  ShieldCheck,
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
  ArrowLeft,
  Settings,
  RotateCcw,
  ExternalLink,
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
  const reason = searchParams.get('reason'); // 'add_habit' | 'friends' | 'activate' | 'expired' | 'renew' | 'manage'
  const rawNext = searchParams.get('next');
  const nextPath = rawNext && rawNext.startsWith('/') ? rawNext : '/dashboard';

  const [subStatus, setSubStatus] = useState<SubscriptionStatus | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryItem[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [savingManage, setSavingManage] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [manageFeedback, setManageFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoRenewalConsent, setAutoRenewalConsent] = useState(false);
  const [isAndroidPlay, setIsAndroidPlay] = useState(false);
  const [playProduct, setPlayProduct] = useState<PlayProductDetails | null>(null);
  const [playBillingAvailable, setPlayBillingAvailable] = useState(true);
  const [restoringPlay, setRestoringPlay] = useState(false);

  useEffect(() => {
    setIsAndroidPlay(isAndroidPlayBillingPlatform());
  }, []);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Load Razorpay Checkout script ONLY on Web (never inside Android Play Store app)
  useEffect(() => {
    if (isAndroidPlay) return;
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    document.body.appendChild(script);
    return () => {
      if (document.body.contains(script)) {
        document.body.removeChild(script);
      }
    };
  }, [isAndroidPlay]);

  const verifyPlayPurchaseOnBackend = async (purchase: PlayPurchaseRecord) => {
    if (!purchase?.purchaseToken || !purchase?.productId) return;
    if (purchase.purchaseState === 2) {
      setIsProcessing(false);
      setRestoringPlay(false);
      setManageFeedback(
        'Your Google Play payment is pending confirmation. Your account will activate automatically once payment clears.'
      );
      return;
    }

    try {
      setIsProcessing(true);
      const verifyRes = await paymentService.verifyGooglePlayPurchase({
        purchaseToken: purchase.purchaseToken,
        productId: purchase.productId,
        packageName: purchase.packageName,
      });

      if (verifyRes.success && verifyRes.code === 'PAYMENT_PENDING') {
        setManageFeedback(verifyRes.message);
        return;
      }

      if (verifyRes.success) {
        if (!purchase.isAcknowledged) {
          acknowledgePlayPurchase(purchase.purchaseToken);
        }
        setPaymentSuccess(true);
        await refreshUser();
        await loadData();
        setTimeout(() => {
          router.push(nextPath);
        }, 1400);
      } else {
        setErrorMessage(verifyRes.message || 'Google Play purchase verification failed.');
      }
    } catch (err: any) {
      setErrorMessage(
        err?.response?.data?.message || 'Unable to verify Google Play purchase with the server.'
      );
    } finally {
      setIsProcessing(false);
      setRestoringPlay(false);
    }
  };

  // Subscribe to native Android Google Play Billing events when running on Android
  useEffect(() => {
    if (!isAndroidPlay || !isAuthenticated) return;
    const unsub = subscribePlayBillingEvents((evt) => {
      if (evt.type === 'products_loaded') {
        setPlayBillingAvailable(evt.billingAvailable !== false);
        if (evt.products && evt.products.length > 0) {
          setPlayProduct(evt.products[0]);
        }
      } else if (evt.type === 'purchase_updated' && evt.purchase) {
        verifyPlayPurchaseOnBackend(evt.purchase);
      } else if (evt.type === 'purchases_queried') {
        const active = (evt.purchases || []).find((p) => p.purchaseState === 1 || p.purchaseState === 2);
        if (active) {
          verifyPlayPurchaseOnBackend(active);
        } else {
          setRestoringPlay(false);
          setIsProcessing(false);
          setManageFeedback('No active Google Play subscription was found for this Google account.');
        }
      } else if (evt.type === 'purchase_cancelled') {
        setIsProcessing(false);
        setRestoringPlay(false);
        setErrorMessage(evt.message || 'Google Play purchase was cancelled.');
      } else if (evt.type === 'already_owned') {
        setManageFeedback(evt.message || 'Restoring your existing Google Play subscription...');
      } else if (
        evt.type === 'purchase_error' ||
        evt.type === 'billing_unavailable' ||
        evt.type === 'product_not_found' ||
        evt.type === 'offer_unavailable'
      ) {
        setIsProcessing(false);
        setRestoringPlay(false);
        if (evt.type === 'billing_unavailable') {
          setPlayBillingAvailable(false);
        }
        setErrorMessage(evt.message || 'Google Play Billing is unavailable right now.');
      }
    });
    return unsub;
  }, [isAndroidPlay, isAuthenticated]);

  useEffect(() => {
    if (!isAndroidPlay || !isAuthenticated) return;
    const productId = subStatus?.playProductId || 'goreflexa_pro_membership';
    loadPlaySubscriptionProducts([productId]);
  }, [isAndroidPlay, isAuthenticated, subStatus?.playProductId]);

  const loadData = async () => {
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
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    }
  }, [isAuthenticated]);

  const isActivated = Boolean(subStatus?.isActivated ?? isAccountActivatedUser(user));
  const isIntroductoryEligible = !subStatus?.introductoryOfferUsed;
  const isExpired = !isActivated && (Boolean(subStatus?.isExpired) || reason === 'expired');
  const gatewayConfigured = subStatus?.gatewayConfigured !== false;
  const gatewayMode = subStatus?.gatewayMode || 'unconfigured';
  const playBillingConfigured = subStatus?.playBillingConfigured !== false;
  const playProductId = subStatus?.playProductId || 'goreflexa_pro_membership';
  const primaryPlayOffer = playProduct?.offers?.[0] || null;
  const primaryPlayPrice = primaryPlayOffer?.pricingPhases?.[0]?.formattedPrice || null;

  const handleGooglePlaySubscribe = () => {
    setErrorMessage(null);
    setManageFeedback(null);
    setIsProcessing(true);
    const uid = user?.id || (user as any)?._id || '';
    const launched = launchPlaySubscriptionPurchase(
      playProductId,
      primaryPlayOffer?.offerToken || '',
      uid ? String(uid) : ''
    );
    if (!launched) {
      setIsProcessing(false);
      setErrorMessage('Google Play Billing bridge is unavailable on this device.');
    }
  };

  const handleRestorePlayPurchase = () => {
    setErrorMessage(null);
    setManageFeedback(null);
    setRestoringPlay(true);
    const ok = queryPlayActivePurchases();
    if (!ok) {
      setRestoringPlay(false);
      setErrorMessage('Unable to query Google Play purchases on this device.');
    }
  };

  const handlePayment = async () => {
    if (isAndroidPlay) {
      handleGooglePlaySubscribe();
      return;
    }
    setErrorMessage(null);
    setManageFeedback(null);
    setIsProcessing(true);

    try {
      const isRenewal = !isIntroductoryEligible;
      const orderRes = await paymentService.createPaymentOrder(isRenewal);

      if (!orderRes.success || !orderRes.data) {
        throw new Error('Failed to create payment order.');
      }

      const { orderId, amount, currency, keyId, user: orderUser } = orderRes.data;

      if (typeof window === 'undefined' || !window.Razorpay) {
        await paymentService.recordPaymentFailure(orderId, 'Payment checkout script failed to load', 'failed').catch(() => {});
        setErrorMessage('Razorpay Checkout could not load. Please check your internet connection and try again.');
        setIsProcessing(false);
        return;
      }

      const options = {
        key: keyId,
        amount,
        currency,
        name: 'GoReflexa',
        description: isIntroductoryEligible
          ? 'Introductory Offer: ₹99 total for first 2 months'
          : 'GoReflexa Pro Renewal: ₹199 / month',
        order_id: orderId,
        prefill: {
          name: orderUser?.name || user?.name || '',
          email: orderUser?.email || user?.email || '',
        },
        theme: {
          color: '#A63D46',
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
              await loadData();
              setTimeout(() => {
                router.push(nextPath);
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
            setErrorMessage('Payment was cancelled before completion. Your account status was not changed.');
            paymentService
              .recordPaymentFailure(orderId, 'User cancelled payment checkout', 'cancelled')
              .then(() => loadData())
              .catch(() => {});
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp: any) => {
        setIsProcessing(false);
        const desc = resp?.error?.description || 'Payment was declined by your bank or payment gateway.';
        setErrorMessage(desc);
        paymentService
          .recordPaymentFailure(orderId, desc, 'failed')
          .then(() => loadData())
          .catch(() => {});
      });
      rzp.open();
    } catch (err: any) {
      setErrorMessage(
        err?.response?.data?.message || err?.message || 'Unable to start payment right now.'
      );
      setIsProcessing(false);
    }
  };

  const handleToggleAutoRenewal = async (nextConsent: boolean) => {
    try {
      setSavingManage(true);
      setManageFeedback(null);
      setErrorMessage(null);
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
      setErrorMessage(err?.response?.data?.message || 'Failed to update renewal setting.');
    } finally {
      setSavingManage(false);
    }
  };

  const handleCancelAutoRenewal = async () => {
    try {
      setSavingManage(true);
      setManageFeedback(null);
      setErrorMessage(null);
      const res = await paymentService.cancelSubscriptionAutoRenewal();
      if (res.success) {
        setAutoRenewalConsent(false);
        setManageFeedback(res.message);
        await loadData();
      }
    } catch (err: any) {
      setErrorMessage(err?.response?.data?.message || 'Failed to cancel automatic renewal.');
    } finally {
      setSavingManage(false);
    }
  };

  const contextMessage =
    reason === 'add_habit'
      ? 'Activate your GoReflexa Pro subscription to create and track new habits.'
      : reason === 'friends'
      ? 'Activate your GoReflexa Pro subscription to search for friends and connect across the community.'
      : reason === 'expired'
      ? 'Your previous subscription has ended. Renew at ₹199/month to reactivate your account.'
      : null;

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col justify-between font-sans selection:bg-[#A63D46] selection:text-white">
      <header className="border-b border-[#2C2D31] bg-[#0B0B0C]/90 px-4 sm:px-8 py-3.5 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-1.5 text-xs font-semibold text-[#8A8D93] hover:text-white hover:border-[#A63D46] transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Dashboard</span>
            </Link>
            <BrandLogo linkHref="/dashboard" size="md" hideTextOnMobile />
          </div>

          <div className="flex items-center space-x-3">
            <span
              data-testid="payment-account-status-badge"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                isActivated
                  ? 'bg-[#32D296]/15 border-[#32D296]/40 text-[#32D296]'
                  : 'bg-[#141416] border-[#A63D46]/40 text-[#E5A3A9]'
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isActivated ? 'bg-[#32D296]' : 'bg-[#A63D46]'}`} />
              <span>{isActivated ? 'Activated' : 'Deactivated'}</span>
            </span>
            <button
              onClick={logout}
              className="flex items-center space-x-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-1.5 text-xs font-bold text-[#8A8D93] hover:text-[#A63D46] hover:bg-[#1A1A1D] transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-8">
        <div className="max-w-2xl w-full space-y-6">
          {paymentSuccess && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#32D296]/40 bg-[#141416] p-4 text-xs font-bold text-[#32D296] shadow-lg">
              <CheckCircle2 className="h-5 w-5 text-[#32D296] flex-shrink-0" />
              <div>
                <p className="font-extrabold text-sm">Payment Verified &amp; Account Activated!</p>
                <p className="font-medium text-[#32D296]/80 mt-0.5">
                  Redirecting you back to GoReflexa...
                </p>
              </div>
            </div>
          )}

          {contextMessage && !isActivated && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#A63D46]/40 bg-[#141416] p-4 text-xs text-[#E5A3A9] shadow-lg">
              <Sparkles className="h-5 w-5 text-[#A63D46] flex-shrink-0" />
              <span className="font-semibold leading-relaxed">{contextMessage}</span>
            </div>
          )}

          {isExpired && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#FFB547]/40 bg-[#141416] p-4 text-xs font-bold text-[#FFB547] shadow-lg">
              <Clock className="h-5 w-5 text-[#FFB547] flex-shrink-0" />
              <div>
                <p className="font-extrabold text-sm">Subscription Expired</p>
                <p className="font-medium text-[#8A8D93] mt-0.5">
                  Your previous subscription has ended. All your habits, messages, and friendships are preserved. Renew at ₹199/month to reactivate your account.
                </p>
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#A63D46]/40 bg-[#141416] p-4 text-xs font-bold text-[#E5A3A9] shadow-lg">
              <AlertTriangle className="h-5 w-5 text-[#A63D46] flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {manageFeedback && (
            <div className="flex items-center space-x-3 rounded-2xl border border-[#32D296]/40 bg-[#141416] p-4 text-xs font-semibold text-[#32D296] shadow-lg">
              <CheckCircle2 className="h-5 w-5 text-[#32D296] flex-shrink-0" />
              <span>{manageFeedback}</span>
            </div>
          )}

          {/* MANAGE SUBSCRIPTION CARD (Shown when account is Activated) */}
          {isActivated && (
            <div
              data-testid="manage-subscription-card"
              className="rounded-3xl border border-[#32D296]/35 bg-[#141416] p-6 shadow-xl space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2C2D31] pb-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-[#32D296]/15 border border-[#32D296]/30 flex items-center justify-center text-[#32D296] shrink-0">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-white">Manage Subscription</h2>
                    <p className="text-xs text-[#8A8D93]">
                      {subStatus?.plan || 'GoReflexa Pro Membership'} &bull; Account Activated
                    </p>
                  </div>
                </div>
                <Link
                  href="/profile"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-4 py-2 text-xs font-bold text-white transition shrink-0"
                >
                  <span>View Profile</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-3.5">
                  <span className="text-[11px] text-[#8A8D93] block">Status</span>
                  <span className="text-sm font-bold text-[#32D296] mt-0.5 block">Activated</span>
                </div>
                <div className="rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-3.5">
                  <span className="text-[11px] text-[#8A8D93] block">Current Period Ends</span>
                  <span className="text-sm font-bold text-white mt-0.5 block">
                    {subStatus?.endDate
                      ? new Date(subStatus.endDate).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })
                      : 'Active'}
                  </span>
                </div>
                <div className="rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] p-3.5">
                  <span className="text-[11px] text-[#8A8D93] block">Renewal Method</span>
                  <span className="text-sm font-bold text-white mt-0.5 capitalize block">
                    {autoRenewalConsent ? 'Automatic (₹199/mo)' : 'Manual Renewal'}
                  </span>
                </div>
              </div>

              {subStatus?.endDate && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  {subStatus?.provider === 'google_play' || isAndroidPlay ? (
                    <button
                      type="button"
                      onClick={() => openPlaySubscriptionManagement(playProductId)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#A63D46] px-4 py-2 text-xs font-semibold text-white transition cursor-pointer"
                    >
                      <span>Manage or Cancel in Google Play</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#8A8D93]" />
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={savingManage}
                        onClick={() => handleToggleAutoRenewal(!autoRenewalConsent)}
                        className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#A63D46] px-4 py-2 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                      >
                        {autoRenewalConsent ? 'Switch to Manual Renewal' : 'Enable Auto-Renewal Reminder'}
                      </button>
                      {autoRenewalConsent && (
                        <button
                          type="button"
                          disabled={savingManage}
                          onClick={handleCancelAutoRenewal}
                          className="rounded-xl border border-[#A63D46]/40 bg-[#A63D46]/10 hover:bg-[#A63D46]/20 px-4 py-2 text-xs font-semibold text-[#E5A3A9] transition cursor-pointer disabled:opacity-50"
                        >
                          Cancel Auto-Renewal
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* MAIN SUBSCRIPTION PLAN CARD */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 sm:p-8 shadow-2xl relative overflow-hidden space-y-6">
            <div className="absolute top-0 right-0 bg-[#A63D46] text-white px-4 py-1 text-[11px] font-black uppercase tracking-wider rounded-bl-2xl shadow-sm">
              {isIntroductoryEligible ? 'Introductory Offer' : 'Official Membership'}
            </div>

            <div>
              <div className="flex items-center space-x-2 text-[#A63D46] font-extrabold text-xs uppercase tracking-wider">
                <ShieldCheck className="h-4 w-4" />
                <span>GoReflexa Pro Subscription</span>
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold font-serif text-white tracking-tight">
                GoReflexa Pro Membership
              </h1>
              <p className="text-xs sm:text-sm text-[#8A8D93] mt-1 leading-relaxed">
                Activate your account for unlimited habit creation, friend discovery, proof verification, social feeds, and private Huddles.
              </p>
            </div>

            {/* Pricing Tiers */}
            <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2C2D31]">
                <div>
                  <div className="inline-flex items-center space-x-1.5 rounded-full bg-[#A63D46]/15 border border-[#A63D46]/30 px-2.5 py-0.5 text-[11px] font-bold text-[#A63D46] mb-1.5">
                    <Sparkles className="h-3 w-3" />
                    <span>Introductory Offer &bull; 2 Months Full Access</span>
                  </div>
                  <div className="flex items-baseline space-x-2">
                    <span className="text-4xl sm:text-5xl font-black text-white tracking-tight">₹99</span>
                    <span className="text-xs sm:text-sm font-bold text-[#8A8D93]">total for first 2 months</span>
                  </div>
                  <p className="text-[11px] text-[#8A8D93] mt-1">
                    <strong>₹99 one-time payment</strong> for the initial 60-day period (₹49.50/month equivalent).
                  </p>
                </div>

                <div className="text-right sm:self-center shrink-0">
                  <span className="inline-block rounded-xl bg-[#32D296]/15 border border-[#32D296]/30 px-3 py-1.5 text-xs font-black text-[#32D296]">
                    Save 75% on 2 Months
                  </span>
                </div>
              </div>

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

            {/* Benefits */}
            <div className="space-y-3 pt-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#8A8D93]">
                Included with Your Activated Account
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs font-medium text-white">
                {[
                  'Unlimited Daily, Weekly & Monthly Habit Creation',
                  'Friend Search, Discovery & Friend Requests',
                  'Custom Habit Alarm Sounds & Lock-Screen Alerts',
                  'Photo, Note & Video Proof Verification',
                  'Social Feed, Highlights & Consistency Streaks',
                  'Huddle Community Chat, Voice & Video Calls',
                  'Honor Points, Levels & Companion Guidance',
                  'Manage Subscription & Manual or Auto Renewal',
                ].map((feat) => (
                  <div key={feat} className="flex items-center space-x-2.5">
                    <div className="flex h-4 w-4 items-center justify-center rounded-full bg-[#A63D46]/20 text-[#A63D46] shrink-0">
                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                    </div>
                    <span>{feat}</span>
                  </div>
                ))}
              </div>
            </div>

            {!isActivated && (
              <>
                {!isAndroidPlay && (
                  <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-3.5 sm:p-4 space-y-2">
                    <label className="flex items-start space-x-3 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoRenewalConsent}
                        onChange={(e) => setAutoRenewalConsent(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-[#2C2D31] bg-[#141416] text-[#A63D46] focus:ring-[#A63D46] cursor-pointer"
                      />
                      <div className="text-xs leading-relaxed">
                        <span className="font-bold text-white">Renewal Preference</span>
                        <p className="text-[11px] text-[#8A8D93] mt-0.5">
                          {autoRenewalConsent
                            ? 'Opt in to automatic renewal at ₹199/month after the initial 2 months. You can switch to manual renewal anytime.'
                            : 'Default: Manual renewal. You will not be charged automatically; after 2 months you choose whether to renew at ₹199/month.'}
                        </p>
                      </div>
                    </label>
                  </div>
                )}

                {!isAndroidPlay && !gatewayConfigured && !loadingStatus && (
                  <div className="rounded-2xl border border-[#FFB547]/40 bg-[#0B0B0C] p-3.5 text-xs text-[#FFB547] flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      {gatewayMode === 'live_pending_approval'
                        ? 'Live Razorpay payments remain locked in test mode until merchant verification and live approval are completed.'
                        : 'Razorpay web payment gateway credentials are not yet configured on the server. Web checkout will be enabled as soon as gateway keys are configured.'}
                    </span>
                  </div>
                )}

                {isAndroidPlay && (!playBillingConfigured || !playBillingAvailable) && !loadingStatus && (
                  <div className="rounded-2xl border border-[#FFB547]/40 bg-[#0B0B0C] p-3.5 text-xs text-[#FFB547] flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      {!playBillingAvailable
                        ? 'Google Play Billing is not available on this device. Install GoReflexa from Google Play to subscribe.'
                        : 'Google Play Billing server verification is awaiting Play Console service account configuration.'}
                    </span>
                  </div>
                )}

                <div className="space-y-3 pt-1">
                  {isAndroidPlay ? (
                    <>
                      <button
                        type="button"
                        data-testid="play-billing-checkout-btn"
                        onClick={handleGooglePlaySubscribe}
                        disabled={isProcessing || paymentSuccess || !playBillingAvailable || !playBillingConfigured}
                        className="w-full flex items-center justify-center space-x-2 rounded-2xl bg-[#A63D46] hover:bg-[#B64B54] px-6 py-4 text-sm sm:text-base font-extrabold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
                      >
                        <CreditCard className="h-5 w-5" />
                        <span>
                          {isProcessing
                            ? 'Connecting to Google Play...'
                            : primaryPlayPrice
                            ? `Subscribe via Google Play – ${primaryPlayPrice}`
                            : 'Subscribe via Google Play'}
                        </span>
                        <ArrowRight className="h-4 w-4 ml-1" />
                      </button>
                      <button
                        type="button"
                        onClick={handleRestorePlayPurchase}
                        disabled={restoringPlay || isProcessing}
                        className="w-full flex items-center justify-center space-x-2 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#A63D46] px-4 py-3 text-xs font-bold text-[#E5A3A9] transition cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{restoringPlay ? 'Checking Google Play Purchases...' : 'Restore Google Play Subscription'}</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      data-testid="payment-checkout-btn"
                      onClick={handlePayment}
                      disabled={isProcessing || paymentSuccess || !gatewayConfigured}
                      className="w-full flex items-center justify-center space-x-2 rounded-2xl bg-[#A63D46] hover:bg-[#B64B54] px-6 py-4 text-sm sm:text-base font-extrabold text-white shadow-sm transition active:scale-98 disabled:opacity-50 cursor-pointer"
                    >
                      <CreditCard className="h-5 w-5" />
                      <span>
                        {isProcessing
                          ? 'Processing Payment...'
                          : isIntroductoryEligible
                          ? 'Activate Account – Pay ₹99 for 2 Months'
                          : 'Renew Subscription – Pay ₹199 for 1 Month'}
                      </span>
                      <ArrowRight className="h-4 w-4 ml-1" />
                    </button>
                  )}
                </div>
              </>
            )}

            <div className="flex items-center justify-center space-x-2 text-[11px] text-[#8A8D93] pt-1 text-center">
              <Lock className="h-3.5 w-3.5 text-[#8A8D93] shrink-0" />
              <span>
                {isAndroidPlay
                  ? 'Billed securely through Google Play Billing. Verified server-side via Google Play Developer API.'
                  : 'Secured via Razorpay India (UPI, Cards, NetBanking) for web subscriptions. Verified cryptographically on our server.'}
              </span>
            </div>
          </div>

          {/* PAYMENT HISTORY */}
          {paymentHistory.length > 0 && (
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center space-x-2 text-white">
                <Receipt className="h-4 w-4 text-[#A63D46]" />
                <h3 className="text-sm font-bold">Payment History</h3>
              </div>

              <div className="space-y-2">
                {paymentHistory.map((item) => {
                  const statusTone =
                    item.status === 'paid'
                      ? 'bg-[#32D296]/15 border-[#32D296]/30 text-[#32D296]'
                      : item.status === 'pending' || item.status === 'created'
                      ? 'bg-[#FFB547]/15 border-[#FFB547]/30 text-[#FFB547]'
                      : 'bg-[#A63D46]/15 border-[#A63D46]/30 text-[#E5A3A9]';
                  return (
                    <div
                      key={item._id}
                      className="flex items-center justify-between p-3 rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] text-xs gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center space-x-2 flex-wrap">
                          <span className="font-extrabold text-white">₹{item.amount}</span>
                          <span className="text-[#8A8D93]">&bull; {item.billingPeriod}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border capitalize ${statusTone}`}>
                            {item.status}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#8A8D93] font-mono mt-0.5 truncate">
                          Order: {item.orderId} {item.paymentId ? `| Pay ID: ${item.paymentId}` : ''}
                        </p>
                      </div>

                      <div className="text-right text-[11px] text-[#8A8D93] shrink-0">
                        <div className="flex items-center space-x-1">
                          <Calendar className="h-3 w-3 text-[#8A8D93]" />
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

      <footer className="border-t border-[#2C2D31] bg-[#0B0B0C] py-4 text-center text-xs text-[#8A8D93]">
        <p>&copy; 2026 GoReflexa. All rights reserved.</p>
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
