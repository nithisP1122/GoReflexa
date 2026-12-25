'use client';

import React, { useState, useEffect } from 'react';
import { X, Copy, Check, UserPlus, RefreshCw, Search, ShieldAlert, Sparkles } from 'lucide-react';
import { communityService, Community } from '../../services/communityService';
import { friendService, FriendItem } from '../../services/friendService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface InviteMembersModalProps {
  isOpen: boolean;
  onClose: () => void;
  community: Community;
  isAdmin: boolean;
  onInviteCodeChanged?: (newCode: string) => void;
}

export const InviteMembersModal: React.FC<InviteMembersModalProps> = ({
  isOpen,
  onClose,
  community,
  isAdmin,
  onInviteCodeChanged,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inviteCode, setInviteCode] = useState(community.inviteCode || '');
  const [inviteExpiresAt, setInviteExpiresAt] = useState<string | undefined>(community.inviteExpiresAt);
  const [expiryHours, setExpiryHours] = useState<number>(168); // 7 days default
  const [isRevoking, setIsRevoking] = useState(false);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [invitedMap, setInvitedMap] = useState<Record<string, boolean>>({});
  const [invitingMap, setInvitingMap] = useState<Record<string, boolean>>({});
  const [activeTab, setActiveTab] = useState<'link' | 'friends'>('link');

  useEffect(() => {
    if (community.inviteCode) {
      setInviteCode(community.inviteCode);
    }
  }, [community.inviteCode]);

  useEffect(() => {
    if (isOpen) {
      fetchFriends();
    }
  }, [isOpen]);

  const fetchFriends = async () => {
    try {
      setLoadingFriends(true);
      const res = await friendService.getFriends();
      if (res.success && Array.isArray(res.data)) {
        setFriends(res.data);
      }
    } catch (err) {
      console.error('Failed to load friends for invite modal', err);
    } finally {
      setLoadingFriends(false);
    }
  };

  if (!isOpen) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteLink = `${origin}/communities/join/${inviteCode}`;

  const handleCopyLink = () => {
    if (!inviteCode) return;
    navigator.clipboard.writeText(inviteLink);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleCopyCode = () => {
    if (!inviteCode) return;
    navigator.clipboard.writeText(inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleRevokeLink = async () => {
    if (!isAdmin) return;
    const confirmRevoke = window.confirm(
      'Regenerating this Huddle invitation code will invalidate the old code. Existing members stay in the Huddle. Continue?'
    );
    if (!confirmRevoke) return;

    try {
      setIsRevoking(true);
      const res = await communityService.revokeInviteLink(community._id, {
        expiresInHours: expiryHours,
      });
      if (res.success && res.data?.inviteCode) {
        setInviteCode(res.data.inviteCode);
        setInviteExpiresAt(res.data.inviteExpiresAt);
        if (onInviteCodeChanged) {
          onInviteCodeChanged(res.data.inviteCode);
        }
      }
    } catch (err) {
      console.error('Failed to regenerate Huddle invite code', err);
    } finally {
      setIsRevoking(false);
    }
  };

  const handleInviteFriend = async (friendId: string) => {
    try {
      setInvitingMap((prev) => ({ ...prev, [friendId]: true }));
      const res = await communityService.inviteFriends(community._id, [friendId]);
      if (res.success) {
        setInvitedMap((prev) => ({ ...prev, [friendId]: true }));
      }
    } catch (err) {
      console.error('Failed to invite friend to Huddle', err);
    } finally {
      setInvitingMap((prev) => ({ ...prev, [friendId]: false }));
    }
  };

  const filteredFriends = friends.filter((f) => {
    const q = searchQuery.toLowerCase();
    return (
      (f.name && f.name.toLowerCase().includes(q)) ||
      (f.username && f.username.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-4 sm:p-6 shadow-2xl transition-colors my-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E3DDD0]">
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] flex items-center justify-center font-bold">
              <UserPlus className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#263746]">
                Huddle Invite – {community.name}
              </h3>
              <p className="text-[11px] text-[#48565C]">
                Share Huddle Invite link or invite accepted friends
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

        {/* Tab switch */}
        <div className="flex items-center bg-[#F1F5F9] dark:bg-[#FAF7F0] p-1 rounded-xl mt-4">
          <button
            type="button"
            onClick={() => setActiveTab('link')}
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all ${
              activeTab === 'link'
                ? 'bg-white dark:bg-[#1E293B] text-[#174F4B] shadow-xs'
                : 'text-[#48565C] hover:text-[#174F4B]'
            }`}
          >
            Huddle Invite Link
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('friends')}
            className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
              activeTab === 'friends'
                ? 'bg-white dark:bg-[#1E293B] text-[#174F4B] shadow-xs'
                : 'text-[#48565C] hover:text-[#174F4B]'
            }`}
          >
            Direct Friends {friends.length > 0 && `(${friends.length})`}
          </button>
        </div>

        {activeTab === 'link' ? (
          <div className="mt-4 space-y-4">
            {/* Unique Invitation Code Box */}
            <div className="p-3.5 bg-[#F5F0E6] border border-[#E3DDD0] rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="block text-[11px] font-bold text-[#48565C] uppercase tracking-wider">
                  Private Invitation Code
                </label>
                {inviteExpiresAt && (
                  <span className="text-[10px] text-[#48565C]">
                    Expires {new Date(inviteExpiresAt).toLocaleDateString()}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteCode || 'Generating code...'}
                  data-testid="huddle-invite-code"
                  className="flex-1 bg-[#FAF7F0] border border-[#E3DDD0] px-3 py-2 text-xs rounded-xl text-[#263746] font-mono tracking-wider select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyCode}
                  disabled={!inviteCode}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 cursor-pointer bg-[#174F4B] hover:bg-[#1F635D] text-white"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedCode ? 'Copied' : 'Copy Code'}</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 bg-[#F5F0E6] border border-[#E3DDD0] rounded-2xl">
              <label className="block text-[11px] font-bold text-[#48565C] uppercase tracking-wider mb-1.5">
                Huddle Invite Link
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={inviteCode ? inviteLink : 'Generating link...'}
                  className="flex-1 bg-[#FAF7F0] border border-[#E3DDD0] px-3 py-2 text-xs rounded-xl text-[#263746] font-mono select-all focus:outline-none truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  disabled={!inviteCode}
                  className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition shrink-0 cursor-pointer border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:bg-[#DCE7DF]/70 text-[#263746]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
              <p className="text-[11px] text-[#48565C] mt-2">
                Only users with this valid invitation code or link can join this private Huddle.
              </p>
            </div>

            {isAdmin && (
              <div className="pt-2 space-y-2 border-t border-[#E3DDD0]">
                <div className="flex items-center justify-between gap-2 text-xs text-[#48565C]">
                  <div className="flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-amber-500" />
                    <span>Expiry for new code:</span>
                  </div>
                  <select
                    value={expiryHours}
                    onChange={(e) => setExpiryHours(Number(e.target.value))}
                    className="rounded-lg bg-[#F5F0E6] border border-[#E3DDD0] px-2 py-1 text-xs text-[#263746]"
                  >
                    <option value={24}>24 hours</option>
                    <option value={168}>7 days</option>
                    <option value={720}>30 days</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleRevokeLink}
                  disabled={isRevoking}
                  className="w-full py-2 rounded-xl border border-[#174F4B]/40 bg-[#174F4B]/10 hover:bg-[#174F4B]/20 text-[#174F4B] font-semibold flex items-center justify-center gap-1.5 text-xs cursor-pointer disabled:opacity-50 transition"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRevoking ? 'animate-spin' : ''}`} />
                  {isRevoking ? 'Regenerating...' : 'Revoke & Generate New Code'}
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {/* Friend Search Bar */}
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-[#48565C]" />
              <input
                type="text"
                placeholder="Search friends..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746]"
              />
            </div>

            {/* Friends list */}
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {loadingFriends ? (
                <div className="py-6 text-center text-xs text-[#48565C]">Loading friends...</div>
              ) : filteredFriends.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#48565C]">
                  {searchQuery ? 'No friends match your search.' : 'No friends found yet.'}
                </div>
              ) : (
                filteredFriends.map((f) => {
                  const isInvited = invitedMap[f._id];
                  const isInviting = invitingMap[f._id];
                  return (
                    <div
                      key={f._id}
                      className="flex items-center justify-between p-2 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0]"
                    >
                      <div className="flex items-center space-x-2.5 overflow-hidden">
                        <img
                          src={f.avatar ? getMediaUrl(f.avatar) : getDefaultAvatar(f.name || f.username)}
                          alt={f.name || f.username}
                          className="h-8 w-8 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#263746] truncate">
                            {f.name || f.username}
                          </p>
                          <p className="text-[10px] text-[#48565C] truncate">
                            @{f.username}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleInviteFriend(f._id)}
                        disabled={isInvited || isInviting}
                        className={`px-3 py-1.5 text-xs font-bold rounded-lg transition shrink-0 cursor-pointer ${
                          isInvited
                            ? 'bg-[#DCE7DF]/55 text-[#48565C] border border-[#E3DDD0]'
                            : 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow shadow-xs'
                        }`}
                      >
                        {isInviting ? (
                          'Inviting...'
                        ) : isInvited ? (
                          <span className="flex items-center gap-1">
                            <Check className="h-3 w-3" /> Invited
                          </span>
                        ) : (
                          'Invite to Huddle'
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div className="mt-5 pt-3 border-t border-[#E3DDD0] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default InviteMembersModal;
