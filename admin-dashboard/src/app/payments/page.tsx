'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import {
  CreditCard,
  IndianRupee,
  CheckCircle2,
  XCircle,
  Clock,
  Users,
  Search,
  RefreshCw,
  RotateCcw,
  Layers,
  Smartphone,
  Globe,
  ShieldCheck,
} from 'lucide-react';

interface PaymentSummary {
  totalTransactions: number;
  successfulPaymentsCount: number;
  failedPaymentsCount: number;
  pendingPaymentsCount: number;
  cancelledPaymentsCount: number;
  refundedPaymentsCount: number;
  totalRevenue: number;
  totalRefundedAmount: number;
  activeSubscribersCount: number;
  currency: string;
  gatewayMode: 'sandbox' | 'live' | 'live_pending_approval' | 'unconfigured';
  gatewayConfigured: boolean;
}

interface PlanBreakdownItem {
  plan: string;
  billingPeriod: string;
  totalCount: number;
  paidCount: number;
  revenue: number;
}

interface PaymentRecord {
  _id: string;
  userName: string;
  userEmail: string;
  orderId: string;
  paymentId?: string | null;
  provider?: string;
  platform?: 'web' | 'android';
  environment?: 'sandbox' | 'live';
  paymentMethod?: string | null;
  amount: number;
  currency: string;
  plan: string;
  billingPeriod: string;
  status: 'created' | 'paid' | 'failed' | 'pending' | 'cancelled' | 'expired' | 'refunded';
  refundStatus?: 'none' | 'initiated' | 'processed' | 'failed';
  refundId?: string | null;
  refundAmount?: number;
  failureReason?: string | null;
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  createdAt: string;
}

interface ActiveSubscriber {
  _id: string;
  name: string;
  email: string;
  username: string;
  subscriptionPlan?: string;
  subscriptionProvider?: string;
  subscriptionPrice?: number;
  subscriptionStartDate?: string | null;
  subscriptionEndDate?: string | null;
  autoRenewalConsent?: boolean;
  renewalMethod?: string;
}

export default function AdminPaymentsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'transactions' | 'subscribers' | 'plans'>('transactions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [summary, setSummary] = useState<PaymentSummary | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [planBreakdown, setPlanBreakdown] = useState<PlanBreakdownItem[]>([]);
  const [activeSubscribers, setActiveSubscribers] = useState<ActiveSubscriber[]>([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [refundFilter, setRefundFilter] = useState('all');
  const [platformFilter, setPlatformFilter] = useState('all');
  const [envFilter, setEnvFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadPayments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await adminService.getPayments({
        status: statusFilter,
        refundStatus: refundFilter,
        platform: platformFilter,
        environment: envFilter,
        search: search.trim() || undefined,
        page,
        limit: 20,
      });

      if (res.success && res.data) {
        setPayments(res.data.payments || []);
        setSummary(res.data.summary || null);
        setPlanBreakdown(res.data.planBreakdown || []);
        setActiveSubscribers(res.data.activeSubscribers || []);
        setTotalPages(res.data.pagination?.pages || 1);
        setTotalCount(res.data.pagination?.total || 0);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Unable to load payment records.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, refundFilter, platformFilter, envFilter, search, page]);

  useEffect(() => {
    if (isAuthenticated) {
      const timer = setTimeout(loadPayments, 200);
      return () => clearTimeout(timer);
    }
  }, [isAuthenticated, loadPayments]);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-[#32D296]/15 border-[#32D296]/40 text-[#32D296]';
      case 'pending':
      case 'created':
        return 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]';
      case 'refunded':
        return 'bg-sky-500/15 border-sky-500/40 text-sky-300';
      default:
        return 'bg-[#A63D46]/15 border-[#A63D46]/40 text-[#E5A3A9]';
    }
  };

  const getRefundBadge = (refundStatus?: string) => {
    if (!refundStatus || refundStatus === 'none') {
      return 'bg-[#1A1A1D] border-[#2C2D31] text-[#8A8D93]';
    }
    if (refundStatus === 'processed') {
      return 'bg-sky-500/15 border-sky-500/40 text-sky-300';
    }
    if (refundStatus === 'initiated') {
      return 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]';
    }
    return 'bg-[#A63D46]/15 border-[#A63D46]/40 text-[#E5A3A9]';
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans">
      <AdminNavbar
        onMenuToggle={() => setIsSidebarOpen((prev) => !prev)}
        isSidebarOpen={isSidebarOpen}
      />

      <div className="flex flex-1 min-w-0">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 min-w-0 p-4 sm:p-6 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-[#A63D46]" />
                <h1 className="text-xl sm:text-2xl font-extrabold font-serif text-white">
                  Payments &amp; Subscriptions
                </h1>
              </div>
              <p className="text-xs text-[#8A8D93] mt-1">
                Razorpay transactions, verified revenue, active subscribers, plans, and refund tracking.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {summary && (
                <span
                  data-testid="admin-gateway-mode-badge"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                    summary.gatewayMode === 'live'
                      ? 'bg-[#32D296]/15 border-[#32D296]/40 text-[#32D296]'
                      : summary.gatewayMode === 'sandbox'
                      ? 'bg-[#FFB547]/15 border-[#FFB547]/40 text-[#FFB547]'
                      : 'bg-[#A63D46]/15 border-[#A63D46]/40 text-[#E5A3A9]'
                  }`}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {summary.gatewayMode === 'live'
                      ? 'Razorpay Live'
                      : summary.gatewayMode === 'sandbox'
                      ? 'Razorpay Test Mode'
                      : summary.gatewayMode === 'live_pending_approval'
                      ? 'Live Pending Approval'
                      : 'Gateway Unconfigured'}
                  </span>
                </span>
              )}

              <button
                type="button"
                onClick={loadPayments}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] hover:border-[#A63D46] px-3.5 py-2 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-2xl border border-[#A63D46]/40 bg-[#A63D46]/10 p-3.5 text-xs text-[#E5A3A9]">
              {error}
            </div>
          )}

          {/* KPI Summary Cards */}
          <div
            data-testid="admin-payments-summary-cards"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 space-y-1">
              <div className="flex items-center justify-between text-[#8A8D93] text-xs font-semibold">
                <span>Total Verified Revenue</span>
                <IndianRupee className="h-4 w-4 text-[#32D296]" />
              </div>
              <p className="text-2xl font-black text-white">
                ₹{(summary?.totalRevenue || 0).toLocaleString('en-IN')}
              </p>
              <p className="text-[11px] text-[#8A8D93]">
                Refunded: ₹{(summary?.totalRefundedAmount || 0).toLocaleString('en-IN')}
              </p>
            </div>

            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 space-y-1">
              <div className="flex items-center justify-between text-[#8A8D93] text-xs font-semibold">
                <span>Successful Payments</span>
                <CheckCircle2 className="h-4 w-4 text-[#32D296]" />
              </div>
              <p className="text-2xl font-black text-[#32D296]">
                {summary?.successfulPaymentsCount || 0}
              </p>
              <p className="text-[11px] text-[#8A8D93]">
                Out of {summary?.totalTransactions || 0} total orders
              </p>
            </div>

            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 space-y-1">
              <div className="flex items-center justify-between text-[#8A8D93] text-xs font-semibold">
                <span>Failed &amp; Pending</span>
                <Clock className="h-4 w-4 text-[#FFB547]" />
              </div>
              <p className="text-2xl font-black text-[#FFB547]">
                {(summary?.failedPaymentsCount || 0) + (summary?.pendingPaymentsCount || 0)}
              </p>
              <p className="text-[11px] text-[#8A8D93]">
                {summary?.failedPaymentsCount || 0} failed &bull; {summary?.pendingPaymentsCount || 0} pending &bull; {summary?.cancelledPaymentsCount || 0} cancelled
              </p>
            </div>

            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 space-y-1">
              <div className="flex items-center justify-between text-[#8A8D93] text-xs font-semibold">
                <span>Active Subscribers</span>
                <Users className="h-4 w-4 text-[#A63D46]" />
              </div>
              <p className="text-2xl font-black text-white">
                {summary?.activeSubscribersCount || 0}
              </p>
              <p className="text-[11px] text-[#8A8D93]">
                {summary?.refundedPaymentsCount || 0} refunded transactions
              </p>
            </div>
          </div>

          {/* Section Tabs */}
          <div className="flex items-center gap-2 border-b border-[#2C2D31] pb-2 overflow-x-auto">
            {[
              { id: 'transactions', label: `Payment History (${totalCount})`, icon: CreditCard },
              { id: 'subscribers', label: `Subscribers (${summary?.activeSubscribersCount || 0})`, icon: Users },
              { id: 'plans', label: `Subscription Plans (${planBreakdown.length})`, icon: Layers },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#A63D46] text-white'
                      : 'bg-[#141416] text-[#8A8D93] hover:text-white border border-[#2C2D31]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB 1: PAYMENT HISTORY + SEARCH & FILTERS */}
          {activeTab === 'transactions' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 rounded-2xl border border-[#2C2D31] bg-[#141416] p-3.5">
                <div className="relative md:col-span-2">
                  <Search className="h-4 w-4 text-[#8A8D93] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    data-testid="admin-payments-search"
                    placeholder="Search user, email, order ID, payment ID..."
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] pl-9 pr-3 py-2 text-xs text-white placeholder-[#6F737A] focus:outline-none focus:border-[#A63D46]"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by payment status"
                  className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#A63D46]"
                >
                  <option value="all">All Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="refunded">Refunded</option>
                </select>

                <select
                  value={refundFilter}
                  onChange={(e) => {
                    setRefundFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter by refund status"
                  className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3 py-2 text-xs text-white focus:outline-none focus:border-[#A63D46]"
                >
                  <option value="all">All Refunds</option>
                  <option value="none">No Refund</option>
                  <option value="initiated">Refund Initiated</option>
                  <option value="processed">Refund Processed</option>
                  <option value="failed">Refund Failed</option>
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={platformFilter}
                    onChange={(e) => {
                      setPlatformFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by platform"
                    className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-2 py-2 text-xs text-white focus:outline-none focus:border-[#A63D46]"
                  >
                    <option value="all">All Apps</option>
                    <option value="web">Web</option>
                    <option value="android">Android</option>
                  </select>

                  <select
                    value={envFilter}
                    onChange={(e) => {
                      setEnvFilter(e.target.value);
                      setPage(1);
                    }}
                    aria-label="Filter by mode"
                    className="rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-2 py-2 text-xs text-white focus:outline-none focus:border-[#A63D46]"
                  >
                    <option value="all">All Modes</option>
                    <option value="sandbox">Test</option>
                    <option value="live">Live</option>
                  </select>
                </div>
              </div>

              <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#2C2D31] bg-[#0B0B0C]/60 text-[10px] uppercase tracking-wider text-[#8A8D93]">
                        <th className="py-3 px-4">User</th>
                        <th className="py-3 px-4">Order / Payment ID</th>
                        <th className="py-3 px-4">Plan &amp; Platform</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Refund</th>
                        <th className="py-3 px-4">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2C2D31]/70">
                      {loading ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-[#8A8D93]">
                            Loading payment transactions...
                          </td>
                        </tr>
                      ) : payments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-[#8A8D93]">
                            No payment transactions match the current filters.
                          </td>
                        </tr>
                      ) : (
                        payments.map((p) => (
                          <tr key={p._id} className="hover:bg-[#1A1A1D]/60 transition">
                            <td className="py-3 px-4">
                              <p className="font-bold text-white">{p.userName}</p>
                              <p className="text-[11px] text-[#8A8D93]">{p.userEmail}</p>
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px]">
                              <p className="text-white">{p.orderId}</p>
                              <p className="text-[#8A8D93]">{p.paymentId || '—'}</p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-white">{p.billingPeriod}</p>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-[#8A8D93]">
                                {p.platform === 'android' ? (
                                  <Smartphone className="h-3 w-3 text-[#A63D46]" />
                                ) : (
                                  <Globe className="h-3 w-3 text-[#8A8D93]" />
                                )}
                                <span className="capitalize">{p.platform || 'web'}</span>
                                <span>&bull;</span>
                                <span className="uppercase">{p.environment || 'sandbox'}</span>
                                {p.paymentMethod && (
                                  <>
                                    <span>&bull;</span>
                                    <span className="uppercase text-[#C77D84]">{p.paymentMethod}</span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-extrabold text-white whitespace-nowrap">
                              ₹{p.amount} {p.currency}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold capitalize ${getStatusBadge(
                                  p.status
                                )}`}
                              >
                                {p.status}
                              </span>
                              {p.failureReason && p.status !== 'paid' && (
                                <p className="text-[10px] text-[#8A8D93] mt-0.5 max-w-[180px] truncate" title={p.failureReason}>
                                  {p.failureReason}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold capitalize ${getRefundBadge(
                                  p.refundStatus
                                )}`}
                              >
                                {p.refundStatus && p.refundStatus !== 'none' && (
                                  <RotateCcw className="h-2.5 w-2.5" />
                                )}
                                <span>{p.refundStatus || 'none'}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 text-[11px] text-[#8A8D93] whitespace-nowrap">
                              {new Date(p.createdAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-[#2C2D31] px-4 py-3 text-xs text-[#8A8D93]">
                    <span>
                      Page {page} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-lg border border-[#2C2D31] bg-[#0B0B0C] px-3 py-1 text-white disabled:opacity-40 cursor-pointer"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="rounded-lg border border-[#2C2D31] bg-[#0B0B0C] px-3 py-1 text-white disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ACTIVE SUBSCRIBERS */}
          {activeTab === 'subscribers' && (
            <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#2C2D31] bg-[#0B0B0C]/60 text-[10px] uppercase tracking-wider text-[#8A8D93]">
                      <th className="py-3 px-4">Subscriber</th>
                      <th className="py-3 px-4">Plan</th>
                      <th className="py-3 px-4">Provider</th>
                      <th className="py-3 px-4">Renewal</th>
                      <th className="py-3 px-4">Valid Until</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2C2D31]/70">
                    {activeSubscribers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-[#8A8D93]">
                          No active subscribers found yet.
                        </td>
                      </tr>
                    ) : (
                      activeSubscribers.map((sub) => (
                        <tr key={sub._id} className="hover:bg-[#1A1A1D]/60">
                          <td className="py-3 px-4">
                            <p className="font-bold text-white">{sub.name}</p>
                            <p className="text-[11px] text-[#8A8D93]">
                              @{sub.username} &bull; {sub.email}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-white font-semibold">
                            {sub.subscriptionPlan || 'GoReflexa Pro Membership'}
                          </td>
                          <td className="py-3 px-4 capitalize text-[#C77D84]">
                            {sub.subscriptionProvider || 'razorpay'}
                          </td>
                          <td className="py-3 px-4 capitalize text-[#8A8D93]">
                            {sub.autoRenewalConsent ? 'Auto-Renewal' : 'Manual'}
                          </td>
                          <td className="py-3 px-4 text-white">
                            {sub.subscriptionEndDate
                              ? new Date(sub.subscriptionEndDate).toLocaleDateString([], {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })
                              : 'Active'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: SUBSCRIPTION PLANS BREAKDOWN */}
          {activeTab === 'plans' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {planBreakdown.length === 0 ? (
                <div className="md:col-span-2 rounded-2xl border border-[#2C2D31] bg-[#141416] p-8 text-center text-xs text-[#8A8D93]">
                  Subscription plan metrics will appear here as soon as transactions are recorded.
                </div>
              ) : (
                planBreakdown.map((item, idx) => (
                  <div
                    key={`${item.plan}-${item.billingPeriod}-${idx}`}
                    className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-5 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">{item.plan}</h3>
                        <p className="text-xs text-[#8A8D93] mt-0.5">{item.billingPeriod}</p>
                      </div>
                      <span className="rounded-full bg-[#32D296]/15 border border-[#32D296]/35 px-3 py-1 text-xs font-extrabold text-[#32D296]">
                        ₹{item.revenue.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-xs text-[#8A8D93] border-t border-[#2C2D31] pt-3">
                      <span>
                        Paid: <strong className="text-white">{item.paidCount}</strong>
                      </span>
                      <span>
                        Total Orders: <strong className="text-white">{item.totalCount}</strong>
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
