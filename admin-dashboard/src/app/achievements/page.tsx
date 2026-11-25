'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import api from '../../services/api';
import { PlatformAchievement } from '../../types';
import { Trophy, Plus, Trash2, Edit3, X } from 'lucide-react';

export default function AdminAchievementsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [achievements, setAchievements] = useState<PlatformAchievement[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form State
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('habits');
  const [criteriaType, setCriteriaType] = useState('streak_days');
  const [targetValue, setTargetValue] = useState(7);
  const [xpReward, setXpReward] = useState(200);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadAchievements = async () => {
    try {
      setLoading(true);
      const achRes = await api.get('/gamification');
      if (achRes.data.success && achRes.data.data) {
        setAchievements(achRes.data.data.achievements || []);
      }
    } catch (err) {
      console.error('Failed to load achievements:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadAchievements();
    }
  }, [isAuthenticated]);

  const handleOpenCreate = () => {
    setEditingId(null);
    setKey('');
    setTitle('');
    setDescription('');
    setCategory('habits');
    setCriteriaType('streak_days');
    setTargetValue(5);
    setXpReward(150);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        await adminService.updateAchievement(editingId, {
          title,
          description,
          category,
          criteriaType,
          targetValue: Number(targetValue),
          xpReward: Number(xpReward),
        });
      } else {
        await adminService.createAchievement({
          key,
          title,
          description,
          category,
          criteriaType,
          targetValue: Number(targetValue),
          xpReward: Number(xpReward),
        });
      }
      setIsModalOpen(false);
      await loadAchievements();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save achievement');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Delete this achievement rule?')) {
      try {
        await adminService.deleteAchievement(id);
        await loadAchievements();
      } catch (err) {
        console.error('Failed to delete achievement:', err);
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
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#FFFFFF]">Achievement Studio</h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                Configure unlock criteria, Honor XP rewards, and gamification badges.
              </p>
            </div>

            <button
              onClick={handleOpenCreate}
              className="flex items-center space-x-2 rounded-xl bg-[#A63D46] px-5 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#B64B54] transition"
            >
              <Plus className="h-4 w-4" />
              <span>New Achievement</span>
            </button>
          </div>

          {loading ? (
            <div className="flex py-12 justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {achievements.map((ach) => (
                <div
                  key={ach._id}
                  className="flex flex-col justify-between rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs hover:shadow-md transition"
                >
                  <div>
                    <div className="flex items-start justify-between">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#1A1A1D] text-[#FFB547] shadow-xs">
                        <Trophy className="h-6 w-6" />
                      </div>
                      <span className="rounded-md bg-[#1A1A1D] px-2.5 py-1 text-xs font-bold text-[#A63D46] border border-[#2C2D31]">
                        +{ach.xpReward} XP
                      </span>
                    </div>

                    <h3 className="mt-4 text-sm font-bold font-serif text-[#FFFFFF]">{ach.title}</h3>
                    <p className="mt-1 text-xs text-[#8A8D93] leading-relaxed">{ach.description}</p>

                    <div className="mt-3 rounded-2xl bg-[#141416] border border-[#2C2D31] p-3 text-[11px] text-[#8A8D93] space-y-0.5">
                      <p>
                        Criteria: <strong className="text-[#FFFFFF]">{ach.criteriaType}</strong>
                      </p>
                      <p>
                        Target Value: <strong className="text-[#FFFFFF]">{ach.targetValue}</strong>
                      </p>
                      <p>
                        Key: <code className="text-[#A63D46] font-mono">{ach.key}</code>
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#2C2D31] flex items-center justify-end space-x-2">
                    <button
                      onClick={() => {
                        setEditingId(ach._id);
                        setKey(ach.key);
                        setTitle(ach.title);
                        setDescription(ach.description);
                        setCategory(ach.category);
                        setCriteriaType(ach.criteriaType);
                        setTargetValue(ach.targetValue);
                        setXpReward(ach.xpReward);
                        setIsModalOpen(true);
                      }}
                      className="rounded-xl p-2 text-[#8A8D93] hover:bg-[#141416] hover:text-[#FFFFFF]"
                      title="Edit"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(ach._id)}
                      className="rounded-xl p-2 text-[#8A8D93] hover:bg-[#141416] hover:text-[#A63D46]"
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

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#FFFFFF]/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-lg rounded-3xl bg-[#141416] p-6 shadow-2xl border border-[#2C2D31]">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <h3 className="text-base font-bold font-serif text-[#FFFFFF]">
                {editingId ? 'Edit Achievement' : 'Configure New Achievement'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#141416]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-4">
              {!editingId && (
                <div>
                  <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Unique Key Identifier</label>
                  <input
                    type="text"
                    required
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="e.g. STREAK_14"
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Badge Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. 14-Day Streak Champion"
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Description</label>
                <textarea
                  rows={2}
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Explain achievement unlock criteria..."
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] p-2.5 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Criteria Rule</label>
                  <select
                    value={criteriaType}
                    onChange={(e) => setCriteriaType(e.target.value)}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                  >
                    <option value="streak_days">Streak (Days)</option>
                    <option value="total_habits">Total Habits</option>
                    <option value="total_proofs">Total Proofs</option>
                    <option value="reach_level">Reach Level</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Target Threshold</label>
                  <input
                    type="number"
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#FFFFFF] mb-1">Honor XP Reward</label>
                <input
                  type="number"
                  required
                  value={xpReward}
                  onChange={(e) => setXpReward(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:bg-[#141416] focus:outline-none"
                />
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
                  Save Achievement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
