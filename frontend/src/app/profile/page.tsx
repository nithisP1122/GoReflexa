'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { UserLayout } from '../../components/UserLayout';
import { profileService, MyProfileResponse } from '../../services/profileService';
import { squadService } from '../../services/squadService';
import { friendService } from '../../services/friendService';
import { socialService, Post } from '../../services/socialService';
import { PostCard } from '../../components/social/PostCard';
import { CreatePostModal } from '../../components/social/CreatePostModal';
import { EditPostModal } from '../../components/social/EditPostModal';
import { CommentDrawer } from '../../components/social/CommentDrawer';
import { ShareModal } from '../../components/social/ShareModal';
import { ImageCropperModal } from '../../components/common/ImageCropperModal';
import { CameraCaptureModal, CameraCaptureResult } from '../../components/camera/CameraCaptureModal';
import { ActivityTimeline } from '../../components/profile/ActivityTimeline';
import { ProfileQrModal } from '../../components/profile/ProfileQrModal';
import { getMediaUrl, getDefaultAvatar, getDefaultCover } from '../../utils/media';
import { EducationItem } from '../../types';
import {
  User as UserIcon,
  MapPin,
  Calendar,
  Sparkles,
  Award,
  Edit3,
  Share2,
  Users,
  Check,
  X,
  GraduationCap,
  Heart,
  Search,
  MessageSquare,
  Copy,
  Camera,
  Plus,
  Trash2,
  Globe,
  Save,
  Lock,
  LayoutGrid,
  List,
  MessageCircle,
  ExternalLink,
  UploadCloud,
  Activity,
  BadgeCheck,
  QrCode,
  ChevronRight,
  Flame,
  Target,
  BarChart2,
} from 'lucide-react';

function ProfileContent() {
  const { user: authUser, isAuthenticated, isLoading, refreshUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [profileData, setProfileData] = useState<MyProfileResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Two exact Profile tabs matching Reference Image 1: Posts (default) & Activity Timeline
  const initialProfileTab = searchParams.get('tab') === 'activity' ? 'activity' : 'posts';
  const [activeTab, setActiveTab] = useState<'posts' | 'activity'>(initialProfileTab);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isHonorModalOpen, setIsHonorModalOpen] = useState(false);
  const [isStreakModalOpen, setIsStreakModalOpen] = useState(false);
  const [uploadingCoverDirect, setUploadingCoverDirect] = useState(false);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'activity') setActiveTab('activity');
    else if (t === 'posts') setActiveTab('posts');
  }, [searchParams]);

  // Posts state & View mode (Grid default on mobile vs Feed)
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [postsViewMode, setPostsViewMode] = useState<'grid' | 'feed'>('grid');
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [selectedPostForEdit, setSelectedPostForEdit] = useState<Post | null>(null);
  const [avatarCropSource, setAvatarCropSource] = useState<{ src: string; name: string } | null>(null);
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const [isAvatarCameraOpen, setIsAvatarCameraOpen] = useState(false);
  const [uploadingAvatarDirect, setUploadingAvatarDirect] = useState(false);
  const tabsSectionRef = useRef<HTMLDivElement>(null);

  // Feedback states
  const [copiedId, setCopiedId] = useState(false);
  const [shareSuccess, setShareSuccess] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Inline Editing Mode
  const [isEditing, setIsEditing] = useState(false);
  const [editSection, setEditSection] = useState<'basic' | 'about' | 'education' | 'interests'>('basic');
  const [savingInline, setSavingInline] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);

  // Inline Form States - Basic
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editHeadline, setEditHeadline] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(false);

  // Photos
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // Followers & Following Modals
  const [isFollowersModalOpen, setIsFollowersModalOpen] = useState(false);
  const [isFollowingModalOpen, setIsFollowingModalOpen] = useState(false);
  const [followersList, setFollowersList] = useState<any[]>([]);
  const [followingList, setFollowingList] = useState<any[]>([]);
  const [followSearch, setFollowSearch] = useState('');
  const [loadingFollowList, setLoadingFollowList] = useState(false);

  // Education Modal
  const [isEduModalOpen, setIsEduModalOpen] = useState(false);
  const [editingEdu, setEditingEdu] = useState<EducationItem | null>(null);
  const [eduForm, setEduForm] = useState<{
    institutionName: string;
    institutionType: string;
    degree: string;
    major: string;
    startYear: number | string;
    endYear: number | string;
    isCurrentlyStudying: boolean;
    description: string;
  }>({
    institutionName: '',
    institutionType: 'University',
    degree: '',
    major: '',
    startYear: new Date().getFullYear() - 4,
    endYear: new Date().getFullYear(),
    isCurrentlyStudying: false,
    description: '',
  });
  const [isSavingEdu, setIsSavingEdu] = useState(false);

  // Interests Modal / Form
  const [isInterestsModalOpen, setIsInterestsModalOpen] = useState(false);
  const [interestsForm, setInterestsForm] = useState({
    food: '',
    colour: '',
    music: '',
    movie: '',
    book: '',
    sport: '',
    destination: '',
    hobby: '',
    game: '',
    inspiration: '',
    quote: '',
    weekendActivities: '',
    customInterests: [] as string[],
  });
  const [customInterestInput, setCustomInterestInput] = useState('');
  const [isSavingInterests, setIsSavingInterests] = useState(false);

  // Live username availability validation while editing profile
  const [usernameCheckStatus, setUsernameCheckStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [usernameCheckMessage, setUsernameCheckMessage] = useState<string | null>(null);

  // About Modal / Form
  const [isEditAboutOpen, setIsEditAboutOpen] = useState(false);
  const [aboutForm, setAboutForm] = useState({
    whoIAm: '',
    bio: '',
    personality: '',
    strengths: '',
    goals: '',
    dreams: '',
    values: '',
    interests: '',
    languages: [] as string[],
  });
  const [langInput, setLangInput] = useState('');
  const [isSavingAbout, setIsSavingAbout] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  // Activate inline editing or post creation via query params
  useEffect(() => {
    if (searchParams.get('edit') === 'true') {
      setIsEditing(true);
    }
    if (searchParams.get('createPost') === 'true') {
      setActiveTab('posts');
      setIsCreatePostOpen(true);
    }
  }, [searchParams]);

  // Load profile data
  const loadProfile = async () => {
    try {
      setProfileLoading(true);
      setProfileError(null);
      const res = await profileService.getMyProfile();
      const data = res?.user ? res : (res as any)?.data?.user ? (res as any).data : null;
      if (data && data.user) {
        setProfileData(data);
        const u = data.user;
        setEditName(u.name || '');
        setEditUsername(u.username || '');
        setEditHeadline(u.headline || '');
        setEditLocation(u.location || '');
        setEditBio(u.bio || u.aboutMe?.whoIAm || '');
        setEditWebsite((u as any).website || '');

        const isPub = u.privacySettings?.isPublicProfile === true;
        setEditIsPublic(isPub);

        setAboutForm({
          whoIAm: u.aboutMe?.whoIAm || u.bio || '',
          bio: u.bio || u.aboutMe?.whoIAm || '',
          personality: u.aboutMe?.personality || '',
          strengths: u.aboutMe?.strengths || '',
          goals: u.aboutMe?.goals || '',
          dreams: u.aboutMe?.dreams || '',
          values: u.aboutMe?.values || '',
          interests: u.aboutMe?.interests || '',
          languages: u.aboutMe?.languages || [],
        });

        setInterestsForm({
          food: u.personalInterests?.food || '',
          colour: u.personalInterests?.colour || '',
          music: u.personalInterests?.music || '',
          movie: u.personalInterests?.movie || '',
          book: u.personalInterests?.book || '',
          sport: u.personalInterests?.sport || '',
          destination: u.personalInterests?.destination || u.personalInterests?.travel || '',
          hobby: u.personalInterests?.hobby || '',
          game: u.personalInterests?.game || '',
          inspiration: u.personalInterests?.inspiration || '',
          quote: u.personalInterests?.quote || '',
          weekendActivities: u.personalInterests?.weekendActivities || '',
          customInterests: u.personalInterests?.customInterests || [],
        });
      } else if (authUser) {
        // Graceful fallback to session user if API structure is unexpected
        setProfileData({
          user: authUser as any,
          stats: {
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
            squadCount: 0,
            squadmatesCount: 0,
            friendsCount: 0,
            habitsCompletedCount: 0,
            totalHabitsCount: 0,
          },
          isOnline: true,
        });
      } else {
        setProfileError('Failed to load profile details.');
      }
    } catch (err: any) {
      console.error('Error fetching profile:', err);
      if (authUser) {
        setProfileData({
          user: authUser as any,
          stats: {
            followersCount: 0,
            followingCount: 0,
            postsCount: 0,
            squadCount: 0,
            squadmatesCount: 0,
            friendsCount: 0,
            habitsCompletedCount: 0,
            totalHabitsCount: 0,
          },
          isOnline: true,
        });
      } else {
        setProfileError(err?.response?.data?.message || err?.message || 'Failed to load profile.');
      }
    } finally {
      setProfileLoading(false);
    }
  };

  // Load real posts from social feed (Habits fetching completely eliminated)
  const loadUserActivity = async () => {
    try {
      setLoadingPosts(true);
      const postsRes = await socialService.getFeed(1, 40, 'myposts').catch(() => ({ data: { posts: [] } }));
      setUserPosts(postsRes?.data?.posts || []);
    } catch (err) {
      console.error('Error loading posts:', err);
    } finally {
      setLoadingPosts(false);
    }
  };

  const profileBootKeyRef = useRef<string>('');

  useEffect(() => {
    const uid = authUser?.id || (authUser as any)?._id || (isAuthenticated ? 'auth' : '');
    if (!uid) return;
    if (profileBootKeyRef.current === uid) return;
    profileBootKeyRef.current = uid;
    loadProfile();
    loadUserActivity();
  }, [isAuthenticated, authUser]);

  // Load followers modal data
  const handleOpenFollowersModal = async () => {
    if (!profileData?.user?._id) return;
    setIsFollowersModalOpen(true);
    setLoadingFollowList(true);
    try {
      const res = await squadService.getFollowers(profileData.user._id, 1, followSearch);
      setFollowersList(res.followers || []);
    } catch (err) {
      console.error('Error loading followers:', err);
      setFollowersList([]);
    } finally {
      setLoadingFollowList(false);
    }
  };

  // Load following modal data
  const handleOpenFollowingModal = async () => {
    if (!profileData?.user?._id) return;
    setIsFollowingModalOpen(true);
    setLoadingFollowList(true);
    try {
      const res = await squadService.getFollowing(profileData.user._id, 1, followSearch);
      setFollowingList(res.following || []);
    } catch (err) {
      console.error('Error loading following:', err);
      setFollowingList([]);
    } finally {
      setLoadingFollowList(false);
    }
  };

  const handleCopyUserId = () => {
    const idToCopy = profileData?.user?.displayId;
    if (idToCopy) {
      navigator.clipboard.writeText(idToCopy);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleShareProfile = async () => {
    const username = profileData?.user?.username || '';
    const url = `${window.location.origin}/profile/${username}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${profileData?.user?.name || 'GoReflexa User'} (@${username})`,
          text: `Check out my GoReflexa profile`,
          url,
        });
        setShareSuccess(true);
        setTimeout(() => setShareSuccess(false), 2500);
        return;
      } catch {
        // User cancelled or unsupported — fall back to clipboard copy
      }
    }
    navigator.clipboard.writeText(url);
    setShareSuccess(true);
    setTimeout(() => setShareSuccess(false), 2500);
  };

  // Smooth scroll to tabs section
  const scrollToTabs = () => {
    if (tabsSectionRef.current) {
      tabsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // Avatar file selection -> opens interactive circular cropper before upload
  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const objectUrl = URL.createObjectURL(file);
      setAvatarCropSource({ src: objectUrl, name: file.name });
      e.target.value = '';
    }
  };

  const handleAvatarCropComplete = async (croppedFile: File, previewUrl: string) => {
    if (avatarCropSource?.src.startsWith('blob:')) {
      URL.revokeObjectURL(avatarCropSource.src);
    }
    if (avatarPreview?.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarCropSource(null);

    // If user is already in inline edit mode, stage avatar until Save Changes;
    // otherwise upload immediately via the existing profile avatar API.
    if (isEditing) {
      setAvatarFile(croppedFile);
      setAvatarPreview(previewUrl);
      return;
    }

    try {
      setUploadingAvatarDirect(true);
      setAvatarPreview(previewUrl);
      await profileService.uploadAvatar(croppedFile);
      await refreshUser();
      await loadProfile();
      setAvatarFile(null);
      setAvatarPreview(null);
      setActionMessage('Profile photo updated! ✨');
      setTimeout(() => setActionMessage(null), 3500);
    } catch (err: any) {
      setAvatarPreview(null);
      setActionMessage(err?.response?.data?.message || 'Failed to update profile photo.');
      setTimeout(() => setActionMessage(null), 3500);
    } finally {
      setUploadingAvatarDirect(false);
    }
  };

  const handleAvatarCameraCapture = (result: CameraCaptureResult) => {
    setIsAvatarCameraOpen(false);
    setAvatarCropSource({ src: result.previewUrl, name: result.file.name });
  };

  // Cover file selection — immediate upload outside edit mode, staged inside edit mode
  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    reader.onloadend = () => {
      setCoverPreview(reader.result as string);
    };
    reader.readAsDataURL(file);

    if (isEditing) {
      setCoverFile(file);
      return;
    }

    try {
      setUploadingCoverDirect(true);
      await profileService.uploadCover(file);
      await refreshUser();
      await loadProfile();
      setCoverFile(null);
      setCoverPreview(null);
      setActionMessage('Cover photo updated!');
      setTimeout(() => setActionMessage(null), 3500);
    } catch (err: any) {
      setCoverPreview(null);
      setActionMessage(err?.response?.data?.message || 'Failed to update cover photo.');
      setTimeout(() => setActionMessage(null), 3500);
    } finally {
      setUploadingCoverDirect(false);
    }
  };

  // Validate username format & availability live while editing
  useEffect(() => {
    if (!isEditing) {
      setUsernameCheckStatus('idle');
      setUsernameCheckMessage(null);
      return;
    }
    const clean = editUsername.trim().toLowerCase();
    const current = (profileData?.user?.username || '').trim().toLowerCase();
    if (!clean) {
      setUsernameCheckStatus('invalid');
      setUsernameCheckMessage('Username is required.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(clean)) {
      setUsernameCheckStatus('invalid');
      setUsernameCheckMessage('3–30 characters: letters, numbers, underscores only.');
      return;
    }
    if (clean === current) {
      setUsernameCheckStatus('idle');
      setUsernameCheckMessage(null);
      return;
    }

    let cancelled = false;
    setUsernameCheckStatus('checking');
    setUsernameCheckMessage('Checking availability...');
    const timer = setTimeout(async () => {
      try {
        const res = await profileService.checkUsername(clean);
        if (cancelled) return;
        if (res.available) {
          setUsernameCheckStatus('available');
          setUsernameCheckMessage('Username is available.');
        } else {
          setUsernameCheckStatus('taken');
          setUsernameCheckMessage(res.reason || 'Username is already taken.');
        }
      } catch {
        if (!cancelled) {
          setUsernameCheckStatus('idle');
          setUsernameCheckMessage(null);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [editUsername, isEditing, profileData?.user?.username]);

  // Save Inline Changes
  const handleSaveInline = async () => {
    const cleanName = editName.trim();
    const cleanUsername = editUsername.trim().toLowerCase();

    if (!cleanName) {
      setInlineError('Display name is required.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      setInlineError('Username must be 3–30 characters (letters, numbers, underscores only).');
      return;
    }
    if (usernameCheckStatus === 'taken') {
      setInlineError('That username is already taken. Please choose another.');
      return;
    }

    try {
      setSavingInline(true);
      setInlineError(null);

      if (avatarFile) {
        await profileService.uploadAvatar(avatarFile);
      }

      if (coverFile) {
        await profileService.uploadCover(coverFile);
      }

      // Update core profile (profiles are strictly private/friends-only; public option removed)
      await profileService.updateProfile({
        name: cleanName,
        username: cleanUsername,
        headline: editHeadline.trim(),
        location: editLocation.trim(),
        bio: editBio.trim(),
        website: editWebsite.trim(),
      });

      // Also persist about and interests if updated in edit mode
      await Promise.all([
        profileService.updateAbout(aboutForm).catch(() => {}),
        profileService.updateInterests(interestsForm).catch(() => {}),
      ]);

      await refreshUser();
      await loadProfile();
      setIsEditing(false);
      setAvatarFile(null);
      setAvatarPreview(null);
      setCoverFile(null);
      setCoverPreview(null);
      setActionMessage('Profile changes saved successfully! ✨');
      setTimeout(() => setActionMessage(null), 3500);
    } catch (err: any) {
      console.error('Failed to save profile changes:', err);
      setInlineError(err?.response?.data?.message || 'Failed to save changes. Please check inputs.');
    } finally {
      setSavingInline(false);
    }
  };

  const handleCancelInline = () => {
    if (profileData && profileData.user) {
      const u = profileData.user;
      setEditName(u.name || '');
      setEditUsername(u.username || '');
      setEditHeadline(u.headline || '');
      setEditLocation(u.location || '');
      setEditBio(u.bio || u.aboutMe?.whoIAm || '');
      setEditWebsite((u as any).website || '');
      setEditIsPublic(u.privacySettings?.isPublicProfile === true);
    }
    setAvatarFile(null);
    setAvatarPreview(null);
    setCoverFile(null);
    setCoverPreview(null);
    setInlineError(null);
    setIsEditing(false);
  };

  // Education Handlers
  const handleOpenAddEdu = () => {
    setEditingEdu(null);
    setEduForm({
      institutionName: '',
      institutionType: 'University',
      degree: '',
      major: '',
      startYear: new Date().getFullYear() - 4,
      endYear: new Date().getFullYear(),
      isCurrentlyStudying: false,
      description: '',
    });
    setIsEduModalOpen(true);
  };

  const handleOpenEditEdu = (edu: EducationItem) => {
    setEditingEdu(edu);
    setEduForm({
      institutionName: edu.institutionName || edu.college || edu.school || '',
      institutionType: edu.institutionType || 'University',
      degree: edu.degree || '',
      major: edu.major || edu.department || '',
      startYear: edu.startYear || new Date().getFullYear() - 4,
      endYear: edu.endYear || edu.graduationYear || new Date().getFullYear(),
      isCurrentlyStudying: !!edu.isCurrentlyStudying,
      description: edu.description || '',
    });
    setIsEduModalOpen(true);
  };

  const handleSaveEducation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eduForm.institutionName.trim()) {
      alert('Please enter an institution name');
      return;
    }

    try {
      setIsSavingEdu(true);
      if (editingEdu && editingEdu._id) {
        await profileService.updateEducation(editingEdu._id, eduForm);
      } else {
        await profileService.addEducation(eduForm);
      }
      await loadProfile();
      setIsEduModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save education record');
    } finally {
      setIsSavingEdu(false);
    }
  };

  const handleDeleteEducation = async (eduId?: string) => {
    if (!eduId) return;
    if (!confirm('Are you sure you want to remove this education record?')) return;

    try {
      await profileService.deleteEducation(eduId);
      await loadProfile();
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to delete education record');
    }
  };

  // Interests Save Handler
  const handleSaveInterests = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingInterests(true);
      await profileService.updateInterests(interestsForm);
      await loadProfile();
      setIsInterestsModalOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save interests');
    } finally {
      setIsSavingInterests(false);
    }
  };

  const addCustomInterest = () => {
    const val = customInterestInput.trim().replace(/^#/, '');
    if (val && !interestsForm.customInterests.includes(val)) {
      setInterestsForm({
        ...interestsForm,
        customInterests: [...interestsForm.customInterests, val],
      });
      setCustomInterestInput('');
    }
  };

  const removeCustomInterest = (item: string) => {
    setInterestsForm({
      ...interestsForm,
      customInterests: interestsForm.customInterests.filter((t) => t !== item),
    });
  };

  // About Save Handler
  const handleSaveAbout = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingAbout(true);
      await profileService.updateAbout(aboutForm);
      await loadProfile();
      setIsEditAboutOpen(false);
    } catch (err: any) {
      alert(err.response?.data?.message || 'Failed to save about information');
    } finally {
      setIsSavingAbout(false);
    }
  };

  if (profileLoading && !profileData) {
    return (
      <UserLayout>
        <div className="flex h-96 items-center justify-center">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#174F4B] border-t-transparent" />
        </div>
      </UserLayout>
    );
  }

  if (!profileData) {
    return (
      <UserLayout>
        <div className="flex min-h-[50vh] flex-col items-center justify-center p-6 text-center">
          <div className="rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-8 max-w-md shadow-card">
            <div className="h-12 w-12 rounded-full bg-[#174F4B]/15 text-[#174F4B] border border-[#174F4B]/30 flex items-center justify-center mx-auto mb-4">
              <UserIcon className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-[#263746] mb-2">Profile Unavailable</h3>
            <p className="text-xs text-[#48565C] mb-5 leading-relaxed">
              {profileError || 'Unable to load profile information at this time.'}
            </p>
            <button
              onClick={() => {
                loadProfile();
                loadUserActivity();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#174F4B] text-white text-xs font-bold hover:bg-[#1F635D] transition cursor-pointer shadow-glow"
            >
              Retry Loading Profile
            </button>
          </div>
        </div>
      </UserLayout>
    );
  }

  const { user, stats, streakSummary } = profileData;
  const currentHpPoints = user.hpPoints ?? user.honorPoints ?? 0;
  const currentStreak = streakSummary?.currentStreak ?? user.currentDayStreak ?? 0;
  const longestStreak = streakSummary?.longestStreak ?? user.longestDayStreak ?? 0;
  const weeklyPercent = streakSummary?.weeklyCompletionPercent ?? 0;
  const todayDone = streakSummary?.todayCompletedCount ?? 0;
  const todayScheduled = streakSummary?.todayScheduledCount ?? 0;
  const nextMilestone = streakSummary?.nextMilestone ?? (currentStreak < 3 ? 3 : currentStreak < 7 ? 7 : 14);
  const joinedYear = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Recent';

  // Counts from real backend stats
  const postsCount = stats?.postsCount ?? userPosts.length ?? 0;
  const followersCount = stats?.followersCount ?? stats?.friendsCount ?? 0;
  const followingCount = stats?.followingCount ?? stats?.squadmatesCount ?? 0;

  const isActivated =
    (user as any).accountStatus === 'activated' ||
    Boolean(
      (user as any).isActivated ??
        (user as any).isSubscriptionActive ??
        (user.subscriptionStatus === 'active' &&
          (!(user as any).subscriptionEndDate ||
            new Date((user as any).subscriptionEndDate).getTime() > Date.now()))
    );

  return (
    <UserLayout maxWidth="max-w-5xl">
      {/* Hidden file inputs */}
      <input
        ref={avatarInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarChange}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={handleCoverChange}
        className="hidden"
      />

      {/* Action Notification Toast */}
      {actionMessage && (
        <div className="mb-4 rounded-2xl border border-[#174F4B]/40 bg-[#FAF7F0] dark:bg-[#FAF7F0] p-3.5 text-xs sm:text-sm font-semibold text-[#174F4B] flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center space-x-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#174F4B]" />
            <span>{actionMessage}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. PROFILE HEADER CARD — Matches Reference Image 1 */}
      <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] shadow-xs overflow-hidden mb-4 transition-colors">
        {/* Cover Banner */}
        <div className="relative h-36 sm:h-44 md:h-48 w-full bg-[#DCE7DF]/65 overflow-hidden group">
          <img
            src={coverPreview || (user.coverImage ? getMediaUrl(user.coverImage) : getDefaultCover())}
            alt="Cover banner"
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = getDefaultCover();
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#174F4B]/10 via-transparent to-[#FAF7F0]/25" />

          {/* Account Activation Status Badge (Top-Left) */}
          {!isEditing && (
            <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-20 flex items-center gap-1.5">
              <div
                data-testid="profile-subscription-status"
                data-account-status={isActivated ? 'activated' : 'deactivated'}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-[#FAF7F0]/90 border border-[#E3DDD0] text-[#174F4B] shadow-xs backdrop-blur-sm"
                title={isActivated ? 'Account Activated' : 'Account Deactivated — Subscription required'}
              >
                <span className="h-2 w-2 rounded-full bg-[#174F4B]" />
                <span>{isActivated ? 'Activated' : 'Deactivated'}</span>
              </div>
              {!isActivated && (
                <Link
                  href="/payment?reason=activate&next=/profile"
                  data-testid="profile-subscription-action"
                  className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] shadow-xs transition"
                >
                  Activate
                </Link>
              )}
            </div>
          )}

          {/* Edit Cover Button (Top-Right, matching Reference Image 1) */}
          <button
            type="button"
            data-testid="profile-edit-cover-btn"
            disabled={uploadingCoverDirect}
            onClick={() => coverInputRef.current?.click()}
            className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#174F4B]/90 hover:bg-[#1F635D] text-[#FAF7F0] text-xs font-bold shadow-md backdrop-blur-xs transition cursor-pointer disabled:opacity-60"
            title="Edit cover photo"
          >
            <Camera className="h-3.5 w-3.5" />
            <span>{uploadingCoverDirect ? 'Updating...' : 'Edit Cover'}</span>
          </button>
        </div>

        {/* Profile Info Container */}
        <div className="px-4 sm:px-7 pb-5 pt-2">
          <div className="flex items-start gap-4 sm:gap-5 mb-4">
            {/* Overlapping Circular Profile Picture + Camera Icon */}
            <div className="relative shrink-0 -mt-14 sm:-mt-16 z-10">
              <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full overflow-hidden border-4 border-[#FAF7F0] bg-[#FAF7F0] shadow-md flex items-center justify-center">
                <img
                  src={avatarPreview || (user.avatar ? getMediaUrl(user.avatar) : getDefaultAvatar(user.name))}
                  alt={user.name || 'User'}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(user.name);
                  }}
                />
              </div>

              <button
                type="button"
                data-testid="profile-avatar-photo-btn"
                onClick={() => setIsAvatarMenuOpen((prev) => !prev)}
                disabled={uploadingAvatarDirect}
                className="absolute bottom-0 right-0 h-8 w-8 sm:h-9 sm:w-9 rounded-full bg-[#174F4B] hover:bg-[#1F635D] border-2 border-[#FAF7F0] text-[#FAF7F0] flex items-center justify-center shadow-lg transition active:scale-95 cursor-pointer"
                title="Update profile photo (Camera or Upload)"
                aria-label="Update profile photo"
              >
                {uploadingAvatarDirect ? (
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#FAF7F0] border-t-transparent" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
              </button>

              {isAvatarMenuOpen && (
                <div
                  data-testid="profile-avatar-menu"
                  className="absolute left-0 top-full mt-2 z-30 w-48 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-1.5 shadow-2xl animate-in fade-in"
                >
                  <button
                    type="button"
                    data-testid="profile-take-photo-btn"
                    onClick={() => {
                      setIsAvatarMenuOpen(false);
                      setIsAvatarCameraOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-[#263746] hover:bg-[#DCE7DF]/60 transition cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#174F4B]" />
                    <span>Take Photo (Camera)</span>
                  </button>
                  <button
                    type="button"
                    data-testid="profile-upload-photo-btn"
                    onClick={() => {
                      setIsAvatarMenuOpen(false);
                      avatarInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition cursor-pointer"
                  >
                    <UploadCloud className="h-3.5 w-3.5 text-[#174F4B]" />
                    <span>Upload Photo</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right: Real Display Name, Verified Badge (only if verified), @username, Bio & Location */}
            <div className="flex-1 min-w-0 pt-0.5 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#263746] truncate leading-tight">
                  {user.name}
                </h1>
                {user.isEmailVerified && (
                  <span
                    data-testid="profile-verified-badge"
                    title="Verified GoReflexa Account"
                    className="inline-flex items-center text-[#174F4B] shrink-0"
                  >
                    <BadgeCheck className="h-4.5 w-4.5 fill-[#174F4B] text-[#FAF7F0]" />
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm font-semibold text-[#48565C] truncate">
                @{user.username}
              </p>

              {user.bio?.trim() && (
                <p className="text-xs sm:text-sm text-[#263746] leading-snug line-clamp-3 break-words pt-0.5">
                  {user.bio.trim()}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-[#48565C] pt-1">
                {user.location?.trim() && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#174F4B]" />
                    <span>{user.location.trim()}</span>
                  </span>
                )}
                {user.displayId && (
                  <button
                    type="button"
                    onClick={handleCopyUserId}
                    data-testid="own-profile-user-id"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#174F4B] hover:underline cursor-pointer"
                    title="Copy 8-digit User ID"
                  >
                    <span>ID: {user.displayId}</span>
                    {copiedId ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Action Buttons Row: Edit Profile | Share Profile | QR Profile */}
          <div className="flex items-center gap-2.5 mb-4">
            {!isEditing ? (
              <>
                <button
                  type="button"
                  data-testid="profile-edit-btn"
                  onClick={() => {
                    setIsEditing(true);
                    setEditSection('basic');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer shadow-xs"
                >
                  <Edit3 className="h-3.5 w-3.5 shrink-0" />
                  <span>Edit Profile</span>
                </button>

                <button
                  type="button"
                  data-testid="profile-share-btn"
                  onClick={handleShareProfile}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-[#263746] font-bold text-xs sm:text-sm transition cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{shareSuccess ? 'Copied!' : 'Share Profile'}</span>
                </button>

                <button
                  type="button"
                  data-testid="profile-qr-btn"
                  onClick={() => setIsQrModalOpen(true)}
                  aria-label="Open QR Profile"
                  title="QR Profile"
                  className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-[#263746] flex items-center justify-center shrink-0 transition cursor-pointer"
                >
                  <QrCode className="h-4.5 w-4.5" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCancelInline}
                  disabled={savingInline}
                  className="flex-1 px-4 py-2.5 rounded-full border border-[#E3DDD0] bg-[#F5F0E6] text-xs sm:text-sm font-bold text-[#48565C] hover:text-[#263746] transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveInline}
                  disabled={savingInline}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#174F4B] hover:bg-[#1F635D] text-[#FAF7F0] font-bold text-xs sm:text-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{savingInline ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </>
            )}
          </div>

          {/* Stats Card (Posts | Followers | Following) + Deep Teal Honor Score Card */}
          <div className="grid grid-cols-12 gap-2.5 items-stretch">
            <div className="col-span-7 sm:col-span-8 rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6]/75 px-2 sm:px-4 py-2.5 grid grid-cols-3 divide-x divide-[#E3DDD0]">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('posts');
                  scrollToTabs();
                }}
                className="flex flex-col items-center justify-center text-center group cursor-pointer px-1"
              >
                <span className="text-sm sm:text-base font-extrabold text-[#263746] group-hover:text-[#174F4B]">
                  {postsCount}
                </span>
                <span className="text-[11px] font-semibold text-[#48565C]">Posts</span>
              </button>

              <button
                type="button"
                onClick={handleOpenFollowersModal}
                className="flex flex-col items-center justify-center text-center group cursor-pointer px-1"
              >
                <span className="text-sm sm:text-base font-extrabold text-[#263746] group-hover:text-[#174F4B]">
                  {followersCount}
                </span>
                <span className="text-[11px] font-semibold text-[#48565C]">Followers</span>
              </button>

              <button
                type="button"
                onClick={handleOpenFollowingModal}
                className="flex flex-col items-center justify-center text-center group cursor-pointer px-1"
              >
                <span className="text-sm sm:text-base font-extrabold text-[#263746] group-hover:text-[#174F4B]">
                  {followingCount}
                </span>
                <span className="text-[11px] font-semibold text-[#48565C]">Following</span>
              </button>
            </div>

            <button
              type="button"
              data-testid="profile-honor-score-card"
              onClick={() => setIsHonorModalOpen(true)}
              className="col-span-5 sm:col-span-4 rounded-2xl bg-gradient-to-br from-[#174F4B] to-[#1F635D] hover:brightness-105 text-[#FAF7F0] px-3 py-2.5 flex items-center justify-between gap-2 shadow-xs transition cursor-pointer text-left"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-8 w-8 rounded-full bg-[#FAF7F0]/15 border border-[#FAF7F0]/25 flex items-center justify-center shrink-0">
                  <Award className="h-4 w-4 text-[#FAF7F0]" />
                </div>
                <div className="min-w-0">
                  <p className="text-base sm:text-lg font-extrabold leading-none">{currentHpPoints}</p>
                  <p className="text-[10.5px] font-semibold text-[#DCE7DF] mt-0.5 truncate">
                    Honor Score
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[#DCE7DF] shrink-0" />
            </button>
          </div>

          {/* INLINE EDIT PROFILE INTERFACE (when Edit Profile clicked) */}
          {isEditing && (
            <div className="mt-4 pt-4 border-t border-[#E3DDD0] space-y-4 animate-in fade-in">
              {inlineError && (
                <div className="rounded-xl border border-[#174F4B]/50 bg-[#F5F0E6] p-3 text-xs font-medium text-[#174F4B]">
                  {inlineError}
                </div>
              )}

              {/* Edit Profile Responsive 2x2 Section Navigation Grid (Zero Horizontal Scrolling) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => setEditSection('basic')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition text-center select-none cursor-pointer ${
                    editSection === 'basic'
                      ? 'bg-[#174F4B] text-white'
                      : 'bg-[#FAF7F0] text-[#48565C] border border-[#E3DDD0] hover:text-[#174F4B]'
                  }`}
                >
                  <UserIcon className="h-4 w-4 shrink-0" />
                  <span>Basic Info</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditSection('about')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition text-center select-none cursor-pointer ${
                    editSection === 'about'
                      ? 'bg-[#174F4B] text-white'
                      : 'bg-[#FAF7F0] text-[#48565C] border border-[#E3DDD0] hover:text-[#174F4B]'
                  }`}
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>About Me</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditSection('education')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition text-center select-none cursor-pointer ${
                    editSection === 'education'
                      ? 'bg-[#174F4B] text-white'
                      : 'bg-[#FAF7F0] text-[#48565C] border border-[#E3DDD0] hover:text-[#174F4B]'
                  }`}
                >
                  <GraduationCap className="h-4 w-4 shrink-0" />
                  <span>Education</span>
                </button>

                <button
                  type="button"
                  onClick={() => setEditSection('interests')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition text-center select-none cursor-pointer ${
                    editSection === 'interests'
                      ? 'bg-[#174F4B] text-white'
                      : 'bg-[#FAF7F0] text-[#48565C] border border-[#E3DDD0] hover:text-[#174F4B]'
                  }`}
                >
                  <Heart className="h-4 w-4 shrink-0" />
                  <span>Interests</span>
                </button>
              </div>

              {/* SECTION 1: BASIC INFO */}
              {editSection === 'basic' && (
                <div className="space-y-3.5 bg-[#FAF7F0] dark:bg-[#FAF7F0] p-4 rounded-2xl border border-[#E3DDD0]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        value={editUsername}
                        onChange={(e) =>
                          setEditUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                        }
                        placeholder="username"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                      {usernameCheckMessage && (
                        <p
                          className={`mt-1 text-[11px] font-medium ${
                            usernameCheckStatus === 'available'
                              ? 'text-[#E1E2E5]'
                              : usernameCheckStatus === 'checking'
                              ? 'text-[#48565C]'
                              : 'text-[#174F4B]'
                          }`}
                        >
                          {usernameCheckMessage}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Headline / Tagline
                      </label>
                      <input
                        type="text"
                        value={editHeadline}
                        onChange={(e) => setEditHeadline(e.target.value)}
                        placeholder="e.g. Creative Thinker & Community Builder"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        placeholder="City, Country"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Personal Website / Portfolio
                      </label>
                      <input
                        type="url"
                        value={editWebsite}
                        onChange={(e) => setEditWebsite(e.target.value)}
                        placeholder="https://example.com"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Bio
                      </label>
                      <textarea
                        rows={3}
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        maxLength={500}
                        placeholder="Introduce yourself to the community..."
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] p-3 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    {/* Privacy Notice (Friends-Only — Public profile option removed) */}
                    <div className="sm:col-span-2 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] p-3.5 flex items-center gap-3">
                      <Lock className="h-4 w-4 text-[#174F4B] shrink-0" />
                      <p className="text-[11px] text-[#48565C]">
                        Your profile is private by default. Only you and your accepted friends can view your full profile details and friends-only posts.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 2: ABOUT ME */}
              {editSection === 'about' && (
                <div className="space-y-3.5 bg-[#FAF7F0] dark:bg-[#FAF7F0] p-4 rounded-2xl border border-[#E3DDD0]">
                  <div>
                    <label className="block text-xs font-bold text-[#263746] mb-1">
                      Who I Am
                    </label>
                    <textarea
                      rows={3}
                      value={aboutForm.whoIAm}
                      onChange={(e) => setAboutForm({ ...aboutForm, whoIAm: e.target.value })}
                      placeholder="Share your story and mindset..."
                      className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] p-3 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Personality &amp; Vibe
                      </label>
                      <input
                        type="text"
                        value={aboutForm.personality}
                        onChange={(e) => setAboutForm({ ...aboutForm, personality: e.target.value })}
                        placeholder="e.g. Curious, Calm &amp; Ambitious"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Core Strengths
                      </label>
                      <input
                        type="text"
                        value={aboutForm.strengths}
                        onChange={(e) => setAboutForm({ ...aboutForm, strengths: e.target.value })}
                        placeholder="e.g. Consistency, Creative Solutions"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Core Values
                      </label>
                      <input
                        type="text"
                        value={aboutForm.values}
                        onChange={(e) => setAboutForm({ ...aboutForm, values: e.target.value })}
                        placeholder="e.g. Integrity, Continuous Growth"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Primary Goals
                      </label>
                      <input
                        type="text"
                        value={aboutForm.goals}
                        onChange={(e) => setAboutForm({ ...aboutForm, goals: e.target.value })}
                        placeholder="e.g. Master modern web development"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 3: EDUCATION */}
              {editSection === 'education' && (
                <div className="space-y-3.5 bg-[#FAF7F0] dark:bg-[#FAF7F0] p-4 rounded-2xl border border-[#E3DDD0]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#E3DDD0]">
                    <span className="text-xs font-bold text-[#263746]">
                      Qualifications &amp; Degrees ({user.education?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenAddEdu}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow text-xs font-bold shadow-xs hover:bg-[#1F635D]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Qualification</span>
                    </button>
                  </div>

                  {user.education && user.education.length > 0 ? (
                    <div className="space-y-2.5">
                      {user.education.map((edu, idx) => (
                        <div
                          key={edu._id || idx}
                          className="p-3 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs sm:text-sm font-bold text-[#263746] truncate">
                              {edu.institutionName || edu.college || edu.school}
                            </h4>
                            <p className="text-[11px] text-[#48565C] truncate">
                              {edu.degree} {edu.major ? `• ${edu.major}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEditEdu(edu)}
                              className="p-1.5 rounded-lg text-[#48565C] hover:text-[#174F4B] hover:bg-[#FAF7F0]"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEducation(edu._id)}
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#48565C] text-center py-4">
                      No education qualifications listed yet. Click &quot;Add Qualification&quot; to add one.
                    </p>
                  )}
                </div>
              )}

              {/* SECTION 4: INTERESTS */}
              {editSection === 'interests' && (
                <div className="space-y-3.5 bg-[#FAF7F0] dark:bg-[#FAF7F0] p-4 rounded-2xl border border-[#E3DDD0]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Favourite Food
                      </label>
                      <input
                        type="text"
                        value={interestsForm.food}
                        onChange={(e) => setInterestsForm({ ...interestsForm, food: e.target.value })}
                        placeholder="e.g. Sushi, Pasta"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Favourite Colour
                      </label>
                      <input
                        type="text"
                        value={interestsForm.colour}
                        onChange={(e) => setInterestsForm({ ...interestsForm, colour: e.target.value })}
                        placeholder="e.g. Reflexa Blue"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Favourite Book
                      </label>
                      <input
                        type="text"
                        value={interestsForm.book}
                        onChange={(e) => setInterestsForm({ ...interestsForm, book: e.target.value })}
                        placeholder="e.g. Sapiens, The Alchemist"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Music &amp; Artists
                      </label>
                      <input
                        type="text"
                        value={interestsForm.music}
                        onChange={(e) => setInterestsForm({ ...interestsForm, music: e.target.value })}
                        placeholder="e.g. Classical, Lo-Fi, Indie"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Movies &amp; Series
                      </label>
                      <input
                        type="text"
                        value={interestsForm.movie}
                        onChange={(e) => setInterestsForm({ ...interestsForm, movie: e.target.value })}
                        placeholder="e.g. Inception, Interstellar"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#263746] mb-1">
                        Travel Destination
                      </label>
                      <input
                        type="text"
                        value={interestsForm.destination}
                        onChange={(e) =>
                          setInterestsForm({ ...interestsForm, destination: e.target.value })
                        }
                        placeholder="e.g. Kyoto, Switzerland"
                        className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Custom Tags */}
                  <div className="pt-2">
                    <label className="block text-xs font-bold text-[#263746] mb-1.5">
                      Custom Interest Tags
                    </label>
                    <div className="flex gap-2 mb-2">
                      <input
                        type="text"
                        value={customInterestInput}
                        onChange={(e) => setCustomInterestInput(e.target.value)}
                        placeholder="e.g. coding, mindfulness"
                        className="flex-1 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addCustomInterest();
                          }
                        }}
                      />
                      <button
                        type="button"
                        onClick={addCustomInterest}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow text-xs font-bold"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {interestsForm.customInterests.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 text-[#174F4B] text-xs font-semibold"
                        >
                          #{tag}
                          <button
                            type="button"
                            onClick={() => removeCustomInterest(tag)}
                            className="hover:text-red-500"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Action Bar */}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCancelInline}
                  disabled={savingInline}
                  className="px-4 py-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-xs sm:text-sm font-semibold text-[#48565C] hover:text-[#263746]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveInline}
                  disabled={savingInline}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow text-xs sm:text-sm font-bold shadow-card transition active:scale-95 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingInline ? 'Saving...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MY GROWTH JOURNEY CARD — Deep Teal Card Matching Reference Image 1 */}
      {!isEditing && (
        <div
          data-testid="profile-growth-journey-card"
          onClick={() => setIsStreakModalOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') setIsStreakModalOpen(true);
          }}
          className="relative rounded-3xl bg-gradient-to-br from-[#174F4B] via-[#1B5853] to-[#1F635D] text-[#FAF7F0] p-4 sm:p-5 shadow-card mb-4 overflow-hidden cursor-pointer hover:brightness-[1.03] transition"
        >
          {/* Subtle Mountain Silhouette Accent */}
          <svg
            viewBox="0 0 360 120"
            preserveAspectRatio="none"
            className="absolute right-0 bottom-0 h-28 w-64 opacity-20 pointer-events-none"
            aria-hidden="true"
          >
            <path d="M 0 120 L 90 36 L 175 82 L 260 22 L 360 120 Z" fill="#DCE7DF" />
          </svg>

          <div className="relative z-10 flex items-center justify-between gap-3 mb-3.5">
            <div className="flex items-start gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-[#FAF7F0]/15 flex items-center justify-center shrink-0 mt-0.5">
                <BarChart2 className="h-4.5 w-4.5 text-[#FAF7F0]" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight">
                  My Growth Journey
                </h2>
                <p className="text-xs font-medium text-[#DCE7DF]">
                  Track your habits and stay on course.
                </p>
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-[#DCE7DF] shrink-0" />
          </div>

          <div className="relative z-10 grid grid-cols-12 gap-2.5 items-center">
            {/* Circular Weekly Progress Ring */}
            <div className="col-span-4 flex items-center justify-center py-1">
              <div className="relative h-20 w-20 sm:h-22 sm:w-22 flex items-center justify-center">
                <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
                  <circle
                    cx="40"
                    cy="40"
                    r="33"
                    fill="none"
                    stroke="rgba(220,231,223,0.22)"
                    strokeWidth="6.5"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r="33"
                    fill="none"
                    stroke="#DCE7DF"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 33}
                    strokeDashoffset={
                      2 * Math.PI * 33 * (1 - Math.min(100, Math.max(0, weeklyPercent)) / 100)
                    }
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-base sm:text-lg font-extrabold leading-none">
                    {weeklyPercent}%
                  </span>
                  <span className="text-[10px] font-semibold text-[#DCE7DF] mt-0.5">
                    This Week
                  </span>
                </div>
              </div>
            </div>

            {/* Day Streak Mini Card */}
            <div className="col-span-4 rounded-2xl bg-[#FAF7F0] text-[#263746] px-2.5 py-3 flex flex-col items-center justify-center text-center shadow-xs">
              <div className="h-7 w-7 rounded-full bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center mb-1">
                <Flame className="h-4 w-4" />
              </div>
              <span className="text-base sm:text-lg font-extrabold leading-none">
                {currentStreak}
              </span>
              <span className="text-[11px] font-semibold text-[#48565C] mt-0.5">
                Day Streak
              </span>
            </div>

            {/* Habits Today Mini Card */}
            <div className="col-span-4 rounded-2xl bg-[#FAF7F0] text-[#263746] px-2.5 py-3 flex flex-col items-center justify-center text-center shadow-xs">
              <div className="h-7 w-7 rounded-full bg-[#DCE7DF] text-[#174F4B] flex items-center justify-center mb-1">
                <Target className="h-4 w-4" />
              </div>
              <span className="text-base sm:text-lg font-extrabold leading-none">
                {todayDone}/{todayScheduled}
              </span>
              <span className="text-[11px] font-semibold text-[#48565C] mt-0.5">
                Habits Today
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 2. SEGMENTED PILL TABS: POSTS | ACTIVITY (Matches Reference Image 1) */}
      <div
        id="profile-tabs-section"
        ref={tabsSectionRef}
        className="bg-[#FAF7F0] rounded-full border border-[#E3DDD0] shadow-xs p-1 mb-4 transition-colors"
      >
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            data-testid="profile-tab-posts"
            onClick={() => setActiveTab('posts')}
            className={`py-2.5 rounded-full flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition cursor-pointer select-none ${
              activeTab === 'posts'
                ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                : 'text-[#263746] hover:text-[#174F4B]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Posts ({postsCount})</span>
          </button>

          <button
            type="button"
            data-testid="profile-tab-activity"
            onClick={() => setActiveTab('activity')}
            className={`py-2.5 rounded-full flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition cursor-pointer select-none ${
              activeTab === 'activity'
                ? 'bg-[#174F4B] text-[#FAF7F0] shadow-xs'
                : 'text-[#263746] hover:text-[#174F4B]'
            }`}
          >
            <Activity className="h-4 w-4" />
            <span>Activity</span>
          </button>
        </div>
      </div>

      {/* 3. ACTIVITY TIMELINE TAB (Matches Reference Image 2) */}
      {activeTab === 'activity' && (
        <ActivityTimeline timezone={user.timezone || 'Asia/Kolkata'} />
      )}

      {/* 4. TAB 2: POSTS CONTENT (CLEAN RESPONSIVE GRID, THUMBNAILS, CLICK TO OPEN FULL DETAILS) */}
      {activeTab === 'posts' && (
        <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-5 sm:p-7 shadow-xs space-y-5 transition-colors mb-8 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DDD0] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-5 w-5 text-[#174F4B]" />
                <h3 className="text-lg sm:text-xl font-bold font-serif text-[#263746]">
                  My Posts ({userPosts.length})
                </h3>
              </div>
              <p className="text-xs text-[#48565C] mt-0.5">
                Updates, photo moments, and inspirations shared with the community.
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2">
              {/* Grid vs Feed toggle */}
              <div className="flex items-center bg-[#FAF7F0] dark:bg-[#FAF7F0] rounded-xl p-1 border border-[#E3DDD0]">
                <button
                  type="button"
                  onClick={() => setPostsViewMode('grid')}
                  className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                    postsViewMode === 'grid'
                      ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow shadow-xs'
                      : 'text-[#48565C] hover:text-[#174F4B]'
                  }`}
                  title="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                  <span className="hidden sm:inline">Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPostsViewMode('feed')}
                  className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                    postsViewMode === 'feed'
                      ? 'bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow shadow-xs'
                      : 'text-[#48565C] hover:text-[#174F4B]'
                  }`}
                  title="Feed list view"
                >
                  <List className="h-4 w-4" />
                  <span className="hidden sm:inline">Feed</span>
                </button>
              </div>

              <Link
                href="/feed"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#E3DDD0] bg-[#DCE7DF]/55 hover:border-[#174F4B] text-[#263746] text-xs font-bold transition"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#174F4B]" />
                <span>Social Feed</span>
              </Link>
            </div>
          </div>

          {loadingPosts ? (
            <div className="py-12 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent mx-auto" />
            </div>
          ) : userPosts.length > 0 ? (
            postsViewMode === 'grid' ? (
              /* RESPONSIVE 2-COLUMN POST GRID ON MOBILE (3-COL ON DESKTOP) */
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
                {userPosts.map((post) => {
                  const hasMedia = post.media && post.media.length > 0;
                  const firstMedia = hasMedia ? post.media![0] : null;
                  const mediaUrl = firstMedia ? getMediaUrl(firstMedia.url) : null;
                  return (
                    <div
                      key={post._id}
                      onClick={() => setSelectedPostForComments(post)}
                      className="group relative rounded-2xl overflow-hidden border border-[#E3DDD0] bg-[#FAF7F0] aspect-square flex flex-col justify-between cursor-pointer hover:shadow-md transition duration-200"
                    >
                      {hasMedia && mediaUrl ? (
                        <div className="absolute inset-0">
                          {firstMedia?.type === 'video' ? (
                            <video
                              src={mediaUrl}
                              muted
                              playsInline
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <img
                              src={mediaUrl}
                              alt="Post media"
                              className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent opacity-80 group-hover:opacity-95 transition" />
                        </div>
                      ) : (
                        <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between z-10">
                          <p className="text-xs sm:text-sm font-medium text-[#263746] line-clamp-4 leading-relaxed">
                            {post.caption || 'Update'}
                          </p>
                          <span className="text-[10px] text-[#48565C] font-mono">
                            {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ''}
                          </span>
                        </div>
                      )}

                      {/* Stats Overlay Bottom Row */}
                      <div className="relative z-10 p-2 sm:p-3 flex items-center justify-between mt-auto">
                        <div
                          className={`flex items-center gap-2.5 text-xs font-bold ${
                            hasMedia ? 'text-white' : 'text-[#48565C]'
                          }`}
                        >
                          <span className="flex items-center gap-1">
                            <Heart className="h-3.5 w-3.5 fill-current text-rose-500" />
                            <span>{post.likesCount || 0}</span>
                          </span>
                          <span className="flex items-center gap-1">
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>{post.commentsCount || 0}</span>
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPostForShare(post);
                          }}
                          className={`p-1.5 rounded-lg backdrop-blur-xs transition ${
                            hasMedia
                              ? 'text-white/80 hover:text-white bg-black/30'
                              : 'text-[#48565C] hover:text-[#174F4B]'
                          }`}
                          title="Share Post"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* DETAILED FEED LIST VIEW */
              <div className="space-y-4 max-w-xl mx-auto">
                {userPosts.map((post) => (
                  <PostCard
                    key={post._id}
                    post={post}
                    onPostDeleted={(id) => setUserPosts((prev) => prev.filter((p) => p._id !== id))}
                    onEditPost={(p) => setSelectedPostForEdit(p)}
                    onOpenComments={(p) => setSelectedPostForComments(p)}
                    onOpenShare={(p) => setSelectedPostForShare(p)}
                  />
                ))}
              </div>
            )
          ) : (
            <div className="py-10 text-center space-y-3">
              <p className="text-xs sm:text-sm text-[#48565C]">
                No posts shared yet. Upload your first photo or milestone directly from your profile!
              </p>
              <button
                type="button"
                onClick={() => setIsCreatePostOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create First Post</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* FOLLOWERS LIST MODAL */}
      {isFollowersModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3 shrink-0">
              <div className="flex items-center space-x-2">
                <Users className="h-5 w-5 text-[#174F4B]" />
                <h3 className="text-base font-bold font-serif text-[#263746]">
                  Followers ({followersList.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFollowersModalOpen(false)}
                className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingFollowList ? (
                <div className="py-8 text-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent mx-auto" />
                </div>
              ) : followersList.length > 0 ? (
                followersList.map((f) => (
                  <Link
                    key={f._id}
                    href={`/profile/${f.username}`}
                    onClick={() => setIsFollowersModalOpen(false)}
                    className="flex items-center justify-between p-3 rounded-2xl hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] border border-[#E3DDD0] transition"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="h-10 w-10 rounded-full overflow-hidden bg-[#FAF7F0] shrink-0 border border-[#DCE7F7]">
                        <img
                          src={f.avatar ? getMediaUrl(f.avatar) : getDefaultAvatar(f.name)}
                          alt={f.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#263746] truncate">
                          {f.name}
                        </p>
                        <p className="text-[11px] text-[#48565C] truncate">
                          @{f.username}
                        </p>
                      </div>
                    </div>
                    {f.honorPoints > 0 && (
                      <span className="text-[10px] font-bold text-[#174F4B] px-2 py-0.5 rounded-full bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 shrink-0">
                        {f.honorPoints} HP
                      </span>
                    )}
                  </Link>
                ))
              ) : (
                <p className="py-8 text-center text-xs text-[#48565C]">
                  No followers yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* FOLLOWING LIST MODAL */}
      {isFollowingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-md rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3 shrink-0">
              <div className="flex items-center space-x-2">
                <Users className="h-5 w-5 text-[#174F4B]" />
                <h3 className="text-base font-bold font-serif text-[#263746]">
                  Following ({followingList.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFollowingModalOpen(false)}
                className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingFollowList ? (
                <div className="py-8 text-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent mx-auto" />
                </div>
              ) : followingList.length > 0 ? (
                followingList.map((f) => (
                  <Link
                    key={f._id}
                    href={`/profile/${f.username}`}
                    onClick={() => setIsFollowingModalOpen(false)}
                    className="flex items-center justify-between p-3 rounded-2xl hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] border border-[#E3DDD0] transition"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="h-10 w-10 rounded-full overflow-hidden bg-[#FAF7F0] shrink-0 border border-[#DCE7F7]">
                        <img
                          src={f.avatar ? getMediaUrl(f.avatar) : getDefaultAvatar(f.name)}
                          alt={f.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-[#263746] truncate">
                          {f.name}
                        </p>
                        <p className="text-[11px] text-[#48565C] truncate">
                          @{f.username}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <p className="py-8 text-center text-xs text-[#48565C]">
                  Not following anyone yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDUCATION MODAL */}
      {isEduModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <h3 className="text-base font-bold font-serif text-[#263746]">
                {editingEdu ? 'Edit Qualification' : 'Add Education Record'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEduModalOpen(false)}
                className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEducation} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1">
                  School / College / University <span className="text-[#174F4B]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={eduForm.institutionName}
                  onChange={(e) => setEduForm({ ...eduForm, institutionName: e.target.value })}
                  placeholder="e.g. Stanford University"
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Degree
                  </label>
                  <input
                    type="text"
                    value={eduForm.degree}
                    onChange={(e) => setEduForm({ ...eduForm, degree: e.target.value })}
                    placeholder="e.g. Bachelor of Science"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Major / Field of Study
                  </label>
                  <input
                    type="text"
                    value={eduForm.major}
                    onChange={(e) => setEduForm({ ...eduForm, major: e.target.value })}
                    placeholder="e.g. Computer Science"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Start Year
                  </label>
                  <input
                    type="number"
                    value={eduForm.startYear}
                    onChange={(e) => setEduForm({ ...eduForm, startYear: e.target.value })}
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    End Year
                  </label>
                  <input
                    type="number"
                    disabled={eduForm.isCurrentlyStudying}
                    value={eduForm.endYear}
                    onChange={(e) => setEduForm({ ...eduForm, endYear: e.target.value })}
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={eduForm.isCurrentlyStudying}
                  onChange={(e) =>
                    setEduForm({ ...eduForm, isCurrentlyStudying: e.target.checked })
                  }
                  className="accent-[#174F4B] h-4 w-4"
                />
                <span className="text-xs font-semibold text-[#263746]">
                  I am currently studying here
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3DDD0]">
                <button
                  type="button"
                  onClick={() => setIsEduModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#48565C] hover:text-[#263746]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdu}
                  className="px-5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50"
                >
                  {isSavingEdu ? 'Saving...' : 'Save Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INTERESTS MODAL */}
      {isInterestsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-xl rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <h3 className="text-base font-bold font-serif text-[#263746]">
                Edit Interests &amp; Passions
              </h3>
              <button
                type="button"
                onClick={() => setIsInterestsModalOpen(false)}
                className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInterests} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Favourite Food
                  </label>
                  <input
                    type="text"
                    value={interestsForm.food}
                    onChange={(e) => setInterestsForm({ ...interestsForm, food: e.target.value })}
                    placeholder="e.g. Sushi, Pasta"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Favourite Colour
                  </label>
                  <input
                    type="text"
                    value={interestsForm.colour}
                    onChange={(e) => setInterestsForm({ ...interestsForm, colour: e.target.value })}
                    placeholder="e.g. Royal Blue"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Favourite Book
                  </label>
                  <input
                    type="text"
                    value={interestsForm.book}
                    onChange={(e) => setInterestsForm({ ...interestsForm, book: e.target.value })}
                    placeholder="e.g. Sapiens, The Alchemist"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Travel Destination
                  </label>
                  <input
                    type="text"
                    value={interestsForm.destination}
                    onChange={(e) =>
                      setInterestsForm({ ...interestsForm, destination: e.target.value })
                    }
                    placeholder="e.g. Kyoto, Japan"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Hobbies
                  </label>
                  <input
                    type="text"
                    value={interestsForm.hobby}
                    onChange={(e) => setInterestsForm({ ...interestsForm, hobby: e.target.value })}
                    placeholder="e.g. Photography, Hiking"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Sports &amp; Fitness
                  </label>
                  <input
                    type="text"
                    value={interestsForm.sport}
                    onChange={(e) => setInterestsForm({ ...interestsForm, sport: e.target.value })}
                    placeholder="e.g. Badminton, Yoga"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>

              {/* Custom Tags */}
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1.5">
                  Custom Interest Tags
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={customInterestInput}
                    onChange={(e) => setCustomInterestInput(e.target.value)}
                    placeholder="e.g. mindfulness, coding"
                    className="flex-1 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomInterest();
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={addCustomInterest}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow text-xs font-bold"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {interestsForm.customInterests.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 text-[#174F4B] text-xs font-semibold"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => removeCustomInterest(tag)}
                        className="hover:text-red-500"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3DDD0]">
                <button
                  type="button"
                  onClick={() => setIsInterestsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#48565C] hover:text-[#263746]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingInterests}
                  className="px-5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50"
                >
                  {isSavingInterests ? 'Saving...' : 'Save Interests'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ABOUT MODAL */}
      {isEditAboutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <h3 className="text-base font-bold font-serif text-[#263746]">
                Edit About Me &amp; Philosophy
              </h3>
              <button
                type="button"
                onClick={() => setIsEditAboutOpen(false)}
                className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAbout} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#263746] mb-1">
                  Who I Am
                </label>
                <textarea
                  rows={3}
                  value={aboutForm.whoIAm}
                  onChange={(e) => setAboutForm({ ...aboutForm, whoIAm: e.target.value })}
                  placeholder="Tell your story..."
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] p-3 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Personality
                  </label>
                  <input
                    type="text"
                    value={aboutForm.personality}
                    onChange={(e) => setAboutForm({ ...aboutForm, personality: e.target.value })}
                    placeholder="e.g. Calm, Inquisitive"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Core Strengths
                  </label>
                  <input
                    type="text"
                    value={aboutForm.strengths}
                    onChange={(e) => setAboutForm({ ...aboutForm, strengths: e.target.value })}
                    placeholder="e.g. Focus, Empathy"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Core Values
                  </label>
                  <input
                    type="text"
                    value={aboutForm.values}
                    onChange={(e) => setAboutForm({ ...aboutForm, values: e.target.value })}
                    placeholder="e.g. Honesty, Resilience"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#263746] mb-1">
                    Primary Goals
                  </label>
                  <input
                    type="text"
                    value={aboutForm.goals}
                    onChange={(e) => setAboutForm({ ...aboutForm, goals: e.target.value })}
                    placeholder="e.g. Build impactful tools"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E3DDD0]">
                <button
                  type="button"
                  onClick={() => setIsEditAboutOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#48565C] hover:text-[#263746]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAbout}
                  className="px-5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50"
                >
                  {isSavingAbout ? 'Saving...' : 'Save About'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COMMENTS DRAWER */}
      <CommentDrawer
        isOpen={!!selectedPostForComments}
        onClose={() => setSelectedPostForComments(null)}
        postId={selectedPostForComments?._id || ''}
        onCommentAdded={() => {
          if (selectedPostForComments) {
            setUserPosts((prev) =>
              prev.map((p) =>
                p._id === selectedPostForComments._id
                  ? { ...p, commentsCount: (p.commentsCount || 0) + 1 }
                  : p
              )
            );
          }
        }}
      />

      {/* SHARE MODAL */}
      <ShareModal
        isOpen={!!selectedPostForShare}
        onClose={() => setSelectedPostForShare(null)}
        post={selectedPostForShare}
      />

      {/* CREATE POST MODAL (Profile-only post creation with interactive image cropper) */}
      <CreatePostModal
        isOpen={isCreatePostOpen}
        onClose={() => setIsCreatePostOpen(false)}
        onPostCreated={(newPost) => {
          setUserPosts((prev) => [newPost, ...prev]);
          setProfileData((prev) =>
            prev
              ? {
                  ...prev,
                  stats: {
                    ...prev.stats,
                    postsCount: (prev.stats?.postsCount || 0) + 1,
                  },
                }
              : prev
          );
          setActiveTab('posts');
          setActionMessage('Post published to your profile!');
          setTimeout(() => setActionMessage(null), 3500);
        }}
      />

      {/* EDIT POST MODAL */}
      <EditPostModal
        isOpen={!!selectedPostForEdit}
        onClose={() => setSelectedPostForEdit(null)}
        post={selectedPostForEdit}
        onPostUpdated={(updatedPost) => {
          setUserPosts((prev) =>
            prev.map((p) => (p._id === updatedPost._id ? { ...p, ...updatedPost } : p))
          );
          setActionMessage('Post updated!');
          setTimeout(() => setActionMessage(null), 3000);
        }}
      />

      {/* PROFILE CAMERA CAPTURE MODAL WITH REAL-TIME FILTERS */}
      <CameraCaptureModal
        isOpen={isAvatarCameraOpen}
        onClose={() => setIsAvatarCameraOpen(false)}
        onCaptureConfirm={handleAvatarCameraCapture}
        title="Take Profile Photo"
        subtitle="Full-screen camera · Filters & crop"
        confirmLabel="Continue to Crop"
        allowVideo={false}
        defaultFacingMode="user"
        testId="profile-camera-modal"
      />

      {/* QR PROFILE MODAL */}
      <ProfileQrModal
        isOpen={isQrModalOpen}
        onClose={() => setIsQrModalOpen(false)}
        name={user.name}
        username={user.username}
        avatar={user.avatar}
      />

      {/* HONOR SCORE DETAILS MODAL */}
      {isHonorModalOpen && (
        <div
          data-testid="honor-score-details-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-in fade-in"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#174F4B]" />
                <h3 className="text-base font-extrabold text-[#263746]">Honor Score Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsHonorModalOpen(false)}
                className="h-8 w-8 rounded-full bg-[#F5F0E6] border border-[#E3DDD0] flex items-center justify-center text-[#48565C] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-[#174F4B] to-[#1F635D] text-[#FAF7F0] p-4 flex items-center justify-between">
              <div>
                <p className="text-3xl font-black leading-none">{currentHpPoints}</p>
                <p className="text-xs font-semibold text-[#DCE7DF] mt-1">Verified Honor Points</p>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FAF7F0]/15 text-xs font-bold">
                  Level {user.level || 1}
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#48565C] leading-relaxed">
              Your Honor Score reflects verified habit proof approvals, achievements, and authentic community contributions. Honor Score is calculated separately from your consecutive Day Streak.
            </p>
          </div>
        </div>
      )}

      {/* STREAK DETAILS MODAL */}
      {isStreakModalOpen && (
        <div
          data-testid="streak-details-modal"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 animate-in fade-in"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <div className="flex items-center gap-2">
                <Flame className="h-5 w-5 text-[#174F4B]" />
                <h3 className="text-base font-extrabold text-[#263746]">Day Streak &amp; Consistency</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsStreakModalOpen(false)}
                className="h-8 w-8 rounded-full bg-[#F5F0E6] border border-[#E3DDD0] flex items-center justify-center text-[#48565C] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#DCE7DF]/65 border border-[#C8D7CD] p-3.5 text-center">
                <p className="text-2xl font-black text-[#174F4B]">{currentStreak}</p>
                <p className="text-xs font-bold text-[#263746] mt-0.5">Current Day Streak</p>
              </div>
              <div className="rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] p-3.5 text-center">
                <p className="text-2xl font-black text-[#263746]">{longestStreak}</p>
                <p className="text-xs font-bold text-[#48565C] mt-0.5">Longest Streak</p>
              </div>
              <div className="rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] p-3.5 text-center">
                <p className="text-xl font-black text-[#263746]">
                  {todayDone}/{todayScheduled}
                </p>
                <p className="text-xs font-bold text-[#48565C] mt-0.5">
                  {streakSummary?.isTodayRestDay
                    ? 'No Habits Scheduled'
                    : streakSummary?.isTodayComplete
                    ? 'Today Complete'
                    : 'Today Pending'}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] p-3.5 text-center">
                <p className="text-xl font-black text-[#174F4B]">{nextMilestone} Days</p>
                <p className="text-xs font-bold text-[#48565C] mt-0.5">Next Milestone</p>
              </div>
            </div>

            <p className="text-xs text-[#48565C] leading-relaxed">
              A Day Streak increments ONLY after completing every habit scheduled for your local calendar day ({streakSummary?.timezone || user.timezone || 'Asia/Kolkata'}). Weekly completion: <strong className="text-[#263746]">{weeklyPercent}%</strong>.
            </p>
          </div>
        </div>
      )}

      {/* INTERACTIVE AVATAR CROPPER & FILTER MODAL */}
      <ImageCropperModal
        isOpen={!!avatarCropSource}
        imageSrc={avatarCropSource?.src || ''}
        fileName={avatarCropSource?.name || 'avatar.jpg'}
        title="Crop & Filter Profile Picture"
        circular={true}
        aspectOptions={[{ label: '1:1', value: 1 }]}
        defaultAspect={1}
        outputWidth={512}
        enableFilters
        onCancel={() => {
          if (avatarCropSource?.src.startsWith('blob:')) {
            URL.revokeObjectURL(avatarCropSource.src);
          }
          setAvatarCropSource(null);
        }}
        onCropComplete={handleAvatarCropComplete}
      />
    </UserLayout>
  );
}

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F0E6] dark:bg-slate-900 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-[#174F4B] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
