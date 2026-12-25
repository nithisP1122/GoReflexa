'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
  X,
  Plus,
  MapPin,
  Sparkles,
  CheckCircle2,
  UploadCloud,
  Users,
  Lock,
  UserCheck,
  Image as ImageIcon,
  Video as VideoIcon,
  StickyNote,
  Mic,
  Square,
  Radio,
  Camera,
  CalendarClock,
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Target,
  Check,
  Share2,
  SlidersHorizontal,
  Eye,
  Tag,
} from 'lucide-react';
import { socialService, Post } from '../../services/socialService';
import { habitService } from '../../services/habitService';
import { friendService, FriendItem } from '../../services/friendService';
import { storyService, StoryItem } from '../../services/storyService';
import { Habit } from '../../types';
import { CameraCaptureModal, CameraCaptureResult } from '../camera/CameraCaptureModal';
import { PostMediaEditorStage, PostDraftMediaItem } from './PostMediaEditorStage';
import { optimizeChatImage } from '../../utils/imageUploadOptimizer';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';
import {
  createDefaultEditState,
  PostMediaEditState,
  renderTextPostToStoryFile,
} from '../../utils/postMediaEditor';
import { useAuth } from '../../context/AuthContext';

export type CreatePostType = 'photo' | 'video' | 'note' | 'voice' | 'live';
type CreatorMode = 'media' | 'live' | 'note' | 'voice';
type CreatorStage = 'select' | 'edit' | 'details' | 'published';
type PrivacyChoice = 'friends' | 'private' | 'custom';

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (newPost: Post) => void;
  initialPostType?: CreatePostType;
}

const NOTE_MOOD_OPTIONS = ['', '🔥', '💪', '🎯', '✨', '📚', '🧘', '🚀'];

function mapInitialTypeToMode(t: CreatePostType): CreatorMode {
  if (t === 'note') return 'note';
  if (t === 'voice') return 'voice';
  if (t === 'live') return 'live';
  return 'media';
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
  initialPostType = 'photo',
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();

  const [stage, setStage] = useState<CreatorStage>('select');
  const [mode, setMode] = useState<CreatorMode>(mapInitialTypeToMode(initialPostType));
  const [mediaItems, setMediaItems] = useState<PostDraftMediaItem[]>([]);
  const [selectedPreviewIndex, setSelectedPreviewIndex] = useState(0);
  const [selectedMomentIds, setSelectedMomentIds] = useState<string[]>([]);
  const [recentMoments, setRecentMoments] = useState<StoryItem[]>([]);
  const [momentsLoading, setMomentsLoading] = useState(false);
  const [pickingMomentId, setPickingMomentId] = useState<string | null>(null);

  // Voice recording state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Note & Post Details state
  const [noteMood, setNoteMood] = useState('');
  const [caption, setCaption] = useState('');
  const [selectedHabitId, setSelectedHabitId] = useState<string>('');
  const [userHabits, setUserHabits] = useState<Habit[]>([]);
  const [friends, setFriends] = useState<FriendItem[]>([]);
  const [taggedFriendIds, setTaggedFriendIds] = useState<string[]>([]);
  const [showTagPicker, setShowTagPicker] = useState(false);
  const [showHabitPicker, setShowHabitPicker] = useState(false);
  const [showLocationInput, setShowLocationInput] = useState(false);
  const [showAddMediaChooser, setShowAddMediaChooser] = useState(false);
  const [showAllMoments, setShowAllMoments] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [location, setLocation] = useState('');
  const [privacy, setPrivacy] = useState<PrivacyChoice>('friends');
  const [customAudienceIds, setCustomAudienceIds] = useState<string[]>([]);
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledDateTime, setScheduledDateTime] = useState('');

  // Status & Published Story Share state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedPost, setPublishedPost] = useState<Post | null>(null);
  const [storySharing, setStorySharing] = useState(false);
  const [storyShared, setStoryShared] = useState(false);
  const [storyError, setStoryError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioFileInputRef = useRef<HTMLInputElement>(null);

  const stopVoiceRecordingTracks = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      voiceStreamRef.current = null;
    }
    setIsRecordingVoice(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    setMode(mapInitialTypeToMode(initialPostType));
    setStage('select');
    setError(null);
    setPublishedPost(null);
    setStoryShared(false);
    setStoryError(null);

    habitService
      .getMyHabits()
      .then((res: any) => {
        if (res?.success && res?.data) setUserHabits(res.data.habits || []);
      })
      .catch(() => {});

    friendService
      .getFriends()
      .then((res: any) => {
        const list = Array.isArray(res) ? res : res?.data || res?.friends || [];
        setFriends(Array.isArray(list) ? list : []);
      })
      .catch(() => {});

    setMomentsLoading(true);
    storyService
      .getMyStories()
      .then((res: any) => {
        const list = res?.data?.stories || res?.stories || [];
        setRecentMoments(Array.isArray(list) ? list.slice(0, 9) : []);
      })
      .catch(() => setRecentMoments([]))
      .finally(() => setMomentsLoading(false));

    return () => {
      stopVoiceRecordingTracks();
    };
  }, [isOpen, initialPostType]);

  if (!isOpen) return null;

  const createDraftItemFromFile = (
    file: File,
    kind: 'image' | 'video' | 'audio',
    existingId?: string
  ): PostDraftMediaItem => {
    const url = URL.createObjectURL(file);
    return {
      id: existingId || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      originalFile: file,
      previewUrl: url,
      originalPreviewUrl: url,
      kind,
      edit: createDefaultEditState(0),
    };
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files).slice(0, Math.max(0, 10 - mediaItems.length));
    const added: PostDraftMediaItem[] = [];

    for (const f of files) {
      if (f.type.startsWith('video/')) {
        added.push(createDraftItemFromFile(f, 'video'));
      } else if (f.type.startsWith('image/')) {
        added.push(createDraftItemFromFile(f, 'image'));
      } else if (f.type.startsWith('audio/')) {
        added.push(createDraftItemFromFile(f, 'audio'));
      }
    }

    if (added.length > 0) {
      setMediaItems((prev) => [...prev, ...added].slice(0, 10));
      setError(null);
    } else {
      setError('Unsupported media format. Please choose images, videos, or audio.');
    }
    e.target.value = '';
  };

  const handleCameraConfirm = (result: CameraCaptureResult) => {
    setIsCameraOpen(false);
    setError(null);
    const kind = result.mediaType === 'video' ? 'video' : 'image';
    const item = createDraftItemFromFile(result.file, kind);
    setMediaItems((prev) => [...prev, item].slice(0, 10));
  };

  const handleToggleMoment = async (story: StoryItem) => {
    const momentKey = `moment-${story._id}`;
    const alreadyIdx = selectedMomentIds.indexOf(story._id);
    if (alreadyIdx !== -1) {
      setSelectedMomentIds((prev) => prev.filter((id) => id !== story._id));
      setMediaItems((prev) => {
        const target = prev.find((m) => m.id === momentKey);
        if (target?.previewUrl.startsWith('blob:')) URL.revokeObjectURL(target.previewUrl);
        return prev.filter((m) => m.id !== momentKey);
      });
      return;
    }

    if (mediaItems.length >= 10) {
      setError('Maximum 10 media attachments per post.');
      return;
    }

    try {
      setPickingMomentId(story._id);
      setError(null);
      const url = getMediaUrl(story.mediaUrl);
      const res = await fetch(url);
      if (!res.ok) throw new Error('Unable to load moment media');
      const blob = await res.blob();
      const ext = story.mediaType === 'video' ? 'mp4' : 'jpg';
      const file = new File([blob], `moment-${story._id}.${ext}`, {
        type: blob.type || (story.mediaType === 'video' ? 'video/mp4' : 'image/jpeg'),
      });
      const draft = createDraftItemFromFile(
        file,
        story.mediaType === 'video' ? 'video' : 'image',
        momentKey
      );
      setSelectedMomentIds((prev) => [...prev, story._id]);
      setMediaItems((prev) => [...prev, draft].slice(0, 10));
    } catch (err: any) {
      setError(err?.message || 'Could not attach selected moment.');
    } finally {
      setPickingMomentId(null);
    }
  };

  const handleStartVoiceRecord = async () => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording is unavailable in this browser. Upload an audio file instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) voiceChunksRef.current.push(evt.data);
      };
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'audio/webm';
        const blob = new Blob(voiceChunksRef.current, { type: mime });
        if (blob.size > 0) {
          const ext = mime.includes('mp4') ? 'm4a' : 'webm';
          const audioFile = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mime });
          const voiceDraft = createDraftItemFromFile(audioFile, 'audio');
          setMediaItems((prev) => [...prev.filter((m) => m.kind !== 'audio'), voiceDraft]);
        }
        stopVoiceRecordingTracks();
      };

      setVoiceSeconds(0);
      setIsRecordingVoice(true);
      voiceTimerRef.current = setInterval(() => {
        setVoiceSeconds((s) => s + 1);
      }, 1000);
      recorder.start();
    } catch (err: any) {
      stopVoiceRecordingTracks();
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission denied. Enable microphone access to record a Voice post.'
          : err?.message || 'Could not start voice recording.'
      );
    }
  };

  const handleStopVoiceRecord = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      stopVoiceRecordingTracks();
    }
  };

  const handleRemoveMediaItem = (id: string) => {
    setMediaItems((prev) => {
      const item = prev.find((m) => m.id === id);
      if (item) {
        if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
        if (item.originalPreviewUrl !== item.previewUrl && item.originalPreviewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(item.originalPreviewUrl);
        }
      }
      return prev.filter((m) => m.id !== id);
    });
    if (id.startsWith('moment-')) {
      const rawId = id.replace('moment-', '');
      setSelectedMomentIds((prev) => prev.filter((mid) => mid !== rawId));
    }
  };

  const handleUpdateItemEdit = (id: string, patch: Partial<PostMediaEditState>) => {
    setMediaItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, edit: { ...item.edit, ...patch } } : item))
    );
  };

  const handleUpdateBakedMedia = (id: string, file: File, previewUrl: string) => {
    setMediaItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (
          item.previewUrl !== item.originalPreviewUrl &&
          item.previewUrl.startsWith('blob:')
        ) {
          URL.revokeObjectURL(item.previewUrl);
        }
        return { ...item, file, previewUrl };
      })
    );
  };

  const handleStage1Next = () => {
    setError(null);
    if (mode === 'note') {
      if (!caption.trim()) {
        setError('Please write your note before continuing.');
        return;
      }
      setStage('details');
      return;
    }
    if (mode === 'voice') {
      if (mediaItems.filter((m) => m.kind === 'audio').length === 0) {
        setError('Record or upload a voice note first.');
        return;
      }
      setStage('edit');
      return;
    }
    if (mediaItems.length > 0) {
      setStage('edit');
    } else {
      // Allow text-only caption flow directly in Details if user skips media selection
      setStage('details');
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedCaption = caption.trim();
    const finalCaption = mode === 'note' && noteMood ? `${noteMood} ${trimmedCaption}` : trimmedCaption;

    if (mode === 'note' && !finalCaption) {
      setError('Please write your note before posting.');
      return;
    }
    if (mediaItems.length === 0 && !finalCaption) {
      setError('Please attach media or write a caption before posting.');
      return;
    }
    if (privacy === 'custom' && customAudienceIds.length === 0) {
      setError('Select at least one friend for Custom privacy.');
      return;
    }

    let scheduledIso: string | undefined;
    if (isScheduled) {
      if (!scheduledDateTime) {
        setError('Please pick a date and time for your scheduled post.');
        return;
      }
      const d = new Date(scheduledDateTime);
      if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now() + 60_000) {
        setError('Scheduled time must be at least 1 minute in the future.');
        return;
      }
      scheduledIso = d.toISOString();
    }

    try {
      setIsSubmitting(true);
      const formData = new FormData();

      const resolvedType =
        mode === 'note'
          ? 'note'
          : mode === 'voice' || mediaItems.some((m) => m.kind === 'audio')
          ? 'voice'
          : mode === 'live'
          ? 'live'
          : mediaItems.some((m) => m.kind === 'video')
          ? 'video'
          : 'photo';

      formData.append('postType', resolvedType);
      formData.append('caption', finalCaption);
      formData.append('visibility', privacy);
      if (location.trim()) formData.append('location', location.trim());
      if (selectedHabitId) formData.append('habitRef', selectedHabitId);
      if (taggedFriendIds.length > 0) {
        formData.append('taggedUsers', JSON.stringify(taggedFriendIds));
      }
      if (privacy === 'custom' && customAudienceIds.length > 0) {
        formData.append('customAudience', JSON.stringify(customAudienceIds));
      }
      if (scheduledIso) {
        formData.append('scheduledAt', scheduledIso);
      }

      if (mode !== 'note' && mediaItems.length > 0) {
        const mediaMeta = mediaItems.map((m) => ({
          trimStartSec: m.edit.trimStartSec,
          trimEndSec: m.edit.trimEndSec,
        }));
        formData.append('mediaMeta', JSON.stringify(mediaMeta));

        for (const entry of mediaItems) {
          if (entry.kind === 'image') {
            const optimized = await optimizeChatImage(entry.file, {
              maxDimension: 1440,
              quality: 0.86,
            });
            formData.append('media', optimized.file);
          } else {
            formData.append('media', entry.file);
          }
        }
      }

      const res = await socialService.createPost(formData);
      if (res?.success && res?.data?.post) {
        const created: Post = res.data.post;
        setPublishedPost(created);
        onPostCreated(created);
        setStage('published');
      } else {
        setError(res?.message || 'Failed to publish post.');
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to publish post.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShareToStory = async () => {
    if (!publishedPost || storyShared || storySharing) return;
    setStorySharing(true);
    setStoryError(null);
    try {
      const formData = new FormData();
      const visualItem = mediaItems.find((m) => m.kind === 'image' || m.kind === 'video');
      if (visualItem) {
        formData.append('media', visualItem.file);
      } else {
        const linkedHabit = userHabits.find((h) => h._id === selectedHabitId);
        const cardFile = await renderTextPostToStoryFile({
          caption: publishedPost.caption || caption,
          label: mode === 'voice' ? 'Voice Reflection' : 'GoReflexa Milestone',
          habitName: linkedHabit?.name,
          authorName: user?.username,
        });
        formData.append('media', cardFile);
      }
      if (publishedPost.caption) {
        formData.append('caption', publishedPost.caption.slice(0, 220));
      }

      await storyService.createStory(formData);
      setStoryShared(true);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('goreflexa_moment_updated'));
      }
    } catch (err: any) {
      setStoryError(err?.response?.data?.message || err?.message || 'Could not share to Story.');
    } finally {
      setStorySharing(false);
    }
  };

  const handleViewOnFeed = () => {
    const targetId = publishedPost?._id;
    handleClose();
    if (pathname !== '/feed') {
      router.push(targetId ? `/feed#post-${targetId}` : '/feed');
    } else if (targetId && typeof document !== 'undefined') {
      setTimeout(() => {
        document.getElementById(`post-${targetId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
    }
  };

  const handleClose = () => {
    stopVoiceRecordingTracks();
    mediaItems.forEach((item) => {
      if (item.previewUrl.startsWith('blob:')) URL.revokeObjectURL(item.previewUrl);
      if (item.originalPreviewUrl !== item.previewUrl && item.originalPreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(item.originalPreviewUrl);
      }
    });
    setMediaItems([]);
    setSelectedMomentIds([]);
    setCaption('');
    setNoteMood('');
    setLocation('');
    setSelectedHabitId('');
    setTaggedFriendIds([]);
    setCustomAudienceIds([]);
    setPrivacy('friends');
    setIsScheduled(false);
    setScheduledDateTime('');
    setPublishedPost(null);
    setStage('select');
    setError(null);
    onClose();
  };

  const filteredFriends = friends.filter((f) => {
    if (!friendSearch.trim()) return true;
    const q = friendSearch.toLowerCase();
    return (
      (f.name || '').toLowerCase().includes(q) ||
      (f.username || '').toLowerCase().includes(q)
    );
  });

  const visualDraftItems = mediaItems.filter((m) => m.kind !== 'audio');
  const activeSelectPreview =
    visualDraftItems[Math.min(selectedPreviewIndex, Math.max(0, visualDraftItems.length - 1))] ||
    null;
  const visibleMoments = showAllMoments ? recentMoments : recentMoments.slice(0, 6);
  const selectedHabitObj = userHabits.find((h) => h._id === selectedHabitId);

  return (
    <>
      {stage === 'edit' ? (
        <PostMediaEditorStage
          items={mediaItems}
          onUpdateItemEdit={handleUpdateItemEdit}
          onUpdateBakedMedia={handleUpdateBakedMedia}
          onBack={() => setStage('select')}
          onNext={() => setStage('details')}
        />
      ) : stage === 'published' ? (
        /* ================= SCREEN 4: POST PUBLISHED ================= */
        <div
          data-testid="create-post-modal"
          className="fixed inset-0 z-50 bg-gradient-to-b from-[#173532] via-[#1B423E] to-[#3B423E] text-[#FAF7F0] flex flex-col overflow-y-auto"
        >
          <div
            className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between px-5 py-6"
            data-testid="post-creator-stage-published"
          >
            {/* Top Bar */}
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close Post Creator"
                data-testid="post-header-close-btn"
                className="h-9 w-9 rounded-full hover:bg-white/10 text-[#FAF7F0] flex items-center justify-center transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Success Crest + Title + Published Media Preview */}
            <div className="my-auto py-4 flex flex-col items-center text-center space-y-5">
              <div className="relative h-20 w-20 flex items-center justify-center">
                <span className="animate-post-success-halo absolute inset-0 rounded-full bg-[#DCE7DF]/30" />
                <div className="animate-post-success-pop relative h-16 w-16 rounded-full bg-[#174F4B] border-2 border-[#DCE7DF]/80 text-[#FAF7F0] flex items-center justify-center shadow-xl">
                  <Check className="h-8 w-8 stroke-[2.6]" />
                </div>
              </div>

              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-[#FAF7F0]">
                  {publishedPost?.status === 'scheduled' ? 'Post Scheduled!' : 'Post Published!'}
                </h2>
                <p className="text-xs sm:text-sm text-[#DCE7DF] mt-1.5 max-w-xs mx-auto">
                  {publishedPost?.status === 'scheduled' && publishedPost?.scheduledAt
                    ? `Scheduled for ${new Date(publishedPost.scheduledAt).toLocaleString()}.`
                    : 'Your moment is now shared with your circle.'}
                </p>
              </div>

              {publishedPost && (
                <div
                  data-testid="published-media-preview-card"
                  className="w-full rounded-3xl overflow-hidden bg-[#142322]/85 border border-white/15 shadow-2xl text-left"
                >
                  {publishedPost.media && publishedPost.media.length > 0 ? (
                    <div className="relative w-full bg-[#101C1B]">
                      {publishedPost.media[0].type === 'video' ? (
                        <video
                          src={getMediaUrl(publishedPost.media[0].url)}
                          controls
                          playsInline
                          className="w-full max-h-60 object-cover"
                        />
                      ) : publishedPost.media[0].type === 'audio' ? (
                        <div className="p-5 flex flex-col items-center gap-2.5 bg-[#174F4B]/60">
                          <span className="text-xs font-extrabold text-[#DCE7DF]">
                            Published Voice Post
                          </span>
                          <audio
                            src={getMediaUrl(publishedPost.media[0].url)}
                            controls
                            className="w-full"
                          />
                        </div>
                      ) : (
                        <img
                          src={getMediaUrl(publishedPost.media[0].url)}
                          alt="Published post preview"
                          className="w-full max-h-60 object-cover"
                        />
                      )}
                      {publishedPost.media.length > 1 && (
                        <span className="absolute top-3 right-3 rounded-full bg-[#263746]/85 px-2.5 py-0.5 text-[10px] font-bold text-[#FAF7F0]">
                          1/{publishedPost.media.length}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="p-5 bg-[#FAF7F0] text-[#263746]">
                      <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-[#174F4B] mb-1">
                        Published Note
                      </span>
                      <p className="text-sm font-semibold line-clamp-4">
                        {publishedPost.caption || caption}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {storyError && (
                <div className="w-full p-2.5 rounded-2xl bg-[#FAF7F0]/15 border border-[#FAF7F0]/30 text-xs text-[#FAF7F0]">
                  {storyError}
                </div>
              )}
            </div>

            {/* Bottom Actions: View on Feed -> | Share to Story */}
            <div className="space-y-3 pt-2">
              <button
                type="button"
                data-testid="post-view-on-feed-btn"
                onClick={handleViewOnFeed}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-[#FAF7F0] hover:bg-[#F5F0E6] text-[#174F4B] text-sm font-extrabold transition cursor-pointer shadow-lg"
              >
                <span>View on Feed</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              <button
                type="button"
                data-testid="post-share-to-story-btn"
                disabled={storySharing || storyShared}
                onClick={handleShareToStory}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full border border-[#DCE7DF]/45 bg-white/10 hover:bg-white/18 text-[#FAF7F0] text-sm font-bold transition cursor-pointer disabled:opacity-75"
              >
                <Share2 className="h-4 w-4" />
                <span>
                  {storySharing
                    ? 'Sharing to Story...'
                    : storyShared
                    ? 'Shared to Story!'
                    : 'Share to Story'}
                </span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ================= SCREEN 1 (SELECT & CAPTURE) & SCREEN 3 (POST DETAILS) ================= */
        <div
          data-testid="create-post-modal"
          className="fixed inset-0 z-50 bg-[#F5F0E6] text-[#263746] flex flex-col overflow-hidden"
        >
          {/* Screen 1 & Screen 3 Top Header */}
          <header className="shrink-0 bg-[#F5F0E6] px-4 pt-3 pb-2.5">
            <div className="max-w-md mx-auto flex items-center justify-between">
              {stage === 'details' ? (
                <button
                  type="button"
                  onClick={() =>
                    setStage(mediaItems.length > 0 && mode !== 'note' ? 'edit' : 'select')
                  }
                  aria-label="Go Back"
                  data-testid="post-header-back-btn"
                  className="h-9 w-9 rounded-full hover:bg-[#DCE7DF]/60 text-[#263746] flex items-center justify-center transition cursor-pointer"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label="Close Post Creator"
                  data-testid="post-header-close-btn"
                  className="h-9 w-9 rounded-full hover:bg-[#DCE7DF]/60 text-[#263746] flex items-center justify-center transition cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              )}

              <h2 className="text-base font-extrabold tracking-tight text-[#263746]">
                {stage === 'select' ? 'Create Post' : 'Post Details'}
              </h2>

              <div className="w-9" />
            </div>
          </header>

          {/* Main Scrollable Screen Body */}
          <div className="flex-1 overflow-y-auto px-4 pb-4">
            <div className="max-w-md mx-auto space-y-3.5">
              {error && (
                <div className="p-3 bg-[#174F4B]/10 border border-[#174F4B]/35 rounded-2xl text-xs font-semibold text-[#174F4B]">
                  {error}
                </div>
              )}

              {/* ---------------- SCREEN 1: SELECT & CAPTURE ---------------- */}
              {stage === 'select' && (
                <div className="space-y-4" data-testid="post-creator-stage-select">
                  {/* 4 Mode Tiles: Media | Live | Note | Voice */}
                  <div className="grid grid-cols-4 gap-2" role="tablist">
                    {(
                      [
                        { id: 'media', label: 'Media', icon: ImageIcon },
                        { id: 'live', label: 'Live', icon: Radio },
                        { id: 'note', label: 'Note', icon: StickyNote },
                        { id: 'voice', label: 'Voice', icon: Mic },
                      ] as Array<{ id: CreatorMode; label: string; icon: any }>
                    ).map((item) => {
                      const Icon = item.icon;
                      const active = mode === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          data-testid={`post-type-${item.id}`}
                          onClick={() => {
                            setError(null);
                            setMode(item.id);
                          }}
                          className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl py-3 px-2 text-xs font-bold border transition cursor-pointer ${
                            active
                              ? 'bg-[#174F4B] border-[#174F4B] text-[#FAF7F0] shadow-sm'
                              : 'bg-[#FAF7F0] border-[#E3DDD0] text-[#263746] hover:border-[#174F4B]/50'
                          }`}
                        >
                          <Icon className="h-5 w-5" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {(mode === 'media' || mode === 'live') && (
                    <>
                      {/* Camera & Gallery Action Cards */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          data-testid="create-post-camera-btn"
                          onClick={() => setIsCameraOpen(true)}
                          className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] py-4 px-3 flex flex-col items-center justify-center text-center transition cursor-pointer shadow-xs"
                        >
                          <Camera className="h-6 w-6 text-[#263746] mb-1.5" />
                          <span className="text-xs font-extrabold text-[#263746]">
                            {mode === 'live' ? 'Live Camera' : 'Camera'}
                          </span>
                          <span className="text-[10px] text-[#48565C] mt-0.5">
                            Take Photo/Video
                          </span>
                        </button>

                        <button
                          type="button"
                          data-testid="create-post-gallery-btn"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] py-4 px-3 flex flex-col items-center justify-center text-center transition cursor-pointer shadow-xs"
                        >
                          <ImageIcon className="h-6 w-6 text-[#263746] mb-1.5" />
                          <span className="text-xs font-extrabold text-[#263746]">Gallery</span>
                          <span className="text-[10px] text-[#48565C] mt-0.5">
                            Choose from device
                          </span>
                        </button>
                      </div>

                      {/* Large Selected Preview Card when user has picked media */}
                      {activeSelectPreview && (
                        <div
                          data-testid="select-stage-preview"
                          className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-2 shadow-xs"
                        >
                          <div className="relative h-48 w-full rounded-xl overflow-hidden bg-[#142322] flex items-center justify-center">
                            {activeSelectPreview.kind === 'video' ? (
                              <video
                                src={activeSelectPreview.previewUrl}
                                controls
                                playsInline
                                className="h-full w-full object-contain"
                              />
                            ) : (
                              <img
                                src={activeSelectPreview.previewUrl}
                                alt="Selected post media preview"
                                className="h-full w-full object-contain"
                              />
                            )}
                            <button
                              type="button"
                              aria-label="Remove selected media"
                              onClick={() => {
                                handleRemoveMediaItem(activeSelectPreview.id);
                                setSelectedPreviewIndex(0);
                              }}
                              className="absolute top-2 right-2 h-6 w-6 rounded-full bg-[#263746]/85 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* Recent Moments Grid */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#263746]">
                            Recent Moments
                          </span>
                          {recentMoments.length > 6 && (
                            <button
                              type="button"
                              onClick={() => setShowAllMoments((s) => !s)}
                              className="text-xs font-semibold text-[#48565C] hover:text-[#174F4B] cursor-pointer"
                            >
                              {showAllMoments ? 'Show Less' : 'View All'}
                            </button>
                          )}
                        </div>

                        {momentsLoading ? (
                          <div className="grid grid-cols-3 gap-2">
                            {[0, 1, 2, 3, 4, 5].map((n) => (
                              <div
                                key={n}
                                className="aspect-square rounded-2xl bg-[#DCE7DF]/55 animate-pulse"
                              />
                            ))}
                          </div>
                        ) : visibleMoments.length === 0 ? (
                          <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-6 text-center text-xs text-[#48565C]">
                            No recent Moments yet — tap Camera or Gallery above!
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-2">
                            {visibleMoments.map((story) => {
                              const isSelected = selectedMomentIds.includes(story._id);
                              const isBusy = pickingMomentId === story._id;
                              return (
                                <button
                                  key={story._id}
                                  type="button"
                                  onClick={() => handleToggleMoment(story)}
                                  disabled={isBusy}
                                  className={`relative aspect-square rounded-2xl overflow-hidden border-2 transition cursor-pointer ${
                                    isSelected ? 'border-[#174F4B]' : 'border-transparent'
                                  }`}
                                >
                                  {story.mediaType === 'video' ? (
                                    <video
                                      src={getMediaUrl(story.mediaUrl)}
                                      className="h-full w-full object-cover"
                                      muted
                                    />
                                  ) : (
                                    <img
                                      src={getMediaUrl(story.mediaUrl)}
                                      alt={story.caption || 'Recent moment'}
                                      className="h-full w-full object-cover"
                                    />
                                  )}
                                  <div
                                    className={`absolute top-1.5 right-1.5 h-5 w-5 rounded-full flex items-center justify-center border ${
                                      isSelected
                                        ? 'bg-[#174F4B] border-[#FAF7F0] text-[#FAF7F0]'
                                        : 'bg-black/25 border-white/80 text-transparent'
                                    }`}
                                  >
                                    {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                                  </div>
                                  {story.mediaType === 'video' && (
                                    <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/65 px-1.5 py-0.5 text-[9px] font-bold text-[#FAF7F0]">
                                      ▶ Video
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {mode === 'note' && (
                    <div className="rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] p-4 space-y-3 shadow-xs">
                      <div>
                        <label className="block text-xs font-extrabold text-[#263746] mb-1.5">
                          Write your Note
                        </label>
                        <textarea
                          rows={7}
                          value={caption}
                          maxLength={2200}
                          onChange={(e) => setCaption(e.target.value)}
                          data-testid="create-note-textarea"
                          placeholder="Share a reflection, habit milestone, or gratitude note with your circle..."
                          className="w-full px-4 py-3 rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] text-sm text-[#263746] placeholder-[#48565C] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                        />
                        <div className="mt-1 flex justify-end text-[11px] font-mono text-[#48565C]">
                          {caption.length}/2200
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {NOTE_MOOD_OPTIONS.map((emoji) => (
                          <button
                            key={emoji || 'none'}
                            type="button"
                            onClick={() => setNoteMood(emoji)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                              noteMood === emoji
                                ? 'bg-[#174F4B] border-[#174F4B] text-[#FAF7F0]'
                                : 'bg-[#F5F0E6] border-[#E3DDD0] text-[#48565C]'
                            }`}
                          >
                            {emoji || 'No mood'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {mode === 'voice' && (
                    <div className="rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] p-6 flex flex-col items-center text-center space-y-4 shadow-xs">
                      <div
                        className={`h-20 w-20 rounded-full flex items-center justify-center transition ${
                          isRecordingVoice
                            ? 'bg-[#174F4B] text-[#FAF7F0] ring-4 ring-[#DCE7DF] animate-pulse'
                            : 'bg-[#DCE7DF] text-[#174F4B]'
                        }`}
                      >
                        <Mic className="h-8 w-8" />
                      </div>
                      <div>
                        <p className="text-base font-extrabold text-[#263746]">
                          {isRecordingVoice
                            ? `Recording · 00:${String(voiceSeconds).padStart(2, '0')}`
                            : 'Record Voice Milestone'}
                        </p>
                        <p className="text-xs text-[#48565C] mt-1">
                          Share an authentic voice reflection directly to your Feed.
                        </p>
                      </div>

                      <div className="flex items-center gap-2.5">
                        {!isRecordingVoice ? (
                          <button
                            type="button"
                            data-testid="voice-post-record-btn"
                            onClick={handleStartVoiceRecord}
                            className="px-5 py-2.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-bold cursor-pointer"
                          >
                            Start Recording
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleStopVoiceRecord}
                            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#263746] text-[#FAF7F0] text-xs font-bold cursor-pointer"
                          >
                            <Square className="h-3.5 w-3.5 fill-current" />
                            <span>Stop</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => audioFileInputRef.current?.click()}
                          className="px-4 py-2.5 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-[#263746] text-xs font-bold cursor-pointer"
                        >
                          Upload Audio
                        </button>
                      </div>

                      {mediaItems.find((m) => m.kind === 'audio') && (
                        <div className="w-full pt-2">
                          <audio
                            src={mediaItems.find((m) => m.kind === 'audio')!.previewUrl}
                            controls
                            className="w-full"
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={handleFilesSelected}
                    data-testid="create-post-file-input"
                    className="hidden"
                  />
                  <input
                    ref={audioFileInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                </div>
              )}

              {/* ---------------- SCREEN 3: POST DETAILS ---------------- */}
              {stage === 'details' && (
                <form
                  id="post-details-form"
                  onSubmit={handlePublish}
                  className="space-y-3"
                  data-testid="post-creator-stage-details"
                >
                  {/* Multiple Media Previews + Add Card */}
                  {mode !== 'note' && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                        {mediaItems.map((item) => (
                          <div
                            key={item.id}
                            onClick={() => setStage('edit')}
                            className="relative h-24 w-24 rounded-2xl overflow-hidden shrink-0 border border-[#E3DDD0] bg-[#142322] cursor-pointer"
                          >
                            {item.kind === 'video' ? (
                              <video src={item.previewUrl} className="h-full w-full object-cover" muted />
                            ) : item.kind === 'audio' ? (
                              <div className="h-full w-full bg-[#DCE7DF] flex items-center justify-center text-xs font-bold text-[#174F4B]">
                                Voice
                              </div>
                            ) : (
                              <img src={item.previewUrl} alt="Post attachment" className="h-full w-full object-cover" />
                            )}
                            <button
                              type="button"
                              aria-label="Remove attachment"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveMediaItem(item.id);
                              }}
                              className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-[#263746]/85 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                        {mediaItems.length < 10 && mode !== 'voice' && (
                          <button
                            type="button"
                            onClick={() => setShowAddMediaChooser((s) => !s)}
                            data-testid="details-add-media-btn"
                            className="h-24 w-24 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] flex flex-col items-center justify-center text-[#263746] shrink-0 cursor-pointer"
                          >
                            <Plus className="h-6 w-6" />
                          </button>
                        )}
                      </div>

                      {showAddMediaChooser && (
                        <div className="flex items-center gap-2 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-2">
                          <button
                            type="button"
                            onClick={() => {
                              setShowAddMediaChooser(false);
                              setIsCameraOpen(true);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#DCE7DF]/70 text-[#174F4B] text-xs font-bold cursor-pointer"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            <span>Camera</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowAddMediaChooser(false);
                              fileInputRef.current?.click();
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#F5F0E6] border border-[#E3DDD0] text-[#263746] text-xs font-bold cursor-pointer"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Gallery</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Caption Card */}
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-3.5 shadow-xs">
                    <textarea
                      rows={3}
                      value={caption}
                      maxLength={2200}
                      onChange={(e) => setCaption(e.target.value)}
                      data-testid="post-details-caption"
                      placeholder="Write a caption... #Discipline #GoReflexa"
                      className="w-full bg-transparent text-xs sm:text-sm text-[#263746] placeholder-[#48565C] focus:outline-none resize-none"
                    />
                    <div className="mt-1 flex justify-end text-[11px] font-mono text-[#48565C]">
                      {caption.length} / 2200
                    </div>
                  </div>

                  {/* Action Rows: Link to Habit/Task, Tag People, Add Location */}
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] divide-y divide-[#E3DDD0] shadow-xs overflow-hidden">
                    {/* Link to Habit / Task Row */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowHabitPicker((s) => !s)}
                        className="w-full flex items-center justify-between px-3.5 py-3 text-xs cursor-pointer hover:bg-[#F5F0E6]/60"
                      >
                        <span className="inline-flex items-center gap-2 font-bold text-[#263746]">
                          <Target className="h-4 w-4 text-[#174F4B]" />
                          <span>Link to Habit / Task</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#174F4B]">
                          <span className="max-w-[140px] truncate">
                            {selectedHabitObj ? selectedHabitObj.name : 'Optional'}
                          </span>
                          <ChevronRight className="h-4 w-4 text-[#48565C]" />
                        </span>
                      </button>
                      {showHabitPicker && (
                        <div className="px-3.5 pb-3 pt-1">
                          <select
                            value={selectedHabitId}
                            onChange={(e) => setSelectedHabitId(e.target.value)}
                            data-testid="post-habit-select"
                            className="w-full px-3 py-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                          >
                            <option value="">None (general post)</option>
                            {userHabits.map((h) => (
                              <option key={h._id} value={h._id}>
                                {h.name} ({h.currentStreak}d streak)
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {/* Tag People Row */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowTagPicker((s) => !s)}
                        data-testid="post-tag-people-btn"
                        className="w-full flex items-center justify-between px-3.5 py-3 text-xs cursor-pointer hover:bg-[#F5F0E6]/60"
                      >
                        <span className="inline-flex items-center gap-2 font-bold text-[#263746]">
                          <Users className="h-4 w-4 text-[#174F4B]" />
                          <span>Tag People</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#48565C]">
                          <span>
                            {taggedFriendIds.length > 0
                              ? `${taggedFriendIds.length} ${taggedFriendIds.length === 1 ? 'person' : 'people'}`
                              : 'Optional'}
                          </span>
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </button>
                      {showTagPicker && (
                        <div className="px-3.5 pb-3 pt-1 space-y-2">
                          <input
                            type="text"
                            value={friendSearch}
                            onChange={(e) => setFriendSearch(e.target.value)}
                            placeholder="Search accepted friends..."
                            className="w-full px-3 py-1.5 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] focus:outline-none"
                          />
                          {filteredFriends.length === 0 ? (
                            <p className="text-[11px] text-[#48565C]">No accepted friends found.</p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                              {filteredFriends.map((f) => {
                                const checked = taggedFriendIds.includes(f._id);
                                return (
                                  <button
                                    key={f._id}
                                    type="button"
                                    onClick={() =>
                                      setTaggedFriendIds((prev) =>
                                        checked
                                          ? prev.filter((id) => id !== f._id)
                                          : [...prev, f._id]
                                      )
                                    }
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                                      checked
                                        ? 'bg-[#174F4B] border-[#174F4B] text-[#FAF7F0]'
                                        : 'bg-[#F5F0E6] border-[#E3DDD0] text-[#263746]'
                                    }`}
                                  >
                                    <img
                                      src={getMediaUrl(f.avatar) || getDefaultAvatar(f.name)}
                                      alt={f.name || f.username}
                                      className="h-4 w-4 rounded-full object-cover"
                                    />
                                    <span>{f.name || f.username}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Add Location Row */}
                    <div>
                      <button
                        type="button"
                        onClick={() => setShowLocationInput((s) => !s)}
                        className="w-full flex items-center justify-between px-3.5 py-3 text-xs cursor-pointer hover:bg-[#F5F0E6]/60"
                      >
                        <span className="inline-flex items-center gap-2 font-bold text-[#263746]">
                          <MapPin className="h-4 w-4 text-[#174F4B]" />
                          <span>Add Location</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-bold text-[#48565C]">
                          <span className="max-w-[140px] truncate">
                            {location.trim() ? location : 'Optional'}
                          </span>
                          <ChevronRight className="h-4 w-4" />
                        </span>
                      </button>
                      {(showLocationInput || location.trim().length > 0) && (
                        <div className="px-3.5 pb-3 pt-1">
                          <input
                            type="text"
                            value={location}
                            onChange={(e) => setLocation(e.target.value)}
                            data-testid="post-location-input"
                            placeholder="Enter city or place..."
                            className="w-full px-3 py-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] placeholder-[#48565C] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Privacy Tiles: Friends Only | Just Me | Custom */}
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'friends', label: 'Friends Only', icon: Users },
                        { id: 'private', label: 'Just Me', icon: Lock },
                        { id: 'custom', label: 'Custom', icon: SlidersHorizontal },
                      ] as Array<{ id: PrivacyChoice; label: string; icon: any }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = privacy === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`post-privacy-${opt.id}`}
                          onClick={() => setPrivacy(opt.id)}
                          className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl border text-[11px] font-bold transition cursor-pointer ${
                            active
                              ? 'bg-[#DCE7DF] border-[#174F4B] text-[#174F4B]'
                              : 'bg-[#FAF7F0] border-[#E3DDD0] text-[#263746]'
                          }`}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {privacy === 'custom' && (
                    <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-3 space-y-1.5">
                      <span className="text-[11px] font-bold text-[#174F4B] block">
                        Allow specific friends ({customAudienceIds.length} selected):
                      </span>
                      {friends.length === 0 ? (
                        <p className="text-[11px] text-[#48565C]">
                          Add accepted friends first to customize audience.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {friends.map((f) => {
                            const selected = customAudienceIds.includes(f._id);
                            return (
                              <button
                                key={f._id}
                                type="button"
                                onClick={() =>
                                  setCustomAudienceIds((prev) =>
                                    selected ? prev.filter((id) => id !== f._id) : [...prev, f._id]
                                  )
                                }
                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                                  selected
                                    ? 'bg-[#174F4B] border-[#174F4B] text-[#FAF7F0]'
                                    : 'bg-[#F5F0E6] border-[#E3DDD0] text-[#263746]'
                                }`}
                              >
                                {selected ? '✓ ' : ''}
                                {f.name || f.username}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Optional Schedule Post Row */}
                  <div className="rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-3.5 space-y-2 shadow-xs">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CalendarClock className="h-4 w-4 text-[#174F4B]" />
                        <span className="text-xs font-bold text-[#263746]">
                          Schedule Post (Optional)
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isScheduled}
                        data-testid="post-schedule-toggle"
                        onClick={() => setIsScheduled((s) => !s)}
                        className={`h-6 w-11 rounded-full transition-colors p-0.5 cursor-pointer ${
                          isScheduled ? 'bg-[#174F4B]' : 'bg-[#DCE7DF]'
                        }`}
                      >
                        <span
                          className={`block h-5 w-5 rounded-full bg-[#FAF7F0] transition-transform ${
                            isScheduled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                    {isScheduled && (
                      <input
                        type="datetime-local"
                        value={scheduledDateTime}
                        onChange={(e) => setScheduledDateTime(e.target.value)}
                        data-testid="post-schedule-input"
                        className="w-full px-3.5 py-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                      />
                    )}
                  </div>

                  {/* Keep hidden file inputs mounted on Screen 3 for Add Media */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*"
                    onChange={handleFilesSelected}
                    className="hidden"
                  />
                </form>
              )}
            </div>
          </div>

          {/* Sticky Bottom Footer matching Screen 1 (thumbnail + count + Next ->) and Screen 3 (Publish) */}
          <footer className="shrink-0 bg-[#FAF7F0] border-t border-[#E3DDD0] px-4 py-3">
            <div className="max-w-md mx-auto">
              {stage === 'select' ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activeSelectPreview ? (
                      <div className="relative h-11 w-11 rounded-xl overflow-hidden shrink-0 border border-[#174F4B] bg-[#142322]">
                        {activeSelectPreview.kind === 'video' ? (
                          <video
                            src={activeSelectPreview.previewUrl}
                            className="h-full w-full object-cover"
                            muted
                          />
                        ) : (
                          <img
                            src={activeSelectPreview.previewUrl}
                            alt="Selected thumbnail"
                            className="h-full w-full object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            handleRemoveMediaItem(activeSelectPreview.id);
                            setSelectedPreviewIndex(0);
                          }}
                          className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full bg-[#263746] text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="h-2.5 w-2.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="h-11 w-11 rounded-xl border border-dashed border-[#E3DDD0] bg-[#F5F0E6] flex items-center justify-center text-[#48565C] shrink-0">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                    )}
                    <span className="text-xs font-bold text-[#263746] truncate">
                      {mode === 'note'
                        ? caption.trim()
                          ? 'Note ready'
                          : 'Write note'
                        : mode === 'voice'
                        ? mediaItems.some((m) => m.kind === 'audio')
                          ? 'Voice ready'
                          : 'No audio'
                        : `${visualDraftItems.length} selected`}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="post-stage-next-btn"
                    onClick={handleStage1Next}
                    className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-extrabold shadow-sm cursor-pointer shrink-0"
                  >
                    <span>Next</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="submit"
                  form="post-details-form"
                  disabled={isSubmitting}
                  data-testid="publish-post-btn"
                  className="w-full py-3.5 bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] text-xs sm:text-sm font-extrabold rounded-full disabled:opacity-50 transition inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  {isSubmitting ? (
                    <>
                      <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>{isScheduled ? 'Scheduling...' : 'Publishing...'}</span>
                    </>
                  ) : (
                    <span>{isScheduled ? 'Schedule Post' : 'Publish Post'}</span>
                  )}
                </button>
              )}
            </div>
          </footer>
        </div>
      )}

      {/* Camera Modal for Screen 1 & Screen 3 */}
      <CameraCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCaptureConfirm={handleCameraConfirm}
        title={mode === 'live' ? 'Live Post Capture' : 'Capture Post Media'}
        subtitle="Real-time filters · Friends only"
        confirmLabel="Use Media"
        allowVideo={true}
        initialMode={mode === 'live' ? 'video' : 'photo'}
        defaultFacingMode="environment"
        testId="create-post-camera-modal"
      />
    </>
  );
};
