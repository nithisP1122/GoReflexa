'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { PlatformReward } from '../../types';
import { Gift, Plus, Sparkles, Trash2, X } from 'lucide-react';

export default function AdminRewardsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [rewards, setRewards] = useState<PlatformReward[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [costXP, setCostXP] = useState(500);
  const [tier, setTier] = useState('bronze');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadRewards = async () => {
    try {
      setLoading(true);
      const res = await adminService.getRewards();
      if (res.success && res.data) {
        setRewards(res.data.rewards || []);
      }
    } catch (err) {
      console.error('Failed to load rewards:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadRewards();
    }
  }, [isAuthenticated]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminService.createReward({
        title,
        description,
        costXP: Number(costXP),
        tier,
      });
      setIsModalOpen(false);
      setTitle('');
      setDescription('');
      setCostXP(500);
      await loadRewards();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to create reward');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Delete this reward from catalog?')) {
      try {
        await adminService.deleteReward(id);
        await loadRewards();
      } catch (err) {
        console.error('Failed to delete reward:', err);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#2C2D31] pb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#FFFFFF]">Reward Catalog Engine</h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                Configure honor shop items, Honor Point costs, and prestige tiers.
              </p>
            </div>

            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center space-x-2 rounded-xl bg-[#A63D46] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#B64B54] transition"
            >
              <Plus className="h-4 w-4" />
              <span>Create New Reward</span>
            </button>
          </div>

          {loading ? (
            <div className="flex py-12 justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {rewards.map((r) => (
                <div
                  key={r._id}
                  className="flex flex-col justify-between rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs hover:shadow-md transition"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[#141416] border border-[#2C2D31] px-2.5 py-0.5 text-[10px] font-bold text-[#8A8D93] uppercase">
                        {r.tier} Tier
                      </span>
                      <span className="text-xs font-bold text-[#A63D46] flex items-center space-x-1">
                        <Sparkles className="h-3 w-3 text-[#8A8D93]" />
                        <span>{r.costXP} HP</span>
                      </span>
                    </div>

                    <div className="my-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1A1A1D] text-[#A63D46] mx-auto">
                      <Gift className="h-6 w-6" />
                    </div>

                    <h3 className="text-center text-sm font-bold font-serif text-[#FFFFFF]">{r.title}</h3>
                    <p className="mt-1 text-center text-xs text-[#8A8D93] leading-relaxed">{r.description}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#2C2D31] flex justify-end">
                    <button
                      onClick={() => handleDelete(r._id)}
                      className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#141416] hover:text-[#A63D46]"
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FFFFFF]/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-[#141416] p-6 shadow-2xl border border-[#2C2D31]">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <h3 className="text-base font-bold font-serif text-[#FFFFFF]">Add Reward to Shop</h3>
              <button onClick={() => setIsModalOpen(false)} className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#141416]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Reward Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Master of Willpower Title"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain the perk or cosmetic unlock..."
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] p-2.5 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Cost (Honor Points)</label>
                  <input
                    type="number"
                    required
                    value={costXP}
                    onChange={(e) => setCostXP(Number(e.target.value))}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Prestige Tier</label>
                  <select
                    value={tier}
                    onChange={(e) => setTier(e.target.value)}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                  >
                    <option value="bronze">Bronze</option>
                    <option value="silver">Silver</option>
                    <option value="gold">Gold</option>
                    <option value="platinum">Platinum</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex justify-end space-x-2 border-t border-[#2C2D31]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-[#8A8D93] hover:bg-[#141416]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#A63D46] px-5 py-2 text-xs font-bold text-white hover:bg-[#B64B54] shadow-xs"
                >
                  Add to Catalog
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
