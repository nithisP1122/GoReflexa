'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { BellRing, Send, CheckCircle2, AlertCircle } from 'lucide-react';

export default function AdminNotificationsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetType, setTargetType] = useState<'all' | 'specific'>('all');
  const [targetUserId, setTargetUserId] = useState('');

  const [users, setUsers] = useState<any[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const res = await adminService.getUsers({ limit: 50 });
        if (res.success && res.data) {
          setUsers(res.data.users || []);
        }
      } catch (err) {}
    };
    if (isAuthenticated) {
      fetchUsers();
    }
  }, [isAuthenticated]);

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!title || !message) {
      setFeedback({ type: 'error', text: 'Please fill in both announcement title and message' });
      return;
    }

    try {
      setIsSending(true);
      const res = await adminService.broadcastNotification({
        title,
        message,
        targetUserId: targetType === 'specific' ? targetUserId : undefined,
      });

      if (res.success) {
        setFeedback({ type: 'success', text: res.message || 'Notification broadcast sent successfully!' });
        setTitle('');
        setMessage('');
        setTargetUserId('');
      } else {
        setFeedback({ type: 'error', text: res.message || 'Failed to send broadcast' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.message || 'Error dispatching notification' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-4xl mx-auto w-full space-y-6">
          <div className="border-b border-[#2C2D31] pb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#FFFFFF]">Broadcast Hub</h1>
            <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
              Dispatch system announcements, motivation reminders, and custom alerts to users.
            </p>
          </div>

          {feedback && (
            <div
              className={`rounded-2xl p-4 text-xs font-bold border flex items-center space-x-2 ${
                feedback.type === 'success'
                  ? 'border-[#8A8D93]/30 bg-[#1A1A1D] text-[#A63D46]'
                  : 'border-[#A63D46]/30 bg-[#141416] text-[#A63D46]'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 text-[#8A8D93]" />
              ) : (
                <AlertCircle className="h-4 w-4 text-[#A63D46]" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Form */}
          <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 md:p-8 shadow-xs">
            <div className="flex items-center space-x-3 border-b border-[#2C2D31] pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#1A1A1D] text-[#A63D46]">
                <BellRing className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold font-serif text-[#FFFFFF]">Compose In-App Notification</h3>
                <p className="text-xs text-[#8A8D93]">Delivered directly to user inboxes.</p>
              </div>
            </div>

            <form onSubmit={handleSendBroadcast} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">
                  Recipient Audience
                </label>
                <div className="grid grid-cols-2 gap-3 max-w-sm">
                  <button
                    type="button"
                    onClick={() => setTargetType('all')}
                    className={`rounded-2xl border p-2.5 text-center text-xs font-bold transition ${
                      targetType === 'all'
                        ? 'border-[#A63D46] bg-[#A63D46] text-white shadow-xs'
                        : 'border-[#2C2D31] text-[#8A8D93] hover:bg-[#141416]'
                    }`}
                  >
                    Broadcast to All Users
                  </button>

                  <button
                    type="button"
                    onClick={() => setTargetType('specific')}
                    className={`rounded-2xl border p-2.5 text-center text-xs font-bold transition ${
                      targetType === 'specific'
                        ? 'border-[#A63D46] bg-[#A63D46] text-white shadow-xs'
                        : 'border-[#2C2D31] text-[#8A8D93] hover:bg-[#141416]'
                    }`}
                  >
                    Specific User
                  </button>
                </div>
              </div>

              {targetType === 'specific' && (
                <div>
                  <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">
                    Select Target User
                  </label>
                  <select
                    required
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2.5 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                  >
                    <option value="">Select a user account...</option>
                    {users.map((u) => (
                      <option key={u._id} value={u._id}>
                        {u.name} (@{u.username} - {u.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">
                  Notification Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 🌟 Weekend Double XP Challenge is Live!"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2.5 text-sm text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/10"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">
                  Message Body
                </label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your announcement details, motivational prompt, or system update..."
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] p-3 text-sm text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none focus:ring-2 focus:ring-[#A63D46]/10"
                />
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSending}
                  className="flex items-center space-x-2 rounded-xl bg-[#A63D46] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#B64B54] transition disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{isSending ? 'Dispatching...' : 'Dispatch Notification'}</span>
                </button>
              </div>
            </form>
          </div>
        </main>
      </div>
    </div>
  );
}
