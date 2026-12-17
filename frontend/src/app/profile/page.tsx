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
} from 'lucide-react';

function ProfileContent() {
  const { user: authUser, isAuthenticated, isLoading, refreshUser } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [profileData, setProfileData] = useState<MyProfileResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  // EXACT TWO INSTAGRAM-STYLE TABS: ONLY 'overview' | 'posts' (Overview is default)
  const [activeTab, setActiveTab] = useState<'overview' | 'posts'>('overview');

  // Posts state & View mode (Grid default on mobile vs Feed)
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [postsViewMode, setPostsViewMode] = useState<'grid' | 'feed'>('grid');
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const [selectedPostForEdit, setSelectedPostForEdit] = useState<Post | null>(null);
  const [avatarCropSource, setAvatarCropSource] = useState<{ src: string; name: string } | null>(null);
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

  useEffect(() => {
    if (isAuthenticated || authUser) {
      loadProfile();
      loadUserActivity();
    }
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

  const handleShareProfile = () => {
    const url = `${window.location.origin}/profile/${profileData?.user?.username || ''}`;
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

  const handleAvatarCropComplete = (croppedFile: File, previewUrl: string) => {
    if (avatarCropSource?.src.startsWith('blob:')) {
      URL.revokeObjectURL(avatarCropSource.src);
    }
    if (avatarPreview?.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(croppedFile);
    setAvatarPreview(previewUrl);
    setAvatarCropSource(null);
  };

  // Cover file selection
  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setCoverPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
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
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
        </div>
      </UserLayout>
    );
  }

  if (!profileData) {
    return (
      <UserLayout>
        <div className="flex min-h-[50vh] flex-col items-center justify-center p-6 text-center">
          <div className="rounded-2xl border border-[#2C2D31] bg-[#141416] p-8 max-w-md shadow-card">
            <div className="h-12 w-12 rounded-full bg-[#A63D46]/15 text-[#A63D46] border border-[#A63D46]/30 flex items-center justify-center mx-auto mb-4">
              <UserIcon className="h-6 w-6" />
            </div>
            <h3 className="text-base font-bold text-white mb-2">Profile Unavailable</h3>
            <p className="text-xs text-[#8A8D93] mb-5 leading-relaxed">
              {profileError || 'Unable to load profile information at this time.'}
            </p>
            <button
              onClick={() => {
                loadProfile();
                loadUserActivity();
              }}
              className="px-5 py-2.5 rounded-xl bg-[#A63D46] text-white text-xs font-bold hover:bg-[#B64B54] transition cursor-pointer shadow-glow"
            >
              Retry Loading Profile
            </button>
          </div>
        </div>
      </UserLayout>
    );
  }

  const { user, stats } = profileData;
  const currentHpPoints = user.hpPoints ?? user.honorPoints ?? 0;
  const joinedYear = user.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Recent';

  // Instagram-style counts from real backend stats
  const postsCount = stats?.postsCount ?? userPosts.length ?? 0;
  const followersCount = stats?.followersCount ?? stats?.friendsCount ?? 0;
  const followingCount = stats?.followingCount ?? stats?.squadmatesCount ?? 0;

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
        <div className="mb-4 rounded-2xl border border-[#A63D46]/40 bg-[#141416] dark:bg-[#141416] p-3.5 text-xs sm:text-sm font-semibold text-[#A63D46] flex items-center justify-between shadow-xs animate-in fade-in">
          <div className="flex items-center space-x-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#A63D46]" />
            <span>{actionMessage}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-[#8A8D93] hover:text-white dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 1. INSTAGRAM-STYLE PROFILE HEADER CARD */}
      <div className="bg-[#141416] rounded-3xl border border-[#2C2D31] shadow-xs overflow-hidden mb-6 transition-colors">
        {/* Cover Banner */}
        <div className="relative h-32 sm:h-44 md:h-48 w-full bg-[#1A1A1D] overflow-hidden group">
          <img
            src={coverPreview || (user.coverImage ? getMediaUrl(user.coverImage) : getDefaultCover())}
            alt="Cover banner"
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = getDefaultCover();
            }}
          />
          <div className="absolute inset-0 bg-black/25" />

          {/* Account Activation Status Badge (Top-Right Corner — Strictly Backend-Verified Activated / Deactivated) */}
          {!isEditing && (() => {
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
              <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex items-center gap-2">
                <div
                  data-testid="profile-subscription-status"
                  data-account-status={isActivated ? 'activated' : 'deactivated'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide border shadow-xs backdrop-blur-sm ${
                    isActivated
                      ? 'bg-[#0B0B0C]/85 border-[#32D296]/50 text-[#32D296]'
                      : 'bg-[#141416]/90 border-[#A63D46]/50 text-[#E5A3A9]'
                  }`}
                  title={isActivated ? 'Account Activated' : 'Account Deactivated — Subscription required'}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isActivated ? 'bg-[#32D296]' : 'bg-[#A63D46]'
                    }`}
                  />
                  <span>{isActivated ? 'Activated' : 'Deactivated'}</span>
                </div>
                <Link
                  href={isActivated ? '/payment?reason=manage' : '/payment?reason=activate&next=/profile'}
                  data-testid="profile-subscription-action"
                  className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#A63D46] hover:bg-[#B64B54] text-white border border-[#A63D46] shadow-xs transition"
                >
                  {isActivated ? 'Manage Plan' : 'Activate'}
                </Link>
              </div>
            );
          })()}

          {/* Change Cover Button in edit mode */}
          {isEditing && (
            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/75 hover:bg-black/90 text-white text-xs font-semibold shadow-md transition"
              title="Change cover banner"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Change Cover</span>
            </button>
          )}
        </div>

        {/* Profile Info Container — Avatar overlaps cover edge; username & actions sit cleanly below cover on solid surface */}
        <div className="px-4 sm:px-8 pb-5 sm:pb-7 pt-3 sm:pt-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-7 mb-4">
            {/* Left: Profile Picture with Camera Overlay (ONLY avatar shifts up over cover edge) */}
            <div className="relative shrink-0 -mt-12 sm:-mt-16 md:-mt-20 z-10">
              <div className="h-20 w-20 sm:h-28 sm:w-28 md:h-32 md:w-32 rounded-full overflow-hidden border-4 border-[#141416] bg-[#141416] shadow-md flex items-center justify-center">
                <img
                  src={avatarPreview || (user.avatar ? getMediaUrl(user.avatar) : getDefaultAvatar(user.name))}
                  alt={user.name || 'User'}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(user.name);
                  }}
                />
              </div>

              {/* Camera Update Button (in edit mode only; no green online dot) */}
              {isEditing && (
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute inset-0 rounded-full bg-black/75 flex flex-col items-center justify-center text-white text-[11px] font-bold transition border-4 border-[#141416]"
                  title="Upload profile picture"
                >
                  <Camera className="h-4 w-4 mb-0.5" />
                  <span>Update</span>
                </button>
              )}
            </div>

            {/* Right: Username, Three Statistics (Posts | Followers | Following) & Actions */}
            <div className="flex-1 w-full min-w-0 space-y-3 pt-0.5 sm:pt-1">
              {/* Top row: Username & Edit Profile / Share Profile Buttons */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-lg sm:text-2xl font-bold font-serif text-white truncate">
                    @{user.username}
                  </h1>
                </div>

                {/* Header Action Buttons — Always clearly visible on desktop, laptop, tablet, and mobile */}
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {!isEditing ? (
                    <>
                      <button
                        type="button"
                        data-testid="profile-edit-btn"
                        onClick={() => {
                          setIsEditing(true);
                          setEditSection('basic');
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2 rounded-xl border border-[#2C2D31] bg-[#A63D46] hover:bg-[#8F333B] text-white font-bold text-xs sm:text-sm transition active:scale-95 cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5 shrink-0" />
                        <span>Edit Profile</span>
                      </button>

                      <button
                        type="button"
                        data-testid="profile-share-btn"
                        onClick={handleShareProfile}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 sm:px-4 sm:py-2 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:border-[#A63D46] text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                        title="Share profile link"
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{shareSuccess ? 'Copied!' : 'Share Profile'}</span>
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleCancelInline}
                        disabled={savingInline}
                        className="px-3.5 py-2 sm:px-4 sm:py-2 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] text-xs sm:text-sm font-semibold text-[#A5A8AE] hover:text-white transition cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveInline}
                        disabled={savingInline}
                        className="inline-flex items-center gap-1.5 px-4 py-2 sm:px-5 sm:py-2 rounded-xl bg-[#A63D46] hover:bg-[#8F333B] text-white font-bold text-xs sm:text-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{savingInline ? 'Saving...' : 'Save Changes'}</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Three Statistics: Posts | Followers | Following */}
              <div className="flex items-center justify-around sm:justify-start gap-3 sm:gap-8 py-2 border-y border-[#2C2D31] sm:border-y-0 sm:py-0 w-full">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('posts');
                    scrollToTabs();
                  }}
                  className="text-center sm:text-left group cursor-pointer"
                >
                  <span className="font-extrabold text-sm sm:text-base text-white group-hover:text-[#A63D46] dark:group-hover:text-[#A63D46]">
                    {postsCount}
                  </span>
                  <span className="text-xs sm:text-sm text-[#8A8D93] ml-1 sm:ml-1.5">
                    posts
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenFollowersModal}
                  className="text-center sm:text-left group cursor-pointer"
                >
                  <span className="font-extrabold text-sm sm:text-base text-white group-hover:text-[#A63D46] dark:group-hover:text-[#A63D46]">
                    {followersCount}
                  </span>
                  <span className="text-xs sm:text-sm text-[#8A8D93] ml-1 sm:ml-1.5">
                    followers
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenFollowingModal}
                  className="text-center sm:text-left group cursor-pointer"
                >
                  <span className="font-extrabold text-sm sm:text-base text-white group-hover:text-[#A63D46] dark:group-hover:text-[#A63D46]">
                    {followingCount}
                  </span>
                  <span className="text-xs sm:text-sm text-[#8A8D93] ml-1 sm:ml-1.5">
                    following
                  </span>
                </button>
              </div>

              {/* Below statistics: Name, Bio, Location, Details */}
              {!isEditing && (
                <div className="space-y-1.5 pt-1">
                  <h2 className="text-sm sm:text-base font-bold text-white break-words">
                    {user.name}
                  </h2>

                  {user.headline?.trim() && (
                    <p className="text-xs sm:text-sm font-semibold text-[#A63D46] break-words">
                      {user.headline.trim()}
                    </p>
                  )}

                  {user.bio?.trim() && (
                    <p className="text-xs sm:text-sm text-white/90 leading-relaxed max-w-2xl whitespace-pre-line break-words">
                      {user.bio.trim()}
                    </p>
                  )}

                  {/* Metadata: Location, Joined, User ID, Website */}
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs text-[#8A8D93] pt-1">
                    {user.location?.trim() && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#A63D46]" />
                        <span>{user.location.trim()}</span>
                      </span>
                    )}

                    {(user as any).website?.trim() && (
                      <a
                        href={(user as any).website.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[#A63D46] hover:underline"
                      >
                        <Globe className="h-3.5 w-3.5" />
                        <span className="truncate max-w-[180px]">
                          {(user as any).website.trim().replace(/^https?:\/\//, '')}
                        </span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}

                    <span className="flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Joined {joinedYear}</span>
                    </span>

                    {user.displayId && (
                      <button
                        type="button"
                        onClick={handleCopyUserId}
                        data-testid="own-profile-user-id"
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#1A1A1D] border border-[#2C2D31] hover:border-[#A63D46] text-xs font-semibold text-white transition cursor-pointer"
                        title="Copy your 8-digit User ID (only visible to you)"
                      >
                        <span className="text-[#8A8D93]">User ID:</span>
                        <span className="font-mono tracking-wide">{user.displayId}</span>
                        {copiedId ? (
                          <Check className="h-3 w-3 text-[#E5A3A9]" />
                        ) : (
                          <Copy className="h-3 w-3 text-[#8A8D93]" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* INLINE EDIT PROFILE INTERFACE (RESPONSIVE 2X2 GRID, VERTICAL FLOW) */}
          {isEditing && (
            <div className="mt-4 pt-4 border-t border-[#2C2D31] space-y-4 animate-in fade-in">
              {inlineError && (
                <div className="rounded-xl border border-[#A63D46]/50 bg-[#0B0B0C] p-3 text-xs font-medium text-[#E5A3A9]">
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
                      ? 'bg-[#A63D46] text-white'
                      : 'bg-[#141416] text-[#8A8D93] border border-[#2C2D31] hover:text-white'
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
                      ? 'bg-[#A63D46] text-white'
                      : 'bg-[#141416] text-[#8A8D93] border border-[#2C2D31] hover:text-white'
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
                      ? 'bg-[#A63D46] text-white'
                      : 'bg-[#141416] text-[#8A8D93] border border-[#2C2D31] hover:text-white'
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
                      ? 'bg-[#A63D46] text-white'
                      : 'bg-[#141416] text-[#8A8D93] border border-[#2C2D31] hover:text-white'
                  }`}
                >
                  <Heart className="h-4 w-4 shrink-0" />
                  <span>Interests</span>
                </button>
              </div>

              {/* SECTION 1: BASIC INFO */}
              {editSection === 'basic' && (
                <div className="space-y-3.5 bg-[#141416] dark:bg-[#141416] p-4 rounded-2xl border border-[#2C2D31]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        value={editUsername}
                        onChange={(e) =>
                          setEditUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                        }
                        placeholder="username"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                      {usernameCheckMessage && (
                        <p
                          className={`mt-1 text-[11px] font-medium ${
                            usernameCheckStatus === 'available'
                              ? 'text-[#E1E2E5]'
                              : usernameCheckStatus === 'checking'
                              ? 'text-[#8A8D93]'
                              : 'text-[#E5A3A9]'
                          }`}
                        >
                          {usernameCheckMessage}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Headline / Tagline
                      </label>
                      <input
                        type="text"
                        value={editHeadline}
                        onChange={(e) => setEditHeadline(e.target.value)}
                        placeholder="e.g. Creative Thinker & Community Builder"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Location
                      </label>
                      <input
                        type="text"
                        value={editLocation}
                        onChange={(e) => setEditLocation(e.target.value)}
                        placeholder="City, Country"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-white mb-1">
                        Personal Website / Portfolio
                      </label>
                      <input
                        type="url"
                        value={editWebsite}
                        onChange={(e) => setEditWebsite(e.target.value)}
                        placeholder="https://example.com"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-white mb-1">
                        Bio
                      </label>
                      <textarea
                        rows={3}
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        maxLength={500}
                        placeholder="Introduce yourself to the community..."
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] p-3 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    {/* Privacy Notice (Friends-Only — Public profile option removed) */}
                    <div className="sm:col-span-2 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] p-3.5 flex items-center gap-3">
                      <Lock className="h-4 w-4 text-[#A63D46] shrink-0" />
                      <p className="text-[11px] text-[#8A8D93]">
                        Your profile is private by default. Only you and your accepted friends can view your full profile details and friends-only posts.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 2: ABOUT ME */}
              {editSection === 'about' && (
                <div className="space-y-3.5 bg-[#141416] dark:bg-[#141416] p-4 rounded-2xl border border-[#2C2D31]">
                  <div>
                    <label className="block text-xs font-bold text-white mb-1">
                      Who I Am
                    </label>
                    <textarea
                      rows={3}
                      value={aboutForm.whoIAm}
                      onChange={(e) => setAboutForm({ ...aboutForm, whoIAm: e.target.value })}
                      placeholder="Share your story and mindset..."
                      className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] p-3 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Personality &amp; Vibe
                      </label>
                      <input
                        type="text"
                        value={aboutForm.personality}
                        onChange={(e) => setAboutForm({ ...aboutForm, personality: e.target.value })}
                        placeholder="e.g. Curious, Calm &amp; Ambitious"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Core Strengths
                      </label>
                      <input
                        type="text"
                        value={aboutForm.strengths}
                        onChange={(e) => setAboutForm({ ...aboutForm, strengths: e.target.value })}
                        placeholder="e.g. Consistency, Creative Solutions"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Core Values
                      </label>
                      <input
                        type="text"
                        value={aboutForm.values}
                        onChange={(e) => setAboutForm({ ...aboutForm, values: e.target.value })}
                        placeholder="e.g. Integrity, Continuous Growth"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Primary Goals
                      </label>
                      <input
                        type="text"
                        value={aboutForm.goals}
                        onChange={(e) => setAboutForm({ ...aboutForm, goals: e.target.value })}
                        placeholder="e.g. Master modern web development"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SECTION 3: EDUCATION */}
              {editSection === 'education' && (
                <div className="space-y-3.5 bg-[#141416] dark:bg-[#141416] p-4 rounded-2xl border border-[#2C2D31]">
                  <div className="flex items-center justify-between pb-2 border-b border-[#2C2D31]">
                    <span className="text-xs font-bold text-white">
                      Qualifications &amp; Degrees ({user.education?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenAddEdu}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow text-xs font-bold shadow-xs hover:bg-[#8A3038]"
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
                          className="p-3 rounded-xl bg-[#141416] border border-[#2C2D31] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                              {edu.institutionName || edu.college || edu.school}
                            </h4>
                            <p className="text-[11px] text-[#8A8D93] truncate">
                              {edu.degree} {edu.major ? `• ${edu.major}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleOpenEditEdu(edu)}
                              className="p-1.5 rounded-lg text-[#8A8D93] hover:text-[#A63D46] hover:bg-[#141416]"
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
                    <p className="text-xs text-[#8A8D93] text-center py-4">
                      No education qualifications listed yet. Click &quot;Add Qualification&quot; to add one.
                    </p>
                  )}
                </div>
              )}

              {/* SECTION 4: INTERESTS */}
              {editSection === 'interests' && (
                <div className="space-y-3.5 bg-[#141416] dark:bg-[#141416] p-4 rounded-2xl border border-[#2C2D31]">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Favourite Food
                      </label>
                      <input
                        type="text"
                        value={interestsForm.food}
                        onChange={(e) => setInterestsForm({ ...interestsForm, food: e.target.value })}
                        placeholder="e.g. Sushi, Pasta"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Favourite Colour
                      </label>
                      <input
                        type="text"
                        value={interestsForm.colour}
                        onChange={(e) => setInterestsForm({ ...interestsForm, colour: e.target.value })}
                        placeholder="e.g. Reflexa Blue"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Favourite Book
                      </label>
                      <input
                        type="text"
                        value={interestsForm.book}
                        onChange={(e) => setInterestsForm({ ...interestsForm, book: e.target.value })}
                        placeholder="e.g. Sapiens, The Alchemist"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Music &amp; Artists
                      </label>
                      <input
                        type="text"
                        value={interestsForm.music}
                        onChange={(e) => setInterestsForm({ ...interestsForm, music: e.target.value })}
                        placeholder="e.g. Classical, Lo-Fi, Indie"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Movies &amp; Series
                      </label>
                      <input
                        type="text"
                        value={interestsForm.movie}
                        onChange={(e) => setInterestsForm({ ...interestsForm, movie: e.target.value })}
                        placeholder="e.g. Inception, Interstellar"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-white mb-1">
                        Travel Destination
                      </label>
                      <input
                        type="text"
                        value={interestsForm.destination}
                        onChange={(e) =>
                          setInterestsForm({ ...interestsForm, destination: e.target.value })
                        }
                        placeholder="e.g. Kyoto, Switzerland"
                        className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Custom Tags */}
                  <div className="pt-2">
                    <label className="block text-xs font-bold text-white mb-1.5">
                      Custom Interest Tags
                    </label>
                    <div className="flex gap-2 mb-2">
                      <input
                        type="text"
                        value={customInterestInput}
                        onChange={(e) => setCustomInterestInput(e.target.value)}
                        placeholder="e.g. coding, mindfulness"
                        className="flex-1 rounded-xl border border-[#2C2D31] bg-[#141416] px-3 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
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
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow text-xs font-bold"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {interestsForm.customInterests.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#141416] dark:bg-[#1A1A1D] text-[#A63D46] text-xs font-semibold"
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
                  className="px-4 py-2 rounded-xl border border-[#2C2D31] bg-[#141416] text-xs sm:text-sm font-semibold text-[#8A8D93] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveInline}
                  disabled={savingInline}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] hover:opacity-90 text-white shadow-glow text-xs sm:text-sm font-bold shadow-card transition active:scale-95 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  <span>{savingInline ? 'Saving...' : 'Save Profile Changes'}</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. EXACT INSTAGRAM-STYLE PROFILE TABS (ONLY OVERVIEW AND POSTS) */}
      <div
        id="profile-tabs-section"
        ref={tabsSectionRef}
        className="bg-[#141416] rounded-2xl border border-[#2C2D31] mb-6 shadow-xs overflow-hidden transition-colors"
      >
        <div className="flex items-center justify-around">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`flex-1 py-3.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition border-b-2 cursor-pointer select-none ${
              activeTab === 'overview'
                ? 'border-[#A63D46] text-[#A63D46] bg-[#1A1A1D]'
                : 'border-transparent text-[#8A8D93] hover:text-white dark:hover:text-white'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span className="uppercase tracking-wider text-xs">Overview</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`flex-1 py-3.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition border-b-2 cursor-pointer select-none ${
              activeTab === 'posts'
                ? 'border-[#A63D46] text-[#A63D46] bg-[#1A1A1D]'
                : 'border-transparent text-[#8A8D93] hover:text-white dark:hover:text-white'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            <span className="uppercase tracking-wider text-xs">Posts ({postsCount})</span>
          </button>
        </div>
      </div>

      {/* 3. TAB 1: OVERVIEW CONTENT (DISPLAYS ABOUT, EDUCATION, INTERESTS, AND HONOR POINTS) */}
      {activeTab === 'overview' && (() => {
        const hasAboutMe = !!(
          user.aboutMe?.whoIAm?.trim() ||
          user.aboutMe?.personality?.trim() ||
          user.aboutMe?.strengths?.trim() ||
          user.aboutMe?.values?.trim() ||
          user.aboutMe?.goals?.trim() ||
          user.bio?.trim()
        );

        const hasEducation = Array.isArray(user.education) && user.education.length > 0;

        const validInterests = [
          { label: 'Favourite Food', value: user.personalInterests?.food?.trim(), icon: '🍔' },
          { label: 'Favourite Colour', value: user.personalInterests?.colour?.trim(), icon: '🎨' },
          { label: 'Music & Artists', value: user.personalInterests?.music?.trim(), icon: '🎧' },
          { label: 'Movies & Series', value: user.personalInterests?.movie?.trim(), icon: '🎬' },
          { label: 'Books', value: user.personalInterests?.book?.trim(), icon: '📚' },
          { label: 'Sports & Fitness', value: user.personalInterests?.sport?.trim(), icon: '⚽' },
          {
            label: 'Travel Destination',
            value: (user.personalInterests?.destination || user.personalInterests?.travel)?.trim(),
            icon: '✈️',
          },
          { label: 'Hobbies', value: user.personalInterests?.hobby?.trim(), icon: '🧩' },
          { label: 'Favorite Game', value: user.personalInterests?.game?.trim(), icon: '🎮' },
        ].filter((item) => !!item.value);

        const hasCustomInterests =
          Array.isArray(user.personalInterests?.customInterests) &&
          user.personalInterests.customInterests.length > 0;
        const hasInterests = validInterests.length > 0 || hasCustomInterests;

        return (
          <div className="space-y-6 mb-8 animate-in fade-in">
            {/* Top Row: About & Verified Honor Points */}
            <div className={`grid grid-cols-1 ${hasAboutMe ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-6`}>
              {/* About Card - Only shown if hasAboutMe */}
              {hasAboutMe && (
                <div className="md:col-span-2 bg-[#141416] rounded-3xl border border-[#2C2D31] p-5 sm:p-7 shadow-xs space-y-4">
                  <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
                    <h3 className="text-base sm:text-lg font-bold font-serif text-white flex items-center gap-2">
                      <UserIcon className="h-4 w-4 text-[#A63D46]" />
                      <span>About Me &amp; Philosophy</span>
                    </h3>
                  </div>

                  <div className="space-y-4">
                    {(user.aboutMe?.whoIAm?.trim() || user.bio?.trim()) && (
                      <div>
                        <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block mb-1">
                          Who I Am
                        </span>
                        <p className="text-xs sm:text-sm text-white leading-relaxed break-words">
                          {user.aboutMe?.whoIAm || user.bio}
                        </p>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#2C2D31]">
                      {user.aboutMe?.personality?.trim() && (
                        <div>
                          <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block mb-0.5">
                            Personality &amp; Vibe
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white break-words">
                            {user.aboutMe.personality}
                          </p>
                        </div>
                      )}

                      {user.aboutMe?.strengths?.trim() && (
                        <div>
                          <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block mb-0.5">
                            Core Strengths
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white break-words">
                            {user.aboutMe.strengths}
                          </p>
                        </div>
                      )}

                      {user.aboutMe?.values?.trim() && (
                        <div>
                          <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block mb-0.5">
                            Core Values
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white break-words">
                            {user.aboutMe.values}
                          </p>
                        </div>
                      )}

                      {user.aboutMe?.goals?.trim() && (
                        <div>
                          <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block mb-0.5">
                            Primary Goals
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white break-words">
                            {user.aboutMe.goals}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Verified Honor Points Card */}
              <div className="bg-[#141416] rounded-3xl border border-[#2C2D31] p-5 sm:p-7 shadow-xs space-y-3 flex flex-col justify-between">
                <div>
                  <h3 className="text-base font-bold font-serif text-white flex items-center gap-2 mb-3">
                    <Award className="h-5 w-5 text-[#A63D46]" />
                    <span>Verified Honor Points</span>
                  </h3>
                  <div className="flex items-baseline gap-2 mb-2">
                    <span className="text-3xl sm:text-4xl font-black text-[#A63D46]">
                      {currentHpPoints}
                    </span>
                    <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider">
                      Honor Points
                    </span>
                  </div>
                  <p className="text-xs text-[#8A8D93] leading-relaxed pt-2 border-t border-[#2C2D31]">
                    Earned through verified community milestones, achievements, and contributions.
                  </p>
                </div>
              </div>
            </div>

            {/* Education Timeline Card - Only shown if user has education records */}
            {hasEducation && (
              <div className="bg-[#141416] rounded-3xl border border-[#2C2D31] p-5 sm:p-7 shadow-xs space-y-5">
                <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold font-serif text-white flex items-center gap-2">
                      <GraduationCap className="h-5 w-5 text-[#A63D46]" />
                      <span>Education Timeline</span>
                    </h3>
                    <p className="text-xs text-[#8A8D93] mt-0.5">
                      Academic qualifications, schools, colleges, and university degrees.
                    </p>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {user.education!.map((edu, idx) => (
                    <div
                      key={edu._id || idx}
                      className="p-4 sm:p-5 rounded-2xl bg-[#141416] border border-[#2C2D31] flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 transition hover:border-[#A63D46]"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-[#141416] flex items-center justify-center text-[#A63D46] shrink-0 mt-0.5 border border-[#2C2D31]">
                          <GraduationCap className="h-5 w-5" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm sm:text-base font-bold text-white break-words">
                              {edu.institutionName || edu.college || edu.school}
                            </h4>
                            {edu.institutionType && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[#141416] text-[#A63D46] border border-[#2C2D31]">
                                {edu.institutionType}
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-[#8A8D93]">
                            {edu.degree} {edu.major ? `• ${edu.major}` : ''}
                          </p>
                          <span className="text-xs font-mono text-[#8A8D93] block">
                            {edu.startYear || ''} –{' '}
                            {edu.isCurrentlyStudying
                              ? 'Present'
                              : edu.endYear || edu.graduationYear || ''}
                          </span>
                          {edu.description && (
                            <p className="text-xs text-white pt-1 leading-relaxed max-w-2xl break-words">
                              {edu.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Interests & Passions Card - Only shown if user has interests */}
            {hasInterests && (
              <div className="bg-[#141416] rounded-3xl border border-[#2C2D31] p-5 sm:p-7 shadow-xs space-y-5">
                <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold font-serif text-white flex items-center gap-2">
                      <Heart className="h-5 w-5 text-[#A63D46]" />
                      <span>Interests &amp; Passions</span>
                    </h3>
                    <p className="text-xs text-[#8A8D93] mt-0.5">
                      Favourite food, colours, books, music, travel destinations, and custom hobbies.
                    </p>
                  </div>
                </div>

                {validInterests.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5 sm:gap-4">
                    {validInterests.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 sm:p-4 rounded-2xl bg-[#141416] border border-[#2C2D31] flex items-start gap-3"
                      >
                        <span className="text-2xl select-none">{item.icon}</span>
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block">
                            {item.label}
                          </span>
                          <p className="text-xs sm:text-sm font-semibold text-white mt-0.5 truncate">
                            {item.value}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {hasCustomInterests && (
                  <div className="pt-2">
                    <span className="text-xs font-bold text-[#8A8D93] uppercase tracking-wider block mb-2">
                      Custom Interests &amp; Tags
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {user.personalInterests!.customInterests!.map((interest, idx) => (
                        <span
                          key={idx}
                          className="px-3 py-1 rounded-full bg-[#141416] border border-[#2C2D31] text-[#A63D46] text-xs font-semibold"
                        >
                          #{interest}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* 4. TAB 2: POSTS CONTENT (CLEAN RESPONSIVE GRID, THUMBNAILS, CLICK TO OPEN FULL DETAILS) */}
      {activeTab === 'posts' && (
        <div className="bg-[#141416] rounded-3xl border border-[#2C2D31] p-5 sm:p-7 shadow-xs space-y-5 transition-colors mb-8 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2C2D31] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <LayoutGrid className="h-5 w-5 text-[#A63D46]" />
                <h3 className="text-lg sm:text-xl font-bold font-serif text-white">
                  My Posts ({userPosts.length})
                </h3>
              </div>
              <p className="text-xs text-[#8A8D93] mt-0.5">
                Updates, photo moments, and inspirations shared with the community.
              </p>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-2">
              {/* Grid vs Feed toggle */}
              <div className="flex items-center bg-[#141416] dark:bg-[#141416] rounded-xl p-1 border border-[#2C2D31]">
                <button
                  type="button"
                  onClick={() => setPostsViewMode('grid')}
                  className={`p-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                    postsViewMode === 'grid'
                      ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow shadow-xs'
                      : 'text-[#8A8D93] hover:text-white'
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
                      ? 'bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow shadow-xs'
                      : 'text-[#8A8D93] hover:text-white'
                  }`}
                  title="Feed list view"
                >
                  <List className="h-4 w-4" />
                  <span className="hidden sm:inline">Feed</span>
                </button>
              </div>

              <Link
                href="/feed"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#2C2D31] bg-[#1A1A1D] hover:border-[#A63D46] text-white text-xs font-bold transition"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#A63D46]" />
                <span>Social Feed</span>
              </Link>
            </div>
          </div>

          {loadingPosts ? (
            <div className="py-12 text-center">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent mx-auto" />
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
                      className="group relative rounded-2xl overflow-hidden border border-[#2C2D31] bg-[#141416] aspect-square flex flex-col justify-between cursor-pointer hover:shadow-md transition duration-200"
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
                          <p className="text-xs sm:text-sm font-medium text-white line-clamp-4 leading-relaxed">
                            {post.caption || 'Update'}
                          </p>
                          <span className="text-[10px] text-[#8A8D93] font-mono">
                            {post.createdAt ? new Date(post.createdAt).toLocaleDateString() : ''}
                          </span>
                        </div>
                      )}

                      {/* Stats Overlay Bottom Row */}
                      <div className="relative z-10 p-2 sm:p-3 flex items-center justify-between mt-auto">
                        <div
                          className={`flex items-center gap-2.5 text-xs font-bold ${
                            hasMedia ? 'text-white' : 'text-[#8A8D93]'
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
                              : 'text-[#8A8D93] hover:text-[#A63D46]'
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
              <p className="text-xs sm:text-sm text-[#8A8D93]">
                No posts shared yet. Upload your first photo or milestone directly from your profile!
              </p>
              <button
                type="button"
                onClick={() => setIsCreatePostOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold transition cursor-pointer"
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
          <div className="w-full max-w-md rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3 shrink-0">
              <div className="flex items-center space-x-2">
                <Users className="h-5 w-5 text-[#A63D46]" />
                <h3 className="text-base font-bold font-serif text-white">
                  Followers ({followersList.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFollowersModalOpen(false)}
                className="text-[#8A8D93] hover:text-white dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingFollowList ? (
                <div className="py-8 text-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent mx-auto" />
                </div>
              ) : followersList.length > 0 ? (
                followersList.map((f) => (
                  <Link
                    key={f._id}
                    href={`/profile/${f.username}`}
                    onClick={() => setIsFollowersModalOpen(false)}
                    className="flex items-center justify-between p-3 rounded-2xl hover:bg-[#141416] dark:hover:bg-[#141416] border border-[#2C2D31] transition"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="h-10 w-10 rounded-full overflow-hidden bg-[#141416] shrink-0 border border-[#DCE7F7]">
                        <img
                          src={f.avatar ? getMediaUrl(f.avatar) : getDefaultAvatar(f.name)}
                          alt={f.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                          {f.name}
                        </p>
                        <p className="text-[11px] text-[#8A8D93] truncate">
                          @{f.username}
                        </p>
                      </div>
                    </div>
                    {f.honorPoints > 0 && (
                      <span className="text-[10px] font-bold text-[#A63D46] px-2 py-0.5 rounded-full bg-[#141416] dark:bg-[#1A1A1D] shrink-0">
                        {f.honorPoints} HP
                      </span>
                    )}
                  </Link>
                ))
              ) : (
                <p className="py-8 text-center text-xs text-[#8A8D93]">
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
          <div className="w-full max-w-md rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3 shrink-0">
              <div className="flex items-center space-x-2">
                <Users className="h-5 w-5 text-[#A63D46]" />
                <h3 className="text-base font-bold font-serif text-white">
                  Following ({followingList.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFollowingModalOpen(false)}
                className="text-[#8A8D93] hover:text-white dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {loadingFollowList ? (
                <div className="py-8 text-center">
                  <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#A63D46] border-t-transparent mx-auto" />
                </div>
              ) : followingList.length > 0 ? (
                followingList.map((f) => (
                  <Link
                    key={f._id}
                    href={`/profile/${f.username}`}
                    onClick={() => setIsFollowingModalOpen(false)}
                    className="flex items-center justify-between p-3 rounded-2xl hover:bg-[#141416] dark:hover:bg-[#141416] border border-[#2C2D31] transition"
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      <div className="h-10 w-10 rounded-full overflow-hidden bg-[#141416] shrink-0 border border-[#DCE7F7]">
                        <img
                          src={f.avatar ? getMediaUrl(f.avatar) : getDefaultAvatar(f.name)}
                          alt={f.name}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                          {f.name}
                        </p>
                        <p className="text-[11px] text-[#8A8D93] truncate">
                          @{f.username}
                        </p>
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <p className="py-8 text-center text-xs text-[#8A8D93]">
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
          <div className="w-full max-w-lg rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <h3 className="text-base font-bold font-serif text-white">
                {editingEdu ? 'Edit Qualification' : 'Add Education Record'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEduModalOpen(false)}
                className="text-[#8A8D93] hover:text-white dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEducation} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  School / College / University <span className="text-[#A63D46]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={eduForm.institutionName}
                  onChange={(e) => setEduForm({ ...eduForm, institutionName: e.target.value })}
                  placeholder="e.g. Stanford University"
                  className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Degree
                  </label>
                  <input
                    type="text"
                    value={eduForm.degree}
                    onChange={(e) => setEduForm({ ...eduForm, degree: e.target.value })}
                    placeholder="e.g. Bachelor of Science"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Major / Field of Study
                  </label>
                  <input
                    type="text"
                    value={eduForm.major}
                    onChange={(e) => setEduForm({ ...eduForm, major: e.target.value })}
                    placeholder="e.g. Computer Science"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Start Year
                  </label>
                  <input
                    type="number"
                    value={eduForm.startYear}
                    onChange={(e) => setEduForm({ ...eduForm, startYear: e.target.value })}
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    End Year
                  </label>
                  <input
                    type="number"
                    disabled={eduForm.isCurrentlyStudying}
                    value={eduForm.endYear}
                    onChange={(e) => setEduForm({ ...eduForm, endYear: e.target.value })}
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none disabled:opacity-50"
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
                  className="accent-[#A63D46] h-4 w-4"
                />
                <span className="text-xs font-semibold text-white">
                  I am currently studying here
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2C2D31]">
                <button
                  type="button"
                  onClick={() => setIsEduModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#8A8D93] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdu}
                  className="px-5 py-2 rounded-xl bg-[#A63D46] hover:bg-[#8A3038] text-xs font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50"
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
          <div className="w-full max-w-xl rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <h3 className="text-base font-bold font-serif text-white">
                Edit Interests &amp; Passions
              </h3>
              <button
                type="button"
                onClick={() => setIsInterestsModalOpen(false)}
                className="text-[#8A8D93] hover:text-white dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveInterests} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Favourite Food
                  </label>
                  <input
                    type="text"
                    value={interestsForm.food}
                    onChange={(e) => setInterestsForm({ ...interestsForm, food: e.target.value })}
                    placeholder="e.g. Sushi, Pasta"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Favourite Colour
                  </label>
                  <input
                    type="text"
                    value={interestsForm.colour}
                    onChange={(e) => setInterestsForm({ ...interestsForm, colour: e.target.value })}
                    placeholder="e.g. Royal Blue"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Favourite Book
                  </label>
                  <input
                    type="text"
                    value={interestsForm.book}
                    onChange={(e) => setInterestsForm({ ...interestsForm, book: e.target.value })}
                    placeholder="e.g. Sapiens, The Alchemist"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Travel Destination
                  </label>
                  <input
                    type="text"
                    value={interestsForm.destination}
                    onChange={(e) =>
                      setInterestsForm({ ...interestsForm, destination: e.target.value })
                    }
                    placeholder="e.g. Kyoto, Japan"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Hobbies
                  </label>
                  <input
                    type="text"
                    value={interestsForm.hobby}
                    onChange={(e) => setInterestsForm({ ...interestsForm, hobby: e.target.value })}
                    placeholder="e.g. Photography, Hiking"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Sports &amp; Fitness
                  </label>
                  <input
                    type="text"
                    value={interestsForm.sport}
                    onChange={(e) => setInterestsForm({ ...interestsForm, sport: e.target.value })}
                    placeholder="e.g. Badminton, Yoga"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
              </div>

              {/* Custom Tags */}
              <div>
                <label className="block text-xs font-semibold text-white mb-1.5">
                  Custom Interest Tags
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={customInterestInput}
                    onChange={(e) => setCustomInterestInput(e.target.value)}
                    placeholder="e.g. mindfulness, coding"
                    className="flex-1 rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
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
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#A63D46] to-[#B64B54] text-white shadow-glow text-xs font-bold"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {interestsForm.customInterests.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#141416] dark:bg-[#1A1A1D] text-[#A63D46] text-xs font-semibold"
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

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2C2D31]">
                <button
                  type="button"
                  onClick={() => setIsInterestsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#8A8D93] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingInterests}
                  className="px-5 py-2 rounded-xl bg-[#A63D46] hover:bg-[#8A3038] text-xs font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50"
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
          <div className="w-full max-w-lg rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
              <h3 className="text-base font-bold font-serif text-white">
                Edit About Me &amp; Philosophy
              </h3>
              <button
                type="button"
                onClick={() => setIsEditAboutOpen(false)}
                className="text-[#8A8D93] hover:text-white dark:hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAbout} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-white mb-1">
                  Who I Am
                </label>
                <textarea
                  rows={3}
                  value={aboutForm.whoIAm}
                  onChange={(e) => setAboutForm({ ...aboutForm, whoIAm: e.target.value })}
                  placeholder="Tell your story..."
                  className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] p-3 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Personality
                  </label>
                  <input
                    type="text"
                    value={aboutForm.personality}
                    onChange={(e) => setAboutForm({ ...aboutForm, personality: e.target.value })}
                    placeholder="e.g. Calm, Inquisitive"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Core Strengths
                  </label>
                  <input
                    type="text"
                    value={aboutForm.strengths}
                    onChange={(e) => setAboutForm({ ...aboutForm, strengths: e.target.value })}
                    placeholder="e.g. Focus, Empathy"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Core Values
                  </label>
                  <input
                    type="text"
                    value={aboutForm.values}
                    onChange={(e) => setAboutForm({ ...aboutForm, values: e.target.value })}
                    placeholder="e.g. Honesty, Resilience"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white mb-1">
                    Primary Goals
                  </label>
                  <input
                    type="text"
                    value={aboutForm.goals}
                    onChange={(e) => setAboutForm({ ...aboutForm, goals: e.target.value })}
                    placeholder="e.g. Build impactful tools"
                    className="w-full rounded-xl border border-[#2C2D31] bg-[#141416] dark:bg-[#141416] px-3.5 py-2 text-xs sm:text-sm text-white focus:border-[#A63D46] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#2C2D31]">
                <button
                  type="button"
                  onClick={() => setIsEditAboutOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-[#8A8D93] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingAbout}
                  className="px-5 py-2 rounded-xl bg-[#A63D46] hover:bg-[#8A3038] text-xs font-bold text-white shadow-card transition active:scale-95 disabled:opacity-50"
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

      {/* INTERACTIVE AVATAR CROPPER MODAL */}
      <ImageCropperModal
        isOpen={!!avatarCropSource}
        imageSrc={avatarCropSource?.src || ''}
        fileName={avatarCropSource?.name || 'avatar.jpg'}
        title="Crop Profile Picture"
        circular={true}
        aspectOptions={[{ label: '1:1', value: 1 }]}
        defaultAspect={1}
        outputWidth={512}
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
        <div className="min-h-screen bg-[#0B0B0C] dark:bg-slate-900 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-[#A63D46] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <ProfileContent />
    </Suspense>
  );
}
