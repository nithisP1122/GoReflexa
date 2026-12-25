'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Users,
  Shield,
  ShieldCheck,
  ShieldAlert,
  UserX,
  Megaphone,
  Search,
  Check,
  MoreVertical,
  Calendar,
} from 'lucide-react';
import {
  communityService,
  Community,
  CommunityMemberItem,
  CommunityJoinRequest,
} from '../../services/communityService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface MemberManagementModalProps {
  isOpen: boolean;
  onClose: () => void;
  community: Community;
  isAdmin: boolean;
  onMemberCountChanged?: (newCount: number) => void;
}

export const MemberManagementModal: React.FC<MemberManagementModalProps> = ({
  isOpen,
  onClose,
  community,
  isAdmin,
  onMemberCountChanged,
}) => {
  const [activeTab, setActiveTab] = useState<'members' | 'requests'>('members');
  const [members, setMembers] = useState<CommunityMemberItem[]>([]);
  const [requests, setRequests] = useState<CommunityJoinRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoadingMap, setActionLoadingMap] = useState<Record<string, boolean>>({});
  const [menuOpenUserId, setMenuOpenUserId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadMembers();
    }
  }, [isOpen, community._id]);

  const loadMembers = async () => {
    try {
      setLoading(true);
      const res = await communityService.getCommunityMembers(community._id);
      if (res.success && res.data) {
        setMembers(res.data.members || []);
        setRequests(res.data.joinRequests || []);
      }
    } catch (err) {
      console.error('Failed to load Huddle members', err);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleUpdateRole = async (memberUserId: string, newRole: 'moderator' | 'member') => {
    try {
      setActionLoadingMap((prev) => ({ ...prev, [memberUserId]: true }));
      const res = await communityService.updateMemberRole(community._id, memberUserId, newRole);
      if (res.success) {
        setMembers((prev) =>
          prev.map((m) => (m.user._id === memberUserId ? { ...m, role: newRole } : m))
        );
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update role');
    } finally {
      setActionLoadingMap((prev) => ({ ...prev, [memberUserId]: false }));
      setMenuOpenUserId(null);
    }
  };

  const handleToggleAnnouncementPermission = async (
    memberUserId: string,
    currentPermission: boolean
  ) => {
    try {
      setActionLoadingMap((prev) => ({ ...prev, [memberUserId]: true }));
      const res = await communityService.updateMemberPermissions(community._id, memberUserId, {
        canPostAnnouncements: !currentPermission,
      });
      if (res.success) {
        setMembers((prev) =>
          prev.map((m) =>
            m.user._id === memberUserId
              ? { ...m, canPostAnnouncements: !currentPermission }
              : m
          )
        );
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to update permissions');
    } finally {
      setActionLoadingMap((prev) => ({ ...prev, [memberUserId]: false }));
      setMenuOpenUserId(null);
    }
  };

  const handleRemoveMember = async (memberUserId: string, memberName: string) => {
    const confirmRemove = window.confirm(`Remove ${memberName} from this Huddle?`);
    if (!confirmRemove) return;

    try {
      setActionLoadingMap((prev) => ({ ...prev, [memberUserId]: true }));
      const res = await communityService.removeMember(community._id, memberUserId);
      if (res.success) {
        const remaining = members.filter((m) => m.user._id !== memberUserId);
        setMembers(remaining);
        if (onMemberCountChanged) {
          onMemberCountChanged(remaining.length);
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to remove member');
    } finally {
      setActionLoadingMap((prev) => ({ ...prev, [memberUserId]: false }));
      setMenuOpenUserId(null);
    }
  };

  const handleApproveRequest = async (requestId: string) => {
    try {
      setActionLoadingMap((prev) => ({ ...prev, [requestId]: true }));
      const res = await communityService.approveJoinRequest(community._id, requestId);
      if (res.success) {
        setRequests((prev) => prev.filter((r) => r._id !== requestId));
        loadMembers();
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to approve request');
    } finally {
      setActionLoadingMap((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    try {
      setActionLoadingMap((prev) => ({ ...prev, [requestId]: true }));
      const res = await communityService.rejectJoinRequest(community._id, requestId);
      if (res.success) {
        setRequests((prev) => prev.filter((r) => r._id !== requestId));
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to reject request');
    } finally {
      setActionLoadingMap((prev) => ({ ...prev, [requestId]: false }));
    }
  };

  const filteredMembers = members.filter((m) => {
    const q = searchQuery.toLowerCase();
    return (
      (m.user?.name && m.user.name.toLowerCase().includes(q)) ||
      (m.user?.username && m.user.username.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-4 sm:p-6 shadow-2xl transition-colors max-h-[90dvh] flex flex-col my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E3DDD0] shrink-0">
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] flex items-center justify-center font-bold">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#263746]">
                Huddle Members
              </h3>
              <p className="text-[11px] text-[#48565C]">
                {members.length} {members.length === 1 ? 'member' : 'members'} in this Huddle
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-[#FAF7F0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab switch for requests if admin/owner */}
        {isAdmin && requests.length > 0 && (
          <div className="flex items-center bg-[#F1F5F9] dark:bg-[#FAF7F0] p-1 rounded-xl mt-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('members')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
                activeTab === 'members'
                  ? 'bg-white dark:bg-[#1E293B] text-[#174F4B] shadow-xs'
                  : 'text-[#48565C]'
              }`}
            >
              Active Members ({members.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('requests')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'requests'
                  ? 'bg-white dark:bg-[#1E293B] text-amber-600 dark:text-amber-400 shadow-xs'
                  : 'text-[#48565C]'
              }`}
            >
              Huddle Requests ({requests.length})
            </button>
          </div>
        )}

        {/* Search */}
        {activeTab === 'members' && (
          <div className="mt-3 relative shrink-0">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#48565C]" />
            <input
              type="text"
              placeholder="Filter members..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746]"
            />
          </div>
        )}

        {/* List Content */}
        <div className="mt-3 flex-1 overflow-y-auto space-y-2 pr-1">
          {loading ? (
            <div className="py-10 text-center text-xs text-[#48565C]">Loading members...</div>
          ) : activeTab === 'members' ? (
            filteredMembers.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#48565C]">No members found.</div>
            ) : (
              filteredMembers.map((m) => {
                const isOwner = m.role === 'creator' || m.user._id === community.creator._id;
                const isGuardian = m.role === 'moderator';
                const isActionLoading = actionLoadingMap[m.user._id];
                const isMenuOpen = menuOpenUserId === m.user._id;

                return (
                  <div
                    key={m._id || m.user._id}
                    className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] relative"
                  >
                    <div className="flex items-center space-x-3 overflow-hidden">
                      <img
                        src={
                          m.user?.avatar
                            ? getMediaUrl(m.user.avatar)
                            : getDefaultAvatar(m.user?.name || m.user?.username)
                        }
                        alt={m.user?.name || m.user?.username}
                        className="h-10 w-10 rounded-full object-cover shrink-0 border border-[#E3DDD0]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#263746] truncate">
                            {m.user?.name || m.user?.username}
                          </span>

                          {/* Role Badges */}
                          {isOwner ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                              Huddle Owner
                            </span>
                          ) : isGuardian ? (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                              Huddle Guardian
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400">
                              Member
                            </span>
                          )}

                          {m.canPostAnnouncements && !isOwner && (
                            <span
                              title="Authorized for Huddle Board announcements"
                              className="p-0.5 rounded-full bg-[#174F4B]/15 text-[#174F4B] border border-[#174F4B]/30"
                            >
                              <Megaphone className="h-3 w-3" />
                            </span>
                          )}
                        </div>

                        <p className="text-[11px] text-[#48565C] truncate">
                          @{m.user?.username}
                        </p>
                        {m.joinedAt && (
                          <p className="text-[10px] text-[#48565C] flex items-center gap-1 mt-0.5">
                            <Calendar className="h-2.5 w-2.5" />
                            Joined {new Date(m.joinedAt).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Action Dropdown for Owner */}
                    {isAdmin && !isOwner && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setMenuOpenUserId(isMenuOpen ? null : m.user._id)}
                          className="p-1.5 rounded-xl hover:bg-gray-200 dark:hover:bg-[#1E293B] text-[#48565C] transition cursor-pointer"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>

                        {isMenuOpen && (
                          <div className="absolute right-0 top-8 z-30 w-52 bg-white dark:bg-[#1A2649] rounded-2xl shadow-xl border border-[#E3DDD0] py-1.5 text-xs text-[#263746]">
                            {/* Role switch */}
                            {isGuardian ? (
                              <button
                                type="button"
                                disabled={isActionLoading}
                                onClick={() => handleUpdateRole(m.user._id, 'member')}
                                className="w-full text-left px-3.5 py-2 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                              >
                                <Shield className="h-3.5 w-3.5 text-gray-500" /> Demote to Member
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isActionLoading}
                                onClick={() => handleUpdateRole(m.user._id, 'moderator')}
                                className="w-full text-left px-3.5 py-2 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                              >
                                <ShieldCheck className="h-3.5 w-3.5 text-amber-500" /> Promote to Huddle Guardian
                              </button>
                            )}

                            {/* Announcement permission */}
                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() =>
                                handleToggleAnnouncementPermission(
                                  m.user._id,
                                  Boolean(m.canPostAnnouncements)
                                )
                              }
                              className="w-full text-left px-3.5 py-2 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                            >
                              <Megaphone className="h-3.5 w-3.5 text-blue-500" />
                              {m.canPostAnnouncements
                                ? 'Revoke Huddle Board Rights'
                                : 'Grant Huddle Board Rights'}
                            </button>

                            <div className="my-1 border-t border-[#E3DDD0]" />

                            {/* Remove member */}
                            <button
                              type="button"
                              disabled={isActionLoading}
                              onClick={() =>
                                handleRemoveMember(
                                  m.user._id,
                                  m.user?.name || m.user?.username
                                )
                              }
                              className="w-full text-left px-3.5 py-2 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center gap-2 font-semibold"
                            >
                              <UserX className="h-3.5 w-3.5" /> Remove from Huddle
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )
          ) : (
            /* Huddle Requests */
            requests.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#48565C]">No pending Huddle requests.</div>
            ) : (
              requests.map((r) => {
                const isLoadingReq = actionLoadingMap[r._id];
                return (
                  <div
                    key={r._id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0]"
                  >
                    <div className="flex items-center space-x-3 overflow-hidden">
                      <img
                        src={
                          r.user?.avatar
                            ? getMediaUrl(r.user.avatar)
                            : getDefaultAvatar(r.user?.name || r.user?.username)
                        }
                        alt={r.user?.name || r.user?.username}
                        className="h-10 w-10 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#263746] truncate">
                          {r.user?.name || r.user?.username}
                        </p>
                        <p className="text-[11px] text-[#48565C] truncate">
                          @{r.user?.username}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isLoadingReq}
                        onClick={() => handleApproveRequest(r._id)}
                        className="px-3 py-1.5 bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={isLoadingReq}
                        onClick={() => handleRejectRequest(r._id)}
                        className="px-3 py-1.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-800 dark:hover:bg-gray-700 text-[#48565C] text-xs font-bold rounded-xl transition cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                );
              })
            )
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-[#E3DDD0] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export default MemberManagementModal;
