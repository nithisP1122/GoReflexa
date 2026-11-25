'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { adminService } from '../../services/adminService';
import { getMediaUrl } from '../../utils/media';
import {
  Globe,
  Search,
  Users,
  MessageSquare,
  Lock,
  Unlock,
  ShieldCheck,
  Calendar,
  ExternalLink,
} from 'lucide-react';

export default function AdminCommunitiesPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [communities, setCommunities] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadCommunities = async () => {
    try {
      setLoading(true);
      const res = await adminService.getModerationCommunities({
        search: search || undefined,
        limit: 50,
      });
      if (res.success && res.data) {
        setCommunities(res.data.communities || []);
      }
    } catch (err) {
      console.error('Failed to load communities:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadCommunities();
    }
  }, [isAuthenticated, search]);

  return (
    <div className="min-h-screen bg-[#0B0B0C] dark:bg-[#0B0B0C] text-[#FFFFFF] dark:text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full space-y-6">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#2C2D31] dark:border-[#2C2D31] pb-5">
            <div>
              <div className="flex items-center space-x-2.5">
                <div className="p-2 rounded-xl bg-[#A63D46] text-white dark:bg-[#8A8D93] dark:text-[#0B0B0C]">
                  <Globe className="w-5 h-5" />
                </div>
                <h1 className="text-2xl font-bold font-serif text-[#FFFFFF] dark:text-[#FFFFFF]">
                  Communities Management
                </h1>
              </div>
              <p className="text-xs md:text-sm text-[#8A8D93] dark:text-[#8A8D93] mt-1">
                Oversee public and private habit squads, member counts, and discussion health.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-72">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A8D93]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search communities..."
                className="w-full pl-10 pr-4 py-2 text-xs rounded-2xl border border-[#2C2D31] dark:border-[#2C2D31] bg-[#141416] dark:bg-[#141416] text-[#FFFFFF] dark:text-[#FFFFFF] focus:outline-hidden focus:ring-1 focus:ring-[#A63D46]"
              />
            </div>
          </div>

          {loading ? (
            <div className="py-20 text-center">
              <div className="w-8 h-8 mx-auto border-3 border-[#A63D46] dark:border-[#8A8D93] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : communities.length === 0 ? (
            <div className="rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-12 text-center text-[#8A8D93] dark:text-[#8A8D93]">
              <Globe className="w-12 h-12 mx-auto text-[#A63D46] dark:text-[#8A8D93] mb-3 opacity-60" />
              <h3 className="text-base font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">No communities found</h3>
              <p className="text-xs mt-1">Active communities will appear here as users create them.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {communities.map((comm) => (
                <div
                  key={comm._id}
                  className="bg-[#141416] dark:bg-[#141416] rounded-3xl border border-[#2C2D31] dark:border-[#2C2D31] overflow-hidden shadow-xs hover:border-[#A63D46]/40 transition flex flex-col justify-between"
                >
                  {/* Banner */}
                  <div className="h-24 w-full bg-[#1A1A1D] dark:bg-[#141416] relative">
                    {comm.coverImage && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={getMediaUrl(comm.coverImage)}
                        alt={comm.name}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#141416]/90 dark:bg-[#0B0B0C]/90 backdrop-blur-xs text-[#A63D46] dark:text-[#8A8D93] flex items-center space-x-1">
                      {comm.isPrivate ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      <span className="capitalize">{comm.isPrivate ? 'Private' : 'Public'}</span>
                    </span>
                  </div>

                  {/* Body */}
                  <div className="p-5 flex-1 space-y-3">
                    <div className="flex items-center space-x-3 -mt-9 relative">
                      <div className="w-12 h-12 rounded-2xl bg-[#141416] dark:bg-[#141416] border-2 border-white dark:border-[#141416] overflow-hidden shadow-md flex items-center justify-center font-bold text-[#A63D46] dark:text-[#8A8D93]">
                        {comm.avatar ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={getMediaUrl(comm.avatar)} alt="" className="w-full h-full object-cover" />
                        ) : (
                          comm.name.charAt(0)
                        )}
                      </div>
                      <div className="pt-5 overflow-hidden">
                        <h3 className="font-bold text-sm text-[#FFFFFF] dark:text-[#FFFFFF] truncate">{comm.name}</h3>
                        <p className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93]">c/{comm.slug}</p>
                      </div>
                    </div>

                    <p className="text-xs text-[#8A8D93] dark:text-[#8A8D93] line-clamp-2">
                      {comm.description || 'No description provided.'}
                    </p>

                    <div className="flex items-center space-x-2">
                      <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-[#141416] dark:bg-[#141416] text-[#A63D46] dark:text-[#8A8D93] border border-[#2C2D31] dark:border-[#2C2D31]">
                        {comm.category || 'General'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#2C2D31] dark:border-[#2C2D31] text-center text-xs">
                      <div className="bg-[#141416] dark:bg-[#141416] rounded-xl p-2 border border-[#2C2D31] dark:border-[#2C2D31]">
                        <p className="font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">{comm.membersCount || 0}</p>
                        <p className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93]">Members</p>
                      </div>
                      <div className="bg-[#141416] dark:bg-[#141416] rounded-xl p-2 border border-[#2C2D31] dark:border-[#2C2D31]">
                        <p className="font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">{comm.postsCount || 0}</p>
                        <p className="text-[10px] text-[#8A8D93] dark:text-[#8A8D93]">Discussions</p>
                      </div>
                    </div>
                  </div>

                  <div className="px-5 pb-5 pt-0 text-[11px] text-[#8A8D93] dark:text-[#8A8D93]">
                    Created by: <span className="font-bold text-[#FFFFFF] dark:text-[#FFFFFF]">{comm.creator?.name || 'User'}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
