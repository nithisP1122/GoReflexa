'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { getMediaUrl as resolveMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  Camera,
  Save,
  Search,
  Users,
  ShieldCheck,
} from 'lucide-react';

export default function AdminProfilePage() {
  const { admin, isAuthenticated, isLoading, updateAdminLocal } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  // Admin Profile Editor
  const [adminName, setAdminName] = useState('');
  const [adminBio, setAdminBio] = useState('');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Registered Users Section
  const [registeredUsers, setRegisteredUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [usersLoading, setUsersLoading] = useState(true);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    if (admin) {
      setAdminName(admin.name);
    }
  }, [admin]);

  const loadProfileAndUsers = async () => {
    try {
      setUsersLoading(true);
      const res = await adminService.getAdminProfile({
        search: userSearch || undefined,
        page: userPage,
        limit: 10,
      });

      if (res.success && res.data) {
        if (res.data.admin) {
          setAdminName(res.data.admin.name);
          setAdminBio(res.data.admin.bio || '');
          updateAdminLocal(res.data.admin);
        }
        setRegisteredUsers(res.data.registeredUsers || []);
        setUserTotalPages(res.data.totalPages || res.data.pagination?.pages || 1);
      }
    } catch (err) {
      console.error('Failed to load profile and registered users:', err);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadProfileAndUsers();
    }
  }, [isAuthenticated, userSearch, userPage]);

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(null);
    setSaveError(null);

    try {
      setIsSaving(true);
      const formData = new FormData();
      formData.append('name', adminName);
      formData.append('bio', adminBio);
      if (avatarFile) {
        formData.append('avatar', avatarFile);
      }

      const res = await adminService.updateAdminProfile(formData);
      if (res.success) {
        setSaveSuccess('Administrator profile updated successfully!');
        if (res.data?.admin) {
          localStorage.setItem('admin_user', JSON.stringify(res.data.admin));
          updateAdminLocal(res.data.admin);
        }
      } else {
        setSaveError(res.message || 'Failed to update profile');
      }
    } catch (err: any) {
      setSaveError(err.response?.data?.message || 'Error updating administrator profile');
    } finally {
      setIsSaving(false);
    }
  };

  const getMediaUrl = (url?: string) => {
    return resolveMediaUrl(url);
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-white flex flex-col font-sans transition-colors duration-150">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-8">
          {/* Header */}
          <div className="border-b border-[#2C2D31] pb-4">
            <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-white">Admin Profile</h1>
            <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
              Administrator identity, profile preferences, and registered user directory.
            </p>
          </div>

          {saveSuccess && (
            <div className="rounded-2xl border border-[#32D296]/30 bg-[#32D296]/10 p-4 text-xs font-bold text-[#32D296]">
              {saveSuccess}
            </div>
          )}

          {saveError && (
            <div className="rounded-2xl border border-[#A63D46]/30 bg-[#A63D46]/10 p-4 text-xs font-bold text-[#A63D46]">
              {saveError}
            </div>
          )}

          {/* SECTION 1: ADMIN PROFILE OVERVIEW & EDIT */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Overview Card */}
            <div className="rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs flex flex-col items-center text-center justify-center">
              <div className="relative">
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#2E3036] shadow-xs overflow-hidden border border-[#2C2D31]">
                  <img
                    src={avatarPreview || (admin?.avatar ? getMediaUrl(admin.avatar) : getDefaultAvatar(admin?.name))}
                    alt={admin?.name || 'Admin'}
                    className="h-full w-full object-cover"
                    onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(admin?.name); }}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute -bottom-2 -right-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#A63D46] text-white shadow-xs hover:bg-[#B64B54] transition"
                  title="Upload profile picture"
                >
                  <Camera className="h-4 w-4" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarSelect}
                  className="hidden"
                />
              </div>

              <h2 className="mt-4 text-lg font-bold font-serif text-white">{admin?.name}</h2>
              <p className="text-xs text-[#8A8D93]">{admin?.email}</p>
              <div className="mt-2 inline-flex items-center space-x-1 rounded-full bg-[#1A1A1D] px-3 py-1 text-xs font-bold text-[#A63D46] border border-[#A63D46]/30">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Verified Administrator</span>
              </div>
            </div>

            {/* Edit Profile Form */}
            <div className="lg:col-span-2 rounded-3xl border border-[#2C2D31] bg-[#141416] p-6 shadow-xs">
              <h3 className="text-base font-bold font-serif text-white border-b border-[#2C2D31] pb-3">
                Edit Administrator Details
              </h3>

              <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">Admin Full Name</label>
                  <input
                    type="text"
                    required
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] px-3.5 py-2.5 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Email Address (Account Identifier)
                  </label>
                  <input
                    type="email"
                    disabled
                    value={admin?.email || ''}
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] px-3.5 py-2.5 text-sm text-[#8A8D93] cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-white mb-1">Profile Bio / Notes</label>
                  <textarea
                    rows={2}
                    value={adminBio}
                    onChange={(e) => setAdminBio(e.target.value)}
                    placeholder="Short description of your administrative role or focus area..."
                    className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-3 text-sm text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="flex items-center space-x-2 rounded-xl bg-[#A63D46] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#B64B54] transition disabled:opacity-50"
                  >
                    <Save className="h-4 w-4" />
                    <span>{isSaving ? 'Saving...' : 'Save Profile Changes'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* SECTION 2: REGISTERED USERS DIRECTORY */}
          <div className="space-y-4 pt-4 border-t border-[#2C2D31]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold font-serif text-white">Registered Users Directory</h2>
                <p className="text-xs text-[#8A8D93]">
                  Complete directory of user accounts on GoReflexa with User ID, avatar, and contact email.
                </p>
              </div>

              {/* User search bar */}
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#8A8D93]" />
                <input
                  type="text"
                  placeholder="Search user name, email, or ID..."
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setUserPage(1);
                  }}
                  className="w-full rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] pl-9 pr-3 py-2 text-xs text-white placeholder-[#5A5D64] focus:border-[#A63D46] focus:outline-none"
                />
              </div>
            </div>

            {/* Registered Users Table */}
            <div className="overflow-hidden rounded-3xl border border-[#2C2D31] bg-[#141416] shadow-xs">
              {usersLoading ? (
                <div className="flex py-12 justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
                </div>
              ) : registeredUsers.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#2C2D31] bg-[#1A1A1D] text-[#8A8D93] font-semibold uppercase">
                      <tr>
                        <th className="px-5 py-3.5">User Profile Picture & Name</th>
                        <th className="px-5 py-3.5">User ID</th>
                        <th className="px-5 py-3.5">Email Address</th>
                        <th className="px-5 py-3.5">Level & Honor XP</th>
                        <th className="px-5 py-3.5">Account Status</th>
                        <th className="px-5 py-3.5">Joined Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2C2D31]">
                      {registeredUsers.map((u) => (
                        <tr key={u._id} className="hover:bg-[#1A1A1D] transition">
                          {/* Profile Picture & User Name */}
                          <td className="px-5 py-3.5">
                            <div className="flex items-center space-x-3">
                              <img
                                src={u.avatar ? getMediaUrl(u.avatar) : getDefaultAvatar(u.name)}
                                alt={u.name}
                                className="h-9 w-9 rounded-full object-cover border border-[#2C2D31] bg-[#2E3036]"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(u.name); }}
                              />
                              <div>
                                <p className="font-bold text-white">{u.name}</p>
                                <p className="text-[11px] text-[#8A8D93]">@{u.username}</p>
                              </div>
                            </div>
                          </td>

                          {/* User ID */}
                          <td className="px-5 py-3.5 font-mono text-[11px] text-[#8A8D93] select-all">
                            {u._id}
                          </td>

                          {/* Email */}
                          <td className="px-5 py-3.5 text-white font-medium">
                            {u.email}
                          </td>

                          {/* Level & XP */}
                          <td className="px-5 py-3.5">
                            <span className="font-bold text-white">Level {u.level || 1}</span>
                            <span className="text-[#8A8D93] ml-1">({u.xp || 0} XP)</span>
                          </td>

                          {/* Account Status */}
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex items-center space-x-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                u.isActive
                                  ? 'bg-[#32D296]/20 text-[#32D296] border border-[#32D296]/30'
                                  : 'bg-[#A63D46]/20 text-[#A63D46] border border-[#A63D46]/30'
                              }`}
                            >
                              <span>{u.isActive ? 'Active' : 'Deactivated'}</span>
                            </span>
                          </td>

                          {/* Joined Date */}
                          <td className="px-5 py-3.5 text-[#8A8D93] text-[11px]">
                            {new Date(u.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="rounded-3xl border-2 border-dashed border-[#2C2D31] bg-[#141416] p-12 text-center">
                  <Users className="mx-auto h-12 w-12 text-[#8A8D93] mb-3" />
                  <h3 className="text-base font-bold font-serif text-white">No Users Found</h3>
                  <p className="text-xs text-[#8A8D93] mt-1">
                    Try refining your search query.
                  </p>
                </div>
              )}

              {/* Pagination footer */}
              <div className="flex items-center justify-between border-t border-[#2C2D31] px-5 py-3 text-xs text-[#8A8D93]">
                <span>Page {userPage} of {userTotalPages}</span>
                <div className="flex space-x-2">
                  <button
                    disabled={userPage <= 1}
                    onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-[#2C2D31] px-3 py-1 font-semibold disabled:opacity-40 hover:bg-[#1A1A1D] text-white"
                  >
                    Previous
                  </button>
                  <button
                    disabled={userPage >= userTotalPages}
                    onClick={() => setUserPage((p) => Math.min(userTotalPages, p + 1))}
                    className="rounded-xl border border-[#2C2D31] px-3 py-1 font-semibold disabled:opacity-40 hover:bg-[#1A1A1D] text-white"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
