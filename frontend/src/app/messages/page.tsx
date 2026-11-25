'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { UserLayout } from '../../components/UserLayout';
import { messageService } from '../../services/messageService';
import { notificationService } from '../../services/notificationService';
import { friendService } from '../../services/friendService';
import { useCall } from '../../context/CallContext';
import { ConversationItem, MessageItem, MessageReaction, NotificationItem, NotificationSettings } from '../../types';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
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
  Settings,
  PhoneIncoming,
  PhoneMissed,
  Volume2,
  VolumeX,
  ShieldCheck,
  Users,
  Globe,
  Lock,
  UserPlus,
  Edit3,
  ArrowRight,
  Megaphone,
  KeyRound,
} from 'lucide-react';
import { communityService, Community } from '../../services/communityService';
import CreateCommunityModal from '../../components/communities/CreateCommunityModal';
import EditCommunityModal from '../../components/communities/EditCommunityModal';

const EMOJI_OPTIONS = ['❤️', '😂', '👍', '🔥', '👏'];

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

  // New message input & attachments
  const [textInput, setTextInput] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Reply state
  const [replyingTo, setReplyingTo] = useState<MessageItem | null>(null);

  // Message action menu & selected message
  const [selectedMessageMenuId, setSelectedMessageMenuId] = useState<string | null>(null);

  // In-conversation search state
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [inChatSearchQuery, setInChatSearchQuery] = useState('');
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Header options menu
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState(false);

  // Confirmation Modals
  const [isClearModalOpen, setIsClearModalOpen] = useState(false);
  const [isDeleteConvModalOpen, setIsDeleteConvModalOpen] = useState(false);
  const [modalProcessing, setModalProcessing] = useState(false);

  // Notification Center & Notification Settings States
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  const [isNotificationSettingsOpen, setIsNotificationSettingsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);
  const [notifTab, setNotifTab] = useState<'all' | 'messages' | 'calls'>('all');
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifActionLoading, setNotifActionLoading] = useState(false);

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    messages: true,
    voiceCalls: true,
    videoCalls: true,
    sound: true,
    messagePreview: true,
    mutedConversations: [],
  });
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [webPushStatus, setWebPushStatus] = useState<'idle' | 'enabled' | 'error'>('idle');

  // Toast notification state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Lightbox preview modal for images
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Sidebar search for conversations
  const [sidebarSearch, setSidebarSearch] = useState('');

  // Navigation: 'messages' | 'huddles'
  const tabParam = searchParams.get('tab');
  const [activeNav, setActiveNav] = useState<'messages' | 'huddles'>(
    tabParam === 'huddles' || tabParam === 'communities' ? 'huddles' : 'messages'
  );

  useEffect(() => {
    if (tabParam === 'huddles' || tabParam === 'communities') {
      setActiveNav('huddles');
      setActiveConversation(null);
    } else if (tabParam === 'dm' || tabParam === 'messages') {
      setActiveNav('messages');
    }
  }, [tabParam]);

  const switchMessagesTab = (nextTab: 'messages' | 'huddles') => {
    setActiveNav(nextTab);
    if (nextTab === 'huddles') {
      setActiveConversation(null);
      loadCommunitiesData();
      router.replace('/messages?tab=huddles', { scroll: false });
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

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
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
    try {
      const conv = await messageService.getOrCreateConversation(friendId);
      setIsNewChatModalOpen(false);
      setActiveNav('messages');
      setActiveConversation(conv);
      await loadConversations();
    } catch (err: any) {
      showToast(err?.response?.data?.message || 'Only accepted friends can message each other.');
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

  useEffect(() => {
    if (isAuthenticated) {
      loadAcceptedFriends();
      loadCommunitiesData();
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
              // Do NOT fallback to list[0]; keep user in conversation inbox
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
        // NOTE: On normal entry without params, activeConversation remains null,
        // displaying the conversation list (Inbox) on mobile and welcome placeholder on desktop.
      });
    }
  }, [isAuthenticated, targetUserParam, targetConvParam]);

  // Load messages when active conversation changes
  useEffect(() => {
    if (!activeConversation) return;

    setMessagesLoading(true);
    setReplyingTo(null);
    setSelectedMessageMenuId(null);
    setIsSearchOpen(false);
    setInChatSearchQuery('');

    messageService
      .getMessages(activeConversation._id)
      .then((res) => {
        const loadedMessages = res.messages || [];
        setMessages(loadedMessages);
        setConversations((prev) =>
          prev.map((c) => (c._id === activeConversation._id ? { ...c, unreadCount: 0 } : c))
        );
        messageService.markMessagesRead(activeConversation._id).catch(() => {});

        // Exact message scroll and highlight when navigating from notification
        const msgToScroll = targetMsgParam || (typeof window !== 'undefined' ? window.sessionStorage.getItem('goreflexa_pending_message') : null);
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
      .finally(() => setMessagesLoading(false));
  }, [activeConversation?._id]);

  // Scroll to bottom when new messages arrive (unless searching or targeting a specific message)
  useEffect(() => {
    if (!isSearchOpen && !targetMsgParam) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isOtherTyping, targetMsgParam]);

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

  // Realtime subscription (Pusher / SSE)
  useEffect(() => {
    if (!isAuthenticated || !currentUserId || typeof window === 'undefined') return;

    const token = localStorage.getItem('token');
    const sub = createRealtimeSubscription(currentUserId, token);

    sub.on('new_message', (data: any) => {
      if (activeConversation && data.conversationId === activeConversation._id) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === data.message._id)) return prev;
          return [...prev, data.message];
        });
        messageService.markMessagesRead(activeConversation._id).catch(() => {});
      }
      loadConversations();
    });

    sub.on('messages_read', (data: any) => {
      if (activeConversation && data.conversationId === activeConversation._id) {
        setMessages((prev) =>
          prev.map((m) =>
            m.sender._id === currentUserId ? { ...m, isRead: true, readAt: data.readAt } : m
          )
        );
      }
    });

    sub.on('typing', (data: any) => {
      if (activeConversation && data.conversationId === activeConversation._id) {
        setIsOtherTyping(data.isTyping);
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        if (data.isTyping) {
          typingTimeoutRef.current = setTimeout(() => setIsOtherTyping(false), 3000);
        }
      }
    });

    sub.on('message_deleted', (data: any) => {
      if (activeConversation && data.conversationId === activeConversation._id) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === data.messageId
              ? {
                  ...m,
                  isDeletedForEveryone: true,
                  text: 'This message was removed',
                  mediaUrl: '',
                  mediaType: 'none',
                  reactions: [],
                }
              : m
          )
        );
      }
      loadConversations();
    });

    sub.on('message_reaction', (data: any) => {
      if (activeConversation && data.conversationId === activeConversation._id) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === data.messageId ? { ...m, reactions: data.reactions } : m
          )
        );
      }
    });

    sub.on('new_notification', () => {
      loadNotifications();
    });

    return () => {
      sub.disconnect();
    };
  }, [isAuthenticated, activeConversation?._id, currentUserId]);

  // Notifications loader
  const loadNotifications = async (tab = notifTab) => {
    try {
      setNotifLoading(true);
      const res = await notificationService.getNotifications(tab === 'all' ? undefined : tab);
      setNotifications(res.notifications || []);
      setUnreadNotifCount(res.unreadCount || 0);
    } catch (err) {
      console.warn('Error fetching notifications:', err);
    } finally {
      setNotifLoading(false);
    }
  };

  const loadNotificationSettings = async () => {
    try {
      const settings = await notificationService.getSettings();
      if (settings) {
        setNotificationSettings(settings);
      }
    } catch (err) {
      console.warn('Error fetching notification settings:', err);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadNotifications(notifTab);
      loadNotificationSettings();
    }
  }, [isAuthenticated, notifTab]);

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

  // Mark all notifications as read
  const handleMarkAllNotifsRead = async () => {
    try {
      setNotifActionLoading(true);
      await notificationService.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifCount(0);
      showToast('All notifications marked as read.');
    } catch (err) {
      showToast('Could not mark all as read.');
    } finally {
      setNotifActionLoading(false);
    }
  };

  // Clear all notifications
  const handleClearAllNotifs = async () => {
    try {
      setNotifActionLoading(true);
      await notificationService.clearAll();
      setNotifications([]);
      setUnreadNotifCount(0);
      showToast('Notification history cleared.');
    } catch (err) {
      showToast('Could not clear notifications.');
    } finally {
      setNotifActionLoading(false);
    }
  };

  // Notification item clicked
  const handleNotificationClick = async (notif: NotificationItem) => {
    try {
      if (!notif.isRead) {
        await notificationService.markAsRead(notif._id).catch(() => {});
        setNotifications((prev) =>
          prev.map((n) => (n._id === notif._id ? { ...n, isRead: true } : n))
        );
        setUnreadNotifCount((prev) => Math.max(0, prev - 1));
      }

      const convId = notif.metadata?.conversationId;
      const targetUserId = notif.sender?._id || notif.metadata?.callerId || notif.metadata?.senderId;

      if (convId) {
        const found = conversations.find((c) => c._id === convId);
        if (found) {
          setActiveConversation(found);
          setIsNotificationCenterOpen(false);
          return;
        }
      }

      if (targetUserId) {
        try {
          const conv = await messageService.getOrCreateConversation(targetUserId);
          setActiveConversation(conv);
          loadConversations();
          setIsNotificationCenterOpen(false);
        } catch (e) {
          // Fallback
        }
      }
    } catch (err) {
      console.warn('Error clicking notification:', err);
    }
  };

  // Save notification settings
  const handleSaveNotificationSettings = async () => {
    try {
      setSettingsSaving(true);
      const updated = await notificationService.updateSettings(notificationSettings);
      setNotificationSettings(updated);
      showToast('Notification preferences saved successfully!');
      setIsNotificationSettingsOpen(false);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to save settings.');
    } finally {
      setSettingsSaving(false);
    }
  };

  // Enable Web Push
  const handleEnableWebPush = async () => {
    try {
      const ok = await notificationService.subscribeWebPush();
      if (ok) {
        setWebPushStatus('enabled');
        showToast('Push notifications enabled for this device!');
      } else {
        setWebPushStatus('error');
        showToast('Could not enable push. Please allow notifications in browser permissions.');
      }
    } catch (err) {
      setWebPushStatus('error');
      showToast('Push notification setup failed.');
    }
  };

  // Handle typing input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setTextInput(e.target.value);
    if (activeConversation) {
      messageService.sendTypingStatus(activeConversation._id, true).catch(() => {});
    }
  };

  // Handle Attachment Selection
  const handleAttachmentSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
      if (!validTypes.includes(file.type)) {
        setUploadError('Invalid image format. Supported formats: JPEG, PNG, WebP, GIF.');
        return;
      }
      const maxSize = 10 * 1024 * 1024;
      if (file.size > maxSize) {
        setUploadError('Image size exceeds 10MB limit. Please select a smaller image.');
        return;
      }
      setAttachmentFile(file);
      setAttachmentPreview(URL.createObjectURL(file));
    }
  };

  const removeAttachment = () => {
    setAttachmentFile(null);
    if (attachmentPreview) {
      URL.revokeObjectURL(attachmentPreview);
      setAttachmentPreview(null);
    }
    setUploadError(null);
  };

  // Send Message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!textInput.trim() && !attachmentFile) || !activeConversation || sending) return;

    try {
      setSending(true);
      setUploadError(null);
      let mediaUrl = '';
      let mediaType = 'none';

      if (attachmentFile) {
        try {
          const uploadRes = await messageService.uploadAttachment(attachmentFile);
          mediaUrl = uploadRes.mediaUrl;
          mediaType = uploadRes.mediaType || 'image';
        } catch (uploadErr: any) {
          setUploadError(
            uploadErr.response?.data?.message || 'Failed to upload image. Please try again.'
          );
          setSending(false);
          return;
        }
      }

      const msg = await messageService.sendMessage(
        activeConversation._id,
        textInput.trim(),
        mediaUrl,
        mediaType,
        replyingTo ? replyingTo._id : undefined
      );

      setMessages((prev) => (prev.some((m) => m._id === msg._id) ? prev : [...prev, msg]));
      setTextInput('');
      setReplyingTo(null);
      removeAttachment();

      messageService.sendTypingStatus(activeConversation._id, false).catch(() => {});
      loadConversations();
    } catch (err: any) {
      setUploadError(err.response?.data?.message || 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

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
      setMessages((prev) =>
        prev.map((m) => (m._id === messageId ? { ...m, reactions: res.reactions } : m))
      );
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Could not update reaction');
    }
  };

  // Action: Delete for Me
  const handleDeleteForMe = async (messageId: string) => {
    try {
      setSelectedMessageMenuId(null);
      await messageService.deleteForMe(messageId);
      setMessages((prev) => prev.filter((m) => m._id !== messageId));
      showToast('Message hidden for you');
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Could not delete message');
    }
  };

  // Action: Delete for Everyone
  const handleDeleteForEveryone = async (messageId: string) => {
    try {
      setSelectedMessageMenuId(null);
      await messageService.deleteForEveryone(messageId);
      setMessages((prev) =>
        prev.map((m) =>
          m._id === messageId
            ? {
                ...m,
                isDeletedForEveryone: true,
                text: 'This message was removed',
                mediaUrl: '',
                mediaType: 'none',
                reactions: [],
              }
            : m
        )
      );
      showToast('Message deleted for everyone');
      loadConversations();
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
      setMessages([]);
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
      el.classList.add('ring-2', 'ring-[#A63D46]', 'dark:ring-[#A63D46]');
      setTimeout(() => {
        el.classList.remove('ring-2', 'ring-[#A63D46]', 'dark:ring-[#A63D46]');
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

  // Sidebar filter (matches conversations by name, username, or 8-digit User ID)
  const filteredConversations = useMemo(() => {
    const query = sidebarSearch.toLowerCase().trim();
    return conversations.filter((c) => {
      if (!query) return true;
      const name = c.otherUser?.name?.toLowerCase() || '';
      const username = c.otherUser?.username?.toLowerCase() || '';
      const displayId = String((c.otherUser as any)?.displayId || '').toLowerCase();
      return name.includes(query) || username.includes(query) || displayId.includes(query);
    });
  }, [conversations, sidebarSearch]);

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

  // In-Chat Search Matches
  const searchMatches = useMemo(() => {
    if (!inChatSearchQuery.trim()) return [];
    const q = inChatSearchQuery.toLowerCase();
    return messages
      .filter((m) => !m.isDeletedForEveryone && m.text && m.text.toLowerCase().includes(q))
      .map((m) => m._id);
  }, [messages, inChatSearchQuery]);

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

  return (
    <UserLayout maxWidth="max-w-7xl">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="bg-[#A63D46] text-[#F8FAFD] px-4 py-2 rounded-2xl shadow-lg border border-[#A63D46]/40 text-xs sm:text-sm font-medium flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#A63D46]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}

      {/* TOP TAB SWITCHER INSIDE MESSAGES: Direct Messages | Huddles */}
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          className="flex sm:inline-flex w-full sm:w-auto items-center rounded-2xl border border-[#2C2D31] bg-[#141416] p-1 gap-1"
          role="tablist"
          aria-label="Messages Sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeNav === 'messages'}
            data-testid="messages-tab-dm"
            onClick={() => switchMessagesTab('messages')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer min-w-0 ${
              activeNav === 'messages'
                ? 'bg-[#A63D46] text-white shadow-xs'
                : 'text-[#8A8D93] hover:text-white hover:bg-[#1A1A1D]'
            }`}
          >
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span className="truncate">Direct Messages</span>
            {conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0) > 0 && (
              <span className="rounded-full bg-black/30 px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0">
                {conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0)}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeNav === 'huddles'}
            data-testid="messages-tab-huddles"
            onClick={() => switchMessagesTab('huddles')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer min-w-0 ${
              activeNav === 'huddles'
                ? 'bg-[#A63D46] text-white shadow-xs'
                : 'text-[#8A8D93] hover:text-white hover:bg-[#1A1A1D]'
            }`}
          >
            <Users className="h-4 w-4 shrink-0" />
            <span className="truncate">Huddles</span>
            <span className="rounded-full bg-black/30 px-1.5 py-0.5 text-[10px] font-bold text-white shrink-0">
              {myCommunities.length}
            </span>
          </button>
        </div>

        <p className="text-[11px] text-[#8A8D93] hidden md:block">
          Direct Messages &amp; Huddles are exclusively for accepted friends.
        </p>
      </div>

      {/* MESSENGER CONTAINER */}
      <div className="bg-[#141416] rounded-2xl sm:rounded-3xl border border-[#2C2D31] shadow-card overflow-hidden flex flex-1 min-h-[460px] h-[calc(100dvh-13.5rem)] sm:h-[calc(100vh-11.5rem)] sm:max-h-[820px] transition-colors relative">
        {/* LEFT COLUMN: DIRECT MESSAGES CONVERSATION LIST (Visible in Direct Messages tab) */}
        <div
          className={`w-full md:w-80 lg:w-88 border-r border-[#2C2D31] flex-col bg-[#141416] shrink-0 ${
            activeNav === 'huddles'
              ? 'hidden'
              : activeConversation
              ? 'hidden md:flex'
              : 'flex'
          }`}
        >
          {/* 1. MESSAGES HEADING */}
          <div className="p-3.5 border-b border-[#2C2D31] flex items-center justify-between bg-[#141416]">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-2xl bg-[#141416] border border-[#2C2D31] flex items-center justify-center text-[#A63D46] shadow-xs">
                <MessageSquare className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold font-serif text-white flex items-center gap-2">
                  Direct Messages
                  {conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0) > 0 && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-[#A63D46] text-white">
                      {conversations.reduce((acc, c) => acc + (c.unreadCount || 0), 0)}
                    </span>
                  )}
                </h1>
                <span className="text-[11px] text-[#8A8D93] block font-medium">
                  Chat &amp; call accepted friends
                </span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsNotificationCenterOpen(true)}
                className="relative h-8 w-8 rounded-xl bg-[#141416] hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white border border-[#2C2D31] flex items-center justify-center transition cursor-pointer"
                title="Notification Center"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-[#C25447] text-white text-[9px] font-bold flex items-center justify-center shadow-xs">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setIsNotificationSettingsOpen(true)}
                className="h-8 w-8 rounded-xl bg-[#141416] hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white border border-[#2C2D31] flex items-center justify-center transition cursor-pointer"
                title="Notification Settings"
              >
                <Settings className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleOpenGroupCallModal}
                data-testid="messages-group-call-btn"
                className="h-8 w-8 rounded-xl bg-[#141416] hover:bg-[#1A1A1D] text-[#A63D46] hover:text-white border border-[#2C2D31] flex items-center justify-center transition cursor-pointer"
                title="Start a Group Audio or Video Call"
              >
                <Users className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleOpenNewChatModal}
                className="h-8 w-8 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] hover:opacity-90 text-white flex items-center justify-center transition shadow-glow cursor-pointer"
                title="Start a conversation with an accepted friend"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 2. SEARCH BAR (Searches both existing DMs and all accepted friends) */}
          <div className="p-3 border-b border-[#2C2D31] bg-[#141416]">
            <div className="relative">
              <Search className="h-4 w-4 text-[#8A8D93] absolute left-3 top-2.5" />
              <input
                type="text"
                data-testid="messages-sidebar-search"
                placeholder="Search friends or conversations..."
                value={sidebarSearch}
                onChange={(e) => setSidebarSearch(e.target.value)}
                className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-9 pr-8 py-1.5 text-xs text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:bg-[#141416] outline-none"
              />
              {sidebarSearch && (
                <button
                  type="button"
                  onClick={() => setSidebarSearch('')}
                  className="absolute right-2.5 top-2.5 text-[#8A8D93] hover:text-white dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 3. EXISTING INDIVIDUAL CONVERSATIONS + ACCEPTED FRIENDS */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#2C2D31]">
            {filteredConversations.length === 0 && filteredAcceptedFriends.length === 0 ? (
              <div className="p-8 text-center text-[#8A8D93] text-xs">
                <Compass className="h-8 w-8 mx-auto mb-2 opacity-30 text-[#A63D46]" />
                {sidebarSearch ? (
                  <>No friends or conversations match &ldquo;{sidebarSearch}&rdquo;</>
                ) : (
                  <>
                    No active conversations yet.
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

                  return (
                    <button
                      key={conv._id}
                      data-testid={`conversation-row-${conv.otherUser?._id || conv._id}`}
                      onClick={() => {
                        setActiveNav('messages');
                        setActiveConversation(conv);
                      }}
                      className={`w-full text-left p-3.5 flex items-center gap-3 transition cursor-pointer ${
                        isSelected
                          ? 'bg-[#1A1A1D] border-r-4 border-[#A63D46]'
                          : 'hover:bg-[#1A1A1D]'
                      }`}
                    >
                      {/* Avatar */}
                      <div className="relative flex-shrink-0">
                        <div className="h-11 w-11 rounded-full overflow-hidden bg-[#141416] border border-[#2C2D31] flex items-center justify-center">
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
                          <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-[#A63D46] border-2 border-white dark:border-[#141416]" />
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <h4 className="text-xs sm:text-sm font-bold text-white truncate flex items-center gap-1">
                            <span className="truncate">{conv.otherUser?.name || 'GoReflexa User'}</span>
                            {conv.isMuted && (
                              <span title="Muted">
                                <BellOff className="h-3 w-3 text-[#8A8D93] flex-shrink-0" />
                              </span>
                            )}
                          </h4>
                          {conv.lastMessage?.createdAt && (
                            <span className="text-[10px] text-[#8A8D93] flex-shrink-0">
                              {new Date(conv.lastMessage.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between">
                          <p className="text-xs text-[#8A8D93] truncate max-w-[170px]">
                            {conv.lastMessage?.text || 'Started a conversation'}
                          </p>
                          {conv.unreadCount > 0 && (
                            <span className="h-4 min-w-[16px] px-1 rounded-full bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white text-[10px] font-bold flex items-center justify-center">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}

                {filteredAcceptedFriends.length > 0 && (
                  <div data-testid="messages-accepted-friends-section" className="divide-y divide-[#2C2D31]">
                    <div className="px-3.5 py-2 bg-[#0B0B0C]/70 text-[10px] font-extrabold uppercase tracking-wider text-[#8A8D93]">
                      Friends ({filteredAcceptedFriends.length})
                    </div>
                    {filteredAcceptedFriends.map((friend) => {
                      const avatarSrc =
                        getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name);
                      return (
                        <button
                          key={friend._id}
                          type="button"
                          data-testid={`messages-friend-row-${friend._id}`}
                          onClick={() => handleStartFriendChat(friend._id)}
                          className="w-full text-left p-3.5 flex items-center gap-3 hover:bg-[#1A1A1D] transition cursor-pointer"
                        >
                          <div className="h-10 w-10 rounded-full overflow-hidden bg-[#141416] border border-[#2C2D31] flex items-center justify-center shrink-0">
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
                            <p className="text-xs sm:text-sm font-bold text-white truncate">
                              {friend.name}
                            </p>
                            <p className="text-[11px] text-[#8A8D93] truncate">
                              @{friend.username}
                              {friend.displayId ? ` • ${friend.displayId}` : ''}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-[#C77D84] px-2 py-1 rounded-lg bg-[#A63D46]/15 border border-[#A63D46]/30 shrink-0">
                            Message
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: ACTIVE CONVERSATION OR HUDDLE VIEW OR EMPTY STATE */}
        <div
          className={`flex-1 flex flex-col overflow-hidden bg-[#0B0B0C] ${
            activeConversation || activeNav === 'huddles' ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeNav === 'huddles' ? (
            /* HUDDLE VIEW: MY HUDDLES & DISCOVER HUDDLES */
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#0B0B0C] space-y-6">
              {/* Top controls: Back Arrow, Search Huddles input, Join with Code, Create Huddle (Mobile-Responsive) */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <button
                    type="button"
                    onClick={() => switchMessagesTab('messages')}
                    className="p-2 sm:p-2.5 rounded-xl border border-[#2C2D31] bg-[#141416] text-white hover:text-[#A63D46] hover:border-[#A63D46] transition cursor-pointer shadow-card shrink-0"
                    title="Return to Direct Messages"
                    aria-label="Back to Direct Messages"
                  >
                    <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
                  </button>

                  <div className="relative flex-1 min-w-0">
                    <Search className="h-4 w-4 text-[#8A8D93] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search Huddles..."
                      value={communitySearchQuery}
                      onChange={(e) => setCommunitySearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-9 pr-8 py-2 text-xs text-white placeholder-[#8A8D93] focus:border-[#A63D46] outline-none shadow-card"
                    />
                    {communitySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setCommunitySearchQuery('')}
                        className="absolute right-2.5 top-2.5 text-[#8A8D93] hover:text-white dark:hover:text-white"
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
                    className="flex-1 sm:flex-initial justify-center px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] hover:opacity-90 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-glow shrink-0 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create Huddle</span>
                  </button>
                </div>
              </div>

              {/* SEARCH BY EXACT 8-DIGIT HUDDLE CODE */}
              <div
                data-testid="huddle-code-search-section"
                className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-1.5">
                      <KeyRound className="h-3.5 w-3.5 text-[#A63D46]" />
                      <span>Search by Huddle Code</span>
                    </h3>
                    <p className="text-[11px] text-[#8A8D93] mt-0.5">
                      Enter an exact 8-digit Huddle code to find an accepted friend&apos;s Huddle.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="h-4 w-4 text-[#8A8D93] absolute left-3 top-2.5" />
                    <input
                      type="text"
                      inputMode="numeric"
                      value={huddleCodeQuery}
                      onChange={(e) => handleHuddleCodeChange(e.target.value)}
                      data-testid="huddle-code-search-input"
                      placeholder="Enter exact 8-digit Huddle code"
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] pl-9 pr-14 py-2 text-xs font-mono text-white placeholder-[#8A8D93] focus:border-[#A63D46] outline-none tracking-wider"
                    />
                    <span className="absolute right-3 top-2.5 text-[10px] font-mono text-[#8A8D93]">
                      {huddleCodeQuery.trim().length}/8
                    </span>
                  </div>
                  {huddleCodeQuery && (
                    <button
                      type="button"
                      onClick={() => handleHuddleCodeChange('')}
                      className="px-3 py-2 rounded-xl border border-[#2C2D31] text-xs font-semibold text-[#8A8D93] hover:text-white cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {searchingHuddleCode && (
                  <div className="flex items-center gap-2 text-xs text-[#8A8D93]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A63D46]" />
                    <span>Searching Huddle code...</span>
                  </div>
                )}

                {huddleCodeMessage && !searchingHuddleCode && (
                  <p
                    data-testid="huddle-code-search-message"
                    className="text-xs font-semibold text-[#E5A3A9]"
                  >
                    {huddleCodeMessage}
                  </p>
                )}

                {huddleCodeResult && !searchingHuddleCode && (
                  <div
                    data-testid="huddle-code-search-result"
                    className="rounded-xl border border-[#A63D46]/40 bg-[#0B0B0C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-bold text-white truncate">
                          {huddleCodeResult.name}
                        </h4>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-[#1A1A1D] border border-[#2C2D31] text-[#C77D84]">
                          Code: {huddleCodeResult.huddleCode}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#8A8D93] mt-0.5 truncate">
                        By @{huddleCodeResult.creator?.username || huddleCodeResult.creator?.name} •{' '}
                        {huddleCodeResult.membersCount}{' '}
                        {huddleCodeResult.membersCount === 1 ? 'member' : 'members'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {huddleCodeResult.isMember ? (
                        <Link
                          href={`/communities/${huddleCodeResult.slug}`}
                          className="px-3.5 py-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold transition"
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
                          className="px-3.5 py-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold transition cursor-pointer"
                        >
                          Join Huddle
                        </button>
                      )}
                      <Link
                        href={`/communities/${huddleCodeResult.slug}`}
                        className="px-3 py-1.5 rounded-xl border border-[#2C2D31] text-white hover:border-[#A63D46] text-xs font-semibold transition"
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
                    <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                      My Huddles
                    </h3>
                    <span className="rounded-full bg-[#141416] dark:bg-[#141416] px-2 py-0.5 text-xs font-bold text-[#A63D46] dark:text-[#A63D46]">
                      {searchedMyCommunities.length}
                    </span>
                  </div>
                </div>

                {searchedMyCommunities.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#2C2D31] bg-white/70 dark:bg-[#141416]/70 p-6 text-center">
                    <Users className="h-8 w-8 text-[#8A8D93] mx-auto mb-2 opacity-50" />
                    <p className="text-xs font-semibold text-white">
                      {communitySearchQuery ? 'No matching joined Huddles' : 'You haven’t joined any Huddles yet'}
                    </p>
                    <p className="text-[11px] text-[#8A8D93] mt-1 max-w-xs mx-auto">
                      {communitySearchQuery ? 'Try a different search query' : 'Browse other Huddles below or create your own Huddle to get started!'}
                    </p>
                    {!communitySearchQuery && (
                      <button
                        type="button"
                        onClick={() => setIsCreateCommunityOpen(true)}
                        className="mt-3 px-3.5 py-1.5 rounded-xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] dark:text-[#A63D46] text-xs font-bold hover:bg-[#A63D46] hover:text-white transition cursor-pointer"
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
                          className="group rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 shadow-card hover:border-[#A63D46] transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start gap-3">
                              <div className="h-12 w-12 rounded-2xl bg-[#141416] border border-[#2C2D31] overflow-hidden flex items-center justify-center shrink-0">
                                {comm.avatar ? (
                                  <img
                                    src={getMediaUrl(comm.avatar)}
                                    alt={comm.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Users className="h-6 w-6 text-[#A63D46] dark:text-[#A63D46]" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-sm font-bold text-white truncate">
                                    {comm.name}
                                  </h4>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-[#1A1A1D] text-[#A63D46] text-[10px] font-semibold border border-[#2C2D31]" title="Friends-Only Huddle">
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
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#0B0B0C] text-[#C77D84] text-[10px] font-mono border border-[#2C2D31] hover:border-[#A63D46] cursor-pointer"
                                      title="Copy Huddle Code"
                                    >
                                      <span>{comm.huddleCode}</span>
                                      <Copy className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#8A8D93] line-clamp-2 mt-1 leading-relaxed">
                                  {comm.description || 'A mindful Huddle for building positive habits.'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[#2C2D31] text-[11px] text-[#8A8D93]">
                              <span className="flex items-center gap-1 font-medium">
                                <Users className="h-3 w-3 text-[#A63D46] dark:text-[#A63D46]" />
                                <span>{comm.membersCount || 1} {comm.membersCount === 1 ? 'member' : 'members'}</span>
                              </span>
                              {isCreator && (
                                <span className="rounded-md bg-[#141416] dark:bg-[#141416] px-1.5 py-0.5 text-[10px] font-bold text-[#A63D46] dark:text-[#A63D46]">
                                  Huddle Owner
                                </span>
                              )}
                              {(comm.postsCount || 0) > 0 && (
                                <span className="ml-auto flex items-center gap-1 text-[10px] font-semibold text-[#8A8D93]">
                                  <span className="h-2 w-2 rounded-full bg-[#A63D46] animate-pulse" />
                                  Active
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 mt-3 pt-2">
                            <Link
                              href={`/communities/${comm.slug}`}
                              className="flex-1 py-1.5 px-3 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold text-center transition flex items-center justify-center gap-1.5 shadow-xs"
                            >
                              <span>Open Huddle Chat</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              href={`/communities/${comm.slug}?tab=announcement`}
                              className="p-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] text-[#8A8D93] hover:text-white hover:border-[#A63D46] transition cursor-pointer"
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
                                className="p-1.5 rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] text-[#8A8D93] hover:text-[#A63D46] dark:hover:text-[#A63D46] hover:border-[#A63D46] transition cursor-pointer"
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
                    <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                      Friends&apos; Huddles
                    </h3>
                    <span className="rounded-full bg-[#141416] dark:bg-[#141416] px-2 py-0.5 text-xs font-bold text-[#A63D46] dark:text-[#A63D46]">
                      {searchedOtherCommunities.length}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#8A8D93]">
                    Accepted friends&apos; Huddles only
                  </p>
                </div>

                {searchedOtherCommunities.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#2C2D31] bg-white/70 dark:bg-[#141416]/70 p-6 text-center">
                    <Compass className="h-8 w-8 text-[#8A8D93] mx-auto mb-2 opacity-40 text-[#A63D46]" />
                    <p className="text-xs font-semibold text-white">
                      {communitySearchQuery ? 'No Huddles match your search' : 'No friends’ Huddles available yet'}
                    </p>
                    <p className="text-[11px] text-[#8A8D93] mt-1 max-w-sm mx-auto">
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
                          className="group rounded-2xl border border-[#2C2D31] bg-[#141416] p-4 shadow-card hover:border-[#A63D46] transition flex flex-col justify-between"
                        >
                          <div>
                            <div className="flex items-start gap-3">
                              <div className="h-12 w-12 rounded-2xl bg-[#141416] border border-[#2C2D31] overflow-hidden flex items-center justify-center shrink-0">
                                {comm.avatar ? (
                                  <img
                                    src={getMediaUrl(comm.avatar)}
                                    alt={comm.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <Users className="h-6 w-6 text-[#A63D46] dark:text-[#A63D46]" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <h4 className="text-sm font-bold text-white truncate">
                                    {comm.name}
                                  </h4>
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-md bg-[#1A1A1D] text-[#A63D46] text-[10px] font-semibold border border-[#2C2D31]" title="Friends-Only Huddle">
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
                                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#0B0B0C] text-[#C77D84] text-[10px] font-mono border border-[#2C2D31] hover:border-[#A63D46] cursor-pointer"
                                      title="Copy Huddle Code"
                                    >
                                      <span>{comm.huddleCode}</span>
                                      <Copy className="h-2.5 w-2.5" />
                                    </button>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#8A8D93] line-clamp-2 mt-1 leading-relaxed">
                                  {comm.description || 'A mindful Huddle for building positive habits.'}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center justify-between mt-3 pt-3 border-t border-[#2C2D31] text-[11px] text-[#8A8D93]">
                              <span className="flex items-center gap-1 font-medium">
                                <Users className="h-3 w-3 text-[#A63D46] dark:text-[#A63D46]" />
                                <span>{comm.membersCount || 1} {comm.membersCount === 1 ? 'member' : 'members'}</span>
                              </span>
                              {comm.creator?.name && (
                                <span className="text-[10px] text-[#8A8D93] truncate max-w-[120px]">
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
                              className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] hover:opacity-90 text-white text-xs font-bold text-center transition flex items-center justify-center gap-1.5 shadow-glow disabled:opacity-50 cursor-pointer"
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
                              className="py-1.5 px-3 rounded-xl border border-[#2C2D31] bg-[#141416] text-white hover:bg-[#1A1A1D] hover:border-[#A63D46] text-xs font-bold transition flex items-center justify-center gap-1"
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
            <div className="flex-1 flex flex-col bg-[#0B0B0C] overflow-hidden">
            {/* Chat Header */}
            <div className="p-3.5 sm:p-4 border-b border-[#2C2D31] flex items-center justify-between bg-[#141416]/95 backdrop-blur-md relative z-20">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveConversation(null);
                    router.replace('/messages');
                  }}
                  className="md:hidden h-10 w-10 -ml-1 rounded-xl text-[#A63D46] dark:text-white hover:bg-[#141416] dark:hover:bg-[#141416] active:scale-95 flex items-center justify-center transition-all flex-shrink-0"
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
                    <div className="h-10 w-10 rounded-full overflow-hidden bg-[#141416] border border-[#2C2D31] flex items-center justify-center">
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
                      <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#A63D46] border border-white dark:border-[#141416]" />
                    )}
                  </div>

                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-white group-hover:text-[#A63D46] dark:group-hover:text-[#A63D46] transition flex items-center gap-1.5">
                      <span>{activeConversation.otherUser?.name}</span>
                      {activeConversation.isMuted && (
                        <span
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#141416] dark:bg-[#141416] border border-[#2C2D31] text-[10px] font-normal text-[#8A8D93]"
                          title="Message notifications are muted. Urgent voice & video calls will still notify you."
                        >
                          <BellOff className="h-2.5 w-2.5" />
                          Muted
                        </span>
                      )}
                      <ExternalLink className="h-3 w-3 text-[#8A8D93] opacity-0 group-hover:opacity-100" />
                    </h3>
                    <p className="text-[11px] text-[#8A8D93]">
                      {activeConversation.otherUser?.isOnline ? (
                        <span className="text-[#A63D46] dark:text-[#A63D46] font-medium">Online now</span>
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
                  className={`h-9 w-9 rounded-xl border border-[#2C2D31] flex items-center justify-center transition shadow-xs ${
                    isSearchOpen
                      ? 'bg-[#A63D46] text-white dark:bg-[#A63D46] dark:text-white'
                      : 'hover:bg-[#141416] dark:hover:bg-[#141416] text-[#8A8D93]'
                  }`}
                  title="Search in Conversation"
                >
                  <Search className="h-4 w-4" />
                </button>

                <button
                  onClick={() => handleCall('voice')}
                  className="h-9 w-9 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] hover:text-white text-[#8A8D93] flex items-center justify-center transition shadow-xs"
                  title="Voice Call"
                >
                  <Phone className="h-4 w-4" />
                </button>

                <button
                  onClick={() => handleCall('video')}
                  className="h-9 w-9 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] hover:text-white text-[#8A8D93] flex items-center justify-center transition shadow-xs"
                  title="Video Call"
                >
                  <Video className="h-4 w-4" />
                </button>

                {/* More Options Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setIsHeaderMenuOpen((prev) => !prev)}
                    className="h-9 w-9 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] hover:text-white text-[#8A8D93] flex items-center justify-center transition shadow-xs"
                    title="Conversation Settings"
                  >
                    <MoreVertical className="h-4 w-4" />
                  </button>

                  {isHeaderMenuOpen && (
                    <div
                      className="absolute right-0 top-11 w-52 bg-[#141416] border border-[#2C2D31] rounded-2xl shadow-xl py-1.5 z-30 animate-in fade-in slide-in-from-top-2"
                      onClick={() => setIsHeaderMenuOpen(false)}
                    >
                      <button
                        onClick={() => setIsSearchOpen(true)}
                        className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-[#141416] dark:hover:bg-[#1A1A1D] flex items-center gap-2.5 transition"
                      >
                        <Search className="h-4 w-4 text-[#8A8D93]" />
                        Search Conversation
                      </button>
                      <button
                        onClick={handleToggleMute}
                        className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-[#141416] dark:hover:bg-[#1A1A1D] flex items-center gap-2.5 transition"
                      >
                        {activeConversation.isMuted ? (
                          <>
                            <Bell className="h-4 w-4 text-[#8A8D93]" />
                            Unmute Notifications
                          </>
                        ) : (
                          <>
                            <BellOff className="h-4 w-4 text-[#8A8D93]" />
                            Mute Notifications
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => setIsClearModalOpen(true)}
                        data-testid="menu-clear-chat"
                        className="w-full px-3.5 py-2 text-left text-xs text-white hover:bg-[#1A1A1D] flex items-center gap-2.5 transition cursor-pointer"
                      >
                        <EyeOff className="h-4 w-4 text-[#8A8D93]" />
                        Clear Chat
                      </button>
                      <div className="my-1 border-t border-[#2C2D31]" />
                      <button
                        onClick={() => setIsDeleteConvModalOpen(true)}
                        data-testid="menu-delete-chat"
                        className="w-full px-3.5 py-2 text-left text-xs text-[#E5A3A9] hover:bg-[#A63D46]/15 flex items-center gap-2.5 transition font-semibold cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4 text-[#A63D46]" />
                        Delete Chat
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* In-Conversation Search Strip */}
            {isSearchOpen && (
              <div className="px-4 py-2 bg-[#141416] border-b border-[#2C2D31] flex items-center justify-between gap-3 animate-in slide-in-from-top duration-200">
                <div className="relative flex-1">
                  <Search className="h-3.5 w-3.5 text-[#8A8D93] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search messages in this chat..."
                    value={inChatSearchQuery}
                    onChange={(e) => {
                      setInChatSearchQuery(e.target.value);
                      setCurrentMatchIndex(0);
                    }}
                    autoFocus
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#8A8D93] focus:border-[#A63D46] dark:focus:border-[#A63D46] outline-none"
                  />
                </div>

                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <span className="text-[11px] text-[#8A8D93] font-medium px-2">
                    {searchMatches.length > 0
                      ? `${currentMatchIndex + 1} of ${searchMatches.length}`
                      : inChatSearchQuery
                      ? 'No matches'
                      : ''}
                  </span>
                  <button
                    onClick={handlePrevMatch}
                    disabled={searchMatches.length === 0}
                    className="p-1 rounded-lg border border-[#2C2D31] text-[#8A8D93] hover:bg-white dark:hover:bg-[#141416] disabled:opacity-40"
                    title="Previous match"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={handleNextMatch}
                    disabled={searchMatches.length === 0}
                    className="p-1 rounded-lg border border-[#2C2D31] text-[#8A8D93] hover:bg-white dark:hover:bg-[#141416] disabled:opacity-40"
                    title="Next match"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setIsSearchOpen(false);
                      setInChatSearchQuery('');
                    }}
                    className="p-1 rounded-lg text-[#8A8D93] hover:text-white dark:hover:text-white"
                    title="Close search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Message Bubble Stream */}
            <div
              className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#0B0B0C] relative"
              onClick={() => setSelectedMessageMenuId(null)}
            >
              {messagesLoading ? (
                /* Loading Skeletons */
                <div className="space-y-4 py-6">
                  <div className="flex justify-start">
                    <div className="h-14 w-48 rounded-2xl bg-[#E7EDF5]/70 dark:bg-[#141416]/70 animate-pulse" />
                  </div>
                  <div className="flex justify-end">
                    <div className="h-16 w-56 rounded-2xl bg-[#DCE7F7]/80 dark:bg-[#1A1A1D]/80 animate-pulse" />
                  </div>
                  <div className="flex justify-start">
                    <div className="h-10 w-40 rounded-2xl bg-[#E7EDF5]/70 dark:bg-[#141416]/70 animate-pulse" />
                  </div>
                  <div className="flex justify-end">
                    <div className="h-20 w-64 rounded-2xl bg-[#DCE7F7]/80 dark:bg-[#1A1A1D]/80 animate-pulse" />
                  </div>
                </div>
              ) : messages.length === 0 ? (
                /* Branded Empty State */
                <div className="h-full flex flex-col items-center justify-center text-[#8A8D93] text-xs space-y-3 py-12">
                  <div className="h-16 w-16 rounded-3xl bg-[#141416] border border-[#2C2D31] flex items-center justify-center text-[#A63D46] shadow-xs">
                    <Compass className="h-8 w-8" />
                  </div>
                  <div className="text-center max-w-sm">
                    <h4 className="font-serif font-bold text-sm text-white">
                      GoReflexa Connect
                    </h4>
                    <p className="mt-1 text-[#8A8D93] leading-relaxed">
                      Connect, celebrate habit milestones, and grow together with your friends. Send a warm
                      hello to begin!
                    </p>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMe = msg.sender._id === currentUserId;
                  const senderAvatar =
                    getMediaUrl(msg.sender.avatar) || getDefaultAvatar(msg.sender.name);
                  const fullMediaUrl = getMediaUrl(msg.mediaUrl);
                  const isMenuOpen = selectedMessageMenuId === msg._id;
                  const isDeleted = msg.isDeletedForEveryone;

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
                        <div className="h-7 w-7 rounded-full overflow-hidden bg-[#141416] border border-[#2C2D31] flex-shrink-0">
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
                      <div className="relative group max-w-[82%] sm:max-w-md">
                        {/* Hover Action Trigger (Three Dots / Menu Button) */}
                        {!isDeleted && (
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
                              className="h-7 w-7 rounded-full bg-[#141416] border border-[#2C2D31] text-[#8A8D93] hover:text-[#A63D46] dark:hover:text-[#A63D46] shadow-xs flex items-center justify-center transition"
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
                            } bg-[#141416] border border-[#2C2D31] rounded-2xl shadow-xl p-2 min-w-[210px] animate-in fade-in zoom-in-95 duration-150`}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {/* Emoji Quick Reaction Bar */}
                            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#2C2D31] px-1">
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
                                        ? 'bg-[#141416] dark:bg-[#1A1A1D] scale-110'
                                        : 'hover:bg-[#141416] dark:hover:bg-[#1A1A1D]'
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
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-white hover:bg-[#141416] dark:hover:bg-[#1A1A1D] flex items-center gap-2 transition"
                              >
                                <Reply className="h-3.5 w-3.5 text-[#A63D46] dark:text-[#A63D46]" />
                                Reply
                              </button>

                              {msg.text && (
                                <button
                                  onClick={() => handleCopyMessage(msg)}
                                  className="w-full px-2.5 py-1.5 rounded-lg text-left text-white hover:bg-[#141416] dark:hover:bg-[#1A1A1D] flex items-center gap-2 transition"
                                >
                                  <Copy className="h-3.5 w-3.5 text-[#A63D46] dark:text-[#A63D46]" />
                                  Copy Message
                                </button>
                              )}

                              <button
                                onClick={() => handleDeleteForMe(msg._id)}
                                className="w-full px-2.5 py-1.5 rounded-lg text-left text-[#8A8D93] hover:bg-[#141416] dark:hover:bg-[#1A1A1D] flex items-center gap-2 transition"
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

                        {/* The Actual Message Card */}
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
                          className={`rounded-2xl p-3 text-xs sm:text-sm shadow-xs relative space-y-1.5 transition-colors ${
                            isDeleted ? 'bg-[#141416] text-[#8A8D93] italic border border-dashed border-[#2C2D31] rounded-2xl' : isMe ? 'bg-[#A63D46] text-white rounded-tr-xs' : 'bg-[#1A1A1D] text-white border border-[#2C2D31] rounded-tl-xs'
                          }`}
                        >
                          {/* Replied Message Reference inside bubble */}
                          {msg.replyTo && !isDeleted && (
                            <div
                              onClick={(e) => {
                                e.stopPropagation();
                                if (msg.replyTo?._id) scrollToMessage(msg.replyTo._id);
                              }}
                              className={`p-2 rounded-xl mb-1.5 cursor-pointer border-l-4 transition text-[11px] ${
                                isMe
                                  ? 'bg-black/20 border-[#A63D46] hover:bg-black/30 text-[#F8FAFD]'
                                  : 'bg-[#141416] border-[#A63D46] dark:border-[#A63D46] hover:bg-[#141416] dark:hover:bg-[#141416] text-white'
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

                          {/* Attached Media with Lightbox trigger */}
                          {fullMediaUrl && !isDeleted && (
                            <div className="rounded-xl overflow-hidden mb-1 border border-black/10 relative group/img">
                              <img
                                src={fullMediaUrl}
                                alt="attachment"
                                className="w-full max-h-72 object-cover cursor-pointer hover:opacity-95 transition"
                                onClick={() => setLightboxImageUrl(fullMediaUrl)}
                                loading="lazy"
                              />
                              <button
                                type="button"
                                onClick={() => setLightboxImageUrl(fullMediaUrl)}
                                className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-0 group-hover/img:opacity-100 transition shadow-xs"
                                title="Enlarge Image"
                              >
                                <ZoomIn className="h-4 w-4" />
                              </button>
                            </div>
                          )}

                          {/* Message Text with highlight if matching in-chat search */}
                          {msg.text && (
                            <p className="leading-relaxed whitespace-pre-wrap break-words">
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
                              isDeleted
                                ? 'text-[#8A8D93]'
                                : isMe
                                ? 'text-white/75'
                                : 'text-[#8A8D93]'
                            }`}
                          >
                            <span>
                              {new Date(msg.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isMe && !isDeleted && (
                              <span title={msg.isRead ? 'Read' : 'Delivered'}>
                                {msg.isRead ? (
                                  <CheckCheck className="h-3 w-3 text-white" />
                                ) : (
                                  <Check className="h-3 w-3 text-white/70" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>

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
                                    ? 'bg-[#141416] dark:bg-[#141416] border-[#A63D46] dark:border-[#A63D46] text-[#A63D46] dark:text-[#A63D46] font-bold'
                                    : 'bg-[#141416] border-[#2C2D31] text-[#8A8D93] hover:bg-[#141416]'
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
                })
              )}

              {/* Typing Indicator */}
              {isOtherTyping && (
                <div className="flex items-center gap-2 text-xs text-[#8A8D93] animate-pulse pl-9">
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

            {/* Replying To Banner above composer */}
            {replyingTo && (
              <div className="px-4 py-2 bg-[#141416] dark:bg-[#141416] border-t border-[#2C2D31] flex items-center justify-between text-xs animate-in slide-in-from-bottom-2">
                <div className="flex items-center gap-2 max-w-[85%]">
                  <div className="h-6 w-1 bg-[#A63D46] dark:bg-[#A63D46] rounded-full" />
                  <div className="truncate">
                    <span className="font-bold text-[#A63D46] dark:text-[#A63D46] block">
                      Replying to {replyingTo.sender.name}
                    </span>
                    <span className="text-[#8A8D93] truncate block">
                      {replyingTo.text || (replyingTo.mediaUrl ? 'Photo attachment' : '')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="h-6 w-6 rounded-full hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center text-[#8A8D93]"
                  title="Cancel reply"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Upload Error Banner */}
            {uploadError && (
              <div className="px-4 py-2 bg-[#FDF4F2] dark:bg-[#341d1a] border-t border-[#F1C2BC] dark:border-[#522924] text-xs text-[#C25447] flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 flex-shrink-0" />
                  <span>{uploadError}</span>
                </div>
                <button onClick={() => setUploadError(null)} className="p-1 hover:text-black dark:hover:text-white">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Attachment Preview thumbnail before sending */}
            {attachmentPreview && (
              <div className="px-4 py-2 bg-[#141416] border-t border-[#2C2D31] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <img
                    src={attachmentPreview}
                    alt="Preview"
                    className="h-12 w-12 rounded-lg object-cover border border-[#2C2D31]"
                  />
                  <div>
                    <span className="text-xs text-white font-bold block">
                      {attachmentFile?.name}
                    </span>
                    <span className="text-[11px] text-[#8A8D93]">
                      {attachmentFile ? `${(attachmentFile.size / 1024).toFixed(1)} KB` : ''} • Ready to send
                    </span>
                  </div>
                </div>
                <button
                  onClick={removeAttachment}
                  className="h-7 w-7 rounded-full hover:bg-[#141416] dark:hover:bg-[#141416] flex items-center justify-center text-[#8A8D93] hover:text-[#A63D46] dark:hover:text-[#A63D46]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Message Composer Bar */}
            <form
              onSubmit={handleSendMessage}
              className="p-3 sm:p-4 border-t border-[#2C2D31] bg-[#141416] flex items-center gap-2"
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending}
                className="h-10 w-10 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white flex items-center justify-center transition flex-shrink-0 cursor-pointer"
                title="Attach an image (Max 10MB)"
              >
                <ImageIcon className="h-5 w-5" />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handleAttachmentSelect}
                className="hidden"
              />

              <input
                type="text"
                placeholder={
                  replyingTo
                    ? `Reply to ${replyingTo.sender.name}...`
                    : 'Type a mindful message...'
                }
                value={textInput}
                onChange={handleInputChange}
                disabled={sending}
                className="flex-1 rounded-xl border border-[#2C2D31] bg-[#141416] px-4 py-2.5 text-xs sm:text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] focus:bg-[#141416] outline-none transition"
              />

              <button
                type="submit"
                disabled={(!textInput.trim() && !attachmentFile) || sending}
                className="h-10 w-10 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] hover:opacity-90 disabled:opacity-50 text-white flex items-center justify-center transition shadow-glow active:scale-95 flex-shrink-0 cursor-pointer"
                title="Send message"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </button>
            </form>
          </div>
        ) : (
          /* Empty Chat Selection Screen */
          <div className="flex-1 hidden md:flex flex-col items-center justify-center p-8 text-center text-[#8A8D93] bg-[#141416]/30 dark:bg-[#0B0B0C]/30">
            <div className="h-20 w-20 rounded-3xl bg-[#141416] dark:bg-[#141416] flex items-center justify-center text-[#A63D46] dark:text-[#A63D46] mb-4 shadow-xs">
              <Compass className="h-10 w-10" />
            </div>
            <h3 className="text-xl font-bold font-serif text-white">
              Welcome to GoReflexa Connect
            </h3>
            <p className="text-xs text-[#8A8D93] max-w-sm mt-1.5 leading-relaxed">
              Choose a conversation from the left or open a Huddle to connect,
              support each other, and celebrate habit milestones.
            </p>
          </div>
        )}
        </div>
      </div>

      {/* MODAL: CLEAR CHAT HISTORY */}
      {isClearModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-[#FDF4F2] dark:bg-[#341d1a] flex items-center justify-center text-[#C25447]">
              <EyeOff className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold font-serif text-white">
                Clear Chat?
              </h3>
              <p className="text-xs text-[#8A8D93] mt-1.5 leading-relaxed">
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
                className="px-4 py-2 rounded-xl border border-[#2C2D31] text-xs font-semibold text-[#8A8D93] hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmClearHistory}
                disabled={modalProcessing}
                data-testid="confirm-clear-chat-btn"
                className="px-4 py-2 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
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
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="h-12 w-12 rounded-2xl bg-[#FDF4F2] dark:bg-[#341d1a] flex items-center justify-center text-[#C25447]">
              <Trash2 className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold font-serif text-white">
                Delete Chat?
              </h3>
              <p className="text-xs text-[#8A8D93] mt-1.5 leading-relaxed">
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
                className="px-4 py-2 rounded-xl border border-[#2C2D31] text-xs font-semibold text-[#8A8D93] hover:text-white transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteConversation}
                disabled={modalProcessing}
                data-testid="confirm-delete-chat-btn"
                className="px-4 py-2 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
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

      {/* NOTIFICATION CENTER MODAL */}
      {isNotificationCenterOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-lg w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-[#2C2D31] flex items-center justify-between bg-[#141416]">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] dark:text-[#A63D46] flex items-center justify-center shadow-xs">
                  <Bell className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-white flex items-center gap-2">
                    Connect Notifications
                    {unreadNotifCount > 0 && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#A63D46] text-white dark:bg-[#A63D46] dark:text-white">
                        {unreadNotifCount} new
                      </span>
                    )}
                  </h3>
                  <p className="text-xs text-[#8A8D93]">Messages, voice calls & video calls</p>
                </div>
              </div>
              <button
                onClick={() => setIsNotificationCenterOpen(false)}
                className="h-8 w-8 rounded-xl text-[#8A8D93] hover:bg-[#141416] dark:hover:bg-[#141416] flex items-center justify-center transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Filter Tabs & Quick Actions */}
            <div className="px-4 py-2.5 bg-[#141416] border-b border-[#2C2D31] flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-[#141416]/70 dark:bg-[#141416] p-1 rounded-xl">
                {(['all', 'messages', 'calls'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setNotifTab(tab)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition ${
                      notifTab === tab
                        ? 'bg-white dark:bg-[#A63D46] text-[#A63D46] dark:text-white shadow-xs'
                        : 'text-[#8A8D93] hover:text-[#A63D46] dark:hover:text-white'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {unreadNotifCount > 0 && (
                  <button
                    onClick={handleMarkAllNotifsRead}
                    disabled={notifActionLoading}
                    className="h-8 px-2.5 rounded-xl border border-[#2C2D31] text-[11px] font-medium text-[#A63D46] dark:text-[#A63D46] hover:bg-white dark:hover:bg-[#141416] flex items-center gap-1 transition"
                    title="Mark all notifications as read"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Mark Read</span>
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    onClick={handleClearAllNotifs}
                    disabled={notifActionLoading}
                    className="h-8 px-2.5 rounded-xl border border-[#2C2D31] text-[11px] font-medium text-[#C25447] hover:bg-[#FDF4F2] dark:hover:bg-[#341d1a] flex items-center gap-1 transition"
                    title="Clear notification history"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Clear</span>
                  </button>
                )}
              </div>
            </div>

            {/* Notification List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#2C2D31] p-2">
              {notifLoading ? (
                <div className="p-8 text-center text-[#8A8D93] text-xs flex flex-col items-center gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-[#A63D46] dark:text-[#A63D46]" />
                  Loading notifications...
                </div>
              ) : notifications.length === 0 ? (
                <div className="p-10 text-center text-[#8A8D93] text-xs flex flex-col items-center justify-center">
                  <div className="h-12 w-12 rounded-2xl bg-[#141416] flex items-center justify-center text-[#A63D46] mb-3">
                    <BellOff className="h-6 w-6" />
                  </div>
                  <p className="font-semibold text-sm text-white">No notifications yet</p>
                  <p className="text-[#8A8D93] mt-1 max-w-xs text-center">
                    {notifTab === 'messages'
                      ? 'You have no message notifications.'
                      : notifTab === 'calls'
                      ? 'You have no voice or video call notifications.'
                      : 'Incoming direct messages, voice calls, and missed call alerts will appear here.'}
                  </p>
                </div>
              ) : (
                notifications.map((item) => {
                  const isCall =
                    item.type === 'voice_call' ||
                    item.type === 'video_call' ||
                    item.type === 'incoming_call' ||
                    item.type === 'missed_call';
                  const isMissed = item.type === 'missed_call';
                  const isVideo = item.type === 'video_call' || item.metadata?.callType === 'video';

                  return (
                    <div
                      key={item._id}
                      onClick={() => handleNotificationClick(item)}
                      className={`p-3 rounded-2xl cursor-pointer transition flex items-start gap-3 hover:bg-[#1A1A1D] ${
                        !item.isRead ? 'bg-[#141416]/40 dark:bg-[#141416]/40' : ''
                      }`}
                    >
                      {/* Avatar or Type Icon */}
                      <div className="relative flex-shrink-0">
                        <div className="h-10 w-10 rounded-full overflow-hidden bg-[#141416] border border-[#2C2D31] flex items-center justify-center">
                          {item.sender?.avatar || item.metadata?.callerAvatar || item.metadata?.senderAvatar ? (
                            <img
                              src={
                                getMediaUrl(item.sender?.avatar || item.metadata?.callerAvatar || item.metadata?.senderAvatar) ||
                                getDefaultAvatar(item.sender?.name || item.metadata?.callerName)
                              }
                              alt="User avatar"
                              className="h-full w-full object-cover"
                            />
                          ) : isMissed ? (
                            <PhoneMissed className="h-5 w-5 text-[#C25447]" />
                          ) : isCall ? (
                            isVideo ? (
                              <Video className="h-5 w-5 text-[#A63D46] dark:text-[#A63D46]" />
                            ) : (
                              <PhoneIncoming className="h-5 w-5 text-[#A63D46] dark:text-[#A63D46]" />
                            )
                          ) : (
                            <MessageSquare className="h-5 w-5 text-[#A63D46] dark:text-[#A63D46]" />
                          )}
                        </div>
                        {isCall && (
                          <span
                            className={`absolute -bottom-1 -right-1 h-4 w-4 rounded-full flex items-center justify-center text-[8px] text-white border border-white dark:border-[#152244] ${
                              isMissed ? 'bg-[#C25447]' : 'bg-[#A63D46]'
                            }`}
                          >
                            {isMissed ? '✕' : isVideo ? '📹' : '📞'}
                          </span>
                        )}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <h4 className="text-xs font-bold text-white truncate">
                            {item.title}
                          </h4>
                          <span className="text-[10px] text-[#8A8D93] flex-shrink-0 ml-2">
                            {new Date(item.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="text-xs text-[#8A8D93] line-clamp-2 leading-relaxed">
                          {item.message}
                        </p>
                      </div>

                      {/* Unread indicator */}
                      {!item.isRead && (
                        <div className="h-2 w-2 rounded-full bg-[#A63D46] dark:bg-[#A63D46] mt-1.5 flex-shrink-0" />
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATION SETTINGS MODAL */}
      {isNotificationSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-[#2C2D31] flex items-center justify-between bg-[#141416]">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] dark:text-[#A63D46] flex items-center justify-center shadow-xs">
                  <Settings className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-white">
                    Notification Settings
                  </h3>
                  <p className="text-xs text-[#8A8D93]">Customize alerts for messages and calls</p>
                </div>
              </div>
              <button
                onClick={() => setIsNotificationSettingsOpen(false)}
                className="h-8 w-8 rounded-xl text-[#8A8D93] hover:bg-[#141416] dark:hover:bg-[#141416] flex items-center justify-center transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Settings Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
              {/* Web Push Card */}
              <div className="p-4 rounded-2xl bg-[#141416] border border-[#2C2D31] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-xl bg-[#141416] dark:bg-[#141416] text-[#A63D46] dark:text-[#A63D46] flex items-center justify-center flex-shrink-0">
                    <ShieldCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white">
                      Real-time Push Notifications
                    </h4>
                    <p className="text-[11px] text-[#8A8D93]">
                      Receive heads-up alerts even when GoReflexa is closed or in background.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleEnableWebPush}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 flex-shrink-0 ${
                    webPushStatus === 'enabled'
                      ? 'bg-[#141416] text-[#A63D46] dark:bg-[#141416] dark:text-[#A63D46]'
                      : 'bg-[#A63D46] text-white hover:bg-[#8A3038] dark:bg-[#A63D46] dark:text-white'
                  }`}
                >
                  {webPushStatus === 'enabled' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Enabled
                    </>
                  ) : (
                    'Enable Push'
                  )}
                </button>
              </div>

              {/* Toggles */}
              <div className="space-y-4">
                {/* 1. Direct Messages */}
                <label className="flex items-start justify-between gap-3 cursor-pointer group">
                  <div className="flex-1">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <MessageSquare className="h-4 w-4 text-[#8A8D93]" />
                      Message Notifications
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-0.5">
                      Receive instant alerts when accepted friends send you messages.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationSettings.messages}
                    onChange={(e) =>
                      setNotificationSettings((prev) => ({ ...prev, messages: e.target.checked }))
                    }
                    className="h-5 w-5 rounded-md border-[#2C2D31] text-[#A63D46] focus:ring-[#A63D46] mt-0.5 cursor-pointer accent-[#A63D46]"
                  />
                </label>

                {/* 2. Voice Calls */}
                <label className="flex items-start justify-between gap-3 cursor-pointer group">
                  <div className="flex-1">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <Phone className="h-4 w-4 text-[#8A8D93]" />
                      Incoming Voice Calls
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-0.5">
                      Show full incoming voice call alerts with Answer and Decline actions.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationSettings.voiceCalls}
                    onChange={(e) =>
                      setNotificationSettings((prev) => ({ ...prev, voiceCalls: e.target.checked }))
                    }
                    className="h-5 w-5 rounded-md border-[#2C2D31] text-[#A63D46] focus:ring-[#A63D46] mt-0.5 cursor-pointer accent-[#A63D46]"
                  />
                </label>

                {/* 3. Video Calls */}
                <label className="flex items-start justify-between gap-3 cursor-pointer group">
                  <div className="flex-1">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <Video className="h-4 w-4 text-[#8A8D93]" />
                      Incoming Video Calls
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-0.5">
                      Show incoming video call alerts with Answer and Decline actions.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationSettings.videoCalls}
                    onChange={(e) =>
                      setNotificationSettings((prev) => ({ ...prev, videoCalls: e.target.checked }))
                    }
                    className="h-5 w-5 rounded-md border-[#2C2D31] text-[#A63D46] focus:ring-[#A63D46] mt-0.5 cursor-pointer accent-[#A63D46]"
                  />
                </label>

                {/* 4. Sound */}
                <label className="flex items-start justify-between gap-3 cursor-pointer group">
                  <div className="flex-1">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <Volume2 className="h-4 w-4 text-[#8A8D93]" />
                      Sound & Ringtones
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-0.5">
                      Play audible chimes and ringtones for incoming messages and calls.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationSettings.sound}
                    onChange={(e) =>
                      setNotificationSettings((prev) => ({ ...prev, sound: e.target.checked }))
                    }
                    className="h-5 w-5 rounded-md border-[#2C2D31] text-[#A63D46] focus:ring-[#A63D46] mt-0.5 cursor-pointer accent-[#A63D46]"
                  />
                </label>

                {/* 5. Message Previews */}
                <label className="flex items-start justify-between gap-3 cursor-pointer group">
                  <div className="flex-1">
                    <span className="text-xs font-bold text-white flex items-center gap-2">
                      <EyeOff className="h-4 w-4 text-[#8A8D93]" />
                      Message Content Previews
                    </span>
                    <p className="text-[11px] text-[#8A8D93] mt-0.5">
                      Show preview text in notification popups. Turn off to keep message content hidden on lockscreen.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={notificationSettings.messagePreview}
                    onChange={(e) =>
                      setNotificationSettings((prev) => ({ ...prev, messagePreview: e.target.checked }))
                    }
                    className="h-5 w-5 rounded-md border-[#2C2D31] text-[#A63D46] focus:ring-[#A63D46] mt-0.5 cursor-pointer accent-[#A63D46]"
                  />
                </label>
              </div>

              {/* Informational Callout */}
              <div className="p-3.5 rounded-2xl bg-[#141416]/50 dark:bg-[#141416]/70 border border-[#A63D46]/30 text-[11px] text-white leading-relaxed">
                <strong>Notice:</strong> Muting message notifications for a specific conversation will never silence incoming voice or video calls from that contact.
              </div>
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-[#2C2D31] flex items-center justify-end gap-3 bg-[#141416]">
              <button
                type="button"
                onClick={() => setIsNotificationSettingsOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#2C2D31] text-xs font-semibold text-[#8A8D93] hover:bg-white dark:hover:bg-[#141416] transition"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNotificationSettings}
                disabled={settingsSaving}
                className="px-5 py-2 rounded-xl bg-[#A63D46] hover:bg-[#8A3038] dark:bg-[#A63D46] dark:hover:bg-[#A63D46] text-white dark:text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
              >
                {settingsSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save Preferences
              </button>
            </div>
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
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-md w-full max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#2C2D31] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">New Message</h3>
                <p className="text-[11px] text-[#8A8D93]">Select an accepted friend to start chatting</p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewChatModalOpen(false)}
                className="p-1.5 rounded-xl text-[#8A8D93] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 border-b border-[#2C2D31] space-y-2">
              <input
                type="text"
                value={friendSearchQuery}
                onChange={(e) => handleNewChatSearchChange(e.target.value)}
                data-testid="dm-search-userid-input"
                placeholder="Enter exact 8-digit User ID or filter accepted friends..."
                className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3 py-2 text-xs text-white placeholder-[#8A8D93] focus:border-[#A63D46] outline-none"
              />
              {searchingUserId && (
                <p className="text-[11px] text-[#8A8D93] flex items-center gap-1.5">
                  <Loader2 className="h-3 w-3 animate-spin text-[#A63D46]" />
                  <span>Looking up User ID...</span>
                </p>
              )}
              {exactUserIdStatus && !searchingUserId && (
                <p className="text-[11px] text-[#E5A3A9] font-medium">{exactUserIdStatus}</p>
              )}
              {exactUserIdMatch && !searchingUserId && (
                <button
                  type="button"
                  onClick={() => handleStartFriendChat(exactUserIdMatch._id)}
                  data-testid="dm-start-exact-id-chat-btn"
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl border border-[#A63D46]/50 bg-[#0B0B0C] hover:bg-[#1A1A1D] text-left transition cursor-pointer"
                >
                  <img
                    src={getMediaUrl(exactUserIdMatch.avatar) || getDefaultAvatar(exactUserIdMatch.name)}
                    alt={exactUserIdMatch.name}
                    className="h-9 w-9 rounded-full object-cover border border-[#2C2D31]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-white truncate">{exactUserIdMatch.name}</p>
                    <p className="text-[11px] text-[#8A8D93] truncate">
                      @{exactUserIdMatch.username} • ID: {exactUserIdMatch.displayId}
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-[#A63D46] shrink-0">Start Chat</span>
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#2C2D31] p-2">
              {loadingFriends ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#A63D46]" />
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
                  <p className="text-xs text-[#8A8D93]">
                    {acceptedFriends.length === 0
                      ? 'You can message people once they accept your friend request.'
                      : 'No matching friends found.'}
                  </p>
                  <Link
                    href="/friends"
                    onClick={() => setIsNewChatModalOpen(false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] px-3.5 py-1.5 text-xs font-bold text-white"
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
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#1A1A1D] text-left transition cursor-pointer"
                    >
                      <img
                        src={getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name)}
                        alt={friend.name}
                        className="h-9 w-9 rounded-full object-cover border border-[#2C2D31]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{friend.name}</p>
                        <p className="text-[11px] text-[#8A8D93] truncate">@{friend.username}</p>
                      </div>
                      <MessageSquare className="h-4 w-4 text-[#A63D46] shrink-0" />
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
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-md w-full max-h-[82vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-[#2C2D31] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#A63D46]" />
                  <span>Start Group Call</span>
                </h3>
                <p className="text-[11px] text-[#8A8D93]">
                  Select accepted friends to join a live multi-participant call
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGroupCallModalOpen(false)}
                className="p-1.5 rounded-xl text-[#8A8D93] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3 border-b border-[#2C2D31]">
              <input
                type="text"
                value={groupCallTitle}
                onChange={(e) => setGroupCallTitle(e.target.value)}
                placeholder="Call name (optional)"
                className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3 py-2 text-xs text-white placeholder-[#8A8D93] focus:border-[#A63D46] outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#2C2D31] p-2">
              {loadingFriends ? (
                <div className="py-8 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-[#A63D46]" />
                </div>
              ) : acceptedFriends.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#8A8D93]">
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
                        selected ? 'bg-[#A63D46]/15 border border-[#A63D46]/40' : 'hover:bg-[#1A1A1D]'
                      }`}
                    >
                      <img
                        src={getMediaUrl(friend.avatar) || getDefaultAvatar(friend.name)}
                        alt={friend.name}
                        className="h-9 w-9 rounded-full object-cover border border-[#2C2D31]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-white truncate">{friend.name}</p>
                        <p className="text-[11px] text-[#8A8D93] truncate">@{friend.username}</p>
                      </div>
                      <div
                        className={`h-5 w-5 rounded-md border flex items-center justify-center ${
                          selected
                            ? 'bg-[#A63D46] border-[#A63D46] text-white'
                            : 'border-[#2C2D31] bg-[#0B0B0C]'
                        }`}
                      >
                        {selected && <Check className="h-3.5 w-3.5" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-[#2C2D31] flex items-center justify-between gap-2 bg-[#141416]">
              <span className="text-[11px] text-[#8A8D93]">
                {selectedGroupFriendIds.length} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={selectedGroupFriendIds.length === 0}
                  data-testid="launch-group-voice-btn"
                  onClick={() => handleLaunchGroupCall('voice')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:border-[#A63D46] text-xs font-bold text-white disabled:opacity-40 cursor-pointer transition"
                >
                  <Phone className="h-3.5 w-3.5 text-[#A63D46]" />
                  <span>Audio</span>
                </button>
                <button
                  type="button"
                  disabled={selectedGroupFriendIds.length === 0}
                  data-testid="launch-group-video-btn"
                  onClick={() => handleLaunchGroupCall('video')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-xs font-bold text-white disabled:opacity-40 cursor-pointer transition"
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
          <div className="bg-[#141416] border border-[#2C2D31] rounded-3xl max-w-sm w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[#A63D46]" />
                <h3 className="text-sm font-bold text-white">Join Private Huddle</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsJoinCodeModalOpen(false)}
                className="p-1 text-[#8A8D93] hover:text-white cursor-pointer"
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
                className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-[#8A8D93] focus:border-[#A63D46] outline-none"
                required
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsJoinCodeModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-xs text-[#8A8D93] hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={joiningByCode || !joinInviteCode.trim()}
                  className="px-4 py-2 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-xs font-bold text-white disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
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
        <div className="flex h-screen items-center justify-center bg-[#0B0B0C]">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
        </div>
      }
    >
      <MessagesContent />
    </Suspense>
  );
}
