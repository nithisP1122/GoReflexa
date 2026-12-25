'use client';

import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '../../../context/AuthContext';
import { useCall } from '../../../context/CallContext';
import { Navbar } from '../../../components/Navbar';
import { Sidebar } from '../../../components/Sidebar';
import LoadingScreen from '../../../components/LoadingScreen';
import { MobileBottomNav } from '../../../components/MobileBottomNav';
import { EditCommunityModal } from '../../../components/communities/EditCommunityModal';
import { InviteMembersModal } from '../../../components/communities/InviteMembersModal';
import { MemberManagementModal } from '../../../components/communities/MemberManagementModal';
import {
  communityService,
  Community,
  CommunityPost,
} from '../../../services/communityService';
import { isSubscriptionBypassedUser } from '../../../utils/roleUtils';
import { getMediaUrl, getDefaultAvatar } from '../../../utils/media';
import {
  Users,
  Send,
  Image as ImageIcon,
  Paperclip,
  X,
  Search,
  Pin,
  MoreVertical,
  Smile,
  Mic,
  Square,
  Volume2,
  FileText,
  Download,
  Bell,
  BellOff,
  UserPlus,
  Settings,
  Shield,
  ShieldAlert,
  Megaphone,
  MessageSquare,
  ArrowLeft,
  Check,
  CheckCheck,
  Edit2,
  Trash2,
  Reply,
  Copy,
  Globe,
  Lock,
  Sparkles,
  Star,
  Phone,
  Video,
} from 'lucide-react';

const EMOJI_LIST = ['❤️', '👍', '🔥', '👏', '🎉', '💡', '🙌', '💪'];

/**
 * Normalizes any API response shape into a verified CommunityPost array.
 * Extracts the inner posts array whether the API returns:
 * - { success: true, data: { posts: [...] } } (Standard backend response)
 * - { success: true, data: [...] }
 * - { posts: [...] }
 * - [...] (Direct array)
 * - Invalid/empty response -> fallback safely to []
 */
function normalizePostsResponse(response: any): CommunityPost[] {
  if (!response) return [];

  // 1. Direct array: [ ... ]
  if (Array.isArray(response)) {
    return response;
  }

  // 2. Nested under response.data
  if (response.data) {
    // 2a. response.data is an array: { data: [ ... ] }
    if (Array.isArray(response.data)) {
      return response.data;
    }
    // 2b. response.data.posts is an array: { data: { posts: [ ... ] } }
    if (Array.isArray(response.data.posts)) {
      return response.data.posts;
    }
    // 2c. response.data.data is an array: { data: { data: [ ... ] } }
    if (Array.isArray(response.data.data)) {
      return response.data.data;
    }
  }

  // 3. Nested under response.posts: { posts: [ ... ] }
  if (Array.isArray(response.posts)) {
    return response.posts;
  }

  return [];
}

function CommunityHubContent() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const { startGroupCall } = useCall();
  const router = useRouter();
  const params = useParams();
  const slug = params?.slug as string;
  const currentUserId = user?.id || (user as any)?._id;

  const searchParams = useSearchParams();
  const tabParam = searchParams?.get('tab');
  const initialGroupType: 'announcement' | 'discussion' =
    tabParam === 'announcement' || tabParam === 'announcements' || tabParam === 'board'
      ? 'announcement'
      : 'discussion';

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [community, setCommunity] = useState<Community | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Group Type Switch: 'announcement' (Huddle Board) | 'discussion' (Huddle Chat)
  const [groupType, setGroupType] = useState<'announcement' | 'discussion'>(initialGroupType);

  useEffect(() => {
    if (tabParam === 'announcement' || tabParam === 'announcements' || tabParam === 'board') {
      setGroupType('announcement');
    } else if (tabParam === 'discussion' || tabParam === 'chat') {
      setGroupType('discussion');
    }
  }, [tabParam]);

  // Messages & Posts State
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);

  // Composer State
  const [messageText, setMessageText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileType, setFileType] = useState<'image' | 'video' | 'audio' | 'document' | 'none'>('none');
  const [isSending, setIsSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<CommunityPost | null>(null);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [editText, setEditText] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  // Audio Voice Note Recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);

  // Message menus & reactions popup
  const [activeMenuPostId, setActiveMenuPostId] = useState<string | null>(null);
  const [activeReactionPostId, setActiveReactionPostId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);

  // Authentication Access Guard (subscriptions excluded)
  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Load Huddle Details
  useEffect(() => {
    if (!slug) return;
    loadCommunity();
  }, [slug]);

  // Load Messages whenever community or groupType changes
  useEffect(() => {
    if (community?._id) {
      loadMessages();
      markRead();
    }
  }, [community?._id, groupType]);

  // Polling fallback for real-time messages every 5s
  useEffect(() => {
    if (!community?._id) return;
    const interval = setInterval(() => {
      refreshMessagesSilently();
    }, 5000);
    return () => clearInterval(interval);
  }, [community?._id, groupType]);

  // Auto scroll to bottom when new messages arrive (discussion)
  useEffect(() => {
    if (Array.isArray(posts) && posts.length > 0 && !isSearching) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [Array.isArray(posts) ? posts.length : 0, groupType]);

  const loadCommunity = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await communityService.getCommunityBySlug(slug);
      if (res.success && res.data) {
        const commData = (res.data as any)?.community || res.data;
        setCommunity(commData);
      } else {
        setError(res.message || 'Failed to load Huddle.');
      }
    } catch (err: any) {
      if (err.response?.status === 403) {
        setError('This Huddle is friends-only. Only the Huddle Owner, active members, and accepted friends can view it.');
      } else {
        setError(err.response?.data?.message || 'Failed to load Huddle.');
      }
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async () => {
    if (!community?._id) return;
    try {
      setPostsLoading(true);
      const res = await communityService.getCommunityPosts(community._id, {
        groupType,
        search: searchQuery || undefined,
        limit: 100,
      });
      if (res && res.success) {
        const extracted = normalizePostsResponse(res);
        setPosts(Array.isArray(extracted) ? extracted : []);
      } else {
        setPosts([]);
      }
    } catch (err) {
      console.error('Failed to load Huddle messages', err);
      setPosts([]);
    } finally {
      setPostsLoading(false);
    }
  };

  const refreshMessagesSilently = async () => {
    if (!community?._id || isSearching) return;
    try {
      const res = await communityService.getCommunityPosts(community._id, {
        groupType,
        limit: 100,
      });
      if (res && res.success) {
        const extracted = normalizePostsResponse(res);
        if (Array.isArray(extracted)) {
          setPosts(extracted);
        }
      }
    } catch {
      // silent background refresh
    }
  };

  const markRead = async () => {
    if (!community?._id) return;
    try {
      await communityService.markMessagesRead(community._id, groupType);
      if (groupType === 'announcement') {
        setCommunity((prev) => (prev ? { ...prev, unreadAnnouncementsCount: 0 } : prev));
      } else {
        setCommunity((prev) => (prev ? { ...prev, unreadDiscussionsCount: 0 } : prev));
      }
    } catch {
      // silent
    }
  };

  // Membership & Permissions helpers
  const creatorId =
    typeof community?.creator === 'object' && community?.creator
      ? (community.creator as any)?._id || (community.creator as any)?.id
      : community?.creator;
  const isCreator = Boolean(
    creatorId && currentUserId && creatorId.toString() === currentUserId.toString()
  );
  const isMember =
    isCreator || Boolean(community?.isMember) || community?.membershipStatus === 'active';
  const myRole = isCreator ? 'creator' : community?.myRole || (isMember ? 'member' : null);
  const isOwner = isCreator || myRole === 'admin' || myRole === 'creator';
  const isGuardian = myRole === 'moderator';

  // Can post in Huddle Board: Owner or authorized Guardian
  const canPostHuddleBoard =
    isOwner ||
    Boolean(community?.moderatorCanAnnounce && isGuardian) ||
    Boolean(community?.canPostAnnouncements);

  // Can post in Huddle Chat: Owner, Guardian, or Member if allowMemberDiscussions !== false
  const canPostHuddleChat =
    isMember && (isOwner || isGuardian || community?.allowMemberDiscussions !== false);

  // Highlights (Pinned Posts)
  const highlightPosts = useMemo(() => {
    if (!Array.isArray(posts)) return [];
    return posts.filter((p) => p && Boolean(p.isPinned));
  }, [posts]);

  // Handle Send Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!community?._id) return;

    if (!messageText.trim() && !selectedFile) return;

    try {
      setIsSending(true);
      const formData = new FormData();
      formData.append('content', messageText.trim());
      formData.append('groupType', groupType);

      if (replyingTo) {
        formData.append('replyTo', replyingTo._id);
      }

      if (selectedFile) {
        formData.append('media', selectedFile);
        formData.append('mediaType', fileType);
      }

      const res = await communityService.createCommunityPost(community._id, formData);
      if (res && res.success && res.data) {
        const createdPost: CommunityPost = (res.data as any)?.post || res.data;
        if (createdPost && typeof createdPost === 'object' && '_id' in createdPost) {
          setPosts((prev) => (Array.isArray(prev) ? [...prev, createdPost] : [createdPost]));
        }
        setMessageText('');
        clearSelectedFile();
        setReplyingTo(null);
        setShowEmojiPicker(false);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to send message');
    } finally {
      setIsSending(false);
    }
  };

  // Handle Edit Message
  const handleSaveEdit = async () => {
    if (!community?._id || !editingPost || !editText.trim()) return;
    try {
      const res = await communityService.editCommunityPost(
        community._id,
        editingPost._id,
        editText.trim()
      );
      if (res && res.success && res.data) {
        const updatedPost: CommunityPost = (res.data as any)?.post || res.data;
        setPosts((prev) =>
          Array.isArray(prev)
            ? prev.map((p) => (p._id === editingPost._id ? updatedPost : p))
            : []
        );
        setEditingPost(null);
        setEditText('');
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to edit message');
    }
  };

  // Handle Delete Message
  const handleDeletePost = async (postId: string) => {
    if (!community?._id) return;
    const confirmDel = window.confirm('Delete this message?');
    if (!confirmDel) return;

    try {
      const res = await communityService.deleteCommunityPost(community._id, postId);
      if (res && res.success) {
        setPosts((prev) => (Array.isArray(prev) ? prev.filter((p) => p._id !== postId) : []));
        setActiveMenuPostId(null);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete message');
    }
  };

  // Handle React to Message
  const handleToggleReaction = async (postId: string, emoji: string) => {
    if (!community?._id) return;
    try {
      const res = await communityService.toggleReactCommunityPost(community._id, postId, emoji);
      if (res && res.success && res.data) {
        const updatedReactions = Array.isArray(res.data?.reactions)
          ? res.data.reactions
          : Array.isArray(res.data)
          ? res.data
          : [];
        setPosts((prev) =>
          Array.isArray(prev)
            ? prev.map((p) =>
                p._id === postId ? { ...p, reactions: updatedReactions } : p
              )
            : []
        );
      }
    } catch (err) {
      console.error('Failed to react', err);
    } finally {
      setActiveReactionPostId(null);
    }
  };

  // Handle Highlight (Pin) / Unpin
  const handleToggleHighlight = async (postId: string) => {
    if (!community?._id) return;
    try {
      const res = await communityService.togglePinCommunityPost(community._id, postId);
      if (res && res.success && res.data) {
        const isPinned = Boolean(res.data?.isPinned);
        const pinnedAt = res.data?.pinnedAt || (isPinned ? new Date().toISOString() : undefined);
        setPosts((prev) =>
          Array.isArray(prev)
            ? prev.map((p) =>
                p._id === postId
                  ? { ...p, isPinned, pinnedAt }
                  : p
              )
            : []
        );
        setActiveMenuPostId(null);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to toggle highlight');
    }
  };

  // Notification Mute Toggle
  const handleToggleMute = async () => {
    if (!community?._id) return;
    try {
      const nextMuted = !community.isMuted;
      const res = await communityService.toggleCommunityNotifications(community._id, nextMuted);
      if (res.success) {
        setCommunity((prev) => (prev ? { ...prev, isMuted: nextMuted } : prev));
      }
    } catch (err) {
      console.error('Failed to toggle notifications', err);
    }
  };

  // Join / Leave Huddle
  const handleJoinLeave = async () => {
    if (!community?._id) return;
    try {
      if (isMember) {
        const confirmLeave = window.confirm(`Leave ${community.name}?`);
        if (!confirmLeave) return;
        const res = await communityService.leaveCommunity(community._id);
        if (res.success) {
          loadCommunity();
        }
      } else {
        const res = await communityService.joinCommunity(community._id);
        if (res.success) {
          loadCommunity();
        }
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Action failed');
    }
  };

  // File Handlers
  const handleFileSelect = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'image' | 'video' | 'audio' | 'document'
  ) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);
      setFileType(type);
      if (type === 'image' || type === 'video') {
        setFilePreview(URL.createObjectURL(file));
      } else {
        setFilePreview(file.name);
      }
    }
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setFilePreview(null);
    setFileType('none');
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (docInputRef.current) docInputRef.current.value = '';
  };

  // Voice Note Recording with MediaRecorder
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const audioFile = new File([audioBlob], `voicenote-${Date.now()}.webm`, {
          type: 'audio/webm',
        });
        setSelectedFile(audioFile);
        setFileType('audio');
        setFilePreview(URL.createObjectURL(audioBlob));
        stream.getTracks().forEach((track) => track.stop());
      };

      mediaRecorder.start();
      setIsRecording(true);
      setRecordingSeconds(0);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      alert('Microphone access is required to record voice messages.');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
    }
  };

  const cancelRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      clearSelectedFile();
    }
  };

  const handleCopyText = (content: string) => {
    navigator.clipboard.writeText(content);
    setActiveMenuPostId(null);
  };

  if (isLoading || loading) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-white selection:bg-[#174F4B] selection:text-white">
        <Navbar onMenuToggle={() => setIsSidebarOpen((prev) => !prev)} isSidebarOpen={isSidebarOpen} />
        <div className="flex pt-16">
          <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
          <main className="flex-1 p-6 max-w-5xl mx-auto flex items-center justify-center min-h-[60vh]">
            <LoadingScreen fullScreen={false} message="Loading Huddle..." />
          </main>
        </div>
      </div>
    );
  }

  if (error || !community) {
    return (
      <div className="min-h-screen bg-[#F5F0E6] text-white selection:bg-[#174F4B] selection:text-white">
        <Navbar onMenuToggle={() => setIsSidebarOpen((prev) => !prev)} isSidebarOpen={isSidebarOpen} />
        <div className="flex pt-16">
          <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
          <main className="flex-1 p-6 max-w-md mx-auto min-h-[60vh] flex items-center justify-center">
            <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-8 shadow-xl text-center">
              <ShieldAlert className="h-12 w-12 text-amber-500 mx-auto mb-3" />
              <h2 className="text-base font-extrabold text-[#263746] mb-2">
                Huddle Unavailable
              </h2>
              <p className="text-xs text-[#48565C] mb-6 leading-relaxed">
                {error || 'This Huddle does not exist or you do not have permission to view it.'}
              </p>
              <Link
                href="/messages?tab=huddles"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#174F4B] text-white text-xs font-bold hover:bg-[#1357C4] transition shadow-xs"
              >
                Return to Huddles
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-white selection:bg-[#174F4B] selection:text-white overflow-x-clip">
      <Navbar onMenuToggle={() => setIsSidebarOpen((prev) => !prev)} isSidebarOpen={isSidebarOpen} />

      <div className="flex pt-16 min-w-0">
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 pb-24 md:pb-12 max-w-5xl mx-auto px-3 sm:px-6 w-full min-w-0">
          {/* Top Back Navigation: Simple left arrow icon */}
          <div className="py-3 flex items-center justify-between min-w-0">
            <Link
              href="/messages?tab=huddles"
              className="inline-flex items-center justify-center p-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:text-[#174F4B] dark:hover:text-[#174F4B] hover:border-[#174F4B] transition cursor-pointer shadow-xs"
              title="Back to Huddles"
              aria-label="Back to Huddles"
            >
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </Link>

            {community.isMember && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="huddle-group-audio-call-btn"
                  onClick={() =>
                    startGroupCall({
                      communityId: community._id,
                      callType: 'voice',
                      title: `${community.name} Audio Call`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-xs font-bold text-[#263746] transition cursor-pointer"
                  title="Start Huddle Group Audio Call"
                >
                  <Phone className="h-3.5 w-3.5 text-[#174F4B]" />
                  <span className="hidden sm:inline">Group Audio</span>
                </button>
                <button
                  type="button"
                  data-testid="huddle-group-video-call-btn"
                  onClick={() =>
                    startGroupCall({
                      communityId: community._id,
                      callType: 'video',
                      title: `${community.name} Video Call`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white transition cursor-pointer"
                  title="Start Huddle Group Video Call"
                >
                  <Video className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Group Video</span>
                </button>
              </div>
            )}
          </div>

          {/* HUDDLE HEADER CARD */}
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl overflow-hidden shadow-xs mb-4 min-w-0">
            {/* Cover Banner */}
            <div className="h-28 sm:h-36 w-full bg-gradient-to-r from-[#174F4B]/20 to-[#FAF7F0] relative overflow-hidden">
              {community.coverImage && (
                <img
                  src={getMediaUrl(community.coverImage)}
                  alt="Cover"
                  className="h-full w-full object-cover"
                />
              )}
            </div>

            {/* Header Details */}
            <div className="p-4 sm:p-5 relative pt-0 min-w-0">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 -mt-10 sm:-mt-12 mb-3 min-w-0">
                {/* Avatar and Name */}
                <div className="flex items-end gap-3 min-w-0">
                  <img
                    src={
                      community.avatar
                        ? getMediaUrl(community.avatar)
                        : getDefaultAvatar(community.name)
                    }
                    alt={community.name}
                    className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-4 border-[#FAF7F0] shadow-md object-cover bg-white shrink-0"
                  />
                  <div className="pb-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h1 className="text-lg sm:text-xl font-extrabold text-[#263746] truncate">
                        {community.name}
                      </h1>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B]">
                        {community.category}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[#48565C] mt-0.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setIsMembersModalOpen(true)}
                        className="hover:underline flex items-center gap-1 cursor-pointer font-medium"
                      >
                        <Users className="h-3 w-3 text-[#174F4B]" />
                        <span>
                          {community.membersCount} {community.membersCount === 1 ? 'member' : 'members'}
                        </span>
                      </button>
                      <span>•</span>
                      <span>Owner: {community.creator?.name || 'Huddle Owner'}</span>
                      {community.huddleCode && (
                        <>
                          <span>•</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(community.huddleCode!);
                              alert(`Huddle Code ${community.huddleCode} copied!`);
                            }}
                            data-testid="huddle-detail-code-badge"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E3DDD0] bg-[#F5F0E6] px-2 py-0.5 font-mono text-[11px] text-[#263746] hover:border-[#174F4B] transition cursor-pointer"
                            title="Copy Huddle Code"
                          >
                            <span>Code: {community.huddleCode}</span>
                            <Copy className="h-3 w-3 text-[#174F4B]" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 flex-wrap pt-2 sm:pt-0 shrink-0">
                  {/* Join Huddle button ONLY for non-members who are not owners */}
                  {!isMember && !isOwner && (
                    <button
                      type="button"
                      onClick={handleJoinLeave}
                      className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow shadow-xs transition cursor-pointer"
                    >
                      Join Huddle
                    </button>
                  )}

                  {/* Invite Button */}
                  {isMember && (
                    <button
                      type="button"
                      onClick={() => setIsInviteModalOpen(true)}
                      className="px-3 py-1.5 text-xs font-bold rounded-xl bg-[#FAF7F0] hover:bg-[#DCE7F7] dark:bg-[#FAF7F0] dark:hover:bg-[#1E2E5C] text-[#174F4B] flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Huddle Invite</span>
                    </button>
                  )}

                  {/* Members Button */}
                  <button
                    type="button"
                    onClick={() => setIsMembersModalOpen(true)}
                    className="p-2 rounded-xl border border-[#E3DDD0] hover:bg-gray-50 dark:hover:bg-[#FAF7F0] text-[#48565C] transition cursor-pointer"
                    title="Huddle Members"
                  >
                    <Users className="h-4 w-4" />
                  </button>

                  {/* Mute Notifications Toggle */}
                  {isMember && (
                    <button
                      type="button"
                      onClick={handleToggleMute}
                      className="p-2 rounded-xl border border-[#E3DDD0] hover:bg-gray-50 dark:hover:bg-[#FAF7F0] text-[#48565C] transition cursor-pointer"
                      title={community.isMuted ? 'Unmute Notifications' : 'Mute Notifications'}
                    >
                      {community.isMuted ? (
                        <BellOff className="h-4 w-4 text-amber-500" />
                      ) : (
                        <Bell className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {/* Edit Huddle Settings (Owner only) */}
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="p-2 rounded-xl border border-[#E3DDD0] hover:bg-gray-50 dark:hover:bg-[#FAF7F0] text-[#48565C] transition cursor-pointer"
                      title="Huddle Details & Settings"
                    >
                      <Settings className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Description */}
              {community.description && (
                <p className="text-xs text-[#48565C] leading-relaxed max-w-3xl break-words">
                  {community.description}
                </p>
              )}
            </div>

            {/* TWO GROUP SPACES: HUDDLE BOARD & HUDDLE CHAT */}
            <div className="flex border-t border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0]">
              {/* Huddle Board */}
              <button
                type="button"
                onClick={() => setGroupType('announcement')}
                className={`flex-1 py-3 px-4 text-xs font-bold flex items-center justify-center gap-2 border-b-2 transition cursor-pointer ${
                  groupType === 'announcement'
                    ? 'border-[#174F4B] text-[#174F4B] bg-[#FAF7F0]'
                    : 'border-transparent text-[#48565C] hover:text-[#263746] dark:hover:text-[#174F4B]'
                }`}
              >
                <Megaphone className="h-4 w-4 text-amber-500" />
                <span>📢 Huddle Board</span>
                {community.unreadAnnouncementsCount && community.unreadAnnouncementsCount > 0 ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#174F4B] text-white">
                    {community.unreadAnnouncementsCount}
                  </span>
                ) : null}
              </button>

              {/* Huddle Chat */}
              <button
                type="button"
                onClick={() => setGroupType('discussion')}
                className={`flex-1 py-3 px-4 text-xs font-bold flex items-center justify-center gap-2 border-b-2 transition cursor-pointer ${
                  groupType === 'discussion'
                    ? 'border-[#174F4B] text-[#174F4B] bg-[#FAF7F0]'
                    : 'border-transparent text-[#48565C] hover:text-[#263746] dark:hover:text-[#174F4B]'
                }`}
              >
                <MessageSquare className="h-4 w-4 text-blue-500" />
                <span>💬 Huddle Chat</span>
                {community.unreadDiscussionsCount && community.unreadDiscussionsCount > 0 ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#174F4B] text-white">
                    {community.unreadDiscussionsCount}
                  </span>
                ) : null}
              </button>
            </div>
          </div>

          {/* MESSAGES CONTAINER */}
          <div className="bg-[#FAF7F0] border border-[#E3DDD0] rounded-2xl sm:rounded-3xl shadow-xs overflow-hidden flex flex-col min-h-[420px] h-[calc(100dvh-16rem)] sm:h-auto sm:min-h-[520px] sm:max-h-[750px] min-w-0">
            {/* Top Toolbar: Search & Info */}
            <div className="px-4 py-2.5 border-b border-[#E3DDD0] bg-[#FAFBFD] dark:bg-[#FAF7F0] flex items-center justify-between gap-3 shrink-0 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-bold text-[#263746] truncate">
                  {groupType === 'announcement' ? 'Huddle Board – Announcements' : 'Huddle Chat – Group Discussion'}
                </span>
                <span className="text-[10px] text-[#48565C] shrink-0">
                  ({Array.isArray(posts) ? posts.length : 0}{' '}
                  {Array.isArray(posts) && posts.length === 1 ? 'message' : 'messages'})
                </span>
              </div>

              {/* Search Toggle */}
              <div className="flex items-center gap-2 shrink-0">
                {isSearching ? (
                  <div className="flex items-center gap-1.5 bg-[#FAF7F0] px-2.5 py-1 rounded-xl border border-[#E3DDD0]">
                    <Search className="h-3 w-3 text-[#48565C]" />
                    <input
                      type="text"
                      placeholder="Search messages..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && loadMessages()}
                      className="text-xs bg-transparent text-[#263746] focus:outline-none w-28 sm:w-44"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setIsSearching(false);
                        loadMessages();
                      }}
                      className="text-[#48565C] hover:text-[#263746]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsSearching(true)}
                    className="p-1.5 rounded-lg text-[#48565C] hover:bg-gray-100 dark:hover:bg-[#1E293B] transition"
                    title="Search messages"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Highlights Strip (Pinned Messages) */}
            {Array.isArray(highlightPosts) && highlightPosts.length > 0 && (
              <div className="bg-[#FAF7F0]/70 dark:bg-[#FAF7F0]/80 px-4 py-2 border-b border-[#E3DDD0] flex items-center justify-between text-xs text-[#174F4B] shrink-0 min-w-0">
                <div className="flex items-center gap-2 overflow-hidden min-w-0">
                  <Star className="h-3.5 w-3.5 shrink-0 fill-current text-amber-500" />
                  <span className="font-bold shrink-0">Highlights:</span>
                  <p className="truncate text-[11px] text-[#263746] min-w-0">
                    {highlightPosts[highlightPosts.length - 1]?.content}
                  </p>
                </div>
                <span className="text-[10px] text-[#48565C] shrink-0 ml-2">
                  {highlightPosts.length} highlighted
                </span>
              </div>
            )}

            {/* Huddle Board Guard Banner for regular members */}
            {groupType === 'announcement' && !canPostHuddleBoard && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/50 px-4 py-2 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2 shrink-0">
                <Megaphone className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>Huddle Board:</strong> Only the Huddle Owner and authorized Guardians can publish announcements. All members can read and react.
                </span>
              </div>
            )}

            {/* Discussion Paused Banner */}
            {groupType === 'discussion' && community.allowMemberDiscussions === false && !isOwner && (
              <div className="bg-blue-50 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-900/50 px-4 py-2 text-xs text-blue-800 dark:text-blue-300 flex items-center gap-2 shrink-0">
                <ShieldAlert className="h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  The Huddle Owner has temporarily paused new messages in Huddle Chat.
                </span>
              </div>
            )}

            {/* Message Feed */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 bg-[#FAFBFD]/40 dark:bg-[#F5F0E6]/30 min-w-0">
              {postsLoading ? (
                <div className="py-16 text-center text-xs text-[#48565C]">Loading messages...</div>
              ) : !Array.isArray(posts) || posts.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="h-12 w-12 rounded-2xl bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] flex items-center justify-center mx-auto mb-2">
                    {groupType === 'announcement' ? (
                      <Megaphone className="h-6 w-6" />
                    ) : (
                      <MessageSquare className="h-6 w-6" />
                    )}
                  </div>
                  <h3 className="text-xs font-bold text-[#263746]">
                    {groupType === 'announcement'
                      ? 'No announcements published on Huddle Board yet'
                      : 'No messages yet in Huddle Chat'}
                  </h3>
                  <p className="text-[11px] text-[#48565C] mt-1 max-w-sm mx-auto">
                    {groupType === 'announcement'
                      ? 'The Huddle Owner and Guardians will publish official updates here.'
                      : 'Be the first to say hello and start the conversation!'}
                  </p>
                </div>
              ) : (
                posts.map((post) => {
                  const isOwn = post.author?._id === currentUserId;
                  const isMenuOpen = activeMenuPostId === post._id;
                  const isReactionPickerOpen = activeReactionPostId === post._id;

                  return (
                    <div
                      key={post._id}
                      id={`post-${post._id}`}
                      className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'} group relative min-w-0`}
                    >
                      {/* Sender Info */}
                      {!isOwn && (
                        <div className="flex items-center gap-1.5 mb-1 ml-1 min-w-0">
                          <img
                            src={
                              post.author?.avatar
                                ? getMediaUrl(post.author.avatar)
                                : getDefaultAvatar(post.author?.name || 'User')
                            }
                            alt={post.author?.name || 'User'}
                            className="h-4 w-4 rounded-full object-cover shrink-0"
                          />
                          <span className="text-[11px] font-bold text-[#263746] truncate">
                            {post.author?.name || post.author?.username}
                          </span>
                          {post.author?._id === community.creator?._id && (
                            <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300">
                              Huddle Owner
                            </span>
                          )}
                        </div>
                      )}

                      {/* Bubble Wrapper */}
                      <div className="flex items-end gap-1.5 max-w-[90%] sm:max-w-[75%] min-w-0">
                        <div
                          className={`rounded-2xl p-3 shadow-xs relative transition min-w-0 max-w-full ${
                            isOwn
                              ? 'bg-[#174F4B] text-white rounded-br-xs'
                              : 'bg-white dark:bg-[#1E293B] text-[#263746] border border-[#E3DDD0] rounded-bl-xs'
                          }`}
                        >
                          {/* Highlights Indicator */}
                          {post.isPinned && (
                            <div className="flex items-center gap-1 text-[10px] font-bold mb-1 opacity-90 text-amber-300 dark:text-amber-400">
                              <Star className="h-3 w-3 fill-current" /> Highlighted
                            </div>
                          )}

                          {/* Reply Quote Banner */}
                          {post.replyTo && typeof post.replyTo === 'object' && (
                            <div
                              onClick={() => {
                                const target = document.getElementById(`post-${post.replyTo?._id}`);
                                target?.scrollIntoView({ behavior: 'smooth' });
                              }}
                              className={`mb-2 p-2 rounded-xl text-[11px] border-l-2 cursor-pointer transition min-w-0 ${
                                isOwn
                                  ? 'bg-[#1357C4] border-white/70 text-[#263746]/90 hover:bg-[#1048A3]'
                                  : 'bg-[#F1F5F9] dark:bg-[#FAF7F0] border-[#174F4B] text-[#48565C] hover:bg-[#E2E8F0]'
                              }`}
                            >
                              <span className="font-bold block truncate">
                                {post.replyTo.author?.name || 'Reply'}
                              </span>
                              <span className="truncate block opacity-80">
                                {post.replyTo.content}
                              </span>
                            </div>
                          )}

                          {/* Media attachments */}
                          {post.mediaUrl && (
                            <div className="mb-2 rounded-xl overflow-hidden max-w-full">
                              {post.mediaType === 'image' && (
                                <img
                                  src={getMediaUrl(post.mediaUrl)}
                                  alt="Attachment"
                                  className="max-h-64 w-full object-cover rounded-xl"
                                />
                              )}
                              {post.mediaType === 'video' && (
                                <video
                                  src={getMediaUrl(post.mediaUrl)}
                                  controls
                                  className="max-h-64 w-full rounded-xl bg-black"
                                />
                              )}
                              {post.mediaType === 'audio' && (
                                <div className="p-2 bg-black/10 dark:bg-black/30 rounded-xl flex items-center gap-2 max-w-full">
                                  <Volume2 className="h-4 w-4 shrink-0" />
                                  <audio
                                    src={getMediaUrl(post.mediaUrl)}
                                    controls
                                    className="w-full h-8"
                                  />
                                </div>
                              )}
                              {post.mediaType === 'document' && (
                                <a
                                  href={getMediaUrl(post.mediaUrl)}
                                  download={post.fileName || 'file'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={`p-2.5 rounded-xl flex items-center gap-2.5 transition max-w-full ${
                                    isOwn
                                      ? 'bg-white/20 text-[#263746] hover:bg-white/30'
                                      : 'bg-[#FAF7F0] text-[#263746] hover:bg-[#FAF7F0]'
                                  }`}
                                >
                                  <FileText className="h-6 w-6 shrink-0 text-[#174F4B]" />
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold truncate">
                                      {post.fileName || 'Document File'}
                                    </p>
                                    {post.fileSize && (
                                      <p className="text-[10px] opacity-75">
                                        {(post.fileSize / 1024).toFixed(1)} KB
                                      </p>
                                    )}
                                  </div>
                                  <Download className="h-4 w-4 shrink-0 opacity-80" />
                                </a>
                              )}
                            </div>
                          )}

                          {/* Message Content */}
                          <p className="text-xs leading-relaxed whitespace-pre-wrap break-words">
                            {post.content}
                          </p>

                          {/* Timestamp & Status */}
                          <div
                            className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                              isOwn ? 'text-white/80' : 'text-[#48565C]'
                            }`}
                          >
                            {post.isEdited && <span className="italic mr-1">edited</span>}
                            <span>
                              {new Date(post.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isOwn && <CheckCheck className="h-3 w-3 text-[#263746]/90" />}
                          </div>
                        </div>

                        {/* Quick Action Trigger Button */}
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition shrink-0 pb-1">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveReactionPostId(
                                isReactionPickerOpen ? null : post._id
                              )
                            }
                            className="p-1 rounded-full text-[#48565C] hover:bg-gray-200 dark:hover:bg-[#1E293B] cursor-pointer"
                            title="React"
                          >
                            <Smile className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setActiveMenuPostId(isMenuOpen ? null : post._id)
                            }
                            className="p-1 rounded-full text-[#48565C] hover:bg-gray-200 dark:hover:bg-[#1E293B] cursor-pointer"
                            title="More"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Emoji Picker Popup */}
                      {isReactionPickerOpen && (
                        <div className="z-20 mt-1 flex items-center gap-1 bg-white dark:bg-[#1E293B] p-1.5 rounded-2xl shadow-xl border border-[#E3DDD0]">
                          {EMOJI_LIST.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleToggleReaction(post._id, em)}
                              className="h-7 w-7 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-[#FAF7F0] flex items-center justify-center transition cursor-pointer hover:scale-125"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* Reactions Display Row */}
                      {post.reactions && Array.isArray(post.reactions) && post.reactions.length > 0 && (
                        <div className="flex items-center gap-1 mt-1 flex-wrap">
                          {Array.from(
                            new Set(post.reactions.map((r) => r.emoji))
                          ).map((emoji) => {
                            const count = post.reactions.filter((r) => r.emoji === emoji).length;
                            const hasReacted = post.reactions.some(
                              (r) => r.emoji === emoji && r.user?._id === currentUserId
                            );
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => handleToggleReaction(post._id, emoji)}
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 border transition cursor-pointer ${
                                  hasReacted
                                    ? 'bg-[#FAF7F0] border-[#174F4B] text-[#174F4B] dark:bg-[#FAF7F0] dark:border-[#174F4B] dark:text-[#174F4B]'
                                    : 'bg-white dark:bg-[#1E293B] border-[#E3DDD0] text-[#48565C]'
                                }`}
                              >
                                <span>{emoji}</span>
                                <span className="text-[10px]">{count}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* Context Menu Dropdown */}
                      {isMenuOpen && (
                        <div className="z-30 mt-1 w-44 bg-white dark:bg-[#1E293B] rounded-2xl shadow-xl border border-[#E3DDD0] py-1 text-xs text-[#263746]">
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingTo(post);
                              setActiveMenuPostId(null);
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                          >
                            <Reply className="h-3.5 w-3.5 text-blue-500" /> Reply
                          </button>

                          <button
                            type="button"
                            onClick={() => handleCopyText(post.content)}
                            className="w-full text-left px-3 py-1.5 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                          >
                            <Copy className="h-3.5 w-3.5 text-gray-500" /> Copy Text
                          </button>

                          {/* Highlight Toggle (Owner / Guardian) */}
                          {(isOwner || isGuardian) && (
                            <button
                              type="button"
                              onClick={() => handleToggleHighlight(post._id)}
                              className="w-full text-left px-3 py-1.5 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                            >
                              <Star className="h-3.5 w-3.5 text-amber-500" />
                              {post.isPinned ? 'Remove Highlight' : 'Highlight Message'}
                            </button>
                          )}

                          {/* Edit (Own message) */}
                          {isOwn && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPost(post);
                                setEditText(post.content);
                                setActiveMenuPostId(null);
                              }}
                              className="w-full text-left px-3 py-1.5 hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center gap-2"
                            >
                              <Edit2 className="h-3.5 w-3.5 text-[#48565C]" /> Edit Message
                            </button>
                          )}

                          {/* Delete (Own message or Owner/Guardian) */}
                          {(isOwn || isOwner || isGuardian) && (
                            <button
                              type="button"
                              onClick={() => handleDeletePost(post._id)}
                              className="w-full text-left px-3 py-1.5 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 flex items-center gap-2 font-semibold"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Delete
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Edit Message Bar */}
            {editingPost && (
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border-t border-amber-200 dark:border-amber-900/50 flex items-center justify-between gap-3 shrink-0">
                <div className="flex-1 min-w-0">
                  <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 block mb-1">
                    Editing Message:
                  </span>
                  <input
                    type="text"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveEdit()}
                    className="w-full px-3 py-1.5 text-xs rounded-xl border border-amber-300 dark:border-amber-700 bg-[#FAF7F0] text-[#263746]"
                    autoFocus
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0 pt-4">
                  <button
                    type="button"
                    onClick={() => setEditingPost(null)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#48565C]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    className="px-3.5 py-1.5 bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow text-xs font-bold rounded-xl shadow-xs"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Replying Banner */}
            {replyingTo && (
              <div className="px-4 py-2 bg-[#FAF7F0] dark:bg-[#FAF7F0] border-t border-[#E3DDD0] flex items-center justify-between shrink-0 min-w-0">
                <div className="flex items-center gap-2 overflow-hidden text-xs text-[#174F4B] min-w-0">
                  <Reply className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-bold shrink-0">Replying to {replyingTo.author?.name}:</span>
                  <span className="truncate text-[#48565C]">
                    {replyingTo.content}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingTo(null)}
                  className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746] shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Selected File / Audio Preview Banner */}
            {selectedFile && (
              <div className="px-4 py-2 bg-[#FAF7F0] border-t border-[#E3DDD0] flex items-center justify-between shrink-0 min-w-0">
                <div className="flex items-center gap-2 overflow-hidden text-xs min-w-0">
                  {fileType === 'image' && <ImageIcon className="h-4 w-4 text-[#174F4B] shrink-0" />}
                  {fileType === 'audio' && <Volume2 className="h-4 w-4 text-[#174F4B] shrink-0" />}
                  {fileType === 'document' && <FileText className="h-4 w-4 text-amber-500 shrink-0" />}
                  <span className="font-bold text-[#263746] truncate">
                    {selectedFile.name}
                  </span>
                  <span className="text-[10px] text-[#48565C] shrink-0">
                    ({(selectedFile.size / 1024).toFixed(0)} KB)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={clearSelectedFile}
                  className="text-[#48565C] hover:text-red-500 shrink-0 ml-2"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* MESSAGE COMPOSER FOOTER */}
            {(groupType === 'announcement' ? canPostHuddleBoard : canPostHuddleChat) ? (
              <form
                onSubmit={handleSendMessage}
                className="p-3 bg-[#FAF7F0] border-t border-[#E3DDD0] flex items-center gap-2 shrink-0 relative min-w-0"
              >
                {/* Emoji button */}
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                    className="p-2 rounded-xl text-[#48565C] hover:bg-gray-100 dark:hover:bg-[#FAF7F0] transition cursor-pointer"
                    title="Insert emoji"
                  >
                    <Smile className="h-4 w-4" />
                  </button>

                  {showEmojiPicker && (
                    <div className="absolute bottom-10 left-0 z-30 flex items-center gap-1 bg-white dark:bg-[#1E293B] p-2 rounded-2xl shadow-2xl border border-[#E3DDD0]">
                      {EMOJI_LIST.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            setMessageText((prev) => prev + em);
                            setShowEmojiPicker(false);
                          }}
                          className="h-7 w-7 text-sm rounded-lg hover:bg-gray-100 dark:hover:bg-[#FAF7F0] flex items-center justify-center cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* File Attachment Triggers */}
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2 rounded-xl text-[#48565C] hover:bg-gray-100 dark:hover:bg-[#FAF7F0] transition cursor-pointer"
                    title="Photo / Video"
                  >
                    <ImageIcon className="h-4 w-4" />
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*,video/*"
                    onChange={(e) => handleFileSelect(e, 'image')}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => docInputRef.current?.click()}
                    className="p-2 rounded-xl text-[#48565C] hover:bg-gray-100 dark:hover:bg-[#FAF7F0] transition cursor-pointer"
                    title="Document / File"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <input
                    ref={docInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.zip"
                    onChange={(e) => handleFileSelect(e, 'document')}
                    className="hidden"
                  />
                </div>

                {/* Recording indicator vs Text Input */}
                {isRecording ? (
                  <div className="flex-1 flex items-center justify-between px-3 py-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-2xl min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold text-red-600 dark:text-red-400 min-w-0">
                      <span className="h-2 w-2 rounded-full bg-red-600 animate-pulse shrink-0" />
                      <span className="truncate">Recording voice note... ({recordingSeconds}s)</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={cancelRecording}
                        className="text-xs text-[#48565C] hover:text-red-600"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="px-2.5 py-1 bg-red-600 text-white rounded-xl text-xs font-bold flex items-center gap-1"
                      >
                        <Square className="h-3 w-3 fill-current" /> Stop
                      </button>
                    </div>
                  </div>
                ) : (
                  <input
                    type="text"
                    placeholder={
                      groupType === 'announcement'
                        ? 'Publish an announcement on Huddle Board...'
                        : 'Write a message in Huddle Chat...'
                    }
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    className="flex-1 px-4 py-2 text-xs rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] focus:outline-none focus:border-[#174F4B] min-w-0"
                  />
                )}

                {/* Voice Note Button */}
                {!isRecording && !messageText.trim() && !selectedFile && (
                  <button
                    type="button"
                    onClick={startRecording}
                    className="p-2 rounded-xl text-[#48565C] hover:bg-gray-100 dark:hover:bg-[#FAF7F0] transition cursor-pointer shrink-0"
                    title="Record Voice Message"
                  >
                    <Mic className="h-4 w-4" />
                  </button>
                )}

                {/* Send Button */}
                <button
                  type="submit"
                  disabled={isSending || (!messageText.trim() && !selectedFile)}
                  className="p-2.5 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow shadow-xs transition cursor-pointer disabled:opacity-40 shrink-0"
                  title="Send Message"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            ) : (
              <div className="p-3 bg-[#FAFBFD] dark:bg-[#FAF7F0] border-t border-[#E3DDD0] text-center text-xs text-[#48565C]">
                {groupType === 'announcement'
                  ? 'Only the Huddle Owner and authorized Guardians can publish announcements on Huddle Board.'
                  : !isMember
                  ? 'Join this Huddle to participate in Huddle Chat.'
                  : 'Huddle Chat discussions are currently paused by the Huddle Owner.'}
              </div>
            )}
          </div>
        </main>
      </div>

      <MobileBottomNav />

      {/* MODALS */}
      {isEditModalOpen && community && (
        <EditCommunityModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          community={community}
          onCommunityUpdated={(updated) => {
            setCommunity(updated);
          }}
        />
      )}

      {isInviteModalOpen && community && (
        <InviteMembersModal
          isOpen={isInviteModalOpen}
          onClose={() => setIsInviteModalOpen(false)}
          community={community}
          isAdmin={isOwner}
          onInviteCodeChanged={(newCode) => {
            setCommunity((prev) => (prev ? { ...prev, inviteCode: newCode } : prev));
          }}
        />
      )}

      {isMembersModalOpen && community && (
        <MemberManagementModal
          isOpen={isMembersModalOpen}
          onClose={() => setIsMembersModalOpen(false)}
          community={community}
          isAdmin={isOwner}
          onMemberCountChanged={(newCount) => {
            setCommunity((prev) => (prev ? { ...prev, membersCount: newCount } : prev));
          }}
        />
      )}
    </div>
  );
}

export default function CommunityHubPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F0E6] flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#174F4B] border-t-transparent" />
        </div>
      }
    >
      <CommunityHubContent />
    </Suspense>
  );
}