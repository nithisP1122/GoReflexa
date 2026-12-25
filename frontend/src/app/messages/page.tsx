'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { UserLayout } from '../../components/UserLayout';
import { messageService } from '../../services/messageService';
import { friendService } from '../../services/friendService';
import { callService } from '../../services/callService';
import { useCall } from '../../context/CallContext';
import { ConversationItem, MessageItem, MessageReaction, CallLogItem } from '../../types';
import { getMediaUrl, getDefaultAvatar, getOptimizedChatThumbnailUrl } from '../../utils/media';
import {
  optimizeChatImage,
  evaluateImageOptimizationPolicy,
  MAX_RAW_IMAGE_BYTES,
  VERCEL_SAFE_UPLOAD_BYTES,
} from '../../utils/imageUploadOptimizer';
import { createRealtimeSubscription } from '../../utils/realtimeClient';
import {
  MessageSquare,
  Search,
  Send,
  Image as ImageIcon,
  Phone,
  Video,
  ArrowLeft,
  Plus,
  X,
  ExternalLink,
  ZoomIn,
  Download,
  AlertCircle,
  Loader2,
  MoreVertical,
  Copy,
  Reply,
  Trash2,
  EyeOff,
  Smile,
  ChevronUp,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Check,
  CheckCheck,
  Compass,
  Bell,
  BellOff,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  PhoneOff,
  Clock,
  Users,
  Globe,
  Lock,
  UserPlus,
  Edit3,
  ArrowRight,
  Megaphone,
  KeyRound,
  RotateCcw,
  SlidersHorizontal,
  SquarePen,
} from 'lucide-react';
import { communityService, Community } from '../../services/communityService';
const CreateCommunityModal = dynamic(() => import('../../components/communities/CreateCommunityModal'), {
  ssr: false,
});
const EditCommunityModal = dynamic(() => import('../../components/communities/EditCommunityModal'), {
  ssr: false,
});
import { ChatComposer } from '../../components/messages/ChatComposer';
import { VoiceOnlyModePanel } from '../../components/messages/VoiceOnlyModePanel';
import {
  ActiveUndoEntry,
  VoiceAutoSendResult,
  UNDO_WINDOW_MS,
  isUndoWindowActive,
} from '../../utils/voiceOnlyMode';
import {
  playMessageSentTone,
  playMessageReceivedTone,
  unlockChatAudio,
} from '../../utils/chatSounds';
import {
  dedupeCallsById,
  filterCallsForConversation,
  normalizeEntityId,
} from '../../utils/callHistoryUtils';
import {
  generateClientMessageId,
  createOptimisticMessage,
  reconcileConfirmedMessage,
  markOptimisticMessageFailed,
  markOptimisticMessageRetrying,
  updateOptimisticUploadProgress,
  attachUploadedMediaToOptimistic,
  removeOptimisticMessage,
  mergeIncomingRealtimeMessage,
  mergeServerHistoryWithLocal,
  prependOlderMessages,
  patchConversationsListOnMessage,
  removeDeletedMessage,
  updateConversationLastMessageOnDelete,
} from '../../utils/chatMessageStore';

const EMOJI_OPTIONS = ['❤️', '😂', '👍', '🔥', '👏'];

function formatCallDuration(seconds?: number): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  if (total <= 0) return '';
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  if (mins > 0) return `${mins}m ${String(secs).padStart(2, '0')}s`;
  return `${secs}s`;
}

function formatCallTimestamp(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday = d.toDateString() === yesterday.toDateString();
  const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (isToday) return `Today, ${timeStr}`;
  if (isYesterday) return `Yesterday, ${timeStr}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${timeStr}`;
}

function getCallSummaryMeta(call: CallLogItem, currentUserId: string) {
  const callerId = normalizeEntityId(call.caller);
  const isOutgoing = callerId === currentUserId;
  const isVideo = call.callType === 'video';
  const typeLabel = isVideo ? 'Video call' : 'Voice call';
  const status = String(call.status || '');

  let statusLabel = '';
  let isMissedOrFailed = false;

  if (status === 'completed') {
    statusLabel = isOutgoing ? `Outgoing ${typeLabel}` : `Incoming ${typeLabel}`;
  } else if (status === 'missed') {
    statusLabel = isOutgoing ? `Unanswered ${typeLabel}` : `Missed ${typeLabel}`;
    isMissedOrFailed = true;
  } else if (status === 'rejected' || status === 'busy') {
    statusLabel = isOutgoing ? `Declined ${typeLabel}` : `Rejected ${typeLabel}`;
    isMissedOrFailed = true;
  } else if (status === 'cancelled') {
    statusLabel = isOutgoing ? `Cancelled ${typeLabel}` : `Missed ${typeLabel}`;
    isMissedOrFailed = !isOutgoing;
  } else if (status === 'failed') {
    statusLabel = `Failed ${typeLabel}`;
    isMissedOrFailed = true;
  } else {
    statusLabel = isOutgoing ? `Outgoing ${typeLabel}` : `Incoming ${typeLabel}`;
  }

  return {
    isOutgoing,
    isVideo,
    statusLabel,
    isMissedOrFailed,
    durationText: formatCallDuration(call.duration),
    dateText: formatCallTimestamp(call.endedAt || call.startedAt || call.createdAt),
    peer: isOutgoing ? call.receiver : call.caller,
  };
}

function MessagesContent() {
  const { user: authUser, isAuthenticated, isLoading } = useAuth();
  const currentUserId = authUser?.id || (authUser as any)?._id || '';
  const router = useRouter();
  const searchParams = useSearchParams();
  const targetUserParam = searchParams.get('user');
  const targetConvParam = searchParams.get('conversationId');
  const targetMsgParam = searchParams.get('messageId');

  const { startCall, startGroupCall } = useCall();

  // Conversations & Active Chat
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConversation, setActiveConversation] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesPage, setMessagesPage] = useState(1);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);

  // Per-conversation message cache & race-safe refs (prevents cross-contamination on chat switch)
  const messagesByConvRef = useRef<Record<string, MessageItem[]>>({});
  const activeConversationIdRef = useRef<string | null>(null);
  const messageFetchReqIdRef = useRef(0);
  const skipNextAutoScrollRef = useRef(false);
  const lastTypingSentRef = useRef<{ convId: string; ts: number }>({ convId: '', ts: 0 });
  const typingStopTimerRef = useRef<NodeJS.Timeout | null>(null);

  const updateConversationMessages = (
    convId: string,
    updater: (prev: MessageItem[]) => MessageItem[]
  ) => {
    const prevList = messagesByConvRef.current[convId] || [];
    const nextList = updater(prevList);
    messagesByConvRef.current[convId] = nextList;
    if (activeConversationIdRef.current === convId) {
      setMessages(nextList);
    }
  };

  // Attachments & pending uploads (text input state lives inside memoized ChatComposer for zero keystroke re-renders)
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const chatSoundEnabledRef = useRef(true);
  chatSoundEnabledRef.current = (authUser as any)?.notificationSettings?.sound !== false;
  const mutedConvIdsRef = useRef<Set<string>>(new Set());
  mutedConvIdsRef.current = new Set(
    conversations.filter((c) => c.isMuted).map((c) => c._id)
  );
  const pendingMediaRef = useRef<
    Record<string, { file: File; previewUrl: string; optimizedFile?: File }>
  >({});

  useEffect(() => {
    return () => {
      Object.values(pendingMediaRef.current).forEach((entry) => {
        if (entry?.previewUrl && entry.previewUrl.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(entry.previewUrl);
          } catch {
            // ignore
          }
        }
      });
      pendingMediaRef.current = {};
    };
  }, []);

  // Reply state
  const [replyingTo, setReplyingTo] = useState<MessageItem | null>(null);

  // Message action menu & selected message
  const [selectedMessageMenuId, setSelectedMessageMenuId] = useState<string | null>(null);

  // In-conversation search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [serverDeletedSearchHits, setServerDeletedSearchHits] = useState<
    Array<{ _id: string; text: string; createdAt: string; deletedAt?: string | null; sender?: any }>
  >([]);

  // Header options menu
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);

  // Confirmation Modals
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [isDeleteConvModalOpen, setIsDeleteConvModalOpen] = useState(false);
  const [modalProcessing, setModalProcessing] = useState(false);

  // Real Call History States (In-Chat & Main Calls View)
  const [chatCallHistory, setChatCallHistory] = useState<CallLogItem[]>([]);
  const [allCallHistory, setAllCallHistory] = useState<CallLogItem[]>([]);
  const [callHistoryLoading, setCallHistoryLoading] = useState(false);
  const [callHistoryError, setCallHistoryError] = useState<string | null>(null);
  const [callHistoryFilter, setCallHistoryFilter] = useState<
    'all' | 'voice' | 'video' | 'incoming' | 'outgoing' | 'missed'
  >('all');
  const [callHistorySearch, setCallHistorySearch] = useState('');
  const [returningCallKey, setReturningCallKey] = useState<string | null>(null);

  const sidebarSearchInputRef = useRef<HTMLInputElement | null>(null);
  const huddlesSearchInputRef = useRef<HTMLInputElement | null>(null);
  const friendsSearchInputRef = useRef<HTMLInputElement | null>(null);
  const callsSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Lightbox preview modal for images
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Sidebar search for conversations & inbox filters
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [messageFilter, setMessageFilter] = useState<'all' | 'unread'>('all');
  const [conversationSort, setConversationSort] = useState<'recent' | 'unread' | 'name'>('recent');

  // Navigation: 'messages' | 'huddles' | 'friends' | 'calls'
  const tabParam = searchParams.get('tab');
  const [activeNav, setActiveNav] = useState<'messages' | 'huddles' | 'friends' | 'calls'>(
    tabParam === 'huddles' || tabParam === 'communities'
      ? 'huddles'
      : tabParam === 'friends'
      ? 'friends'
      : tabParam === 'calls'
      ? 'calls'
      : 'messages'
  );
  const [friendsTabSearch, setFriendsTabSearch] = useState('');

  useEffect(() => {
    if (tabParam === 'huddles' || tabParam === 'communities') {
      setActiveNav('huddles');
      setActiveConversation(null);
    } else if (tabParam === 'friends') {
      setActiveNav('friends');
      setActiveConversation(null);
    } else if (tabParam === 'calls') {
      setActiveNav('calls');
      setActiveConversation(null);
    } else {
      setActiveNav('messages');
    }
  }, [tabParam]);

  const loadAllCallHistory = async () => {
    try {
      setCallHistoryLoading(true);
      setCallHistoryError(null);
      const res = await callService.getCallHistory(1, 50);
      setAllCallHistory(dedupeCallsById(res?.calls || []));
    } catch (err: any) {
      console.warn('Error fetching call history:', err);
      setCallHistoryError(
        err?.response?.data?.message || 'Unable to load call history right now.'
      );
    } finally {
      setCallHistoryLoading(false);
    }
  };

  const handleReturnCall = async (
    peer: any,
    callType: 'voice' | 'video',
    callRecordId?: string
  ) => {
    const peerId = normalizeEntityId(peer);
    const meId = normalizeEntityId(currentUserId);
    if (!peerId) {
      showToast('This contact is no longer available for calls.');
      return;
    }
    if (peerId === meId) {
      showToast('Cannot place a call to your own account.');
      return;
    }
    const key = `${callRecordId || peerId}:${callType}`;
    if (returningCallKey === key) return;
    setReturningCallKey(key);
    try {
      await startCall(
        {
          _id: peerId,
          name: peer?.name || peer?.username || 'GoReflexa User',
          username: peer?.username || '',
          avatar: peer?.avatar,
        },
        callType
      );
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Could not initiate return call.');
    } finally {
      setReturningCallKey((curr) => (curr === key ? null : curr));
    }
  };

  const chatCallRequestIdRef = useRef(0);
  const openingFriendChatRef = useRef<string | null>(null);

  const loadChatCallHistory = async (peerId?: string | null) => {
    const normalizedPeerId = normalizeEntityId(peerId);
    const normalizedMeId = normalizeEntityId(currentUserId);
    if (!normalizedPeerId || !normalizedMeId) {
      setChatCallHistory([]);
      return;
    }
    const reqId = ++chatCallRequestIdRef.current;
    try {
      const res = await callService.getCallHistory(1, 50, { peerId: normalizedPeerId });
      if (reqId !== chatCallRequestIdRef.current) return;
      // Defensive client-side participant filter ensures each conversation only displays calls
      // strictly between currentUserId and normalizedPeerId, even if the backend omits peerId filtering.
      const filtered = filterCallsForConversation(res?.calls, normalizedMeId, normalizedPeerId);
      setChatCallHistory(filtered);
    } catch (err) {
      if (reqId !== chatCallRequestIdRef.current) return;
      console.warn('Error fetching chat call history:', err);
      setChatCallHistory([]);
    }
  };

  const switchMessagesTab = (nextTab: 'messages' | 'huddles' | 'friends' | 'calls') => {
    setActiveNav(nextTab);
    if (nextTab === 'huddles') {
      setActiveConversation(null);
      loadCommunitiesData();
      router.replace('/messages?tab=huddles', { scroll: false });
    } else if (nextTab === 'friends') {
      setActiveConversation(null);
      friendService
        .getFriends()
        .then((res) => setAcceptedFriends(res.data || []))
        .catch(() => {});
      router.replace('/messages?tab=friends', { scroll: false });
    } else if (nextTab === 'calls') {
      setActiveConversation(null);
      loadAllCallHistory();
      router.replace('/messages?tab=calls', { scroll: false });
    } else {
      router.replace('/messages', { scroll: false });
    }
  };

  // Communities state
  const [myCommunities, setMyCommunities] = useState<Community[]>([]);
  const [otherCommunities, setOtherCommunities] = useState<Community[]>([]);
  const [communitiesLoading, setCommunitiesLoading] = useState(false);
  const [communitySearchQuery, setCommunitySearchQuery] = useState('');
  const [isCreateCommunityOpen, setIsCreateCommunityOpen] = useState(false);
  const [isEditCommunityOpen, setIsEditCommunityOpen] = useState(false);
  const [editingCommunity, setEditingCommunity] = useState<Community | null>(null);
  const [joiningCommunityId, setJoiningCommunityId] = useState<string | null>(null);

  // New Chat with Accepted Friends modal + Exact 8-digit User ID search
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [isGroupCallModalOpen, setIsGroupCallModalOpen] = useState(false);
  const [selectedGroupFriendIds, setSelectedGroupFriendIds] = useState<string[]>([]);
  const [groupCallTitle, setGroupCallTitle] = useState('');
  const [acceptedFriends, setAcceptedFriends] = useState<any[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [friendSearchQuery, setFriendSearchQuery] = useState('');
  const [exactUserIdMatch, setExactUserIdMatch] = useState<any | null>(null);
  const [exactUserIdStatus, setExactUserIdStatus] = useState<string | null>(null);
  const [searchingUserId, setSearchingUserId] = useState(false);

  // Search Huddle by exact 8-digit Huddle Code
  const [huddleCodeQuery, setHuddleCodeQuery] = useState('');
  const [huddleCodeResult, setHuddleCodeResult] = useState<Community | null>(null);
  const [huddleCodeMessage, setHuddleCodeMessage] = useState<string | null>(null);
  const [searchingHuddleCode, setSearchingHuddleCode] = useState(false);
  const [isJoinCodeModalOpen, setIsJoinCodeModalOpen] = useState(false);
  const [joinInviteCode, setJoinInviteCode] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);

  // Other user typing indicator
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Voice Only Mode & Oops/Undo recall state (strictly scoped to active conversation)
  const [isVoiceModeActive, setIsVoiceModeActive] = useState(false);
  const [voiceLiveTranscript, setVoiceLiveTranscript] = useState('');
  const [activeVoiceUndo, setActiveVoiceUndo] = useState<ActiveUndoEntry | null>(null);
  const [undoRemainingSec, setUndoRemainingSec] = useState(0);
  const [restoredDraftText, setRestoredDraftText] = useState<string | null>(null);
  const clientToServerMsgIdRef = useRef<Record<string, string>>({});
  const pendingRecallClientIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setIsVoiceModeActive(false);
    setVoiceLiveTranscript('');
    setActiveVoiceUndo(null);
    setRestoredDraftText(null);
  }, [activeConversation?._id]);

  useEffect(() => {
    if (!activeVoiceUndo) {
      setUndoRemainingSec(0);
      return;
    }
    const updateTick = () => {
      const remMs = activeVoiceUndo.expiresAtMs - Date.now();
      if (remMs <= 0) {
        setActiveVoiceUndo(null);
        setUndoRemainingSec(0);
      } else {
        setUndoRemainingSec(Math.ceil(remMs / 1000));
      }
    };
    updateTick();
    const timer = setInterval(updateTick, 500);
    return () => clearInterval(timer);
  }, [activeVoiceUndo]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Toast helper
  const showToast = (msg: string) => {
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    setToastMessage(msg);
    toastTimeoutRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadAcceptedFriends = async () => {
    setLoadingFriends(true);
    try {
      const res = await friendService.getFriends();
      const rawList = Array.isArray(res)
        ? res
        : Array.isArray((res as any)?.data)
        ? (res as any).data
        : Array.isArray((res as any)?.data?.friends)
        ? (res as any).data.friends
        : Array.isArray((res as any)?.friends)
        ? (res as any).friends
        : [];
      const normalized = rawList
        .map((f: any) => ({
          ...f,
          _id: String(f._id || f.id || ''),
        }))
        .filter((f: any) => Boolean(f._id));
      setAcceptedFriends(normalized);
      return normalized;
    } catch {
      setAcceptedFriends([]);
      return [];
    } finally {
      setLoadingFriends(false);
    }
  };

  const handleOpenNewChatModal = async () => {
    setIsNewChatModalOpen(true);
    setFriendSearchQuery('');
    setExactUserIdMatch(null);
    setExactUserIdStatus(null);
    await loadAcceptedFriends();
  };

  const handleOpenGroupCallModal = async () => {
    setIsGroupCallModalOpen(true);
    setSelectedGroupFriendIds([]);
    setGroupCallTitle('');
    if (acceptedFriends.length === 0) {
      await loadAcceptedFriends();
    }
  };

  const toggleGroupFriendSelection = (friendId: string) => {
    setSelectedGroupFriendIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  };

  const handleLaunchGroupCall = async (type: 'voice' | 'video') => {
    if (selectedGroupFriendIds.length === 0) {
      showToast('Select at least one accepted friend to start a group call.');
      return;
    }
    setIsGroupCallModalOpen(false);
    await startGroupCall({
      participantIds: selectedGroupFriendIds,
      callType: type,
      title: groupCallTitle.trim() || undefined,
    });
  };

  const handleNewChatSearchChange = async (val: string) => {
    setFriendSearchQuery(val);
    const trimmed = val.trim();
    setExactUserIdMatch(null);
    setExactUserIdStatus(null);

    if (/^\d{8}$/.test(trimmed)) {
      try {
        setSearchingUserId(true);
        const res = await friendService.searchUsers(trimmed);
        const match = res?.success && Array.isArray(res.data) && res.data.length > 0 ? res.data[0] : null;
        if (!match) {
          setExactUserIdStatus('No user found with this 8-digit User ID.');
        } else if (match.isSelf || match.relationship === 'self') {
          setExactUserIdStatus('This is your own User ID.');
        } else if (match.relationship === 'friends') {
          setExactUserIdMatch(match);
        } else {
          setExactUserIdStatus('Not an accepted friend yet. Send a friend request in Friends first.');
        }
      } catch {
        setExactUserIdStatus('Unable to look up this User ID right now.');
      } finally {
        setSearchingUserId(false);
      }
    }
  };

  const handleHuddleCodeChange = async (val: string) => {
    setHuddleCodeQuery(val);
    const trimmed = val.trim();
    setHuddleCodeResult(null);
    setHuddleCodeMessage(null);

    if (!trimmed) return;
    if (!/^\d+$/.test(trimmed)) {
      setHuddleCodeMessage('Enter digits only (8-digit Huddle code).');
      return;
    }
    if (trimmed.length > 8) {
      setHuddleCodeMessage('Invalid Huddle code. Enter exactly 8 digits.');
      return;
    }
    if (trimmed.length < 8) {
      return;
    }

    try {
      setSearchingHuddleCode(true);
      const res = await communityService.searchByCode(trimmed);
      if (res?.success && res.data?.community) {
        setHuddleCodeResult(res.data.community);
      } else {
        setHuddleCodeMessage('No Huddle found with this code.');
      }
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setHuddleCodeMessage(
          err?.response?.data?.message ||
            'Access denied. Only accepted friends of this Huddle creator can access it.'
        );
      } else {
        setHuddleCodeMessage(err?.response?.data?.message || 'Unable to search Huddle code.');
      }
    } finally {
      setSearchingHuddleCode(false);
    }
  };

  const handleStartFriendChat = async (friendId: string) => {
    const normalizedFriendId = normalizeEntityId(friendId);
    if (!normalizedFriendId) return;
    if (openingFriendChatRef.current === normalizedFriendId) return;
    openingFriendChatRef.current = normalizedFriendId;
    try {
      const conv = await messageService.getOrCreateConversation(normalizedFriendId);
      setIsNewChatModalOpen(false);
      setActiveNav('messages');
      setActiveConversation(conv);
      if (
        tabParam === 'calls' ||
        tabParam === 'huddles' ||
        tabParam === 'communities' ||
        tabParam === 'friends'
      ) {
        router.replace('/messages', { scroll: false });
      }
      await loadConversations();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Only accepted friends can message each other.');
    } finally {
      if (openingFriendChatRef.current === normalizedFriendId) {
        openingFriendChatRef.current = null;
      }
    }
  };

  const handleJoinHuddleByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinInviteCode.trim().toUpperCase();
    if (!cleaned) return;
    try {
      setJoiningByCode(true);
      const res = await communityService.joinByCode(cleaned);
      if (res?.success) {
        showToast(res.message || 'Joined private Huddle!');
        setJoinInviteCode('');
        setIsJoinCodeModalOpen(false);
        await loadCommunitiesData();
        if (res.data?.community?.slug) {
          router.push(`/communities/${res.data.community.slug}`);
        }
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Invalid or expired invite code');
    } finally {
      setJoiningByCode(false);
    }
  };

  // Load communities for Communities section & navigation
  const loadCommunitiesData = async () => {
    try {
      setCommunitiesLoading(true);
      const [myRes, otherRes] = await Promise.all([
        communityService.getCommunities(undefined, undefined, 1, 50, 'my'),
        communityService.getCommunities(undefined, undefined, 1, 50, 'other'),
      ]);
      if (myRes?.success && myRes.data) {
        setMyCommunities(myRes.data.communities || []);
      }
      if (otherRes?.success && otherRes.data) {
        setOtherCommunities(otherRes.data.communities || []);
      }
    } catch {
      // non-blocking
    } finally {
      setCommunitiesLoading(false);
    }
  };

  const handleJoinCommunity = async (comm: Community) => {
    try {
      setJoiningCommunityId(comm._id);
      const res = await communityService.joinCommunity(comm._id);
      if (res?.success) {
        showToast(`Joined ${comm.name}!`);
        await loadCommunitiesData();
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Failed to join Huddle');
    } finally {
      setJoiningCommunityId(null);
    }
  };

  const myCommunityIdSet = useMemo(() => {
    return new Set(myCommunities.map((c) => c._id));
  }, [myCommunities]);

  const filteredOtherCommunities = useMemo(() => {
    return otherCommunities.filter(
      (c) => !myCommunityIdSet.has(c._id) && !c.isMember && c.membershipStatus !== 'active'
    );
  }, [otherCommunities, myCommunityIdSet]);

  const searchedMyCommunities = useMemo(() => {
    if (!communitySearchQuery.trim()) return myCommunities;
    const q = communitySearchQuery.toLowerCase().trim();
    return myCommunities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q) ||
        c.category?.toLowerCase().includes(q)
    );
  }, [myCommunities, communitySearchQuery]);

  const searchedOtherCommunities = useMemo(() => {
    if (!communitySearchQuery.trim()) return filteredOtherCommunities;
    const q = communitySearchQuery.toLowerCase().trim();
    return filteredOtherCommunities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description?.toLowerCase().includes(q) ||
        c.category?.toLowerCase().includes(q)
    );
  }, [filteredOtherCommunities, communitySearchQuery]);

  // Load conversations
  const loadConversations = async () => {
    try {
      const list = await messageService.getConversations();
      setConversations(list || []);
      return list;
    } catch (err) {
      console.error('Error loading conversations', err);
      return [];
    }
  };

  const messagesBootUserRef = useRef<string>('');

  useEffect(() => {
    if (!isAuthenticated) return;
    const bootKey = String(currentUserId || 'auth');
    const isInitialBoot = messagesBootUserRef.current !== bootKey;
    messagesBootUserRef.current = bootKey;

    if (isInitialBoot) {
      // Delay secondary circle metadata slightly so initial inbox render & conversations win bandwidth first
      const secondaryTimer = setTimeout(() => {
        loadAcceptedFriends();
        loadCommunitiesData();
      }, 350);
      loadConversations().then(async (list) => {
        // Check for one-time pending notification intent in sessionStorage
        let pendingConv: string | null = null;
        if (typeof window !== 'undefined') {
          pendingConv = window.sessionStorage.getItem('goreflexa_pending_conversation');
          if (pendingConv) {
            window.sessionStorage.removeItem('goreflexa_pending_conversation');
          }
        }

        const effectiveConvId = targetConvParam || pendingConv;

        if (effectiveConvId) {
          const existing = (list || []).find((c: any) => c._id === effectiveConvId);
          if (existing) {
            setActiveConversation(existing);
          } else {
            try {
              const conv = await messageService.getConversationById(effectiveConvId);
              if (conv) {
                setActiveConversation(conv);
                setConversations((prev) => [conv, ...prev.filter((c) => c._id !== conv._id)]);
              }
            } catch (err: any) {
              console.warn('[Messages] Could not fetch conversation by ID:', err.message);
            }
          }
        } else if (targetUserParam) {
          try {
            const conv = await messageService.getOrCreateConversation(targetUserParam);
            setActiveConversation(conv);
            loadConversations();
          } catch (err: any) {
            showToast(err.response?.data?.message || 'Could not start conversation with user');
          }
        }
      });
      return () => clearTimeout(secondaryTimer);
    }

    if (targetConvParam || targetUserParam) {
      (async () => {
        if (targetConvParam) {
          try {
            const conv = await messageService.getConversationById(targetConvParam);
            if (conv) {
              setActiveConversation(conv);
              setConversations((prev) => [conv, ...prev.filter((c) => c._id !== conv._id)]);
            }
          } catch {}
        } else if (targetUserParam) {
          try {
            const conv = await messageService.getOrCreateConversation(targetUserParam);
            setActiveConversation(conv);
            loadConversations();
          } catch (err: any) {
            showToast(err.response?.data?.message || 'Could not start conversation with user');
          }
        }
      })();
    }
  }, [isAuthenticated, currentUserId, targetUserParam, targetConvParam]);

  // Keep activeConversationIdRef synchronized for race-safe async callbacks & realtime events
  useEffect(() => {
    activeConversationIdRef.current = activeConversation?._id || null;
  }, [activeConversation?._id]);

  // Load messages + real per-peer call history when active conversation changes
  useEffect(() => {
    if (!activeConversation) {
      setChatCallHistory([]);
      setHasMoreMessages(false);
      setMessagesPage(1);
      return;
    }

    const convId = activeConversation._id;
    const reqId = ++messageFetchReqIdRef.current;

    // Instant cached display on chat switch (0ms) while syncing latest page in background
    const cached = messagesByConvRef.current[convId];
    if (cached && cached.length > 0) {
      setMessages(cached);
      setMessagesLoading(false);
    } else {
      setMessages([]);
      setMessagesLoading(true);
    }

    setMessagesPage(1);
    setHasMoreMessages(false);
    setReplyingTo(null);
    setSelectedMessageMenuId(null);
    setIsSearchOpen(false);
    setInChatSearchQuery('');
    setIsOtherTyping(false);

    loadChatCallHistory(activeConversation.otherUser?._id);

    messageService
      .getMessages(convId, 1, 50)
      .then((res) => {
        if (reqId !== messageFetchReqIdRef.current || activeConversationIdRef.current !== convId) {
          // Even if user switched away, safely reconcile server history with pending/failed messages in cache
          const mergedBg = mergeServerHistoryWithLocal(
            res.messages || [],
            messagesByConvRef.current[convId] || []
          );
          messagesByConvRef.current[convId] = mergedBg;
          return;
        }

        const loadedMessages = res.messages || [];
        const merged = mergeServerHistoryWithLocal(
          loadedMessages,
          messagesByConvRef.current[convId] || []
        );
        messagesByConvRef.current[convId] = merged;
        setMessages(merged);
        setMessagesPage(1);
        setHasMoreMessages(
          typeof res.hasMore === 'boolean'
            ? res.hasMore
            : loadedMessages.length < (res.total || 0)
        );

        setConversations((prev) =>
          prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c))
        );
        messageService.markMessagesRead(convId).catch(() => {});

        // Exact message scroll and highlight when navigating from notification
        const msgToScroll =
          targetMsgParam ||
          (typeof window !== 'undefined'
            ? window.sessionStorage.getItem('goreflexa_pending_message')
            : null);
        if (msgToScroll) {
          setTimeout(() => {
            scrollToMessage(msgToScroll);
            if (typeof window !== 'undefined') {
              window.sessionStorage.removeItem('goreflexa_pending_message');
              window.sessionStorage.removeItem('goreflexa_pending_conversation');
            }
          }, 400);
        }
      })
      .catch((err) => console.error('Error fetching messages', err))
      .finally(() => {
        if (reqId === messageFetchReqIdRef.current) {
          setMessagesLoading(false);
        }
      });
  }, [activeConversation?._id, currentUserId]);

  // Load older paginated messages cleanly without refetching the entire history
  const handleLoadOlderMessages = async () => {
    if (!activeConversation || loadingOlderMessages || !hasMoreMessages) return;
    const convId = activeConversation._id;
    const nextPage = messagesPage + 1;
    try {
      setLoadingOlderMessages(true);
      const res = await messageService.getMessages(convId, nextPage, 50);
      const older = res.messages || [];
      if (older.length > 0) {
        skipNextAutoScrollRef.current = true;
        updateConversationMessages(convId, (prev) => prependOlderMessages(prev, older));
        setMessagesPage(nextPage);
      }
      const totalLoaded = nextPage * (res.limit || 50);
      setHasMoreMessages(
        typeof res.hasMore === 'boolean' ? res.hasMore : totalLoaded < (res.total || 0)
      );
    } catch (err) {
      console.error('Error loading older messages', err);
      showToast('Could not load older messages');
    } finally {
      setLoadingOlderMessages(false);
    }
  };

  // Refresh real call history automatically when a call ends or when Calls tab is opened
  useEffect(() => {
    if (!isAuthenticated) return;
    if (activeNav === 'calls') {
      loadAllCallHistory();
    }
  }, [isAuthenticated, activeNav]);

  useEffect(() => {
    if (typeof window === 'undefined' || !isAuthenticated) return;
    const onCallEnded = () => {
      if (activeConversation?.otherUser?._id) {
        loadChatCallHistory(activeConversation.otherUser._id);
      }
      if (activeNav === 'calls') {
        loadAllCallHistory();
      }
    };
    window.addEventListener('goreflexa_call_ended', onCallEnded);
    return () => window.removeEventListener('goreflexa_call_ended', onCallEnded);
  }, [isAuthenticated, activeConversation?.otherUser?._id, activeNav]);

  // Mobile chat-only Back navigation (browser popstate + Capacitor Android hardware Back)
  const mobileHistoryPushedRef = useRef(false);
  const closingViaHistoryBackRef = useRef(false);

  const closeActiveConversation = () => {
    setActiveConversation(null);
    if (
      typeof window !== 'undefined' &&
      mobileHistoryPushedRef.current &&
      window.history.state &&
      window.history.state.goreflexaMobileChat
    ) {
      mobileHistoryPushedRef.current = false;
      closingViaHistoryBackRef.current = true;
      window.history.back();
      return;
    }
    mobileHistoryPushedRef.current = false;
    if (targetConvParam || targetUserParam || targetMsgParam) {
      router.replace('/messages', { scroll: false });
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const isMobileViewport = window.innerWidth < 768;

    if (activeConversation && isMobileViewport) {
      try {
        const currentState = window.history.state || {};
        if (!mobileHistoryPushedRef.current) {
          if (currentState.goreflexaMobileChat !== activeConversation._id) {
            window.history.pushState(
              { ...currentState, goreflexaMobileChat: activeConversation._id },
              ''
            );
          }
          mobileHistoryPushedRef.current = true;
        } else if (currentState.goreflexaMobileChat !== activeConversation._id) {
          // Switching directly to another chat while already in mobile chat: update in place without duplicating entries
          window.history.replaceState(
            { ...currentState, goreflexaMobileChat: activeConversation._id },
            ''
          );
        }
      } catch {}
    } else if (!activeConversation && !closingViaHistoryBackRef.current) {
      mobileHistoryPushedRef.current = false;
    }
  }, [activeConversation]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      if (closingViaHistoryBackRef.current) {
        closingViaHistoryBackRef.current = false;
        mobileHistoryPushedRef.current = false;
        if (targetConvParam || targetUserParam || targetMsgParam) {
          router.replace('/messages', { scroll: false });
        }
        return;
      }
      if (activeConversation) {
        mobileHistoryPushedRef.current = false;
        setActiveConversation(null);
        if (targetConvParam || targetUserParam || targetMsgParam) {
          router.replace('/messages', { scroll: false });
        }
      }
    };
    window.addEventListener('popstate', handlePopState);

    let capBackHandle: { remove?: () => void } | null = null;
    try {
      const capApp = (window as any)?.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        const maybePromise = capApp.addListener('backButton', () => {
          if (activeConversation) {
            closeActiveConversation();
          }
        });
        if (maybePromise && typeof maybePromise.then === 'function') {
          maybePromise.then((h: any) => {
            capBackHandle = h;
          }).catch(() => {});
        } else if (maybePromise?.remove) {
          capBackHandle = maybePromise;
        }
      }
    } catch {}

    return () => {
      window.removeEventListener('popstate', handlePopState);
      try {
        capBackHandle?.remove?.();
      } catch {}
    };
  }, [activeConversation, targetConvParam, targetUserParam, targetMsgParam, router]);

  // Scroll to bottom when new messages arrive or Voice Mode toggles (keeps latest message visible above orb/composer)
  useEffect(() => {
    if (skipNextAutoScrollRef.current) {
      skipNextAutoScrollRef.current = false;
      return;
    }
    if (!isSearchOpen && !targetMsgParam) {
      const scrollNow = () => messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      scrollNow();
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(scrollNow);
      }
    }
  }, [messages.length, chatCallHistory.length, isOtherTyping, targetMsgParam, isVoiceModeActive]);

  // Listen for reset messages view event (e.g. tapping Messages tab in bottom nav)
  useEffect(() => {
    const handleReset = () => {
      setActiveConversation(null);
      if (targetConvParam || targetUserParam || targetMsgParam) {
        router.replace('/messages');
      }
    };
    window.addEventListener('goreflexa_reset_messages_view', handleReset);
    return () => {
      window.removeEventListener('goreflexa_reset_messages_view', handleReset);
    };
  }, [targetConvParam, targetUserParam, targetMsgParam, router]);

  // Listen for top Navbar Search icon click on Messages page
  useEffect(() => {
    const handleFocusSearch = () => {
      if (activeNav === 'messages' && activeConversation) {
        setIsSearchOpen(true);
        return;
      }
      if (activeNav === 'huddles') {
        huddlesSearchInputRef.current?.focus();
      } else if (activeNav === 'friends') {
        friendsSearchInputRef.current?.focus();
      } else if (activeNav === 'calls') {
        callsSearchInputRef.current?.focus();
      } else {
        sidebarSearchInputRef.current?.focus();
      }
    };
    window.addEventListener('goreflexa_focus_messages_search', handleFocusSearch);
    return () => {
      window.removeEventListener('goreflexa_focus_messages_search', handleFocusSearch);
    };
  }, [activeNav, activeConversation]);

  // Synchronize active conversation state with MobileBottomNav and body dataset
  useEffect(() => {
    const hasChat = !!activeConversation;
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('goreflexa_active_chat_changed', { detail: { hasActiveChat: hasChat } })
      );
      if (hasChat) {
        document.body.setAttribute('data-in-chat', 'true');
      } else {
        document.body.removeAttribute('data-in-chat');
      }
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('goreflexa_active_chat_changed', { detail: { hasActiveChat: false } })
        );
        document.body.removeAttribute('data-in-chat');
      }
    };
  }, [activeConversation]);

  // Persistent Realtime subscription (Pusher / SSE) — stays connected across conversation switches
  useEffect(() => {
    if (!isAuthenticated || !currentUserId || typeof window === 'undefined') return;

    const token = localStorage.getItem('token');
    const sub = createRealtimeSubscription(currentUserId, token);

    const resyncActiveConversation = () => {
      const convId = activeConversationIdRef.current;
      loadConversations();
      if (!convId) return;
      messageService
        .getMessages(convId, 1, 50)
        .then((res) => {
          const incomingList = res.messages || [];
          const merged = mergeServerHistoryWithLocal(
            incomingList,
            messagesByConvRef.current[convId] || []
          );
          messagesByConvRef.current[convId] = merged;
          if (activeConversationIdRef.current === convId) {
            setMessages(merged);
            const hasUnreadFromOther = incomingList.some(
              (m: any) =>
                (typeof m.sender === 'object' ? m.sender?._id : m.sender) !== currentUserId &&
                !m.isRead
            );
            if (hasUnreadFromOther) {
              messageService.markMessagesRead(convId).catch(() => {});
            }
          }
        })
        .catch(() => {});
    };

    sub.on('connected', () => {
      resyncActiveConversation();
    });

    sub.on('new_message', (data: any) => {
      const convId = data?.conversationId;
      const incomingMsg: MessageItem | undefined = data?.message;
      if (!convId || !incomingMsg) return;

      const isActive = activeConversationIdRef.current === convId;
      const isIncomingForMe = incomingMsg.sender?._id !== currentUserId;

      // Deduplicate against both _id and clientMessageId and keep per-conversation cache warm
      if (isActive || messagesByConvRef.current[convId]) {
        updateConversationMessages(convId, (prev) =>
          mergeIncomingRealtimeMessage(prev, incomingMsg)
        );
      }

      if (isActive && isIncomingForMe) {
        messageService.markMessagesRead(convId).catch(() => {});
      }

      // Play WhatsApp-style incoming message tone (unless user disabled sounds or muted this thread)
      if (isIncomingForMe && chatSoundEnabledRef.current && !mutedConvIdsRef.current.has(convId)) {
        playMessageReceivedTone(true);
      }

      // O(1) local sidebar patch — only hit GET /conversations if this is a brand-new thread
      let missingInSidebar = false;
      setConversations((prev) => {
        const patched = patchConversationsListOnMessage(
          prev,
          convId,
          incomingMsg,
          isIncomingForMe,
          isActive
        );
        if (!patched.found) missingInSidebar = true;
        return patched.list;
      });
      if (missingInSidebar) {
        loadConversations();
      }
    });

    sub.on('messages_read', (data: any) => {
      const convId = data?.conversationId;
      if (!convId) return;
      if (activeConversationIdRef.current === convId || messagesByConvRef.current[convId]) {
        updateConversationMessages(convId, (prev) =>
          prev.map((m) =>
            m.sender._id === currentUserId && m.deliveryStatus !== 'pending' && m.deliveryStatus !== 'failed'
              ? { ...m, isRead: true, readAt: data.readAt }
              : m
          )
        );
      }
    });

    sub.on('typing', (data: any) => {
      if (activeConversationIdRef.current && data.conversationId === activeConversationIdRef.current) {
        setIsOtherTyping(data.isTyping);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        if (data.isTyping) {
          typingTimeoutRef.current = setTimeout(() => setIsOtherTyping(false), 3000);
        }
      }
    });

    sub.on('message_deleted', (data: any) => {
      const convId = data?.conversationId;
      if (convId && (activeConversationIdRef.current === convId || messagesByConvRef.current[convId])) {
        updateConversationMessages(convId, (prev) =>
          removeDeletedMessage(prev, data.messageId)
        );
      }
      if (convId && 'lastMessage' in (data || {})) {
        setConversations((prev) =>
          updateConversationLastMessageOnDelete(prev, convId, data.lastMessage)
        );
      } else {
        loadConversations();
      }
    });

    sub.on('message_reaction', (data: any) => {
      const convId = data?.conversationId;
      if (convId && (activeConversationIdRef.current === convId || messagesByConvRef.current[convId])) {
        updateConversationMessages(convId, (prev) =>
          prev.map((m) =>
            m._id === data.messageId ? { ...m, reactions: data.reactions } : m
          )
        );
      }
    });

    const handleOnline = () => {
      resyncActiveConversation();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        resyncActiveConversation();
      }
    };
    const handleWindowFocus = () => {
      resyncActiveConversation();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    let appStateHandle: { remove?: () => void } | null = null;
    try {
      const capApp = (window as any)?.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        const res = capApp.addListener('appStateChange', ({ isActive }: { isActive?: boolean }) => {
          if (isActive) {
            resyncActiveConversation();
          }
        });
        if (res && typeof res.then === 'function') {
          res.then((h: any) => { appStateHandle = h; }).catch(() => {});
        } else if (res?.remove) {
          appStateHandle = res;
        }
      }
    } catch {}

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      try {
        appStateHandle?.remove?.();
      } catch {}
      sub.disconnect();
    };
  }, [isAuthenticated, currentUserId]);

  // Toggle conversation mute
  const handleToggleMute = async () => {
    if (!activeConversation) return;
    try {
      const res = await messageService.toggleMuteConversation(activeConversation._id);
      const isMuted = res.isMuted;
      setActiveConversation((prev) => (prev ? { ...prev, isMuted } : prev));
      setConversations((prev) =>
        prev.map((c) => (c._id === activeConversation._id ? { ...c, isMuted } : c))
      );
      showToast(
        isMuted
          ? 'Conversation muted. Incoming calls will still notify you.'
          : 'Conversation unmuted.'
      );
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to toggle mute.');
    }
  };

  // Handle typing activity from isolated ChatComposer (throttled to <= 1 request per 2.5s)
  const handleTypingActivity = useCallback((hasText: boolean) => {
    const convId = activeConversationIdRef.current;
    if (!convId) return;

    const now = Date.now();
    if (hasText) {
      if (
        lastTypingSentRef.current.convId !== convId ||
        now - lastTypingSentRef.current.ts >= 2500
      ) {
        lastTypingSentRef.current = { convId, ts: now };
        messageService.sendTypingStatus(convId, true).catch(() => {});
      }
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = setTimeout(() => {
        lastTypingSentRef.current = { convId: '', ts: 0 };
        messageService.sendTypingStatus(convId, false).catch(() => {});
      }, 3000);
    } else if (lastTypingSentRef.current.convId === convId) {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      lastTypingSentRef.current = { convId: '', ts: 0 };
      messageService.sendTypingStatus(convId, false).catch(() => {});
    }
  }, []);

  // Handle Attachment Selection (supports re-selecting same file + up to 15MB raw photos before HD compression)
  const handleAttachmentSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    // Reset input value immediately so selecting the same image again works on Chrome & Android WebView
    e.target.value = '';
    if (!file) return;

    const policy = evaluateImageOptimizationPolicy(file);
    if (!policy.supported) {
      setUploadError('Invalid image format. Supported formats: JPEG, PNG, WebP, GIF.');
      return;
    }
    if (policy.isGif && policy.exceedsServerlessLimit) {
      setUploadError(
        `Animated GIF exceeds ${(VERCEL_SAFE_UPLOAD_BYTES / (1024 * 1024)).toFixed(1)}MB upload limit.`
      );
      return;
    }
    if (policy.exceedsRawLimit) {
      setUploadError(
        `Image size exceeds ${(MAX_RAW_IMAGE_BYTES / (1024 * 1024)).toFixed(0)}MB limit. Please select a smaller image.`
      );
      return;
    }

    if (attachmentPreview && attachmentPreview.startsWith('blob:')) {
      URL.revokeObjectURL(attachmentPreview);
    }
    setAttachmentFile(file);
    setAttachmentPreview(URL.createObjectURL(file));
  };

  const removeAttachment = (revokePreview = true) => {
    setAttachmentFile(null);
    if (attachmentPreview) {
      if (revokePreview && attachmentPreview.startsWith('blob:')) {
        URL.revokeObjectURL(attachmentPreview);
      }
      setAttachmentPreview(null);
    }
    setUploadError(null);
  };

  // Dispatch optimistic text or already-uploaded media message with idempotent clientMessageId
  const dispatchMessageSend = async (
    convId: string,
    optimisticMsg: MessageItem
  ): Promise<{ ok: boolean; error?: string; message?: MessageItem }> => {
    const clientMsgId = optimisticMsg.clientMessageId || optimisticMsg._id;
    try {
      const confirmedMsg = await messageService.sendMessage(
        convId,
        optimisticMsg.text,
        optimisticMsg.mediaUrl || '',
        optimisticMsg.mediaType || 'none',
        optimisticMsg.replyTo?._id,
        clientMsgId
      );

      if (confirmedMsg?._id) {
        clientToServerMsgIdRef.current[clientMsgId] = confirmedMsg._id;
        setActiveVoiceUndo((curr) =>
          curr && curr.clientMessageId === clientMsgId
            ? { ...curr, serverMessageId: confirmedMsg._id }
            : curr
        );

        if (pendingRecallClientIdsRef.current.has(clientMsgId)) {
          pendingRecallClientIdsRef.current.delete(clientMsgId);
          void handleDeleteForEveryone(confirmedMsg._id);
          return { ok: true, message: confirmedMsg };
        }
      }

      updateConversationMessages(convId, (prev) =>
        reconcileConfirmedMessage(prev, clientMsgId, confirmedMsg)
      );

      const pendingEntry = pendingMediaRef.current[clientMsgId];
      if (pendingEntry) {
        delete pendingMediaRef.current[clientMsgId];
        if (pendingEntry.previewUrl.startsWith('blob:')) {
          setTimeout(() => {
            try {
              URL.revokeObjectURL(pendingEntry.previewUrl);
            } catch {
              // ignore
            }
          }, 3000);
        }
      }

      setConversations((prev) =>
        patchConversationsListOnMessage(
          prev,
          convId,
          confirmedMsg,
          false,
          activeConversationIdRef.current === convId
        ).list
      );
      return { ok: true, message: confirmedMsg };
    } catch (err: any) {
      const errText =
        err?.response?.data?.message ||
        (typeof navigator !== 'undefined' && !navigator.onLine
          ? 'No internet connection'
          : 'Failed to send');
      updateConversationMessages(convId, (prev) =>
        markOptimisticMessageFailed(prev, clientMsgId, errText)
      );
      return { ok: false, error: errText };
    }
  };

  // Non-blocking image optimization + single-RTT upload/send with live progress & safe retry
  const dispatchMediaMessageSend = async (convId: string, optimisticMsg: MessageItem) => {
    const clientMsgId = optimisticMsg.clientMessageId || optimisticMsg._id;

    // If a fallback upload already produced a remote mediaUrl before /send failed, never re-upload!
    const hasRemoteMediaUrl = Boolean(
      optimisticMsg.mediaUrl &&
        !optimisticMsg.mediaUrl.startsWith('blob:') &&
        !optimisticMsg.mediaUrl.startsWith('data:')
    );
    if (hasRemoteMediaUrl) {
      updateConversationMessages(convId, (prev) =>
        updateOptimisticUploadProgress(prev, clientMsgId, 96, 'sending')
      );
      await dispatchMessageSend(convId, optimisticMsg);
      return;
    }

    const pendingEntry = pendingMediaRef.current[clientMsgId];
    if (!pendingEntry?.file) {
      updateConversationMessages(convId, (prev) =>
        markOptimisticMessageFailed(prev, clientMsgId, 'Image file no longer available. Please reattach.')
      );
      return;
    }

    try {
      let readyFile = pendingEntry.optimizedFile;
      if (!readyFile) {
        updateConversationMessages(convId, (prev) =>
          updateOptimisticUploadProgress(prev, clientMsgId, 6, 'optimizing')
        );
        const optResult = await optimizeChatImage(pendingEntry.file);
        readyFile = optResult.file;
        pendingEntry.optimizedFile = readyFile;
      }

      if (readyFile.size > VERCEL_SAFE_UPLOAD_BYTES) {
        updateConversationMessages(convId, (prev) =>
          markOptimisticMessageFailed(
            prev,
            clientMsgId,
            'Image is still too large after compression. Please choose a smaller image.'
          )
        );
        return;
      }

      updateConversationMessages(convId, (prev) =>
        updateOptimisticUploadProgress(prev, clientMsgId, 14, 'uploading')
      );

      let lastReportedPct = 14;
      const confirmedMsg = await messageService.sendMediaMessage(
        convId,
        readyFile,
        optimisticMsg.text,
        optimisticMsg.replyTo?._id,
        clientMsgId,
        (rawPct) => {
          const mapped = Math.min(95, 14 + Math.round((rawPct / 100) * 81));
          if (mapped - lastReportedPct >= 4 || mapped >= 95) {
            lastReportedPct = mapped;
            updateConversationMessages(convId, (prev) =>
              updateOptimisticUploadProgress(
                prev,
                clientMsgId,
                mapped,
                mapped >= 95 ? 'sending' : 'uploading'
              )
            );
          }
        },
        (uploadedUrl, uploadedType) => {
          updateConversationMessages(convId, (prev) =>
            attachUploadedMediaToOptimistic(prev, clientMsgId, uploadedUrl, uploadedType)
          );
        }
      );

      updateConversationMessages(convId, (prev) =>
        reconcileConfirmedMessage(prev, clientMsgId, confirmedMsg)
      );

      delete pendingMediaRef.current[clientMsgId];
      if (pendingEntry.previewUrl.startsWith('blob:')) {
        setTimeout(() => {
          try {
            URL.revokeObjectURL(pendingEntry.previewUrl);
          } catch {
            // ignore
          }
        }, 3000);
      }

      setConversations((prev) =>
        patchConversationsListOnMessage(
          prev,
          convId,
          confirmedMsg,
          false,
          activeConversationIdRef.current === convId
        ).list
      );
    } catch (err: any) {
      const status = err?.response?.status;
      const errText =
        status === 413
          ? 'Image too large for upload. Please try a smaller photo.'
          : err?.response?.data?.message ||
            (typeof navigator !== 'undefined' && !navigator.onLine
              ? 'No internet connection'
              : 'Failed to send image');
      updateConversationMessages(convId, (prev) =>
        markOptimisticMessageFailed(prev, clientMsgId, errText)
      );
    }
  };

  // Retry a failed message reusing the exact same clientMessageId for idempotency
  const handleRetryFailedMessage = (failedMsg: MessageItem) => {
    const clientMsgId = failedMsg.clientMessageId || failedMsg._id;
    const convId = failedMsg.conversation || activeConversation?._id;
    if (!convId || !clientMsgId) return;

    updateConversationMessages(convId, (prev) =>
      markOptimisticMessageRetrying(prev, clientMsgId)
    );
    const retryPayload: MessageItem = {
      ...failedMsg,
      deliveryStatus: 'pending',
      localError: undefined,
    };

    if (pendingMediaRef.current[clientMsgId] || failedMsg.localPreviewUrl) {
      void dispatchMediaMessageSend(convId, retryPayload);
    } else {
      void dispatchMessageSend(convId, retryPayload);
    }
  };

  // Dismiss a failed local message and clean up any cached local blob preview
  const handleDismissFailedMessage = (failedMsg: MessageItem) => {
    const clientMsgId = failedMsg.clientMessageId || failedMsg._id;
    const convId = failedMsg.conversation || activeConversation?._id;
    if (!convId || !clientMsgId) return;

    const pendingEntry = pendingMediaRef.current[clientMsgId];
    if (pendingEntry) {
      delete pendingMediaRef.current[clientMsgId];
      if (pendingEntry.previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(pendingEntry.previewUrl);
        } catch {
          // ignore
        }
      }
    }

    updateConversationMessages(convId, (prev) =>
      removeOptimisticMessage(prev, clientMsgId)
    );
  };

  // Send Message (Immediate Optimistic UI for BOTH text & images — zero lag, keeps keyboard open, plays sent tone)
  const handleSendMessage = async (
    rawText: string,
    options?: { trackVoiceUndo?: boolean }
  ) => {
    const trimmedText = rawText.trim();
    if ((!trimmedText && !attachmentFile) || !activeConversation) return;

    unlockChatAudio();
    if (chatSoundEnabledRef.current) {
      playMessageSentTone(true);
    }

    const convId = activeConversation._id;
    const receiverId = activeConversation.otherUser?._id || '';
    const replySnapshot = replyingTo;
    const fileToUpload = attachmentFile;
    const existingPreviewUrl = attachmentPreview;

    setUploadError(null);

    // Generate stable idempotency key and render optimistically immediately (< 16ms)
    const clientMessageId = generateClientMessageId();
    if (options?.trackVoiceUndo && trimmedText) {
      const nowMs = Date.now();
      setActiveVoiceUndo({
        clientMessageId,
        text: trimmedText,
        sentAtMs: nowMs,
        expiresAtMs: nowMs + UNDO_WINDOW_MS,
      });
    } else if (activeVoiceUndo) {
      // Sending another message expires previous auto-send Undo window cleanly
      setActiveVoiceUndo(null);
    }
    const localPreviewUrl = fileToUpload
      ? existingPreviewUrl || URL.createObjectURL(fileToUpload)
      : undefined;

    if (fileToUpload && localPreviewUrl) {
      pendingMediaRef.current[clientMessageId] = {
        file: fileToUpload,
        previewUrl: localPreviewUrl,
      };
    }

    const optimisticMsg = createOptimisticMessage({
      clientMessageId,
      conversationId: convId,
      sender: {
        _id: currentUserId,
        name: authUser?.name || 'You',
        username: authUser?.username || '',
        avatar: authUser?.avatar || '',
      },
      receiverId,
      text: trimmedText,
      mediaUrl: localPreviewUrl || '',
      mediaType: fileToUpload ? 'image' : 'none',
      localPreviewUrl,
      uploadProgress: fileToUpload ? 5 : undefined,
      uploadStage: fileToUpload ? 'optimizing' : undefined,
      replyTo: replySnapshot,
    });

    // Clear reply & attachment immediately without revoking the blob URL transferred to the optimistic bubble
    setReplyingTo(null);
    if (fileToUpload) {
      removeAttachment(false);
    }

    // Clear typing indicator throttle state & fire stop-typing only if we had sent typing=true
    if (typingStopTimerRef.current) {
      clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (lastTypingSentRef.current.convId === convId) {
      lastTypingSentRef.current = { convId: '', ts: 0 };
      messageService.sendTypingStatus(convId, false).catch(() => {});
    }

    // Append optimistic bubble immediately & patch sidebar in O(1)
    updateConversationMessages(convId, (prev) => [...prev, optimisticMsg]);
    setConversations((prev) =>
      patchConversationsListOnMessage(
        prev,
        convId,
        optimisticMsg,
        false,
        activeConversationIdRef.current === convId
      ).list
    );

    // Dispatch in background without ever blocking the composer
    if (fileToUpload) {
      void dispatchMediaMessageSend(convId, optimisticMsg);
    } else {
      void dispatchMessageSend(convId, optimisticMsg);
    }
  };

  // Voice Only Mode: Auto-send transcript through standard message pipeline, close Voice Mode on success,
  // and preserve recognized text + clientMessageId for safe Retry if network fails.
  const handleVoiceAutoSend = useCallback(
    async (
      spokenText: string,
      existingClientMessageId?: string
    ): Promise<VoiceAutoSendResult> => {
      const trimmedText = String(spokenText || '').trim();
      if (!trimmedText || !activeConversation) {
        return { ok: false, error: 'No conversation or empty transcript.' };
      }

      unlockChatAudio();
      const convId = activeConversation._id;
      const receiverId = activeConversation.otherUser?._id || '';
      const clientMessageId = existingClientMessageId || generateClientMessageId();
      const existingFailed = (messagesByConvRef.current[convId] || []).find(
        (m) => m.clientMessageId === clientMessageId || m._id === clientMessageId
      );

      const targetMsg: MessageItem = existingFailed
        ? { ...existingFailed, deliveryStatus: 'pending', localError: undefined }
        : createOptimisticMessage({
            clientMessageId,
            conversationId: convId,
            sender: {
              _id: currentUserId,
              name: authUser?.name || 'You',
              username: authUser?.username || '',
              avatar: authUser?.avatar || '',
            },
            receiverId,
            text: trimmedText,
            mediaUrl: '',
            mediaType: 'none',
            replyTo: replyingTo,
          });

      if (existingFailed) {
        updateConversationMessages(convId, (prev) =>
          markOptimisticMessageRetrying(prev, clientMessageId)
        );
      } else {
        setReplyingTo(null);
        updateConversationMessages(convId, (prev) => [...prev, targetMsg]);
        setConversations((prev) =>
          patchConversationsListOnMessage(
            prev,
            convId,
            targetMsg,
            false,
            activeConversationIdRef.current === convId
          ).list
        );
      }

      const sendResult = await dispatchMessageSend(convId, targetMsg);
      if (!sendResult.ok) {
        // Preserve recognized text in both Voice Mode retry card and actual chat composer
        setVoiceLiveTranscript(trimmedText);
        setRestoredDraftText(trimmedText);
        return { ok: false, clientMessageId, error: sendResult.error };
      }

      if (chatSoundEnabledRef.current) {
        playMessageSentTone(true);
      }

      const nowMs = Date.now();
      setActiveVoiceUndo({
        clientMessageId,
        serverMessageId: sendResult.message?._id,
        text: trimmedText,
        sentAtMs: nowMs,
        expiresAtMs: nowMs + UNDO_WINDOW_MS,
      });

      // Automatically close Voice Mode and return to normal chat conversation showing the sent bubble + Undo
      setVoiceLiveTranscript('');
      setRestoredDraftText('');
      setIsVoiceModeActive(false);

      return { ok: true, clientMessageId };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeConversation?._id, currentUserId, replyingTo, authUser?.name, authUser?.username, authUser?.avatar]
  );

  // Voice Only Mode: Undo button or "Oops" voice command -> synced recall for sender AND recipient
  const handleRecallLastVoiceMessage = useCallback(() => {
    if (!activeVoiceUndo || !isUndoWindowActive(activeVoiceUndo)) {
      setActiveVoiceUndo(null);
      return;
    }
    const target = activeVoiceUndo;
    setActiveVoiceUndo(null);
    const serverId =
      target.serverMessageId || clientToServerMsgIdRef.current[target.clientMessageId];
    if (serverId) {
      void handleDeleteForEveryone(serverId);
      showToast('Message recalled for everyone');
      return;
    }
    pendingRecallClientIdsRef.current.add(target.clientMessageId);
    const convId = activeConversationIdRef.current;
    if (convId) {
      updateConversationMessages(convId, (prev) =>
        removeOptimisticMessage(prev, target.clientMessageId)
      );
    }
    showToast('Cancelling last message...');
  }, [activeVoiceUndo]);

  // Action: Copy Message
  const handleCopyMessage = async (msg: MessageItem) => {
    if (!msg.text) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(msg.text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = msg.text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      showToast('Message copied to clipboard');
    } catch (err) {
      console.warn('Copy failed', err);
      showToast('Copied text');
    }
    setSelectedMessageMenuId(null);
  };

  // Action: Set Reply
  const handleStartReply = (msg: MessageItem) => {
    setReplyingTo(msg);
    setSelectedMessageMenuId(null);
  };

  // Action: Toggle Reaction
  const handleToggleReaction = async (messageId: string, emoji: string) => {
    try {
      setSelectedMessageMenuId(null);
      const res = await messageService.toggleReaction(messageId, emoji);
      const convId = activeConversationIdRef.current;
      if (convId) {
        updateConversationMessages(convId, (prev) =>
          prev.map((m) => (m._id === messageId ? { ...m, reactions: res.reactions } : m))
        );
      }
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Could not update reaction');
    }
  };

  // Action: Delete for Me
  const handleDeleteForMe = async (messageId: string) => {
    try {
      setSelectedMessageMenuId(null);
      const res = await messageService.deleteForMe(messageId);
      const convId = res?.conversationId || activeConversationIdRef.current;
      if (convId) {
        updateConversationMessages(convId, (prev) => removeDeletedMessage(prev, messageId));
        setConversations((prev) =>
          updateConversationLastMessageOnDelete(prev, convId, res?.lastMessage)
        );
      }
      showToast('Message hidden for you');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Could not delete message');
    }
  };

  // Action: Delete for Everyone (removes message from normal chat history & recalculates preview)
  const handleDeleteForEveryone = async (messageId: string) => {
    try {
      setSelectedMessageMenuId(null);
      const res = await messageService.deleteForEveryone(messageId);
      const convId = res?.conversationId || activeConversationIdRef.current;
      if (convId) {
        updateConversationMessages(convId, (prev) => removeDeletedMessage(prev, messageId));
        setConversations((prev) =>
          updateConversationLastMessageOnDelete(prev, convId, res?.lastMessage)
        );
      }
      showToast('Message deleted for everyone');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Could not delete message for everyone');
    }
  };

  // Action: Clear Chat History
  const handleConfirmClearHistory = async () => {
    if (!activeConversation) return;
    try {
      setModalProcessing(true);
      await messageService.clearChatHistory(activeConversation._id);
      updateConversationMessages(activeConversation._id, () => []);
      setHasMoreMessages(false);
      setMessagesPage(1);
      setIsClearModalOpen(false);
      showToast('Chat history cleared for you');
      loadConversations();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to clear chat history');
    } finally {
      setModalProcessing(false);
    }
  };

  // Action: Delete Conversation (preserves accepted friendship so friend remains searchable in Friends)
  const handleConfirmDeleteConversation = async () => {
    if (!activeConversation) return;
    try {
      setModalProcessing(true);
      await messageService.deleteConversation(activeConversation._id);
      const [updatedList] = await Promise.all([loadConversations(), loadAcceptedFriends()]);
      setIsDeleteConvModalOpen(false);
      setActiveConversation(updatedList.length > 0 ? updatedList[0] : null);
      showToast('Conversation removed from your list (friendship preserved)');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to delete conversation');
    } finally {
      setModalProcessing(false);
    }
  };

  // Scroll to a referenced message
  const scrollToMessage = (msgId: string) => {
    const el = messageRefs.current[msgId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-2', 'ring-[#174F4B]', 'dark:ring-[#174F4B]');
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-[#174F4B]', 'dark:ring-[#174F4B]');
      }, 1500);
    } else {
      showToast('Original message not found in view');
    }
  };

  // Long press handler for touch / mobile
  const handleTouchStart = (msgId: string) => {
    longPressTimerRef.current = setTimeout(() => {
      setSelectedMessageMenuId(msgId);
    }, 450);
  };

  const handleTouchEnd = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Calls
  const handleCall = (type: 'voice' | 'video') => {
    if (!activeConversation?.otherUser) return;
    startCall(
      {
        _id: activeConversation.otherUser._id,
        name: activeConversation.otherUser.name,
        username: activeConversation.otherUser.username,
        avatar: getMediaUrl(activeConversation.otherUser.avatar),
      },
      type
    );
  };

  const unreadMessagesTotal = useMemo(
    () => conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0),
    [conversations]
  );

  // Sidebar filter (matches conversations by name, username, or 8-digit User ID)
  const filteredConversations = useMemo(() => {
    const query = sidebarSearch.toLowerCase().trim();
    const list = conversations.filter((c) => {
      if (messageFilter === 'unread' && (c.unreadCount || 0) <= 0) {
        return false;
      }
      if (!query) return true;
      const name = c.otherUser?.name?.toLowerCase() || '';
      const username = c.otherUser?.username?.toLowerCase() || '';
      const displayId = String((c.otherUser as any)?.displayId || '').toLowerCase();
      return name.includes(query) || username.includes(query) || displayId.includes(query);
    });
    if (conversationSort === 'unread') {
      return [...list].sort((a, b) => (b.unreadCount || 0) - (a.unreadCount || 0));
    }
    if (conversationSort === 'name') {
      return [...list].sort((a, b) =>
        (a.otherUser?.name || '').localeCompare(b.otherUser?.name || '')
      );
    }
    return list;
  }, [conversations, sidebarSearch, messageFilter, conversationSort]);

  // Accepted friends not already listed in filteredConversations (always searchable & visible in Messages)
  const filteredAcceptedFriends = useMemo(() => {
    const query = sidebarSearch.toLowerCase().trim();
    const convUserIds = new Set(
      filteredConversations.map((c) => c.otherUser?._id).filter(Boolean)
    );
    return acceptedFriends.filter((f) => {
      if (!f?._id || convUserIds.has(f._id)) return false;
      if (!query) return true;
      const name = (f.name || '').toLowerCase();
      const username = (f.username || '').toLowerCase();
      const displayId = String(f.displayId || '').toLowerCase();
      return name.includes(query) || username.includes(query) || displayId.includes(query);
    });
  }, [acceptedFriends, filteredConversations, sidebarSearch]);

  // In-Chat Search Matches (local visible messages + authorized explicit deleted-message server query)
  const searchMatches = useMemo(() => {
    if (!inChatSearchQuery.trim()) return [];
    const q = inChatSearchQuery.toLowerCase();
    return messages
      .filter((m) => !m.isDeletedForEveryone && m.text && m.text.toLowerCase().includes(q))
      .map((m) => m._id);
  }, [messages, inChatSearchQuery]);

  useEffect(() => {
    const q = inChatSearchQuery.trim();
    if (!isSearchOpen || !activeConversation?._id || !q || !/\b(deleted|removed)\b/i.test(q)) {
      setServerDeletedSearchHits([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      messageService
        .searchConversation(activeConversation._id, q, true)
        .then((res) => {
          if (cancelled) return;
          const deletedOnly = (res?.results || []).filter((r) => r.isDeletedForEveryone);
          setServerDeletedSearchHits(deletedOnly);
        })
        .catch(() => {
          if (!cancelled) setServerDeletedSearchHits([]);
        });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [isSearchOpen, activeConversation?._id, inChatSearchQuery]);

  // Navigate between search matches
  useEffect(() => {
    if (searchMatches.length > 0 && currentMatchIndex < searchMatches.length) {
      const targetId = searchMatches[currentMatchIndex];
      scrollToMessage(targetId);
    }
  }, [currentMatchIndex, searchMatches]);

  const handleNextMatch = () => {
    if (searchMatches.length === 0) return;
    setCurrentMatchIndex((prev) => (prev + 1) % searchMatches.length);
  };

  const handlePrevMatch = () => {
    if (searchMatches.length === 0) return;
    setCurrentMatchIndex((prev) => (prev - 1 + searchMatches.length) % searchMatches.length);
  };

  // Chronological timeline combining non-deleted messages and real call history for active DM chat
  const chatTimeline = useMemo(() => {
    const msgItems = messages
      .filter((msg) => !msg.isDeletedForEveryone)
      .map((msg) => ({
        kind: 'message' as const,
        id: `msg_${msg._id}`,
        timestamp: new Date(msg.createdAt).getTime() || 0,
        msg,
      }));
    const callItems = dedupeCallsById(chatCallHistory).map((call) => ({
      kind: 'call' as const,
      id: `call_${call._id}`,
      timestamp: new Date(call.createdAt || call.startedAt || call.endedAt || 0).getTime() || 0,
      call,
    }));
    return [...msgItems, ...callItems].sort((a, b) => a.timestamp - b.timestamp);
  }, [messages, chatCallHistory]);

  // Filtered main call history (deduplicated by _id, supports filter pills + search query)
  const filteredAllCallHistory = useMemo(() => {
    const unique = dedupeCallsById(allCallHistory);
    const q = callHistorySearch.trim().toLowerCase();
    return unique.filter((call) => {
      const callerId = normalizeEntityId(call.caller);
      const isOutgoing = callerId === normalizeEntityId(currentUserId);
      const peer: any = isOutgoing ? call.receiver : call.caller;

      if (q) {
        const peerName = String(peer?.name || '').toLowerCase();
        const peerUsername = String(peer?.username || '').toLowerCase();
        if (!peerName.includes(q) && !peerUsername.includes(q)) return false;
      }

      if (callHistoryFilter === 'voice') return call.callType === 'voice';
      if (callHistoryFilter === 'video') return call.callType === 'video';
      if (callHistoryFilter === 'outgoing') return isOutgoing;
      if (callHistoryFilter === 'incoming') return !isOutgoing;
      if (callHistoryFilter === 'missed') {
        const st = String(call.status || '');
        return st === 'missed' || st === 'rejected' || st === 'failed' || (!isOutgoing && st === 'cancelled');
      }
      return true;
    });
  }, [allCallHistory, callHistoryFilter, callHistorySearch, currentUserId]);

  const isMobileChatOnly = Boolean(activeConversation && activeNav === 'messages');

  return (
    <UserLayout maxWidth="max-w-7xl" hideMobileChrome={isMobileChatOnly}>
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="bg-[#174F4B] text-[#F8FAFD] px-4 py-2 rounded-2xl shadow-lg border border-[#174F4B]/40 text-xs sm:text-sm font-medium flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#FAF7F0]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* MESSENGER CONTAINER with compact top Messages / Friends / Calls bar + '+' button */}
      <div
        className={`bg-[#FAF7F0] border-[#E3DDD0] shadow-card overflow-hidden flex flex-col flex-1 transition-colors ${
          isMobileChatOnly
            ? 'fixed inset-0 z-40 h-[100dvh] w-full rounded-none border-0 md:static md:z-auto md:min-h-[460px] md:h-[calc(100vh-8rem)] md:max-h-[860px] md:rounded-3xl md:border'
            : 'relative rounded-2xl sm:rounded-3xl border min-h-[460px] h-[calc(100dvh-8.75rem)] sm:h-[calc(100vh-8rem)] sm:max-h-[860px]'
        }`}
      >
        {/* COMPACT TOP BAR: Messages | Friends | Calls + '+' icon beside them */}
        <div
          data-testid="messages-top-nav"
          className={`px-3 py-2.5 border-b border-[#E3DDD0] bg-[#FAF7F0] items-center justify-between gap-2 shrink-0 ${
            isMobileChatOnly ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="flex items-center gap-1.5 flex-1 min-w-0">
            <button
              type="button"
              data-testid="messages-top-tab-messages"
              onClick={() => switchMessagesTab('messages')}
              className={`flex-1 sm:flex-none justify-center px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeNav === 'messages' || activeNav === 'huddles'
                  ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                  : 'bg-[#DCE7DF]/60 text-[#263746] hover:text-[#174F4B] border border-[#E3DDD0]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span>Messages</span>
              {unreadMessagesTotal > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    activeNav === 'messages' || activeNav === 'huddles'
                      ? 'bg-white/20 text-[#FAF7F0]'
                      : 'bg-[#174F4B] text-[#FAF7F0]'
                  }`}
                >
                  {unreadMessagesTotal}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="messages-top-tab-friends"
              onClick={() => switchMessagesTab('friends')}
              className={`flex-1 sm:flex-none justify-center px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeNav === 'friends'
                  ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                  : 'bg-[#DCE7DF]/60 text-[#263746] hover:text-[#174F4B] border border-[#E3DDD0]'
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>Friends</span>
              {acceptedFriends.length > 0 && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    activeNav === 'friends'
                      ? 'bg-white/20 text-[#FAF7F0]'
                      : 'bg-[#DCE7DF] text-[#174F4B]'
                  }`}
                >
                  {acceptedFriends.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="messages-top-tab-calls"
              onClick={() => switchMessagesTab('calls')}
              className={`flex-1 sm:flex-none justify-center px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeNav === 'calls'
                  ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                  : 'bg-[#DCE7DF]/60 text-[#263746] hover:text-[#174F4B] border border-[#E3DDD0]'
              }`}
            >
              <Phone className="h-3.5 w-3.5 shrink-0" />
              <span>Calls</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="messages-new-chat-btn"
            onClick={handleOpenNewChatModal}
            className="h-8 w-8 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white flex items-center justify-center transition cursor-pointer shrink-0"
            title="Start a conversation with an accepted friend"
            aria-label="Start new conversation"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        {/* MAIN BODY: LEFT CONVERSATIONS COLUMN + RIGHT ACTIVE VIEW */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT COLUMN: DIRECT MESSAGES CONVERSATION LIST (Matches Reference Screenshot 1) */}
        <div
          className={`relative w-full md:w-88 lg:w-96 border-r border-[#E3DDD0] flex-col bg-[#F5F0E6] shrink-0 ${
            activeNav !== 'messages'
              ? 'hidden'
              : activeConversation
              ? 'hidden md:flex'
              : 'flex'
          }`}
        >
          {/* MESSAGES HERO + SEARCH + SMART FILTER CHIPS */}
          <div className="px-3.5 pt-3.5 pb-3 border-b border-[#E3DDD0] bg-gradient-to-b from-[#EDE7D9] via-[#F3EEE3] to-[#F5F0E6]">
            <div className="mb-3">
              <h1 className="text-[22px] sm:text-2xl font-extrabold tracking-tight text-[#263746] leading-tight">
                Messages
              </h1>
              <p className="text-xs font-medium text-[#48565C] mt-0.5">
                Stay connected with your circle.
              </p>
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-[#48565C] absolute left-3.5 top-2.5" />
              <input
                ref={sidebarSearchInputRef}
                type="text"
                data-testid="messages-sidebar-search"
                placeholder="Search conversations, friends or huddles..."
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] pl-10 pr-14 py-2 text-[13px] font-medium text-[#263746] placeholder-[#48565C] shadow-[0_2px_8px_-4px_rgba(38,55,70,0.08)] focus:border-[#174F4B] outline-none"
              />
              {sidebarSearch ? (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  aria-label="Clear search"
                  className="absolute right-8 top-2.5 text-[#48565C] hover:text-[#263746] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  setMessageFilter((prev) => (prev === 'all' ? 'unread' : 'all'))
                }
                title={messageFilter === 'unread' ? 'Show all messages' : 'Filter unread only'}
                aria-label="Toggle unread filter"
                className={`absolute right-2.5 top-2 p-0.5 rounded-lg transition cursor-pointer ${
                  messageFilter === 'unread'
                    ? 'text-[#174F4B] bg-[#DCE7DF]'
                    : 'text-[#48565C] hover:text-[#174F4B]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </div>

            {/* Smart Filter Chips Row */}
            <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setMessageFilter('all')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  messageFilter === 'all'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] hover:border-[#174F4B]'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span>All Messages</span>
              </button>

              <button
                type="button"
                onClick={() => setMessageFilter('unread')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  messageFilter === 'unread'
                    ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                    : 'bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] hover:border-[#174F4B]'
                }`}
              >
                <span className="h-2 w-2 rounded-full bg-[#D9534F] shrink-0" />
                <span>Unread</span>
                {unreadMessagesTotal > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      messageFilter === 'unread'
                        ? 'bg-white/20 text-[#FAF7F0]'
                        : 'bg-[#FCE8E6] text-[#B43834]'
                    }`}
                  >
                    {unreadMessagesTotal}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchMessagesTab('friends')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] hover:border-[#174F4B] transition cursor-pointer"
              >
                <Users className="h-3.5 w-3.5 shrink-0 text-[#48565C]" />
                <span>Friends</span>
              </button>

              <button
                type="button"
                onClick={() => switchMessagesTab('huddles')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] hover:border-[#174F4B] transition cursor-pointer"
              >
                <Compass className="h-3.5 w-3.5 shrink-0 text-[#48565C]" />
                <span>Huddles</span>
              </button>
            </div>
          </div>

          {/* PRIVATE HUDDLES CARD — Soft Cream surface directly below search & filters */}
          <div
            data-testid="messages-huddles-below-search"
            className="mx-3 mt-2.5 p-3 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] shadow-[0_2px_10px_-4px_rgba(38,55,70,0.06)]"
          >
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <button
                type="button"
                data-testid="messages-open-huddles-btn"
                onClick={() => switchMessagesTab('huddles')}
                className="flex items-start gap-2 text-left group cursor-pointer min-w-0"
              >
                <div className="mt-0.5 h-6 w-6 rounded-lg bg-[#DCE7DF] flex items-center justify-center shrink-0">
                  <Users className="h-3.5 w-3.5 text-[#174F4B]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[13px] font-extrabold text-[#263746] group-hover:text-[#174F4B] transition leading-tight">
                    Private Huddles
                  </p>
                  <p className="text-[11px] font-medium text-[#48565C] leading-snug mt-0.5 truncate">
                    Small, trusted groups for real conversations.
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => switchMessagesTab('huddles')}
                className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#263746] hover:text-[#174F4B] transition shrink-0 cursor-pointer pt-0.5"
              >
                <span>See All</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-0.5">
              {/* Create Huddle circular action */}
              <button
                type="button"
                onClick={() => setIsCreateCommunityOpen(true)}
                title="Create Huddle"
                aria-label="Create Huddle"
                className="flex flex-col items-center gap-1.5 shrink-0 w-14 group cursor-pointer"
              >
                <div className="h-12 w-12 rounded-full bg-[#EFEAE0] border border-[#E3DDD0] group-hover:border-[#174F4B] group-hover:bg-[#DCE7DF]/70 text-[#263746] flex items-center justify-center transition">
                  <Plus className="h-5 w-5" />
                </div>
                <span className="text-[10.5px] font-bold text-[#263746] leading-tight text-center">
                  Create Huddle
                </span>
              </button>

              {myCommunities.length > 0 ? (
                myCommunities.slice(0, 8).map((huddle) => (
                  <Link
                    key={huddle._id}
                    href={`/communities/${huddle.slug}`}
                    className="flex flex-col items-center gap-1.5 shrink-0 w-14 group"
                  >
                    <div className="relative h-12 w-12 rounded-full overflow-hidden bg-[#DCE7DF] border-2 border-[#E3DDD0] group-hover:border-[#174F4B] flex items-center justify-center transition">
                      {huddle.avatar ? (
                        <img
                          src={getMediaUrl(huddle.avatar)}
                          alt={huddle.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Compass className="h-5 w-5 text-[#174F4B]" />
                      )}
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#174F4B] border-2 border-[#FAF7F0]" />
                    </div>
                    <span className="text-[10.5px] font-bold text-[#263746] leading-tight text-center line-clamp-2 w-full">
                      {huddle.name}
                    </span>
                  </Link>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => switchMessagesTab('huddles')}
                  className="flex-1 min-w-[160px] h-12 px-3 rounded-xl border border-dashed border-[#E3DDD0] hover:border-[#174F4B]/60 bg-[#F5F0E6]/75 flex items-center justify-between gap-2 text-left transition cursor-pointer"
                >
                  <span className="text-[11px] font-semibold text-[#48565C] truncate">
                    {otherCommunities.length > 0
                      ? `${otherCommunities.length} circle Huddle${otherCommunities.length > 1 ? 's' : ''} available`
                      : 'Browse or join your circle’s Huddles'}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
                </button>
              )}
            </div>
          </div>

          {/* RECENT CONVERSATIONS HEADER + SORT BY */}
          <div className="px-3.5 pt-3 pb-1 flex items-center justify-between">
            <h2 className="text-[13px] font-extrabold text-[#263746] tracking-tight">
              Recent Conversations
            </h2>
            <button
              type="button"
              onClick={() =>
                setConversationSort((prev) =>
                  prev === 'recent' ? 'unread' : prev === 'unread' ? 'name' : 'recent'
                )
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#263746] hover:text-[#174F4B] transition cursor-pointer"
              title="Change conversation sort order"
            >
              <span>
                {conversationSort === 'recent'
                  ? 'Sort by'
                  : conversationSort === 'unread'
                  ? 'Unread first'
                  : 'A–Z'}
              </span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* 3. ACCEPTED FRIENDS & CONVERSATIONS LIST */}
          <div className="flex-1 overflow-y-auto px-3 pt-1 pb-20 space-y-2" data-testid="messages-friends-list">
            {filteredConversations.length === 0 && filteredAcceptedFriends.length === 0 ? (
              <div className="p-8 text-center text-[#48565C] text-xs font-medium">
                <Compass className="h-8 w-8 mx-auto mb-2 text-[#174F4B]/60" />
                {messageFilter === 'unread' ? (
                  <>All caught up — no unread conversations.</>
                ) : sidebarSearch ? (
                  <>No friends match &ldquo;{sidebarSearch}&rdquo;</>
                ) : (
                  <>
                    No accepted friends yet.
                    <br />
                    Add friends to start chatting!
                  </>
                )}
              </div>
            ) : (
              <>
                {filteredConversations.map((conv) => {
                  const isSelected = activeNav === 'messages' && activeConversation?._id === conv._id;
                  const isOnline = conv.otherUser?.isOnline;
                  const avatarSrc =
                    getMediaUrl(conv.otherUser?.avatar) || getDefaultAvatar(conv.otherUser?.name);
                  const rawSnippet = conv.lastMessage?.text?.trim() || '';
                  const cleanSnippet =
                    rawSnippet &&
                    rawSnippet.toLowerCase() !== 'this message was removed' &&
                    rawSnippet.toLowerCase() !== 'deleted message'
                      ? rawSnippet
                      : '';

                  return (
                    <button
                      key={conv._id}
                      type="button"
                      data-testid={`conversation-row-${conv.otherUser?._id || conv._id}`}
                      onClick={() => {
                        setActiveNav('messages');
                        setActiveConversation(conv);
                      }}
                      className={`w-full text-left px-3.5 py-3 rounded-2xl border flex items-center gap-3 transition cursor-pointer shadow-[0_2px_8px_-4px_rgba(38,55,70,0.06)] ${
                        isSelected
                          ? 'bg-[#DCE7DF]/70 border-[#174F4B]/60'
                          : 'bg-[#FAF7F0] border-[#E3DDD0] hover:border-[#174F4B]/45 hover:bg-[#FAF7F0]'
                      }`}
                    >
                      {/* Circular Avatar matching Screenshot 1 */}
                      <div className="relative flex-shrink-0">
                        <div className="h-12 w-12 rounded-full overflow-hidden bg-[#DCE7DF] border border-[#E3DDD0] flex items-center justify-center">
                          <img
                            src={avatarSrc}
                            alt={conv.otherUser?.name || 'User'}
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                                conv.otherUser?.name
                              );
                            }}
                          />
                        </div>
                        {isOnline && (
                          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#174F4B] border-2 border-[#FAF7F0]" />
                        )}
                      </div>

                      {/* Friend Info & Clean Last Message Preview */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <h4 className="text-[13.5px] font-bold text-[#263746] truncate flex items-center gap-1 min-w-0">
                            <span className="truncate">{conv.otherUser?.name || 'GoReflexa User'}</span>
                            {conv.isMuted && (
                              <span title="Muted">
                                <BellOff className="h-3 w-3 text-[#48565C] flex-shrink-0" />
                              </span>
                            )}
                          </h4>
                          {cleanSnippet && conv.lastMessage?.createdAt && (
                            <span className="text-[11px] font-medium text-[#48565C] flex-shrink-0">
                              {new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-[#48565C] truncate">
                            {cleanSnippet || (conv.otherUser?.username ? `@${conv.otherUser.username}` : 'Friends')}
                          </p>
                          {conv.unreadCount > 0 ? (
                            <span className="h-5 min-w-[20px] px-1.5 rounded-full bg-[#174F4B] text-[#FAF7F0] text-[11px] font-bold flex items-center justify-center shrink-0">
                              {conv.unreadCount}
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-[#174F4B] bg-[#DCE7DF]/70 border border-[#E3DDD0] px-2 py-0.5 rounded-full shrink-0">
                              Friend
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {messageFilter === 'all' && filteredAcceptedFriends.length > 0 && (
                  <div data-testid="messages-accepted-friends-section" className="space-y-2 pt-1.5">
                    {filteredConversations.length > 0 && (
                      <div className="px-1 pt-1 text-[11px] font-extrabold uppercase tracking-wider text-[#48565C]">
                        More Friends ({filteredAcceptedFriends.length})
                      </div>
                    )}
                    {filteredAcceptedFriends.map((friend) => {
                      const avatarSrc =
                        getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name);
                      return (
                        <button
                          key={friend._id}
                          type="button"
                          data-testid={`messages-friend-row-${friend._id}`}
                          onClick={() => handleStartFriendChat(friend._id)}
                          className="w-full text-left px-3.5 py-2.5 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B]/45 flex items-center gap-3 transition cursor-pointer shadow-[0_2px_8px_-4px_rgba(38,55,70,0.05)]"
                        >
                          <div className="h-11 w-11 rounded-full overflow-hidden bg-[#DCE7DF] border border-[#E3DDD0] flex items-center justify-center shrink-0">
                            <img
                              src={avatarSrc}
                              alt={friend.name}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(friend.name);
                              }}
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13.5px] font-bold text-[#263746] truncate">
                              {friend.name}
                            </p>
                            <p className="text-xs font-medium text-[#48565C] truncate">
                              @{friend.username}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-[#174F4B] bg-[#DCE7DF]/70 border border-[#E3DDD0] px-2 py-0.5 rounded-full shrink-0">
                            Chat
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Floating Quick Compose FAB matching Screenshot 1 */}
          <button
            type="button"
            onClick={handleOpenNewChatModal}
            aria-label="Quick Compose Message"
            title="Start a new chat"
            className="absolute bottom-4 right-4 z-20 h-13 w-13 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] shadow-[0_12px_26px_-6px_rgba(23,79,75,0.55)] flex items-center justify-center transition active:scale-95 cursor-pointer"
          >
            <SquarePen className="h-5 w-5" />
          </button>
        </div>

        {/* RIGHT COLUMN: ACTIVE CONVERSATION OR HUDDLE VIEW OR FRIENDS VIEW OR CALL HISTORY OR EMPTY STATE */}
        <div
          className={`flex-1 flex flex-col overflow-hidden bg-[#F5F0E6] ${
            activeConversation || activeNav === 'huddles' || activeNav === 'friends' || activeNav === 'calls'
              ? 'flex'
              : 'hidden md:flex'
          }`}
        >
          {activeNav === 'friends' ? (
            /* ACCEPTED FRIENDS VIEW INSIDE MESSAGES */
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F5F0E6] space-y-4" data-testid="messages-friends-tab-view">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DDD0] pb-4">
                <div>
                  <h2 className="text-lg font-bold font-serif text-[#263746] flex items-center gap-2">
                    <Users className="h-5 w-5 text-[#174F4B] shrink-0" />
                    <span>Accepted Friends</span>
                    <span className="text-xs font-semibold text-[#48565C]">({acceptedFriends.length})</span>
                  </h2>
                  <p className="text-xs text-[#48565C] mt-0.5">
                    Tap any friend to jump straight into your direct chat.
                  </p>
                </div>
                <Link
                  href="/friends?tab=find"
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-xs font-semibold text-[#263746] transition shrink-0"
                >
                  <UserPlus className="h-3.5 w-3.5 text-[#174F4B]" />
                  <span>Find Friends</span>
                </Link>
              </div>

              <div className="relative">
                <Search className="h-4 w-4 text-[#48565C] absolute left-3 top-2.5" />
                <input
                  ref={friendsSearchInputRef}
                  type="text"
                  placeholder="Search accepted friends by name or username..."
                  value={friendsTabSearch}
                  onChange={(e) => setFriendsTabSearch(e.target.value)}
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-9 pr-8 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none"
                />
                {friendsTabSearch && (
                  <button
                    type="button"
                    onClick={() => setFriendsTabSearch('')}
                    className="absolute right-2.5 top-2.5 text-[#48565C] hover:text-[#263746]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {(() => {
                const q = friendsTabSearch.trim().toLowerCase();
                const list = acceptedFriends.filter((f) => {
                  if (!q) return true;
                  return (
                    (f.name || '').toLowerCase().includes(q) ||
                    (f.username || '').toLowerCase().includes(q)
                  );
                });
                if (list.length === 0) {
                  return (
                    <div className="rounded-3xl border border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-10 text-center space-y-2">
                      <Users className="h-10 w-10 text-[#48565C] opacity-40 mx-auto" />
                      <h3 className="text-sm font-bold text-[#263746]">
                        {q ? `No friends matching "${friendsTabSearch}"` : 'No Accepted Friends Yet'}
                      </h3>
                      <p className="text-xs text-[#48565C] max-w-xs mx-auto">
                        Find friends by display name, username, or 8-digit User ID to start chatting.
                      </p>
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {list.map((friend) => {
                      const avatarSrc = getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name);
                      return (
                        <button
                          key={friend._id}
                          type="button"
                          onClick={() => handleStartFriendChat(friend._id)}
                          className="flex items-center justify-between p-3.5 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B]/50 transition text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-11 w-11 rounded-2xl overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF] shrink-0">
                              <img
                                src={avatarSrc}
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
                              <h4 className="truncate text-sm font-bold text-[#263746]">
                                {friend.name || friend.username}
                              </h4>
                              <p className="truncate text-xs text-[#48565C]">@{friend.username}</p>
                            </div>
                          </div>
                          <span className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-[#174F4B] bg-[#DCE7DF]/55 border border-[#E3DDD0] flex items-center gap-1.5 shrink-0">
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>Chat</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          ) : activeNav === 'calls' ? (
            /* WHATSAPP-STYLE VOICE & VIDEO CALL HISTORY VIEW */
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F5F0E6] space-y-4" data-testid="main-call-history">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DDD0] pb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold font-serif text-[#263746] flex items-center gap-2">
                      <Phone className="h-5 w-5 text-[#174F4B] shrink-0" />
                      <span className="truncate">Calls</span>
                      {allCallHistory.length > 0 && (
                        <span className="text-xs font-semibold text-[#48565C]">
                          ({filteredAllCallHistory.length})
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-[#48565C] mt-0.5">
                      Recent voice and video calls with one-tap direct return call.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'voice', label: 'Voice' },
                      { id: 'video', label: 'Video' },
                      { id: 'incoming', label: 'Incoming' },
                      { id: 'outgoing', label: 'Outgoing' },
                      { id: 'missed', label: 'Missed' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      data-testid={`calls-filter-${f.id}`}
                      onClick={() => setCallHistoryFilter(f.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        callHistoryFilter === f.id
                          ? 'bg-[#174F4B] text-white'
                          : 'border border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:text-[#174F4B]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search Call History by Contact */}
              <div className="relative">
                <Search className="h-4 w-4 text-[#48565C] absolute left-3 top-2.5" />
                <input
                  ref={callsSearchInputRef}
                  type="text"
                  data-testid="calls-history-search"
                  placeholder="Search call history by name or username..."
                  value={callHistorySearch}
                  onChange={(e) => setCallHistorySearch(e.target.value)}
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-9 pr-8 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none"
                />
                {callHistorySearch && (
                  <button
                    type="button"
                    onClick={() => setCallHistorySearch('')}
                    className="absolute right-2.5 top-2.5 text-[#48565C] hover:text-[#263746] cursor-pointer"
                    aria-label="Clear call search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {callHistoryLoading ? (
                <div className="flex py-16 justify-center">
                  <Loader2 className="h-7 w-7 animate-spin text-[#174F4B]" />
                </div>
              ) : callHistoryError ? (
                <div className="rounded-3xl border border-[#174F4B]/40 bg-[#FAF7F0] p-8 text-center space-y-3">
                  <AlertCircle className="h-8 w-8 text-[#174F4B] mx-auto" />
                  <p className="text-xs font-semibold text-[#263746]">{callHistoryError}</p>
                  <button
                    type="button"
                    onClick={loadAllCallHistory}
                    className="px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              ) : filteredAllCallHistory.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-10 text-center space-y-2">
                  <Phone className="h-10 w-10 text-[#48565C] opacity-40 mx-auto" />
                  <h3 className="text-sm font-bold text-[#263746]">
                    {callHistorySearch.trim()
                      ? `No calls matching "${callHistorySearch}"`
                      : callHistoryFilter !== 'all'
                      ? `No ${callHistoryFilter} calls found`
                      : 'No call records yet'}
                  </h3>
                  <p className="text-xs text-[#48565C] max-w-xs mx-auto">
                    Voice and video calls you place or receive with friends will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredAllCallHistory.map((call) => {
                    const meta = getCallSummaryMeta(call, normalizeEntityId(currentUserId));
                    const peer: any = meta.peer;
                    const peerId = normalizeEntityId(peer);
                    const isSelfPeer = Boolean(peerId && peerId === normalizeEntityId(currentUserId));
                    const canCallPeer = Boolean(peerId && !isSelfPeer);
                    const peerName = peer?.name || peer?.username || 'Unavailable User';
                    const peerAvatar = getMediaUrl(peer?.avatar) || getDefaultAvatar(peerName);
                    const primaryType: 'voice' | 'video' = meta.isVideo ? 'video' : 'voice';
                    const secondaryType: 'voice' | 'video' = meta.isVideo ? 'voice' : 'video';
                    const primaryKey = `${call._id}:${primaryType}`;
                    const secondaryKey = `${call._id}:${secondaryType}`;

                    return (
                      <div
                        key={call._id}
                        data-testid={`call-history-item-${call._id}`}
                        className="flex items-center justify-between gap-2.5 sm:gap-3 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-2.5 sm:p-3.5 hover:border-[#174F4B]/50 transition"
                      >
                        {/* Contact Avatar, Name, Direction/Type Meta & Date/Time */}
                        <button
                          type="button"
                          data-testid={`call-history-row-btn-${call._id}`}
                          disabled={!canCallPeer}
                          onClick={() => {
                            if (canCallPeer) handleStartFriendChat(peerId);
                          }}
                          aria-label={`Open conversation with ${peerName}, ${meta.statusLabel}`}
                          className="flex flex-1 items-center gap-3 min-w-0 text-left rounded-xl p-1 hover:bg-[#DCE7DF]/55/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174F4B] transition cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
                        >
                          <div className="relative h-11 w-11 rounded-full overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF]/55 shrink-0">
                            <img
                              src={peerAvatar}
                              alt={peerName}
                              className="h-full w-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(peerName);
                              }}
                            />
                            {/* Voice vs Video type indicator dot */}
                            <span
                              className="absolute -bottom-0.5 -right-0.5 h-[18px] w-[18px] rounded-full bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-center"
                              title={meta.isVideo ? 'Video Call' : 'Voice Call'}
                            >
                              {meta.isVideo ? (
                                <Video className="h-2.5 w-2.5 text-[#174F4B]" />
                              ) : (
                                <Phone className="h-2.5 w-2.5 text-[#174F4B]" />
                              )}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p
                                className={`text-sm font-bold truncate ${
                                  meta.isMissedOrFailed && !meta.isOutgoing
                                    ? 'text-[#174F4B]'
                                    : 'text-[#263746]'
                                }`}
                              >
                                {peerName}
                              </p>
                              <span className="inline-flex items-center gap-1 rounded-md bg-[#DCE7DF]/55 border border-[#E3DDD0] px-1.5 py-0.5 text-[10px] font-semibold text-[#48565C] shrink-0">
                                {meta.isVideo ? (
                                  <>
                                    <Video className="h-2.5 w-2.5 text-[#174F4B]" />
                                    <span>Video</span>
                                  </>
                                ) : (
                                  <>
                                    <Phone className="h-2.5 w-2.5 text-[#174F4B]" />
                                    <span>Voice</span>
                                  </>
                                )}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 text-xs mt-0.5 flex-wrap">
                              {meta.isMissedOrFailed ? (
                                <PhoneMissed className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
                              ) : meta.isOutgoing ? (
                                <PhoneOutgoing className="h-3.5 w-3.5 text-[#6FAF91] shrink-0" />
                              ) : (
                                <PhoneIncoming className="h-3.5 w-3.5 text-[#6FAF91] shrink-0" />
                              )}
                              <span
                                className={`font-medium ${
                                  meta.isMissedOrFailed ? 'text-[#174F4B]' : 'text-[#48565C]'
                                }`}
                              >
                                {meta.statusLabel}
                              </span>
                              {meta.durationText && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#DCE7DF]/55 border border-[#E3DDD0] px-1.5 py-0.5 text-[10px] font-semibold text-[#48565C]">
                                  <Clock className="h-2.5 w-2.5" />
                                  {meta.durationText}
                                </span>
                              )}
                            </div>

                            <p className="text-[11px] text-[#48565C] mt-0.5">{meta.dateText}</p>
                          </div>
                        </button>

                        {/* Direct Return Call Actions (WhatsApp-style primary callback matching previous call type) */}
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`call-return-btn-${call._id}`}
                            disabled={!canCallPeer || returningCallKey === primaryKey}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleReturnCall(peer, primaryType, call._id);
                            }}
                            className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#174F4B]/15 border border-[#174F4B]/50 hover:bg-[#174F4B] text-[#174F4B] hover:text-white flex items-center justify-center gap-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            title={meta.isVideo ? 'Return Video Call' : 'Return Voice Call'}
                            aria-label={`Return ${primaryType} call to ${peerName}`}
                          >
                            {returningCallKey === primaryKey ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : meta.isVideo ? (
                              <Video className="h-4 w-4 shrink-0" />
                            ) : (
                              <Phone className="h-4 w-4 shrink-0" />
                            )}
                            <span className="hidden sm:inline">
                              {meta.isVideo ? 'Video' : 'Call'}
                            </span>
                          </button>

                          <button
                            type="button"
                            data-testid={`call-alt-btn-${call._id}`}
                            disabled={!canCallPeer || returningCallKey === secondaryKey}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleReturnCall(peer, secondaryType, call._id);
                            }}
                            className="h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] hover:bg-[#DCE7DF]/55 hover:border-[#174F4B]/60 text-[#48565C] hover:text-[#263746] flex items-center justify-center transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                            title={secondaryType === 'video' ? 'Video Call' : 'Voice Call'}
                            aria-label={`${secondaryType === 'video' ? 'Video' : 'Voice'} call ${peerName}`}
                          >
                            {returningCallKey === secondaryKey ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : secondaryType === 'video' ? (
                              <Video className="h-4 w-4" />
                            ) : (
                              <Phone className="h-4 w-4" />
                            )}
                          </button>

                          {canCallPeer && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleStartFriendChat(peerId);
                              }}
                              className="hidden sm:flex h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] hover:bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] items-center justify-center transition cursor-pointer"
                              title="Open Chat"
                              aria-label={`Open chat with ${peerName}`}
                            >
                              <MessageSquare className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : activeNav === 'huddles' ? (
            /* HUDDLE VIEW: MY HUDDLES & DISCOVER HUDDLES */
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#F5F0E6] space-y-6">
              {/* Top controls: Back Arrow, Search Huddles input, Join with Code, Create Huddle (Mobile-Responsive) */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => switchMessagesTab('messages')}
                    className="p-2 sm:p-2.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:text-[#174F4B] hover:border-[#174F4B] transition cursor-pointer shadow-card shrink-0"
                    title="Return to Direct Messages"
                    aria-label="Back to Direct Messages"
                  >
                    <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>

                  <div className="relative flex-1 min-w-0">
                    <Search className="h-4 w-4 text-[#48565C] absolute left-3 top-2.5" />
                    <input
                      ref={huddlesSearchInputRef}
                      type="text"
                      placeholder="Search Huddles..."
                      value={communitySearchQuery}
                      onChange={(e) => setCommunitySearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-9 pr-8 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none shadow-card"
                    />
                    {communitySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCommunitySearchQuery('')}
                        className="absolute right-2.5 top-2.5 text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsCreateCommunityOpen(true)}
                    data-testid="huddles-create-btn"
                    className="flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-glow shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create Huddle</span>
                  </button>
                </div>
              </div>

              {/* SEARCH BY EXACT 8-DIGIT HUDDLE CODE */}
              <div
                data-testid="huddle-code-search-section"
                className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#263746] flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-[#174F4B]" />
                      <span>Search by Huddle Code</span>
                    </h3>
                    <p className="text-[11px] text-[#48565C] mt-0.5">
                      Enter an exact 8-digit Huddle code to find an accepted friend&apos;s Huddle.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="h-4 w-4 text-[#48565C] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={huddleCodeQuery}
                      onChange={(e) => handleHuddleCodeChange(e.target.value)}
                      data-testid="huddle-code-search-input"
                      placeholder="Enter exact 8-digit Huddle code"
                      className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] pl-9 pr-14 py-2 text-xs font-mono text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none tracking-wider"
                    />
                    <span className="absolute right-3 top-2.5 text-[10px] font-mono text-[#48565C]">
                      {huddleCodeQuery.trim().length}/8
                    </span>
                  </div>
                  {huddleCodeQuery && (
                    <button
                      type="button"
                      onClick={() => handleHuddleCodeChange('')}
                      className="px-3 py-2 rounded-xl border border-[#E3DDD0] text-xs font-semibold text-[#48565C] hover:text-[#263746] cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {searchingHuddleCode && (
                  <div className="flex items-center gap-2 text-xs text-[#48565C]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#174F4B]" />
                    <span>Searching Huddle code...</span>
                  </div>
                )}

                {huddleCodeMessage && !searchingHuddleCode && (
                  <p
                    data-testid="huddle-code-search-message"
                    className="text-xs font-semibold text-[#174F4B]"
                  >
                    {huddleCodeMessage}
                  </p>
                )}

                {huddleCodeResult && !searchingHuddleCode && (
                  <div
                    data-testid="huddle-code-search-result"
                    className="rounded-xl border border-[#174F4B]/40 bg-[#F5F0E6] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-[#263746] truncate">
                          {huddleCodeResult.name}
                        </h4>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-[#DCE7DF]/55 border border-[#E3DDD0] text-[#174F4B]">
                          Code: {huddleCodeResult.huddleCode}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#48565C] mt-0.5 truncate">
                        By @{huddleCodeResult.creator?.username || huddleCodeResult.creator?.name} •{' '}
                        {huddleCodeResult.membersCount}{' '}
                        {huddleCodeResult.membersCount === 1 ? 'member' : 'members'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {huddleCodeResult.isMember ? (
                        <Link
                          href={`/communities/${huddleCodeResult.slug}`}
                          className="px-3.5 py-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition"
                        >
                          Open Huddle
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            await handleJoinCommunity(huddleCodeResult);
                            setHuddleCodeResult((prev) => (prev ? { ...prev, isMember: true } : prev));
                          }}
                          className="px-3.5 py-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition cursor-pointer"
                        >
                          Join Huddle
                        </button>
                      )}
                      <Link
                        href={`/communities/${huddleCodeResult.slug}`}
                        className="px-3 py-1.5 rounded-xl border border-[#E3DDD0] text-[#263746] hover:border-[#174F4B] text-xs font-semibold transition"
                      >
                        View
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION 1: MY HUDDLES */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#263746]">
                      My Huddles
                    </h3>
                    <span className="rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] px-2 py-0.5 text-xs font-bold text-[#174F4B] dark:text-[#174F4B]">
                      {searchedMyCommunities.length}
                    </span>
                  </div>
                </div>

                {searchedMyCommunities.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E3DDD0] bg-white/70 dark:bg-[#FAF7F0]/70 p-6 text-center">
                    <Users className="h-8 w-8 text-[#48565C] mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold text-[#263746]">
                      {communitySearchQuery ? 'No matching joined Huddles' : 'You haven’t joined any Huddles yet'}
                    </p>
                    <p className="text-[11px] text-[#48565C] mt-1 max-w-xs mx-auto">
                      {communitySearchQuery ? 'Try a different search query' : 'Browse other Huddles below or create your own Huddle to get started!'}
                    </p>
                    {!communitySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setIsCreateCommunityOpen(true)}
                        className="mt-3 px-3.5 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] dark:text-[#174F4B] text-xs font-bold hover:bg-[#174F4B] hover:text-white transition cursor-pointer"
                      >
                        + Create a Huddle
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {searchedMyCommunities.map((comm) => {
                      const creatorId = typeof comm.creator === 'object' ? comm.creator?._id : comm.creator;
                      const isCreator = creatorId === currentUserId;
                      return (
                        <div
                          key={comm._id}
                          className="group rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-4 shadow-card hover:border-[#174F4B] transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start gap-3">
                              <div className="h-12 w-12 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] overflow-hidden flex items-center justify-center shrink-0">
                                {comm.avatar ? (
                                  <img
                                    src={getMediaUrl(comm.avatar)}
                                    alt={comm.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Users className="h-6 w-6 text-[#174F4B] dark:text-[#174F4B]" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-sm font-bold text-[#263746] truncate">
                                    {comm.name}
                                  </h4>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-[#DCE7DF]/55 text-[#174F4B] text-[10px] font-semibold border border-[#E3DDD0]" title="Friends-Only Huddle">
                                    <Users className="h-2.5 w-2.5" />
                                    Friends Only
                                  </span>
                                  {comm.huddleCode && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        navigator.clipboard?.writeText(comm.huddleCode!);
                                        showToast(`Copied Huddle Code ${comm.huddleCode}`);
                                      }}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#F5F0E6] text-[#174F4B] text-[10px] font-mono border border-[#E3DDD0] hover:border-[#174F4B] cursor-pointer"
                                      title="Copy Huddle Code"
                                    >
                                      <span>{comm.huddleCode}</span>
                                      <Copy className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#48565C] line-clamp-2 mt-1 leading-relaxed">
                                  {comm.description || 'A mindful Huddle for building positive habits.'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[#E3DDD0] text-[11px] text-[#48565C]">
                              <span className="flex items-center gap-1 font-medium">
                                <Users className="h-3 w-3 text-[#174F4B] dark:text-[#174F4B]" />
                                <span>{comm.membersCount || 1} {comm.membersCount === 1 ? 'member' : 'members'}</span>
                              </span>
                              {isCreator && (
                                <span className="rounded-md bg-[#FAF7F0] dark:bg-[#FAF7F0] px-1.5 py-0.5 text-[10px] font-bold text-[#174F4B] dark:text-[#174F4B]">
                                  Huddle Owner
                                </span>
                              )}
                              {(comm.postsCount || 0) > 0 && (
                                <span className="ml-auto flex items-center gap-1 text-[10px] font-semibold text-[#48565C]">
                                  <span className="h-2 w-2 rounded-full bg-[#174F4B] animate-pulse" />
                                  Active
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 mt-3 pt-2">
                            <Link
                              href={`/communities/${comm.slug}`}
                              className="flex-1 py-1.5 px-3 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold text-center transition flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              <span>Open Huddle Chat</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/communities/${comm.slug}?tab=announcement`}
                              className="p-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:text-[#263746] hover:border-[#174F4B] transition cursor-pointer"
                              title="Huddle Board Announcements"
                            >
                              <Megaphone className="h-4 w-4 text-amber-500" />
                            </Link>
                            {isCreator && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCommunity(comm);
                                  setIsEditCommunityOpen(true);
                                }}
                                className="p-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#48565C] hover:text-[#174F4B] dark:hover:text-[#174F4B] hover:border-[#174F4B] transition cursor-pointer"
                                title="Edit Huddle Settings"
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* SECTION 2: DISCOVER HUDDLES */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#263746]">
                      Friends&apos; Huddles
                    </h3>
                    <span className="rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] px-2 py-0.5 text-xs font-bold text-[#174F4B] dark:text-[#174F4B]">
                      {searchedOtherCommunities.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#48565C]">
                    Accepted friends&apos; Huddles only
                  </p>
                </div>

                {searchedOtherCommunities.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#E3DDD0] bg-white/70 dark:bg-[#FAF7F0]/70 p-6 text-center">
                    <Compass className="h-8 w-8 text-[#48565C] mx-auto mb-2 opacity-40 text-[#174F4B]" />
                    <p className="text-xs font-semibold text-[#263746]">
                      {communitySearchQuery ? 'No Huddles match your search' : 'No friends’ Huddles available yet'}
                    </p>
                    <p className="text-[11px] text-[#48565C] mt-1 max-w-sm mx-auto">
                      Huddles are strictly friends-only. Only Huddles created by your accepted friends appear here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {searchedOtherCommunities.map((comm) => {
                      const isJoining = joiningCommunityId === comm._id;
                      return (
                        <div
                          key={comm._id}
                          className="group rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-4 shadow-card hover:border-[#174F4B] transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start gap-3">
                              <div className="h-12 w-12 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] overflow-hidden flex items-center justify-center shrink-0">
                                {comm.avatar ? (
                                  <img
                                    src={getMediaUrl(comm.avatar)}
                                    alt={comm.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Users className="h-6 w-6 text-[#174F4B] dark:text-[#174F4B]" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-sm font-bold text-[#263746] truncate">
                                    {comm.name}
                                  </h4>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-[#DCE7DF]/55 text-[#174F4B] text-[10px] font-semibold border border-[#E3DDD0]" title="Friends-Only Huddle">
                                    <Users className="h-2.5 w-2.5" />
                                    Friends Only
                                  </span>
                                  {comm.huddleCode && (
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        navigator.clipboard?.writeText(comm.huddleCode!);
                                        showToast(`Copied Huddle Code ${comm.huddleCode}`);
                                      }}
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#F5F0E6] text-[#174F4B] text-[10px] font-mono border border-[#E3DDD0] hover:border-[#174F4B] cursor-pointer"
                                      title="Copy Huddle Code"
                                    >
                                      <span>{comm.huddleCode}</span>
                                      <Copy className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#48565C] line-clamp-2 mt-1 leading-relaxed">
                                  {comm.description || 'A mindful Huddle for building positive habits.'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between mt-3 pt-3 border-t border-[#E3DDD0] text-[11px] text-[#48565C]">
                              <span className="flex items-center gap-1 font-medium">
                                <Users className="h-3 w-3 text-[#174F4B] dark:text-[#174F4B]" />
                                <span>{comm.membersCount || 1} {comm.membersCount === 1 ? 'member' : 'members'}</span>
                              </span>
                              {comm.creator?.name && (
                                <span className="text-[10px] text-[#48565C] truncate max-w-[120px]">
                                  By @{comm.creator.username || comm.creator.name}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 mt-3 pt-2">
                            <button
                              type="button"
                              onClick={() => handleJoinCommunity(comm)}
                              disabled={isJoining}
                              className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white text-xs font-bold text-center transition flex items-center justify-center gap-1.5 shadow-glow disabled:opacity-50 cursor-pointer"
                            >
                              {isJoining ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <>
                                  <UserPlus className="h-3.5 w-3.5" />
                                  <span>Join Huddle</span>
                                </>
                              )}
                            </button>
                            <Link
                              href={`/communities/${comm.slug}`}
                              className="py-1.5 px-3 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:bg-[#DCE7DF]/55 hover:border-[#174F4B] text-xs font-bold transition flex items-center justify-center gap-1"
                            >
                              <span>Huddle Details</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : activeConversation ? (
            <div className="flex-1 flex flex-col bg-[#F5F0E6] overflow-hidden">
            {/* Chat Header (Safe-area aware for full-screen mobile chat) */}
            <div className="px-3 py-3 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] md:pt-4 border-b border-[#E3DDD0] flex items-center justify-between bg-[#FAF7F0] relative z-20 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  data-testid="chat-mobile-back-btn"
                  onClick={closeActiveConversation}
                  className="md:hidden h-10 w-10 -ml-1 rounded-xl text-[#263746] hover:bg-[#DCE7DF]/55 active:scale-95 flex items-center justify-center transition-all flex-shrink-0 cursor-pointer"
                  title="Back to Messages Inbox"
                  aria-label="Back to Messages Inbox"
                >
                  <ArrowLeft className="h-5 w-5 stroke-[2.2px]" />
                </button>

                <Link
                  href={`/profile/${activeConversation.otherUser?.username}`}
                  className="flex items-center gap-2.5 group"
                >
                  <div className="relative">
                    <div className="h-10 w-10 rounded-full overflow-hidden bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-center">
                      <img
                        src={
                          getMediaUrl(activeConversation.otherUser?.avatar) ||
                          getDefaultAvatar(activeConversation.otherUser?.name)
                        }
                        alt={activeConversation.otherUser?.name || 'User'}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                            activeConversation.otherUser?.name
                          );
                        }}
                      />
                    </div>
                    {activeConversation.otherUser?.isOnline && (
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#174F4B] border border-white dark:border-[#FAF7F0]" />
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-[#263746] group-hover:text-[#174F4B] dark:group-hover:text-[#174F4B] transition flex items-center gap-1.5">
                      <span>{activeConversation.otherUser?.name}</span>
                      {activeConversation.isMuted && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#FAF7F0] dark:bg-[#FAF7F0] border border-[#E3DDD0] text-[10px] font-normal text-[#48565C]"
                          title="Message notifications are muted. Urgent voice & video calls will still notify you."
                        >
                          <BellOff className="h-2.5 w-2.5" />
                          Muted
                        </span>
                      )}
                      <ExternalLink className="h-3 w-3 text-[#48565C] opacity-0 group-hover:opacity-100" />
                    </h3>
                    <p className="text-[11px] text-[#48565C]">
                      {activeConversation.otherUser?.isOnline ? (
                        <span className="text-[#174F4B] dark:text-[#174F4B] font-medium">Online now</span>
                      ) : (
                        `@${activeConversation.otherUser?.username}`
                      )}
                    </p>
                  </div>
                </Link>
              </div>

              {/* Action Buttons: Calls, Search, More Menu */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  onClick={() => setIsSearchOpen((prev) => !prev)}
                  className={`h-9 w-9 rounded-xl border border-[#E3DDD0] flex items-center justify-center transition shadow-xs ${
                    isSearchOpen
                      ? 'bg-[#174F4B] text-white dark:bg-[#174F4B] dark:text-white'
                      : 'hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] text-[#48565C]'
                  }`}
                  title="Search in Conversation"
                >
                  <Search className="h-4 w-4" />
                </button>

                <button
                  onClick={() => handleCall('voice')}
                  className="h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#DCE7DF]/55 hover:text-[#263746] text-[#48565C] flex items-center justify-center transition shadow-xs"
                  title="Voice Call"
                >
                  <Phone className="h-4 w-4" />
                </button>

                <button
                  onClick={() => handleCall('video')}
                  className="h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#DCE7DF]/55 hover:text-[#263746] text-[#48565C] flex items-center justify-center transition shadow-xs"
                  title="Video Call"
                >
                  <Video className="h-4 w-4" />
                </button>

                {/* More Options Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setIsHeaderMenuOpen((prev) => !prev)}
                    className="h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#DCE7DF]/55 hover:text-[#263746] text-[#48565C] flex items-center justify-center transition shadow-xs"
                    title="Conversation Settings"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {isHeaderMenuOpen && (
                    <div
                      className="absolute right-0 top-11 w-52 bg-[#FAF7F0] border border-[#E3DDD0] rounded-2xl shadow-xl py-1.5 z-30 animate-in fade-in slide-in-from-top-2"
                      onClick={() => setIsHeaderMenuOpen(false)}
                    >
                      <button
                        onClick={() => setIsSearchOpen(true)}
                        className="w-full px-3.5 py-2 text-left text-xs text-[#263746] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 flex items-center gap-2.5 transition"
                      >
                        <Search className="h-4 w-4 text-[#48565C]" />
                        Search Conversation
                      </button>
                      <button
                        onClick={handleToggleMute}
                        className="w-full px-3.5 py-2 text-left text-xs text-[#263746] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 flex items-center gap-2.5 transition"
                      >
                        {activeConversation.isMuted ? (
                          <>
                            <Bell className="h-4 w-4 text-[#48565C]" />
                            Unmute Notifications
                          </>
                        ) : (
                          <>
                            <BellOff className="h-4 w-4 text-[#48565C]" />
                            Mute Notifications
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => setIsClearModalOpen(true)}
                        data-testid="menu-clear-chat"
                        className="w-full px-3.5 py-2 text-left text-xs text-[#263746] hover:bg-[#DCE7DF]/55 flex items-center gap-2.5 transition cursor-pointer"
                      >
                        <EyeOff className="h-4 w-4 text-[#48565C]" />
                        Clear Chat
                      </button>
                      <div className="my-1 border-t border-[#E3DDD0]" />
                      <button
                        onClick={() => setIsDeleteConvModalOpen(true)}
                        data-testid="menu-delete-chat"
                        className="w-full px-3.5 py-2 text-left text-xs text-[#174F4B] hover:bg-[#174F4B]/15 flex items-center gap-2.5 transition font-semibold cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4 text-[#174F4B]" />
                        Delete Chat
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* In-Conversation Search Strip */}
            {isSearchOpen && (
              <div className="px-4 py-2 bg-[#FAF7F0] border-b border-[#E3DDD0] flex items-center justify-between gap-3 animate-in slide-in-from-top duration-200">
                <div className="relative flex-1">
                  <Search className="h-3.5 w-3.5 text-[#48565C] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search messages in this chat..."
                    value={inChatSearchQuery}
                    onChange={(e) => {
                      setInChatSearchQuery(e.target.value);
                      setCurrentMatchIndex(0);
                    }}
                    autoFocus
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] pl-8 pr-3 py-1.5 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] dark:focus:border-[#174F4B] outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-[11px] text-[#48565C] font-medium px-2">
                    {searchMatches.length > 0
                      ? `${currentMatchIndex + 1} of ${searchMatches.length}`
                      : inChatSearchQuery
                      ? 'No matches'
                      : ''}
                  </span>
                  <button
                    onClick={handlePrevMatch}
                    disabled={searchMatches.length === 0}
                    className="p-1 rounded-lg border border-[#E3DDD0] text-[#48565C] hover:bg-white dark:hover:bg-[#FAF7F0] disabled:opacity-40"
                    title="Previous match"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={handleNextMatch}
                    disabled={searchMatches.length === 0}
                    className="p-1 rounded-lg border border-[#E3DDD0] text-[#48565C] hover:bg-white dark:hover:bg-[#FAF7F0] disabled:opacity-40"
                    title="Next match"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setIsSearchOpen(false);
                      setInChatSearchQuery('');
                      setServerDeletedSearchHits([]);
                    }}
                    className="p-1 rounded-lg text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
                    title="Close search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Explicit Search Result Banner for Authorized Deleted Message Records */}
            {isSearchOpen && serverDeletedSearchHits.length > 0 && (
              <div
                data-testid="deleted-message-search-results"
                className="px-4 py-2 bg-[#FAF7F0] border-b border-[#E3DDD0] space-y-1.5"
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#48565C]">
                  Deleted Message History Matches ({serverDeletedSearchHits.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {serverDeletedSearchHits.slice(0, 5).map((hit) => (
                    <span
                      key={hit._id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F5F0E6] border border-[#E3DDD0] text-[11px] text-[#48565C]"
                    >
                      <Trash2 className="h-3 w-3 text-[#48565C]" />
                      <span>
                        {hit.sender?.name ? `${hit.sender.name}: ` : ''}
                        Deleted message •{' '}
                        {new Date(hit.createdAt).toLocaleDateString([], {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Message Bubble Stream — ALWAYS visible so chat header & messages stay in view */}
            <div
              className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#F5F0E6] relative"
              onClick={() => setSelectedMessageMenuId(null)}
            >
              {messagesLoading ? (
                /* Loading Skeletons */
                <div className="space-y-4 py-6">
                  <div className="flex justify-start">
                    <div className="h-14 w-48 rounded-2xl bg-[#E7EDF5]/70 dark:bg-[#FAF7F0]/70 animate-pulse" />
                  </div>
                  <div className="flex justify-end">
                    <div className="h-16 w-56 rounded-2xl bg-[#DCE7F7]/80 dark:bg-[#DCE7DF]/55/80 animate-pulse" />
                  </div>
                  <div className="flex justify-start">
                    <div className="h-10 w-40 rounded-2xl bg-[#E7EDF5]/70 dark:bg-[#FAF7F0]/70 animate-pulse" />
                  </div>
                  <div className="flex justify-end">
                    <div className="h-20 w-64 rounded-2xl bg-[#DCE7F7]/80 dark:bg-[#DCE7DF]/55/80 animate-pulse" />
                  </div>
                </div>
              ) : chatTimeline.length === 0 ? (
                /* Branded Empty State */
                <div className="h-full flex flex-col items-center justify-center text-[#48565C] text-xs space-y-3 py-12">
                  <div className="h-16 w-16 rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-center text-[#174F4B] shadow-xs">
                    <Compass className="h-8 w-8" />
                  </div>
                  <div className="text-center max-w-sm">
                    <h4 className="font-serif font-bold text-sm text-[#263746]">
                      GoReflexa Connect
                    </h4>
                    <p className="mt-1 text-[#48565C] leading-relaxed">
                      Connect, celebrate habit milestones, and grow together with your friends. Send a warm
                      hello to begin!
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {hasMoreMessages && (
                    <div className="flex justify-center pb-2">
                      <button
                        type="button"
                        onClick={handleLoadOlderMessages}
                        disabled={loadingOlderMessages}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-[#FAF7F0] border border-[#E3DDD0] text-[#48565C] hover:text-[#263746] hover:border-[#174F4B] transition disabled:opacity-50 cursor-pointer"
                      >
                        {loadingOlderMessages ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            <span>Loading older messages...</span>
                          </>
                        ) : (
                          <span>Load older messages</span>
                        )}
                      </button>
                    </div>
                  )}
                  {chatTimeline.map((entry, timelineIdx) => {
                  if (entry.kind === 'call') {
                    const call = entry.call;
                    const meta = getCallSummaryMeta(call, currentUserId);
                    return (
                      <div
                        key={entry.id}
                        data-testid={`in-chat-call-log-${call._id}`}
                        className={`flex ${meta.isOutgoing ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`flex items-center gap-3 rounded-2xl border px-3.5 py-2.5 max-w-[85%] sm:max-w-xs bg-[#FAF7F0] ${
                            meta.isMissedOrFailed
                              ? 'border-[#174F4B]/55'
                              : 'border-[#E3DDD0]'
                          }`}
                        >
                          <div
                            className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 border ${
                              meta.isMissedOrFailed
                                ? 'bg-[#174F4B]/15 border-[#174F4B]/40 text-[#174F4B]'
                                : 'bg-[#DCE7DF]/55 border-[#E3DDD0] text-[#263746]'
                            }`}
                          >
                            {meta.isVideo ? (
                              <Video className="h-4 w-4" />
                            ) : (
                              <Phone className="h-4 w-4" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {meta.isMissedOrFailed ? (
                                <PhoneMissed className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
                              ) : meta.isOutgoing ? (
                                <PhoneOutgoing className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
                              ) : (
                                <PhoneIncoming className="h-3.5 w-3.5 text-[#263746] shrink-0" />
                              )}
                              <span
                                className={`text-xs font-bold truncate ${
                                  meta.isMissedOrFailed ? 'text-[#174F4B]' : 'text-[#263746]'
                                }`}
                              >
                                {meta.statusLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-[#48565C] mt-0.5 flex-wrap">
                              <span>{meta.dateText}</span>
                              {meta.durationText && (
                                <span className="inline-flex items-center gap-0.5 text-[#48565C] font-semibold">
                                  • {meta.durationText}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleCall(meta.isVideo ? 'video' : 'voice')}
                            className="h-8 w-8 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] hover:bg-[#174F4B] text-[#48565C] hover:text-white flex items-center justify-center transition shrink-0 cursor-pointer"
                            title={`Call back (${meta.isVideo ? 'Video' : 'Audio'})`}
                            aria-label={`Call back ${meta.isVideo ? 'video' : 'audio'}`}
                          >
                            {meta.isVideo ? (
                              <Video className="h-3.5 w-3.5" />
                            ) : (
                              <Phone className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  const msg = entry.msg;
                  const isMe = msg.sender._id === currentUserId;
                  const senderAvatar =
                    getMediaUrl(msg.sender.avatar) || getDefaultAvatar(msg.sender.name);
                  const fullMediaUrl = getMediaUrl(msg.mediaUrl);
                  const isPending = msg.deliveryStatus === 'pending';
                  const isFailed = msg.deliveryStatus === 'failed';
                  const isLocalOnly = isPending || isFailed;
                  const isMenuOpen = !isLocalOnly && selectedMessageMenuId === msg._id;
                  const isDeleted = msg.isDeletedForEveryone;
                  const displayMediaUrl =
                    isLocalOnly && msg.localPreviewUrl
                      ? msg.localPreviewUrl
                      : getOptimizedChatThumbnailUrl(fullMediaUrl, 640);
                  const lightboxTargetUrl = fullMediaUrl || msg.localPreviewUrl || '';
                  const isRecentMedia = timelineIdx >= chatTimeline.length - 10;
                  const hasImage = Boolean(displayMediaUrl && !isDeleted);
                  const isImageOnly = hasImage && !msg.text && !msg.replyTo;

                  // Group reactions by emoji
                  const reactionCounts: { [emoji: string]: { count: number; hasMe: boolean } } = {};
                  (msg.reactions || []).forEach((r) => {
                    const reactionUserId = typeof r.user === 'object' ? r.user._id : r.user;
                    const isMyReaction = reactionUserId === currentUserId;
                    if (!reactionCounts[r.emoji]) {
                      reactionCounts[r.emoji] = { count: 0, hasMe: false };
                    }
                    reactionCounts[r.emoji].count += 1;
                    if (isMyReaction) reactionCounts[r.emoji].hasMe = true;
                  });

                  return (
                    <div
                      key={msg._id}
                      ref={(el) => {
                        messageRefs.current[msg._id] = el;
                      }}
                      className={`flex items-end gap-2 relative transition-all duration-300 ${
                        isMe ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {/* Avatar for received message */}
                      {!isMe && (
                        <div className="h-7 w-7 rounded-full overflow-hidden bg-[#FAF7F0] border border-[#E3DDD0] flex-shrink-0">
                          <img
                            src={senderAvatar}
                            alt={msg.sender.name || 'User'}
                            className="h-full w-full object-cover"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(
                                msg.sender.name
                              );
                            }}
                          />
                        </div>
                      )}

                      {/* Bubble Card Container */}
                      <div className={`relative group max-w-[82%] sm:max-w-md ${isPending ? 'opacity-85' : ''}`}>
                        {/* Hover Action Trigger (Three Dots / Menu Button) */}
                        {!isDeleted && !isLocalOnly && (
                          <div
                            className={`absolute top-1 ${
                              isMe ? '-left-8' : '-right-8'
                            } opacity-0 group-hover:opacity-100 transition-opacity z-10 hidden sm:flex items-center`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedMessageMenuId(isMenuOpen ? null : msg._id);
                              }}
                              className="h-7 w-7 rounded-full bg-[#FAF7F0] border border-[#E3DDD0] text-[#48565C] hover:text-[#174F4B] dark:hover:text-[#174F4B] shadow-xs flex items-center justify-center transition"
                              title="Message options"
                            >
                              <MoreVertical className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}

                        {/* Floating Action Menu & Reactions Bar */}
                        {isMenuOpen && !isDeleted && (
                          <div
                            className={`absolute z-30 bottom-full mb-2 ${
                              isMe ? 'right-0' : 'left-0'
                            } bg-[#FAF7F0] border border-[#E3DDD0] rounded-2xl shadow-xl p-2 min-w-[210px] animate-in fade-in zoom-in-95 duration-150`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {/* Emoji Quick Reaction Bar */}
                            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E3DDD0] px-1">
                              {EMOJI_OPTIONS.map((emoji) => {
                                const hasReacted = (msg.reactions || []).some((r) => {
                                  const rUid = typeof r.user === 'object' ? r.user._id : r.user;
                                  return rUid === currentUserId && r.emoji === emoji;
                                });
                                return (
                                  <button
                                    key={emoji}
                                    onClick={() => handleToggleReaction(msg._id, emoji)}
                                    className={`text-lg p-1 rounded-xl transition hover:scale-125 ${
                                      hasReacted
                                        ? 'bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 scale-110'
                                        : 'hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55'
                                    }`}
                                    title={`React ${emoji}`}
                                  >
                                    {emoji}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Action Items */}
                            <div className="space-y-0.5 text-xs">
                              <button
                                onClick={() => handleStartReply(msg)}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[#263746] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 flex items-center gap-2 transition"
                              >
                                <Reply className="h-3.5 w-3.5 text-[#174F4B] dark:text-[#174F4B]" />
                                Reply
                              </button>

                              {msg.text && (
                                <button
                                  onClick={() => handleCopyMessage(msg)}
                                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-[#263746] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 flex items-center gap-2 transition"
                                >
                                  <Copy className="h-3.5 w-3.5 text-[#174F4B] dark:text-[#174F4B]" />
                                  Copy Message
                                </button>
                              )}

                              <button
                                onClick={() => handleDeleteForMe(msg._id)}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[#48565C] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 flex items-center gap-2 transition"
                              >
                                <EyeOff className="h-3.5 w-3.5" />
                                Delete for Me
                              </button>

                              {isMe && (
                                <button
                                  onClick={() => handleDeleteForEveryone(msg._id)}
                                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-[#C25447] hover:bg-[#FDF4F2] dark:hover:bg-[#341d1a] flex items-center gap-2 transition font-medium"
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-[#C25447]" />
                                  Delete for Everyone
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* The Actual Message Card (Image-only messages render cleanly with no extra background box) */}
                        <div
                          onTouchStart={() => handleTouchStart(msg._id)}
                          onTouchEnd={handleTouchEnd}
                          onClick={(e) => {
                            // On mobile, tap can also toggle menu
                            if (window.innerWidth < 768 && !isDeleted) {
                              e.stopPropagation();
                              setSelectedMessageMenuId(isMenuOpen ? null : msg._id);
                            }
                          }}
                          className={`text-xs sm:text-sm relative transition-colors ${
                            isImageOnly
                              ? 'bg-transparent p-0 border-0 shadow-none'
                              : hasImage
                              ? `rounded-2xl overflow-hidden shadow-xs space-y-1.5 ${
                                  isMe
                                    ? 'bg-[#174F4B] text-white rounded-tr-xs'
                                    : 'bg-[#DCE7DF]/55 text-[#263746] border border-[#E3DDD0] rounded-tl-xs'
                                }`
                              : `rounded-2xl p-3 shadow-xs space-y-1.5 ${
                                  isDeleted
                                    ? 'bg-[#FAF7F0] text-[#48565C] italic border border-dashed border-[#E3DDD0] rounded-2xl'
                                    : isMe
                                    ? 'bg-[#174F4B] text-white rounded-tr-xs'
                                    : 'bg-[#DCE7DF]/55 text-[#263746] border border-[#E3DDD0] rounded-tl-xs'
                                }`
                          }`}
                        >
                          {/* Replied Message Reference inside bubble */}
                          {msg.replyTo && !isDeleted && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                if (msg.replyTo?._id) scrollToMessage(msg.replyTo._id);
                              }}
                              className={`p-2 rounded-xl ${hasImage ? 'mx-2 mt-2 mb-1' : 'mb-1.5'} cursor-pointer border-l-4 transition text-[11px] ${
                                isMe
                                  ? 'bg-black/20 border-[#174F4B] hover:bg-black/30 text-[#F8FAFD]'
                                  : 'bg-[#FAF7F0] border-[#174F4B] hover:bg-[#FAF7F0] text-[#263746]'
                              }`}
                            >
                              <div className="font-bold flex items-center gap-1">
                                <Reply className="h-3 w-3 opacity-70" />
                                <span>{msg.replyTo.sender?.name || 'Someone'}</span>
                              </div>
                              <p className="truncate opacity-85 mt-0.5">
                                {msg.replyTo.isDeletedForEveryone
                                  ? 'This message was removed'
                                  : msg.replyTo.text || 'Photo attachment'}
                              </p>
                            </div>
                          )}

                          {/* Attached Media (pure image with no background color frame, responsive thumbnail & live upload progress) */}
                          {hasImage && (
                            <div
                              data-testid={`chat-image-attachment-${msg._id}`}
                              className={`${
                                isImageOnly ? 'rounded-2xl' : 'rounded-t-2xl'
                              } overflow-hidden bg-transparent relative group/img`}
                            >
                              <img
                                src={displayMediaUrl}
                                alt="Chat image attachment"
                                className={`block w-full max-w-[260px] sm:max-w-[300px] max-h-72 h-auto object-cover cursor-pointer transition ${
                                  isPending ? 'opacity-80' : 'hover:opacity-95'
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (lightboxTargetUrl) {
                                    setLightboxImageUrl(lightboxTargetUrl);
                                  }
                                }}
                                loading={isRecentMedia ? 'eager' : 'lazy'}
                                decoding="async"
                              />
                              {isPending && (
                                <div
                                  data-testid={`chat-image-upload-progress-${msg._id}`}
                                  className="absolute inset-0 bg-black/35 flex flex-col items-center justify-center gap-1.5 px-3 pointer-events-none"
                                >
                                  <div className="inline-flex items-center gap-1.5 rounded-full bg-black/75 border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
                                    <Loader2 className="h-3 w-3 animate-spin text-[#174F4B]" />
                                    <span>
                                      {msg.uploadStage === 'optimizing'
                                        ? 'Optimizing...'
                                        : msg.uploadStage === 'sending'
                                        ? 'Sending...'
                                        : typeof msg.uploadProgress === 'number'
                                        ? `Uploading ${msg.uploadProgress}%`
                                        : 'Sending...'}
                                    </span>
                                  </div>
                                  {typeof msg.uploadProgress === 'number' && (
                                    <div className="w-28 h-1 rounded-full bg-white/20 overflow-hidden">
                                      <div
                                        className="h-full bg-[#174F4B] transition-all duration-150"
                                        style={{ width: `${Math.max(8, Math.min(100, msg.uploadProgress))}%` }}
                                      />
                                    </div>
                                  )}
                                </div>
                              )}
                              {!isPending && lightboxTargetUrl && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setLightboxImageUrl(lightboxTargetUrl);
                                  }}
                                  className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/65 text-white opacity-90 sm:opacity-0 sm:group-hover/img:opacity-100 transition shadow-xs cursor-pointer"
                                  title="Enlarge Image"
                                  aria-label="Enlarge Image"
                                >
                                  <ZoomIn className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          )}

                          {/* Message Text with highlight if matching in-chat search */}
                          {msg.text && (
                            <p className={`leading-relaxed whitespace-pre-wrap break-words ${hasImage ? 'px-3 pt-1' : ''}`}>
                              {inChatSearchQuery.trim() &&
                              msg.text.toLowerCase().includes(inChatSearchQuery.toLowerCase()) ? (
                                <span>
                                  {msg.text
                                    .split(new RegExp(`(${inChatSearchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'))
                                    .map((part, i) =>
                                      part.toLowerCase() === inChatSearchQuery.toLowerCase() ? (
                                        <mark
                                          key={i}
                                          className="bg-amber-300 text-black px-0.5 rounded-sm font-semibold"
                                        >
                                          {part}
                                        </mark>
                                      ) : (
                                        part
                                      )
                                    )}
                                </span>
                              ) : (
                                msg.text
                              )}
                            </p>
                          )}

                          {/* Timestamp & read receipts */}
                          <div
                            className={`flex items-center justify-end gap-1.5 text-[10px] ${
                              isImageOnly ? 'px-0.5 pt-1' : hasImage ? 'px-3 pb-2 pt-0.5' : ''
                            } ${
                              isDeleted
                                ? 'text-[#48565C]'
                                : isImageOnly
                                ? 'text-[#48565C]'
                                : isMe
                                ? 'text-white/75'
                                : 'text-[#48565C]'
                            }`}
                          >
                            <span>
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMe && !isDeleted && (
                              isPending ? (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[#FAF7F0]/80"
                                  title="Sending..."
                                  data-delivery-status="pending"
                                >
                                  <Clock className="h-3 w-3 animate-pulse" />
                                </span>
                              ) : isFailed ? (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[#FECACA]"
                                  title={msg.localError || 'Failed to send'}
                                  data-delivery-status="failed"
                                >
                                  <AlertCircle className="h-3 w-3" />
                                </span>
                              ) : (
                                <span
                                  title={msg.isRead ? 'Read' : 'Delivered'}
                                  data-delivery-status={msg.isRead ? 'read' : 'sent'}
                                >
                                  {msg.isRead ? (
                                    <CheckCheck className="h-3.5 w-3.5 text-[#86EFAC]" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5 text-[#FAF7F0]/85" />
                                  )}
                                </span>
                              )
                            )}
                          </div>
                        </div>

                        {/* Inline Failed Delivery Retry Bar */}
                        {isMe && isFailed && (
                          <div className="flex items-center justify-end gap-2 mt-1 text-[11px] text-[#C25447] font-medium">
                            <span className="truncate max-w-[180px]">
                              {msg.localError || 'Failed to send'}
                            </span>
                            <button
                              type="button"
                              data-testid="retry-send-btn"
                              onClick={() => handleRetryFailedMessage(msg)}
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] font-semibold transition cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Retry</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDismissFailedMessage(msg)}
                              className="inline-flex items-center px-1.5 py-0.5 rounded-md hover:bg-[#DCE7DF]/60 text-[#48565C] hover:text-[#263746] transition cursor-pointer"
                              title="Remove unsent message"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        )}

                        {/* Reaction Badges Pill Row below card */}
                        {Object.keys(reactionCounts).length > 0 && !isDeleted && (
                          <div className={`flex flex-wrap gap-1 mt-1 ${isMe ? 'justify-end' : 'justify-start'}`}>
                            {Object.entries(reactionCounts).map(([emoji, data]) => (
                              <button
                                key={emoji}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleReaction(msg._id, emoji);
                                }}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition shadow-xs ${
                                  data.hasMe
                                    ? 'bg-[#FAF7F0] dark:bg-[#FAF7F0] border-[#174F4B] dark:border-[#174F4B] text-[#174F4B] dark:text-[#174F4B] font-bold'
                                    : 'bg-[#FAF7F0] border-[#E3DDD0] text-[#48565C] hover:bg-[#FAF7F0]'
                                }`}
                                title="Click to toggle reaction"
                              >
                                <span>{emoji}</span>
                                <span>{data.count}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                </>
              )}

              {/* Typing Indicator */}
              {isOtherTyping && (
                <div className="flex items-center gap-2 text-xs text-[#48565C] animate-pulse pl-9">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#64748B] animate-bounce" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#64748B] animate-bounce [animation-delay:0.2s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#64748B] animate-bounce [animation-delay:0.4s]" />
                  <span className="text-[11px] font-medium ml-1">
                    {activeConversation.otherUser?.name} is typing...
                  </span>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Floating ChatGPT-style Voice Orb docked cleanly above ChatComposer without covering chat */}
            {isVoiceModeActive && (
              <VoiceOnlyModePanel
                conversationId={activeConversation._id}
                onAutoSendText={handleVoiceAutoSend}
                onTranscriptChange={setVoiceLiveTranscript}
                onRecallLastSent={handleRecallLastVoiceMessage}
                activeUndo={activeVoiceUndo}
                undoSecondsRemaining={undoRemainingSec}
                onDismissUndo={() => setActiveVoiceUndo(null)}
                onExit={(keepTranscript) => {
                  setIsVoiceModeActive(false);
                  setVoiceLiveTranscript('');
                  if (keepTranscript && keepTranscript.trim()) {
                    setRestoredDraftText(keepTranscript.trim());
                  } else {
                    setRestoredDraftText('');
                  }
                }}
              />
            )}

            {/* Isolated Memoized Chat Composer (always mounted so recognized voice text appears in the actual composer) */}
            <ChatComposer
              conversationId={activeConversation._id}
              replyingTo={replyingTo}
              onCancelReply={() => setReplyingTo(null)}
              attachmentFile={attachmentFile}
              attachmentPreview={attachmentPreview}
              uploadError={uploadError}
              onClearUploadError={() => setUploadError(null)}
              onAttachmentSelect={handleAttachmentSelect}
              onRemoveAttachment={() => removeAttachment(true)}
              onTypingActivity={handleTypingActivity}
              onSend={handleSendMessage}
              onActivateVoiceMode={() => {
                setVoiceLiveTranscript('');
                setIsVoiceModeActive(true);
              }}
              isVoiceModeActive={isVoiceModeActive}
              liveVoiceText={voiceLiveTranscript}
              activeUndo={activeVoiceUndo}
              undoSecondsRemaining={undoRemainingSec}
              onRecallLastSent={handleRecallLastVoiceMessage}
              onDismissUndo={() => setActiveVoiceUndo(null)}
              restoredDraftText={restoredDraftText}
              onRestoredDraftApplied={() => setRestoredDraftText(null)}
            />
          </div>
        ) : (
          /* Desktop Empty Chat Selection: Accepted Friends Grid matching Friends page design */
          <div className="flex-1 hidden md:flex flex-col p-6 overflow-y-auto bg-[#F5F0E6]">
            <div className="flex items-center justify-between gap-3 mb-5">
              <div>
                <h3 className="text-lg font-bold font-serif text-[#263746]">
                  Accepted Friends
                </h3>
                <p className="text-xs text-[#48565C] mt-0.5">
                  Select any friend to open your direct conversation.
                </p>
              </div>
              <Link
                href="/friends?tab=find"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-xs font-semibold text-[#263746] transition shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5 text-[#174F4B]" />
                <span>Find Friends</span>
              </Link>
            </div>

            {acceptedFriends.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {acceptedFriends.map((friend) => {
                  const avatarSrc = getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name);
                  return (
                    <button
                      key={friend._id}
                      type="button"
                      onClick={() => handleStartFriendChat(friend._id)}
                      className="flex items-center justify-between p-4 rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B]/50 transition text-left cursor-pointer"
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className="h-12 w-12 rounded-2xl overflow-hidden border border-[#E3DDD0] bg-[#DCE7DF] shrink-0">
                          <img
                            src={avatarSrc}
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
                          <h4 className="truncate text-sm font-bold text-[#263746]">
                            {friend.name || friend.username}
                          </h4>
                          <p className="truncate text-xs text-[#48565C]">@{friend.username}</p>
                          <span className="inline-block mt-0.5 text-[9px] font-bold uppercase tracking-wider text-[#174F4B] bg-[#DCE7DF]/55 border border-[#E3DDD0] px-1.5 py-0.5 rounded-md">
                            Friends
                          </span>
                        </div>
                      </div>
                      <span className="p-2 rounded-xl text-[#174F4B] bg-[#DCE7DF]/55 border border-[#E3DDD0] shrink-0">
                        <MessageSquare className="h-4 w-4" />
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center text-[#48565C] py-12">
                <div className="h-16 w-16 rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-center text-[#174F4B] mb-3">
                  <Compass className="h-8 w-8" />
                </div>
                <h4 className="text-base font-bold font-serif text-[#263746]">No Accepted Friends Yet</h4>
                <p className="text-xs text-[#48565C] max-w-xs mt-1 leading-relaxed">
                  Add friends by display name, username, or 8-digit User ID in Friends to start messaging.
                </p>
              </div>
            )}
          </div>
        )}
        </div>
        </div>
      </div>

      {/* MODAL: CLEAR CHAT HISTORY */}
      {isClearModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-[#FDF4F2] dark:bg-[#341d1a] flex items-center justify-center text-[#C25447]">
              <EyeOff className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold font-serif text-[#263746]">
                Clear Chat?
              </h3>
              <p className="text-xs text-[#48565C] mt-1.5 leading-relaxed">
                This clears all existing messages from your view only. The other person keeps their
                message history, and your friendship remains intact. You can continue chatting in
                this conversation anytime.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsClearModalOpen(false)}
                disabled={modalProcessing}
                className="px-4 py-2 rounded-xl border border-[#E3DDD0] text-xs font-semibold text-[#48565C] hover:text-[#263746] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearHistory}
                disabled={modalProcessing}
                data-testid="confirm-clear-chat-btn"
                className="px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                {modalProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Clear Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE CONVERSATION */}
      {isDeleteConvModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-[#FDF4F2] dark:bg-[#341d1a] flex items-center justify-center text-[#C25447]">
              <Trash2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold font-serif text-[#263746]">
                Delete Chat?
              </h3>
              <p className="text-xs text-[#48565C] mt-1.5 leading-relaxed">
                This removes the chat from your Direct Messages list and clears old messages from
                your view. The other person keeps their conversation and history, and you remain
                accepted friends. You can start a fresh chat later using their 8-digit User ID.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteConvModalOpen(false)}
                disabled={modalProcessing}
                className="px-4 py-2 rounded-xl border border-[#E3DDD0] text-xs font-semibold text-[#48565C] hover:text-[#263746] transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteConversation}
                disabled={modalProcessing}
                data-testid="confirm-delete-chat-btn"
                className="px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                {modalProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Delete Chat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIGHTBOX MODAL FOR IMAGES */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setLightboxImageUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute top-3 right-3 flex items-center gap-2 z-10">
              <a
                href={lightboxImageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition"
                title="Open in new tab / Download"
              >
                <Download className="h-5 w-5" />
              </a>
              <button
                onClick={() => setLightboxImageUrl(null)}
                className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white transition"
                title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={lightboxImageUrl}
              alt="Enlarged view"
              className="max-w-full max-h-[85vh] rounded-2xl object-contain shadow-2xl border border-white/20"
            />
          </div>
        </div>
      )}

      {/* CREATE COMMUNITY MODAL (Single Public ON/OFF Toggle) */}
      <CreateCommunityModal
        isOpen={isCreateCommunityOpen}
        onClose={() => setIsCreateCommunityOpen(false)}
        onCommunityCreated={(newComm) => {
          showToast(`Huddle "${newComm.name}" created successfully!`);
          loadCommunitiesData();
        }}
      />

      {/* EDIT COMMUNITY MODAL */}
      <EditCommunityModal
        isOpen={isEditCommunityOpen}
        onClose={() => {
          setIsEditCommunityOpen(false);
          setEditingCommunity(null);
        }}
        community={editingCommunity}
        onCommunityUpdated={(updatedComm) => {
          showToast(`Huddle "${updatedComm.name}" updated successfully!`);
          loadCommunitiesData();
        }}
      />

      {/* NEW CHAT WITH ACCEPTED FRIENDS MODAL */}
      {isNewChatModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl max-w-md w-full max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#E3DDD0] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#263746]">New Message</h3>
                <p className="text-[11px] text-[#48565C]">Select an accepted friend to start chatting</p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewChatModalOpen(false)}
                className="p-1.5 rounded-xl text-[#48565C] hover:text-[#263746] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#E3DDD0] space-y-2">
              <input
                type="text"
                value={friendSearchQuery}
                onChange={(e) => handleNewChatSearchChange(e.target.value)}
                data-testid="dm-search-userid-input"
                placeholder="Enter exact 8-digit User ID or filter accepted friends..."
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none"
              />
              {searchingUserId && (
                <p className="text-[11px] text-[#48565C] flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin text-[#174F4B]" />
                  <span>Looking up User ID...</span>
                </p>
              )}
              {exactUserIdStatus && !searchingUserId && (
                <p className="text-[11px] text-[#174F4B] font-medium">{exactUserIdStatus}</p>
              )}
              {exactUserIdMatch && !searchingUserId && (
                <button
                  type="button"
                  onClick={() => handleStartFriendChat(exactUserIdMatch._id)}
                  data-testid="dm-start-exact-id-chat-btn"
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-[#174F4B]/50 bg-[#F5F0E6] hover:bg-[#DCE7DF]/55 text-left transition cursor-pointer"
                >
                  <img
                    src={getMediaUrl(exactUserIdMatch.avatar) || getDefaultAvatar(exactUserIdMatch.name)}
                    alt={exactUserIdMatch.name}
                    className="h-9 w-9 rounded-full object-cover border border-[#E3DDD0]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-[#263746] truncate">{exactUserIdMatch.name}</p>
                    <p className="text-[11px] text-[#48565C] truncate">
                      @{exactUserIdMatch.username}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#174F4B] shrink-0">Start Chat</span>
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#E3DDD0] p-2">
              {loadingFriends ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#174F4B]" />
                </div>
              ) : acceptedFriends.filter((f) => {
                  const q = friendSearchQuery.toLowerCase().trim();
                  if (!q) return true;
                  return (
                    (f.name || '').toLowerCase().includes(q) ||
                    (f.username || '').toLowerCase().includes(q) ||
                    (f.displayId || '').includes(q)
                  );
                }).length === 0 ? (
                <div className="py-8 px-4 text-center space-y-2">
                  <p className="text-xs text-[#48565C]">
                    {acceptedFriends.length === 0
                      ? 'You can message people once they accept your friend request.'
                      : 'No matching friends found.'}
                  </p>
                  <Link
                    href="/friends"
                    onClick={() => setIsNewChatModalOpen(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Go to Friends
                  </Link>
                </div>
              ) : (
                acceptedFriends
                  .filter((f) => {
                    const q = friendSearchQuery.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      (f.name || '').toLowerCase().includes(q) ||
                      (f.username || '').toLowerCase().includes(q) ||
                      String(f.displayId || '').includes(q)
                    );
                  })
                  .map((friend) => (
                    <button
                      key={friend._id}
                      type="button"
                      onClick={() => handleStartFriendChat(friend._id)}
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#DCE7DF]/55 text-left transition cursor-pointer"
                    >
                      <img
                        src={getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name)}
                        alt={friend.name}
                        className="h-9 w-9 rounded-full object-cover border border-[#E3DDD0]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#263746] truncate">{friend.name}</p>
                        <p className="text-[11px] text-[#48565C] truncate">@{friend.username}</p>
                      </div>
                      <MessageSquare className="h-4 w-4 text-[#174F4B] shrink-0" />
                    </button>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* START GROUP CALL MODAL (Multi-Participant Audio / Video) */}
      {isGroupCallModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl max-w-md w-full max-h-[82vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#E3DDD0] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#263746] flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#174F4B]" />
                  <span>Start Group Call</span>
                </h3>
                <p className="text-[11px] text-[#48565C]">
                  Select accepted friends to join a live multi-participant call
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGroupCallModalOpen(false)}
                className="p-1.5 rounded-xl text-[#48565C] hover:text-[#263746] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 border-b border-[#E3DDD0]">
              <input
                type="text"
                value={groupCallTitle}
                onChange={(e) => setGroupCallTitle(e.target.value)}
                placeholder="Call name (optional)"
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-xs text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#E3DDD0] p-2">
              {loadingFriends ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#174F4B]" />
                </div>
              ) : acceptedFriends.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#48565C]">
                  Add accepted friends first to start a group call.
                </p>
              ) : (
                acceptedFriends.map((friend) => {
                  const selected = selectedGroupFriendIds.includes(friend._id);
                  return (
                    <button
                      key={friend._id}
                      type="button"
                      data-testid={`group-select-friend-${friend._id}`}
                      onClick={() => toggleGroupFriendSelection(friend._id)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left transition cursor-pointer ${
                        selected ? 'bg-[#174F4B]/15 border border-[#174F4B]/40' : 'hover:bg-[#DCE7DF]/55'
                      }`}
                    >
                      <img
                        src={getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name)}
                        alt={friend.name}
                        className="h-9 w-9 rounded-full object-cover border border-[#E3DDD0]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#263746] truncate">{friend.name}</p>
                        <p className="text-[11px] text-[#48565C] truncate">@{friend.username}</p>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-md border flex items-center justify-center ${
                          selected
                            ? 'bg-[#174F4B] border-[#174F4B] text-white'
                            : 'border-[#E3DDD0] bg-[#F5F0E6]'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-[#E3DDD0] flex items-center justify-between gap-2 bg-[#FAF7F0]">
              <span className="text-[11px] text-[#48565C]">
                {selectedGroupFriendIds.length} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedGroupFriendIds.length === 0}
                  data-testid="launch-group-voice-btn"
                  onClick={() => handleLaunchGroupCall('voice')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:border-[#174F4B] text-xs font-bold text-[#263746] disabled:opacity-40 cursor-pointer transition"
                >
                  <Phone className="h-3.5 w-3.5 text-[#174F4B]" />
                  <span>Audio</span>
                </button>
                <button
                  type="button"
                  disabled={selectedGroupFriendIds.length === 0}
                  data-testid="launch-group-video-btn"
                  onClick={() => handleLaunchGroupCall('video')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white disabled:opacity-40 cursor-pointer transition"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Video Call</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* JOIN PRIVATE HUDDLE BY INVITE CODE MODAL */}
      {isJoinCodeModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#174F4B]" />
                <h3 className="text-sm font-bold text-[#263746]">Join Private Huddle</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsJoinCodeModalOpen(false)}
                className="p-1 text-[#48565C] hover:text-[#263746] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleJoinHuddleByCode} className="space-y-3">
              <input
                type="text"
                value={joinInviteCode}
                onChange={(e) => setJoinInviteCode(e.target.value.toUpperCase())}
                placeholder="HUD-XXXX-XXXX-XXXX"
                className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3.5 py-2.5 text-sm font-mono uppercase text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsJoinCodeModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs text-[#48565C] hover:text-[#263746] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={joiningByCode || !joinInviteCode.trim()}
                  className="px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                >
                  {joiningByCode && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Join Huddle
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </UserLayout>
  );
}

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#F5F0E6]">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
