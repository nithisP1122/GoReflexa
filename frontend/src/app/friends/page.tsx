'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { useCall } from '../../context/CallContext';
import { Navbar } from '../../components/Navbar';
import { Sidebar } from '../../components/Sidebar';
import {
  friendService,
  UserSearchResult,
  ReceivedFriendRequest,
  SentFriendRequest,
  FriendItem,
  SuggestedUser,
} from '../../services/friendService';
import {
  Users2,
  UserPlus,
  Inbox,
  Send,
  UserCheck,
  Search,
  Check,
  X,
  AlertCircle,
  CheckCircle2,
  Trash2,
  MessageSquare,
  Phone,
  Plus,
  ChevronDown,
  ScanLine,
} from 'lucide-react';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import { isAccountActivatedUser } from '../../utils/roleUtils';

function FriendsPageContent() {
  const { isAuthenticated, isLoading, user } = useAuth();
  const { startCall } = useCall();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [friendFilterQuery, setFriendFilterQuery] = useState('');
  const [friendsSortOrder, setFriendsSortOrder] = useState<'recent' | 'name'>('recent');
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'friends' | 'received' | 'sent' | 'find'>(
    initialTab === 'received' || initialTab === 'sent' || initialTab === 'find'
      ? initialTab
      : 'friends'
  );

  // Find Friends State (Supports display name, username, and exact 8-digit numeric User ID)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchValidationError, setSearchValidationError] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // Received Requests State
  const [receivedRequests, setReceivedRequests] = useState<ReceivedFriendRequest[]>([]);
  const [isReceivedLoading, setIsReceivedLoading] = useState(false);

  // Sent Requests State
  const [sentRequests, setSentRequests] = useState<SentFriendRequest[]>([]);
  const [isSentLoading, setIsSentLoading] = useState(false);

  // My Friends State
  const [friendsList, setFriendsList] = useState<FriendItem[]>([]);
  const [isFriendsLoading, setIsFriendsLoading] = useState(false);

  // Banner Alerts
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'received' || tabParam === 'sent' || tabParam === 'find' || tabParam === 'friends') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const showSuccess = (msg: string) => {
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  const showError = (msg: string) => {
    setErrorMessage(msg);
    setTimeout(() => setErrorMessage(null), 4000);
  };

  const searchTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleSearchChange = (val: string) => {
    setSearchQuery(val);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    const trimmed = val.trim();
    if (!trimmed) {
      setSearchResults([]);
      setHasSearched(false);
      setSearchValidationError(null);
      return;
    }

    const isExactDisplayId = /^\d{8}$/.test(trimmed);
    const isPartialNumeric = /^\d+$/.test(trimmed) && !isExactDisplayId;

    if (isPartialNumeric) {
      setSearchResults([]);
      setHasSearched(false);
      setSearchValidationError(
        trimmed.length > 8
          ? 'User IDs are exactly 8 digits. Enter an exact 8-digit User ID, name, or username.'
          : 'Enter all 8 digits to search by User ID, or type a name or username.'
      );
      return;
    }

    const cleanText = trimmed.replace(/^@+/, '').trim();
    if (!isExactDisplayId && cleanText.length < 2) {
      setSearchResults([]);
      setHasSearched(false);
      setSearchValidationError('Enter at least 2 characters to search by name or username.');
      return;
    }

    setSearchValidationError(null);

    if (isExactDisplayId) {
      executeUserSearch(trimmed);
    } else {
      searchTimerRef.current = setTimeout(() => {
        executeUserSearch(trimmed);
      }, 300);
    }
  };

  const executeUserSearch = async (queryText: string) => {
    if (!isAccountActivatedUser(user)) {
      const reason = user?.subscriptionStatus === 'expired' ? 'expired' : 'friends';
      router.push(`/payment?reason=${reason}&next=/friends?tab=find`);
      return;
    }
    const trimmed = queryText.trim();
    const isExactDisplayId = /^\d{8}$/.test(trimmed);
    const cleanText = trimmed.replace(/^@+/, '').trim();
    if (!isExactDisplayId && cleanText.length < 2) {
      setSearchResults([]);
      setHasSearched(false);
      return;
    }
    try {
      setIsSearching(true);
      setHasSearched(true);
      const res = await friendService.searchUsers(trimmed);
      if (res.success && Array.isArray(res.data)) {
        setSearchResults(res.data);
      } else {
        setSearchResults([]);
      }
    } catch (err: any) {
      const code = err?.response?.data?.code;
      if (err?.response?.status === 403 && (code === 'SUBSCRIPTION_REQUIRED' || code === 'SUBSCRIPTION_EXPIRED')) {
        router.push(`/payment?reason=${code === 'SUBSCRIPTION_EXPIRED' ? 'expired' : 'friends'}&next=/friends?tab=find`);
        return;
      }
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const loadFriendsList = async () => {
    try {
      setIsFriendsLoading(true);
      const res = await friendService.getFriends();
      if (res.success && res.data) setFriendsList(res.data);
    } catch {
      // ignore
    } finally {
      setIsFriendsLoading(false);
    }
  };

  const loadReceivedRequests = async () => {
    try {
      setIsReceivedLoading(true);
      const res = await friendService.getReceivedRequests();
      if (res.success && res.data) setReceivedRequests(res.data);
    } catch {
      // ignore
    } finally {
      setIsReceivedLoading(false);
    }
  };

  const loadSentRequests = async () => {
    try {
      setIsSentLoading(true);
      const res = await friendService.getSentRequests();
      if (res.success && res.data) setSentRequests(res.data);
    } catch {
      // ignore
    } finally {
      setIsSentLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadFriendsList();
      loadReceivedRequests();
      loadSentRequests();
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeTab === 'friends') loadFriendsList();
    if (activeTab === 'received') loadReceivedRequests();
    if (activeTab === 'sent') loadSentRequests();
  }, [isAuthenticated, activeTab]);

  const handleSendRequest = async (targetUserId: string) => {
    try {
      setActionInProgress(targetUserId);
      const res = await friendService.sendFriendRequest(targetUserId);
      if (res.success) {
        showSuccess('Friend request sent successfully!');
        if (/^\d{8}$/.test(searchQuery.trim())) {
          executeUserSearch(searchQuery.trim());
        }
        loadSentRequests();
      }
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to send friend request');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    try {
      setActionInProgress(requestId);
      const res = await friendService.acceptFriendRequest(requestId);
      if (res.success) {
        showSuccess('Friend request accepted! You can now message and call each other.');
        setReceivedRequests((prev) => prev.filter((r) => r._id !== requestId));
        loadFriendsList();
        if (/^\d{8}$/.test(searchQuery.trim())) {
          executeUserSearch(searchQuery.trim());
        }
      }
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to accept request');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleRejectRequest = async (requestId: string) => {
    try {
      setActionInProgress(requestId);
      const res = await friendService.rejectFriendRequest(requestId);
      if (res.success) {
        showSuccess('Friend request declined.');
        setReceivedRequests((prev) => prev.filter((r) => r._id !== requestId));
        if (/^\d{8}$/.test(searchQuery.trim())) {
          executeUserSearch(searchQuery.trim());
        }
      }
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to decline request');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleCancelRequest = async (requestId: string) => {
    try {
      setActionInProgress(requestId);
      const res = await friendService.deleteFriendRequest(requestId);
      if (res.success) {
        showSuccess('Request cancelled.');
        setSentRequests((prev) => prev.filter((r) => r._id !== requestId));
        if (/^\d{8}$/.test(searchQuery.trim())) {
          executeUserSearch(searchQuery.trim());
        }
      }
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to cancel request');
    } finally {
      setActionInProgress(null);
    }
  };

  const handleUnfriend = async (friendshipId: string, friendUsername: string) => {
    if (!confirm(`Are you sure you want to remove @${friendUsername} from your friends?`)) {
      return;
    }
    try {
      setActionInProgress(friendshipId);
      const res = await friendService.deleteFriendRequest(friendshipId);
      if (res.success) {
        showSuccess(`Removed @${friendUsername} from friends.`);
        setFriendsList((prev) => prev.filter((f) => f.friendshipId !== friendshipId));
      }
    } catch (err: any) {
      showError(err.response?.data?.message || 'Failed to remove friend');
    } finally {
      setActionInProgress(null);
    }
  };

  const filteredFriendsList = useMemo(() => {
    const q = friendFilterQuery.trim().toLowerCase();
    const list = friendsList.filter((f) => {
      if (!q) return true;
      return (
        (f.name || '').toLowerCase().includes(q) ||
        f.username.toLowerCase().includes(q) ||
        String(f.displayId || '').toLowerCase().includes(q)
      );
    });
    if (friendsSortOrder === 'name') {
      return [...list].sort((a, b) =>
        (a.name || a.username).localeCompare(b.name || b.username)
      );
    }
    return list;
  }, [friendsList, friendFilterQuery, friendsSortOrder]);

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F0E6] text-[#263746] font-sans">
      <Navbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-5xl mx-auto w-full space-y-5">
          {/* Header matching Reference Image 4 */}
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-[#263746] tracking-tight">Friends</h1>
            <p className="text-xs md:text-sm text-[#48565C] mt-0.5 font-medium">
              Build your circle, stay accountable, and grow together.
            </p>
          </div>

          {/* Search Bar matching Reference Image 4 */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-3 h-4 w-4 text-[#48565C]" />
            <input
              type="text"
              placeholder="Search friends or user ID..."
              value={activeTab === 'find' ? searchQuery : friendFilterQuery}
              onChange={(e) => {
                if (activeTab === 'find') {
                  handleSearchChange(e.target.value);
                } else {
                  setFriendFilterQuery(e.target.value);
                }
              }}
              className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] pl-11 pr-12 py-2.5 text-sm text-[#263746] placeholder-[#48565C] shadow-xs focus:border-[#174F4B] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setActiveTab('find')}
              title="Find Friends by User ID"
              aria-label="Find Friends by User ID"
              className="absolute right-3 top-2 p-1.5 rounded-xl text-[#48565C] hover:text-[#174F4B] hover:bg-[#DCE7DF]/60 transition cursor-pointer"
            >
              <ScanLine className="h-4 w-4" />
            </button>
          </div>

          {/* Banner Messages */}
          {successMessage && (
            <div className="flex items-center space-x-2 rounded-2xl border border-[#174F4B]/30 bg-[#DCE7DF]/60 px-4 py-3 text-xs font-bold text-[#174F4B]">
              <CheckCircle2 className="h-4 w-4 flex-shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center space-x-2 rounded-2xl border border-[#174F4B]/40 bg-[#FAF7F0] px-4 py-3 text-xs font-bold text-[#174F4B]">
              <AlertCircle className="h-4 w-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Rounded Pill Tabs matching Reference Image 4: My Friends | Requests | Find Friends (+ Sent inside Requests/tabs) */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => setActiveTab('friends')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'friends'
                  ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                  : 'bg-[#FAF7F0] text-[#263746] border border-[#E3DDD0] hover:border-[#174F4B]'
              }`}
            >
              <span>My Friends</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                  activeTab === 'friends' ? 'bg-white/20 text-[#FAF7F0]' : 'bg-[#DCE7DF] text-[#174F4B]'
                }`}
              >
                {friendsList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('received')}
              className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'received' || activeTab === 'sent'
                  ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                  : 'bg-[#FAF7F0] text-[#263746] border border-[#E3DDD0] hover:border-[#174F4B]'
              }`}
            >
              <span>Requests</span>
              {receivedRequests.length > 0 && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-extrabold ${
                    activeTab === 'received' || activeTab === 'sent'
                      ? 'bg-white/20 text-[#FAF7F0]'
                      : 'bg-[#DCE7DF] text-[#174F4B]'
                  }`}
                >
                  {receivedRequests.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('find')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                activeTab === 'find'
                  ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                  : 'bg-[#FAF7F0] text-[#263746] border border-[#E3DDD0] hover:border-[#174F4B]'
              }`}
            >
              <Search className="h-3.5 w-3.5" />
              <span>Find Friends</span>
            </button>

            {(activeTab === 'received' || activeTab === 'sent' || sentRequests.length > 0) && (
              <button
                type="button"
                onClick={() => setActiveTab('sent')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === 'sent'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] text-[#48565C] border border-[#E3DDD0] hover:border-[#174F4B]'
                }`}
              >
                <Send className="h-3 w-3" />
                <span>Sent ({sentRequests.length})</span>
              </button>
            )}
          </div>

          {/* TAB 1: MY FRIENDS — Quick Circle Row + Clean List Cards with Message & Call Shortcuts */}
          {activeTab === 'friends' && (
            <div className="space-y-4">
              {/* Quick Avatar Strip (+ Add Friend circle + friend circles) */}
              <div className="flex items-start gap-3.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('find')}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-15 group cursor-pointer"
                >
                  <div className="h-14 w-14 rounded-full bg-[#FAF7F0] border border-[#E3DDD0] group-hover:border-[#174F4B] flex items-center justify-center text-[#174F4B] shadow-xs transition">
                    <Plus className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-bold text-[#263746] text-center leading-tight">
                    Add Friend
                  </span>
                </button>

                {friendsList.slice(0, 10).map((f) => (
                  <Link
                    key={f._id}
                    href={`/profile/${f.username}`}
                    className="flex flex-col items-center gap-1.5 shrink-0 w-15 group"
                  >
                    <div className="relative h-14 w-14 rounded-full p-[2px] border-2 border-[#174F4B] bg-[#FAF7F0]">
                      <div className="h-full w-full rounded-full overflow-hidden bg-[#DCE7DF]">
                        <img
                          src={getMediaUrl(f.avatar) || getDefaultAvatar(f.name || f.username)}
                          alt={f.name || f.username}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#174F4B] border-2 border-[#FAF7F0]" />
                    </div>
                    <span className="text-[11px] font-semibold text-[#263746] truncate w-full text-center">
                      {(f.name || f.username).split(' ')[0]}
                    </span>
                  </Link>
                ))}
              </div>

              <div className="flex items-center justify-between pt-1">
                <h2 className="text-sm sm:text-base font-extrabold text-[#263746]">
                  My Friends ({filteredFriendsList.length})
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setFriendsSortOrder((prev) => (prev === 'recent' ? 'name' : 'recent'))
                  }
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#263746] hover:text-[#174F4B] cursor-pointer"
                >
                  <span>{friendsSortOrder === 'name' ? 'Sort: A–Z' : 'Sort'}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>

              {isFriendsLoading ? (
                <div className="flex py-16 justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
                </div>
              ) : filteredFriendsList.length > 0 ? (
                <div className="space-y-2.5">
                  {filteredFriendsList.map((friend) => (
                    <div
                      key={friend._id}
                      className="flex items-center justify-between p-3.5 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B]/45 shadow-[0_2px_8px_-4px_rgba(38,55,70,0.06)] transition"
                    >
                      <Link
                        href={`/profile/${friend.username}`}
                        className="flex items-center space-x-3 group min-w-0 flex-1"
                      >
                        <div className="relative flex-shrink-0 h-12 w-12 rounded-full overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF]">
                          <img
                            src={getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name || friend.username)}
                            alt={friend.username}
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                                friend.name || friend.username
                              );
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <h4 className="truncate text-sm font-extrabold text-[#263746] group-hover:text-[#174F4B] transition">
                            {friend.name || friend.username}
                          </h4>
                          <p className="truncate text-xs font-medium text-[#48565C]">
                            @{friend.username}
                          </p>
                          <div className="flex items-center gap-1.5 flex-wrap mt-1">
                            <span className="text-[10px] font-bold text-[#174F4B] bg-[#DCE7DF]/75 border border-[#C8D7CD] px-2 py-0.5 rounded-full">
                              Friends
                            </span>
                          </div>
                        </div>
                      </Link>

                      <div className="flex items-center space-x-1 flex-shrink-0">
                        <Link
                          href={`/messages?user=${friend._id}`}
                          className="h-9 w-9 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] hover:border-[#174F4B] text-[#174F4B] flex items-center justify-center transition"
                          title="Message"
                          aria-label={`Message ${friend.name || friend.username}`}
                        >
                          <MessageSquare className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            startCall(
                              {
                                _id: friend._id,
                                name: friend.name || friend.username,
                                username: friend.username,
                                avatar: getMediaUrl(friend.avatar),
                              },
                              'voice'
                            )
                          }
                          className="h-9 w-9 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] hover:border-[#174F4B] text-[#174F4B] flex items-center justify-center transition cursor-pointer"
                          title="Voice Call"
                          aria-label={`Call ${friend.name || friend.username}`}
                        >
                          <Phone className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnfriend(friend.friendshipId, friend.username)}
                          disabled={actionInProgress === friend.friendshipId}
                          className="h-9 w-9 rounded-full text-[#48565C] hover:text-[#174F4B] hover:bg-[#DCE7DF]/60 flex items-center justify-center transition cursor-pointer"
                          title="Remove Friend"
                          aria-label={`Remove ${friend.name || friend.username}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-3xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-12 text-center">
                  <UserCheck className="mx-auto h-12 w-12 text-[#48565C] mb-3" />
                  <h3 className="text-base font-bold text-[#263746]">No Friends Yet</h3>
                  <p className="text-xs text-[#48565C] mt-1 max-w-sm mx-auto">
                    Go to Find Friends to browse suggestions or search by an 8-digit User ID.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: RECEIVED REQUESTS */}
          {activeTab === 'received' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#263746] font-serif">Received Requests</h2>
                <p className="text-xs text-[#48565C]">
                  Review and accept friend requests to unlock messaging and calls.
                </p>
              </div>

              {isReceivedLoading ? (
                <div className="flex py-16 justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
                </div>
              ) : receivedRequests.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {receivedRequests.map((reqItem) => {
                    const sender = reqItem.sender;
                    const isProcessing = actionInProgress === reqItem._id;

                    return (
                      <div
                        key={reqItem._id}
                        className="flex flex-col justify-between rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 space-y-4"
                      >
                        <div className="flex items-center space-x-3">
                          <Link
                            href={`/profile/${sender.username}`}
                            className="h-12 w-12 rounded-2xl overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF] shrink-0"
                          >
                            <img
                              src={getMediaUrl(sender.avatar) || getDefaultAvatar(sender.name || sender.username)}
                              alt={sender.username}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                                  sender.name || sender.username
                                );
                              }}
                            />
                          </Link>
                          <div className="min-w-0 flex-1">
                            <h4 className="truncate text-sm font-bold text-[#263746]">
                              {sender.name || sender.username}
                            </h4>
                            <p className="truncate text-xs text-[#48565C]">@{sender.username}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-[#E3DDD0]">
                          <button
                            onClick={() => handleAcceptRequest(reqItem._id)}
                            disabled={isProcessing}
                            className="flex-1 flex items-center justify-center space-x-1.5 rounded-xl bg-[#174F4B] py-2 text-xs font-bold text-white hover:bg-[#1F635D] transition disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Accept</span>
                          </button>
                          <button
                            onClick={() => handleRejectRequest(reqItem._id)}
                            disabled={isProcessing}
                            className="flex-1 flex items-center justify-center space-x-1.5 rounded-xl border border-[#E3DDD0] py-2 text-xs font-bold text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Decline</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-3xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-12 text-center">
                  <Inbox className="mx-auto h-12 w-12 text-[#48565C] mb-3" />
                  <h3 className="text-base font-bold text-[#263746]">No Received Requests</h3>
                  <p className="text-xs text-[#48565C] mt-1 max-w-sm mx-auto">
                    You have no incoming friend requests right now.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SENT REQUESTS */}
          {activeTab === 'sent' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#263746] font-serif">Sent Requests</h2>
                <p className="text-xs text-[#48565C]">Pending friend requests you have sent.</p>
              </div>

              {isSentLoading ? (
                <div className="flex py-16 justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
                </div>
              ) : sentRequests.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {sentRequests.map((reqItem) => {
                    const receiver = reqItem.receiver;
                    const isProcessing = actionInProgress === reqItem._id;

                    return (
                      <div
                        key={reqItem._id}
                        className="flex items-center justify-between p-4 rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] space-x-3"
                      >
                        <div className="flex items-center space-x-3 min-w-0">
                          <div className="h-11 w-11 rounded-2xl overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF] shrink-0">
                            <img
                              src={getMediaUrl(receiver.avatar) || getDefaultAvatar(receiver.name || receiver.username)}
                              alt={receiver.username}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                                  receiver.name || receiver.username
                                );
                              }}
                            />
                          </div>
                          <div className="min-w-0">
                            <h4 className="truncate text-sm font-bold text-[#263746]">
                              {receiver.name || receiver.username}
                            </h4>
                            <p className="truncate text-xs text-[#48565C]">@{receiver.username}</p>
                          </div>
                        </div>

                        <button
                          onClick={() => handleCancelRequest(reqItem._id)}
                          disabled={isProcessing}
                          className="rounded-xl border border-[#E3DDD0] px-3 py-1.5 text-xs font-semibold text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B] transition disabled:opacity-50 flex-shrink-0"
                        >
                          Cancel
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-3xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-12 text-center">
                  <Send className="mx-auto h-12 w-12 text-[#48565C] mb-3" />
                  <h3 className="text-base font-bold text-[#263746]">No Sent Requests</h3>
                  <p className="text-xs text-[#48565C] mt-1 max-w-sm mx-auto">
                    You have no pending outgoing requests.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: FIND FRIENDS (Display name, username, or exact 8-digit User ID) */}
          {activeTab === 'find' && (
            <div className="space-y-6">
              {!isAccountActivatedUser(user) ? (
                <div
                  data-testid="friends-activation-gate"
                  className="rounded-3xl border border-[#174F4B]/40 bg-[#FAF7F0] p-6 sm:p-8 text-center space-y-4"
                >
                  <div className="mx-auto h-12 w-12 rounded-2xl bg-[#174F4B]/15 border border-[#174F4B]/30 flex items-center justify-center text-[#174F4B]">
                    <UserPlus className="h-6 w-6" />
                  </div>
                  <div className="space-y-1.5 max-w-md mx-auto">
                    <h2 className="text-lg font-bold text-[#263746] font-serif">
                      Activate Your Account to Discover Friends
                    </h2>
                    <p className="text-xs sm:text-sm text-[#48565C] leading-relaxed">
                      Friend search and member discovery are available for Activated GoReflexa accounts. Activate your subscription to find friends and appear in search results.
                    </p>
                  </div>
                  <Link
                    href={`/payment?reason=${user?.subscriptionStatus === 'expired' ? 'expired' : 'friends'}&next=/friends?tab=find`}
                    className="inline-flex items-center gap-2 rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] px-6 py-3 text-xs sm:text-sm font-bold text-white transition"
                  >
                    <span>Activate Account</span>
                  </Link>
                </div>
              ) : (
              <>
              {/* Search Box */}
              <div className="rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 space-y-3">
                <div>
                  <h2 className="text-lg font-bold text-[#263746] font-serif">Find Friends</h2>
                  <p className="text-xs text-[#48565C] mt-1">
                    Search by display name, username, or an exact 8-digit User ID to connect with GoReflexa members.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                  <div className="relative flex-1 w-full">
                    <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-[#48565C]" />
                    <input
                      type="text"
                      placeholder="Search by name, username, or exact 8-digit User ID"
                      value={searchQuery}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      data-testid="friends-search-input"
                      className="w-full rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] pl-11 pr-4 py-3 text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                    />
                  </div>

                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => handleSearchChange('')}
                      className="rounded-2xl border border-[#E3DDD0] px-4 py-3 text-xs font-semibold text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {searchValidationError && (
                  <p className="text-xs font-semibold text-[#174F4B]" data-testid="friends-search-error">
                    {searchValidationError}
                  </p>
                )}
              </div>

              {/* Search Results */}
              {isSearching ? (
                <div className="flex py-12 justify-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
                </div>
              ) : hasSearched && searchResults.length === 0 ? (
                <div
                  data-testid="friends-no-user-found"
                  className="rounded-3xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-10 text-center"
                >
                  <Users2 className="mx-auto h-10 w-10 text-[#48565C] mb-2" />
                  <h3 className="text-sm font-bold text-[#263746]">No users found</h3>
                  <p className="text-xs text-[#48565C] mt-1">
                    No active GoReflexa member matches &ldquo;{searchQuery.trim()}&rdquo;.
                  </p>
                </div>
              ) : searchResults.length > 0 ? (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#48565C]">
                    Matching {searchResults.length === 1 ? 'User' : `Users (${searchResults.length})`}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                    {searchResults.map((cardUser) => {
                      const isSelf =
                        cardUser.isSelf ||
                        cardUser.relationship === 'self' ||
                        cardUser._id === user?.id;
                      const isFriends = cardUser.relationship === 'friends';
                      const isPendingSent = cardUser.relationship === 'pending_sent';
                      const isPendingReceived = cardUser.relationship === 'pending_received';
                      const busyKey = cardUser.requestId || cardUser._id;
                      const isLoadingAction =
                        actionInProgress === cardUser._id || actionInProgress === busyKey;

                      return (
                        <div
                          key={cardUser._id}
                          className="flex flex-col items-center rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center space-y-3"
                        >
                          <Link href={`/profile/${cardUser.username}`} className="group">
                            <div className="h-20 w-20 rounded-2xl overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF]">
                              <img
                                src={getMediaUrl(cardUser.avatar) || getDefaultAvatar(cardUser.name || cardUser.username)}
                                alt={cardUser.username}
                                className="h-full w-full object-cover"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                                    cardUser.name || cardUser.username
                                  );
                                }}
                              />
                            </div>
                          </Link>

                          <Link href={`/profile/${cardUser.username}`} className="w-full truncate">
                            <h4 className="truncate text-base font-bold text-[#263746]">
                              {cardUser.name || cardUser.username}
                            </h4>
                            <p className="truncate text-xs text-[#48565C]">@{cardUser.username}</p>
                          </Link>

                          <div className="w-full pt-1">
                            {isSelf ? (
                              <div className="w-full py-2 px-4 rounded-xl bg-[#DCE7DF]/55 text-[#48565C] text-xs font-bold border border-[#E3DDD0]">
                                This is your User ID
                              </div>
                            ) : isFriends ? (
                              <Link
                                href={`/messages?user=${cardUser._id}`}
                                className="w-full flex items-center justify-center space-x-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2.5 text-xs font-bold text-white transition"
                              >
                                <MessageSquare className="h-4 w-4" />
                                <span>Message Friend</span>
                              </Link>
                            ) : isPendingSent ? (
                              <button
                                onClick={() => handleCancelRequest(cardUser.requestId || cardUser._id)}
                                disabled={isLoadingAction}
                                className="w-full rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 px-4 py-2.5 text-xs font-bold text-[#48565C] hover:text-[#263746] transition"
                              >
                                Cancel Request
                              </button>
                            ) : isPendingReceived && cardUser.requestId ? (
                              <button
                                onClick={() => handleAcceptRequest(cardUser.requestId!)}
                                disabled={isLoadingAction}
                                className="w-full rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2.5 text-xs font-bold text-white transition"
                              >
                                Accept Friend Request
                              </button>
                            ) : (
                              <button
                                onClick={() => handleSendRequest(cardUser._id)}
                                disabled={isLoadingAction}
                                className="w-full flex items-center justify-center space-x-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-4 py-2.5 text-xs font-bold text-white transition"
                              >
                                <UserPlus className="h-4 w-4" />
                                <span>Add Friend</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

export default function FriendsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
        </div>
      }
    >
      <FriendsPageContent />
    </Suspense>
  );
}
