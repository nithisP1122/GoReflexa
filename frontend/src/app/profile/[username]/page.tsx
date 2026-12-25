'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { UserLayout } from '../../../components/UserLayout';
import LoadingScreen from '../../../components/LoadingScreen';
import { profileService, UserProfileResponse } from '../../../services/profileService';
import { friendService } from '../../../services/friendService';
import { socialService, Post } from '../../../services/socialService';
import { PostCard } from '../../../components/social/PostCard';
import { CommentDrawer } from '../../../components/social/CommentDrawer';
import { ShareModal } from '../../../components/social/ShareModal';
import { useCall } from '../../../context/CallContext';
import { getMediaUrl, getDefaultAvatar, getDefaultCover } from '../../../utils/media';
import {
  User as UserIcon,
  MapPin,
  Calendar,
  Sparkles,
  Award,
  Flame,
  CheckCircle2,
  Check,
  Share2,
  Users,
  UserCheck,
  UserPlus,
  MessageSquare,
  Phone,
  Video,
  Lock,
  GraduationCap,
  Heart,
  Target,
  ArrowLeft,
  Copy,
  Trophy,
  Globe,
  LayoutGrid,
} from 'lucide-react';

export default function UserPublicProfilePage() {
  const params = useParams();
  const router = useRouter();
  const usernameParam = params.username as string;

  const { user: authUser, isAuthenticated, isLoading } = useAuth();
  const { startCall } = useCall();

  const [profileData, setProfileData] = useState<UserProfileResponse['profile'] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'posts'>('overview');
  const [userPosts, setUserPosts] = useState<Post[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [selectedPostForComments, setSelectedPostForComments] = useState<Post | null>(null);
  const [selectedPostForShare, setSelectedPostForShare] = useState<Post | null>(null);

  const [actionLoading, setActionLoading] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [shareSuccess, setShareSuccess] = useState(false);

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3500);
  };

  const fetchProfile = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await profileService.getUserProfile(usernameParam);
      setProfileData(data.profile);
      if (data.profile?._id && !data.profile.isLocked) {
        setLoadingPosts(true);
        socialService
          .getUserPosts(data.profile._id)
          .then((res) => {
            if (res.success && res.data?.posts) {
              setUserPosts(res.data.posts);
            }
          })
          .catch(() => setUserPosts([]))
          .finally(() => setLoadingPosts(false));
      } else {
        setUserPosts([]);
      }
    } catch (err: any) {
      setError(err.response?.data?.message || 'Profile not found or inaccessible');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (usernameParam) {
      // If navigating to own username, seamlessly redirect to /profile
      if (authUser?.username && authUser.username.toLowerCase() === usernameParam.toLowerCase()) {
        router.replace('/profile');
        return;
      }
      fetchProfile();
    }
  }, [usernameParam, authUser?.username]);

  // If viewing self per backend relationship, redirect to /profile
  useEffect(() => {
    if (profileData?.relationship?.isSelf) {
      router.replace('/profile');
    }
  }, [profileData, router]);

  const handleShareProfile = () => {
    const url = `${window.location.origin}/profile/${profileData?.username || ''}`;
    navigator.clipboard.writeText(url);
    setShareSuccess(true);
    setTimeout(() => setShareSuccess(false), 2500);
  };

  // Friend Request Action
  const handleFriendAction = async () => {
    if (!profileData) return;
    try {
      setActionLoading(true);
      if (profileData.relationship?.friendshipStatus === 'none') {
        if (!profileData.relationship?.canSendFriendRequest) {
          return;
        }
        await friendService.sendFriendRequest(profileData._id);
        showToast('Friend request sent!');
      } else if (profileData.relationship?.friendshipStatus === 'pending_received') {
        const reqId = (profileData.relationship as any)?.pendingRequestId;
        if (reqId) {
          await friendService.acceptFriendRequest(reqId);
          showToast('Friend request accepted! You can now message and call each other.');
        } else {
          router.push('/friends?tab=received');
          return;
        }
      }
      await fetchProfile();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to update friend connection');
    } finally {
      setActionLoading(false);
    }
  };

  // Start Call
  const handleStartCall = (type: 'voice' | 'video') => {
    if (!profileData) return;
    startCall(
      {
        _id: profileData._id,
        name: profileData.name,
        username: profileData.username,
        avatar: profileData.avatar,
      },
      type
    );
  };

  if (loading) {
    return (
      <UserLayout>
        <LoadingScreen fullScreen={false} message="Loading profile..." />
      </UserLayout>
    );
  }

  if (error || !profileData) {
    return (
      <UserLayout>
        <div className="p-8 text-center rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] shadow-xs space-y-4 max-w-md mx-auto my-12">
          <Lock className="h-12 w-12 text-[#48565C] mx-auto opacity-50" />
          <h2 className="text-xl font-bold font-serif text-[#263746]">Profile Inaccessible</h2>
          <p className="text-xs text-[#48565C]">{error || 'This user profile could not be found or is private.'}</p>
          <Link
            href="/friends"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#174F4B] dark:bg-[#174F4B] text-white dark:text-white text-xs font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Friends</span>
          </Link>
        </div>
      </UserLayout>
    );
  }

  const { stats, relationship } = profileData;
  const currentHpPoints = profileData.hpPoints ?? profileData.honorPoints ?? 0;
  const joinedYear = profileData.createdAt
    ? new Date(profileData.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Recent';

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Sparkles },
    { id: 'posts', label: `Posts (${profileData?.stats?.postsCount || 0})`, icon: LayoutGrid },
  ];

  return (
    <UserLayout maxWidth="max-w-6xl">
      {/* 1. PUBLIC PROFILE HEADER CARD */}
      <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] shadow-xs overflow-hidden mb-6 transition-colors duration-150">
        {/* Cover Banner */}
        <div className="relative h-48 sm:h-64 md:h-72 w-full bg-[#174F4B] dark:bg-[#FAF7F0] overflow-hidden">
          <img
            src={getMediaUrl(profileData.coverImage) || getDefaultCover()}
            alt="Cover banner"
            className="h-full w-full object-cover"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = getDefaultCover();
            }}
          />
        </div>

        {/* Profile Info Row */}
        <div className="px-6 sm:px-8 pb-6 relative pt-4">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 -mt-16 sm:-mt-20 md:-mt-24 mb-4">
            {/* Avatar */}
            <div className="relative inline-block">
              <div className="h-28 w-28 sm:h-36 sm:w-36 md:h-40 md:w-40 rounded-full overflow-hidden border-4 border-[#FAF7F0] bg-[#FAF7F0] dark:bg-[#FAF7F0] shadow-lg flex items-center justify-center">
                <img
                  src={getMediaUrl(profileData.avatar) || getDefaultAvatar(profileData.name)}
                  alt={profileData.name || 'User'}
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(profileData.name);
                  }}
                />
              </div>
            </div>

            {/* Friend Action Buttons (Message & Call strictly for accepted friends) */}
            <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0">
              {!relationship?.isSelf && relationship?.friendshipStatus === 'friends' && (
                <>
                  <Link
                    href={`/messages?user=${profileData._id}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white font-semibold text-xs sm:text-sm transition active:scale-95"
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>Send Message</span>
                  </Link>

                  <button
                    onClick={() => handleStartCall('voice')}
                    data-testid="profile-audio-call-btn"
                    className="p-2.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:bg-[#DCE7DF]/55 transition"
                    title="Audio Call"
                  >
                    <Phone className="h-4 w-4 text-[#174F4B]" />
                  </button>

                  <button
                    onClick={() => handleStartCall('video')}
                    data-testid="profile-video-call-btn"
                    className="p-2.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746] hover:bg-[#DCE7DF]/55 transition"
                    title="Video Call"
                  >
                    <Video className="h-4 w-4 text-[#174F4B]" />
                  </button>
                </>
              )}

              {/* Friend Connection Status */}
              {relationship?.friendshipStatus === 'none' && relationship?.canSendFriendRequest && (
                <button
                  onClick={handleFriendAction}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#174F4B] dark:border-[#174F4B] text-[#174F4B] font-semibold text-xs sm:text-sm hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 transition"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{actionLoading ? 'Sending...' : 'Add Friend'}</span>
                </button>
              )}

              {relationship?.friendshipStatus === 'pending_sent' && (
                <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#FAF7F0] border border-[#E3DDD0] text-xs font-semibold text-[#48565C]">
                  <span>Request Pending</span>
                </span>
              )}

              {relationship?.friendshipStatus === 'pending_received' && (
                <button
                  onClick={handleFriendAction}
                  disabled={actionLoading}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#174F4B] text-white font-semibold text-xs sm:text-sm hover:bg-[#23335A] transition"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>Accept Request</span>
                </button>
              )}

              {relationship?.friendshipStatus === 'friends' && (
                <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 border border-[#E3DDD0] text-xs font-bold text-[#174F4B]">
                  <Check className="h-4 w-4" />
                  <span>Friends</span>
                </span>
              )}

              <button
                onClick={handleShareProfile}
                className="p-2.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:bg-[#FAF7F0] dark:hover:bg-[#DCE7DF]/55 transition shadow-xs"
                title="Share Profile"
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Name & Metadata */}
          <div className="space-y-2 mt-2">
            <div className="flex flex-wrap items-baseline gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold font-serif text-[#263746]">
                {profileData.name}
              </h1>
              <span className="text-sm font-semibold text-[#48565C]">
                @{profileData.username}
              </span>
            </div>

            {profileData.headline?.trim() && (
              <p className="text-sm sm:text-base font-medium text-[#174F4B]">
                {profileData.headline.trim()}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#48565C] pt-1">
              {profileData.location?.trim() && (
                <div className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#174F4B]" />
                  <span>{profileData.location.trim()}</span>
                </div>
              )}

              {(profileData as any).website?.trim() && (
                <a
                  href={(profileData as any).website.trim()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-[#174F4B] hover:underline"
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span className="truncate max-w-[180px]">
                    {(profileData as any).website.trim().replace(/^https?:\/\//, '')}
                  </span>
                </a>
              )}

              <div className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#174F4B]" />
                <span>Joined {joinedYear}</span>
              </div>
            </div>

            {profileData.bio?.trim() && (
              <p className="text-xs sm:text-sm text-[#48565C] pt-2 leading-relaxed max-w-3xl">
                {profileData.bio.trim()}
              </p>
            )}
          </div>

          {/* Social Stats Row - Other User's Profile: Only Posts (Followers and Following Hidden) */}
          <div className="pt-6 mt-6 border-t border-[#E3DDD0]">
            <div className="inline-block min-w-[140px] p-3.5 rounded-2xl bg-[#FAF7F0] text-center border border-[#E3DDD0]">
              <span className="block text-xl sm:text-2xl font-black text-[#263746]">
                {stats?.postsCount ?? 0}
              </span>
              <span className="text-xs font-semibold text-[#48565C] uppercase tracking-wider">
                Posts
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 2. PRIVATE LOCKED PROFILE OR TABS */}
      {profileData.isLocked ? (
        <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-10 text-center shadow-xs space-y-4 my-6">
          <div className="w-16 h-16 rounded-full bg-[#FAF7F0] dark:bg-[#DCE7DF]/55 flex items-center justify-center mx-auto text-[#174F4B]">
            <Lock className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold font-serif text-[#263746]">
            This Account is Private
          </h3>
          <p className="text-sm text-[#48565C] max-w-md mx-auto">
            This user has set their profile to private. Connect as friends to view full profile details and activity.
          </p>
        </div>
      ) : (
        <>
          {/* INSTAGRAM-STYLE TWO TABS NAVIGATION: ONLY [Overview] AND [Posts] */}
          <div className="bg-[#FAF7F0] rounded-2xl border border-[#E3DDD0] mb-6 shadow-xs overflow-hidden transition-colors duration-150">
            <div className="flex items-center justify-around">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex-1 py-3.5 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold transition border-b-2 cursor-pointer select-none ${
                      isActive
                        ? 'border-[#174F4B] dark:border-[#174F4B] text-[#174F4B] bg-[#FAF7F0]/40 dark:bg-[#DCE7DF]/55/30'
                        : 'border-transparent text-[#48565C] hover:text-[#263746] dark:hover:text-[#174F4B]'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="uppercase tracking-wider text-xs">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* TAB 1: OVERVIEW CONTENT (ABOUT, EDUCATION, INTERESTS, HONOR POINTS) */}
          {activeTab === 'overview' && (() => {
            const hasAboutMe = !!(
              profileData.aboutMe?.whoIAm?.trim() ||
              profileData.aboutMe?.personality?.trim() ||
              profileData.aboutMe?.strengths?.trim() ||
              profileData.aboutMe?.values?.trim() ||
              profileData.aboutMe?.goals?.trim() ||
              profileData.bio?.trim()
            );

            const hasEducation =
              Array.isArray(profileData.education) && profileData.education.length > 0;

            const validInterests = [
              { label: 'Favourite Food', value: profileData.personalInterests?.food?.trim(), icon: '🍔' },
              { label: 'Favourite Colour', value: profileData.personalInterests?.colour?.trim(), icon: '🎨' },
              { label: 'Music', value: profileData.personalInterests?.music?.trim(), icon: '🎧' },
              { label: 'Movies & Shows', value: profileData.personalInterests?.movie?.trim(), icon: '🎬' },
              { label: 'Books', value: profileData.personalInterests?.book?.trim(), icon: '📚' },
              { label: 'Sports', value: profileData.personalInterests?.sport?.trim(), icon: '⚽' },
              {
                label: 'Travel',
                value: (profileData.personalInterests?.destination || profileData.personalInterests?.travel)?.trim(),
                icon: '✈️',
              },
              { label: 'Hobbies', value: profileData.personalInterests?.hobby?.trim(), icon: '🧩' },
            ].filter((item) => !!item.value);

            const hasCustomInterests =
              Array.isArray(profileData.personalInterests?.customInterests) &&
              profileData.personalInterests.customInterests.length > 0;
            const hasInterests = validInterests.length > 0 || hasCustomInterests;

            return (
              <div className="space-y-6 animate-in fade-in">
                <div className={`grid grid-cols-1 ${hasAboutMe ? 'md:grid-cols-3' : 'md:grid-cols-1'} gap-6`}>
                  {/* About Card - Only shown if profileData has about details */}
                  {hasAboutMe && (
                    <div className="md:col-span-2 bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-6 shadow-xs space-y-4">
                      <h3 className="text-base font-bold font-serif text-[#263746] flex items-center gap-2 border-b border-[#E3DDD0] pb-3">
                        <UserIcon className="h-4 w-4 text-[#174F4B]" />
                        <span>About {profileData.name}</span>
                      </h3>

                      {(profileData.aboutMe?.whoIAm?.trim() || profileData.bio?.trim()) && (
                        <p className="text-sm text-[#48565C] leading-relaxed break-words">
                          {profileData.aboutMe?.whoIAm || profileData.bio}
                        </p>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-[#E3DDD0]">
                        {profileData.aboutMe?.personality?.trim() && (
                          <div>
                            <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider block mb-0.5">
                              Personality &amp; Vibe
                            </span>
                            <p className="text-xs sm:text-sm font-semibold text-[#263746]">
                              {profileData.aboutMe.personality}
                            </p>
                          </div>
                        )}
                        {profileData.aboutMe?.strengths?.trim() && (
                          <div>
                            <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider block mb-0.5">
                              Core Strengths
                            </span>
                            <p className="text-xs sm:text-sm font-semibold text-[#263746]">
                              {profileData.aboutMe.strengths}
                            </p>
                          </div>
                        )}
                        {profileData.aboutMe?.values?.trim() && (
                          <div>
                            <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider block mb-0.5">
                              Core Values
                            </span>
                            <p className="text-xs sm:text-sm font-semibold text-[#263746]">
                              {profileData.aboutMe.values}
                            </p>
                          </div>
                        )}
                        {profileData.aboutMe?.goals?.trim() && (
                          <div>
                            <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider block mb-0.5">
                              Primary Goals
                            </span>
                            <p className="text-xs sm:text-sm font-semibold text-[#263746]">
                              {profileData.aboutMe.goals}
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Honor Points Card */}
                  <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-6 shadow-xs space-y-3 flex flex-col justify-between">
                    <div>
                      <h3 className="text-base font-bold font-serif text-[#263746] flex items-center gap-2 mb-3">
                        <Award className="h-5 w-5 text-[#174F4B]" />
                        <span>Verified Honor Points</span>
                      </h3>
                      <div className="flex items-baseline gap-2 mb-2">
                        <span className="text-3xl sm:text-4xl font-black text-[#174F4B]">
                          {currentHpPoints}
                        </span>
                        <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider">
                          Honor Points
                        </span>
                      </div>
                      <p className="text-xs text-[#48565C] leading-relaxed pt-2 border-t border-[#E3DDD0]">
                        Earned through verified community milestones, achievements, and contributions.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Education Timeline - Only shown if hasEducation */}
                {hasEducation && (
                  <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-6 shadow-xs space-y-4">
                    <h3 className="text-base font-bold font-serif text-[#263746] flex items-center gap-2 border-b border-[#E3DDD0] pb-3">
                      <GraduationCap className="h-5 w-5 text-[#174F4B]" />
                      <span>Education Timeline</span>
                    </h3>
                    <div className="space-y-3">
                      {profileData.education!.map((edu, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] flex items-start gap-3.5"
                        >
                          <div className="h-10 w-10 rounded-xl bg-[#FAF7F0] flex items-center justify-center text-[#174F4B] shrink-0 mt-0.5">
                            <GraduationCap className="h-5 w-5" />
                          </div>
                          <div>
                            <h4 className="text-sm sm:text-base font-bold text-[#263746]">
                              {edu.institutionName || edu.college || edu.school}
                            </h4>
                            <p className="text-xs sm:text-sm font-semibold text-[#48565C]">
                              {edu.degree} {edu.major ? `• ${edu.major}` : ''}
                            </p>
                            <span className="text-xs text-[#48565C] font-mono">
                              {edu.startYear || ''} –{' '}
                              {edu.isCurrentlyStudying
                                ? 'Present'
                                : edu.endYear || edu.graduationYear || ''}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Interests & Favorites - Only shown if hasInterests */}
                {hasInterests && (
                  <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-6 shadow-xs space-y-4">
                    <h3 className="text-base font-bold font-serif text-[#263746] flex items-center gap-2 border-b border-[#E3DDD0] pb-3">
                      <Heart className="h-5 w-5 text-[#174F4B]" />
                      <span>Interests &amp; Favorites</span>
                    </h3>
                    {validInterests.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
                        {validInterests.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] flex items-start gap-3"
                          >
                            <span className="text-2xl">{item.icon}</span>
                            <div className="min-w-0 flex-1">
                              <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider block">
                                {item.label}
                              </span>
                              <p className="text-xs sm:text-sm font-semibold text-[#263746] mt-0.5 truncate">
                                {item.value}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {hasCustomInterests && (
                      <div className="pt-2">
                        <span className="text-xs font-bold text-[#48565C] uppercase tracking-wider block mb-2">
                          Custom Tags
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {profileData.personalInterests!.customInterests!.map((t, idx) => (
                            <span
                              key={idx}
                              className="px-3 py-1 rounded-full bg-[#FAF7F0] border border-[#E3DDD0] text-[#174F4B] text-xs font-semibold"
                            >
                              #{t}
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

          {/* TAB 2: POSTS CONTENT */}
          {activeTab === 'posts' && (
            <div className="space-y-4 animate-in fade-in">
              {loadingPosts ? (
                <div className="py-12 text-center">
                  <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent mx-auto" />
                </div>
              ) : userPosts.length > 0 ? (
                <div className="max-w-2xl mx-auto">
                  {userPosts.map((post) => (
                    <PostCard
                      key={post._id}
                      post={post}
                      onOpenComments={(p) => setSelectedPostForComments(p)}
                      onOpenShare={(p) => setSelectedPostForShare(p)}
                    />
                  ))}
                </div>
              ) : (
                <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] p-8 text-center space-y-2">
                  <LayoutGrid className="h-10 w-10 text-[#48565C] mx-auto opacity-60" />
                  <h3 className="text-base font-bold font-serif text-[#263746]">No Visible Posts</h3>
                  <p className="text-xs text-[#48565C] max-w-sm mx-auto">
                    {profileData.name} has not shared any friends-visible posts yet.
                  </p>
                </div>
              )}
            </div>
          )}

          {actionToast && (
            <div className="fixed bottom-6 right-6 z-50 rounded-xl bg-[#FAF7F0] border border-[#174F4B]/50 px-4 py-3 text-xs font-semibold text-[#263746] shadow-xl">
              {actionToast}
            </div>
          )}

          <CommentDrawer
            isOpen={!!selectedPostForComments}
            onClose={() => setSelectedPostForComments(null)}
            postId={selectedPostForComments?._id || ''}
          />
          <ShareModal
            isOpen={!!selectedPostForShare}
            onClose={() => setSelectedPostForShare(null)}
            post={selectedPostForShare}
          />
        </>
      )}
    </UserLayout>
  );
}
