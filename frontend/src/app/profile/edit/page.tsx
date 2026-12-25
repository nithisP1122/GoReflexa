'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '../../../context/AuthContext';
import { UserLayout } from '../../../components/UserLayout';
import { profileService } from '../../../services/profileService';
import { getMediaUrl, getDefaultAvatar, getDefaultCover } from '../../../utils/media';
import { ImageCropperModal } from '../../../components/common/ImageCropperModal';
import { CameraCaptureModal, CameraCaptureResult } from '../../../components/camera/CameraCaptureModal';
import { EducationItem } from '../../../types';
import {
  User as UserIcon,
  Camera,
  Save,
  ArrowLeft,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
  Heart,
  Sparkles,
  X,
  Edit3,
  Globe,
  UploadCloud,
} from 'lucide-react';

export default function EditProfilePage() {
  const { isAuthenticated, isLoading, refreshUser } = useAuth();
  const router = useRouter();

  // Section Selector: Responsive 2x2 grid (Basic Info, About Me, Education, Interests)
  const [activeSection, setActiveSection] = useState<'basic' | 'about' | 'education' | 'interests'>('basic');

  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form states - Basic Info
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [headline, setHeadline] = useState('');
  const [location, setLocation] = useState('');
  const [website, setWebsite] = useState('');
  const [bio, setBio] = useState('');
  const [isPublicProfile, setIsPublicProfile] = useState(false);

  // Photos
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [avatarCropSource, setAvatarCropSource] = useState<{ src: string; name: string } | null>(null);
  const [isAvatarCameraOpen, setIsAvatarCameraOpen] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // About Me
  const [aboutMe, setAboutMe] = useState({
    whoIAm: '',
    personality: '',
    strengths: '',
    goals: '',
    dreams: '',
    values: '',
    interests: '',
    languages: [] as string[],
  });

  // Education list
  const [education, setEducation] = useState<EducationItem[]>([]);
  const [isEduModalOpen, setIsEduModalOpen] = useState(false);
  const [editingEduIndex, setEditingEduIndex] = useState<number | null>(null);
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

  // Personal Interests
  const [personalInterests, setPersonalInterests] = useState({
    food: '',
    colour: '',
    music: '',
    movie: '',
    book: '',
    sport: '',
    destination: '',
    hobby: '',
    game: '',
    customInterests: [] as string[],
  });
  const [customInterestInput, setCustomInterestInput] = useState('');
  const [originalUsername, setOriginalUsername] = useState('');
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid'
  >('idle');
  const [usernameMessage, setUsernameMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const data = await profileService.getMyProfile();
        if (data && data.user) {
          const u = data.user;
          setName(u.name || '');
          setUsername(u.username || '');
          setOriginalUsername(u.username || '');
          setHeadline(u.headline || '');
          setLocation(u.location || '');
          setWebsite((u as any).website || '');
          setBio(u.bio || u.aboutMe?.whoIAm || '');
          setAvatarPreview(u.avatar || null);
          setCoverPreview(u.coverImage || null);
          setIsPublicProfile(u.privacySettings?.isPublicProfile === true);

          if (u.aboutMe) {
            setAboutMe({
              whoIAm: u.aboutMe.whoIAm || '',
              personality: u.aboutMe.personality || '',
              strengths: u.aboutMe.strengths || '',
              goals: u.aboutMe.goals || '',
              dreams: u.aboutMe.dreams || '',
              values: u.aboutMe.values || '',
              interests: u.aboutMe.interests || '',
              languages: Array.isArray(u.aboutMe.languages) ? u.aboutMe.languages : [],
            });
          }

          if (u.education && Array.isArray(u.education)) {
            setEducation(u.education);
          }

          if (u.personalInterests) {
            setPersonalInterests({
              food: u.personalInterests.food || '',
              colour: u.personalInterests.colour || '',
              music: u.personalInterests.music || '',
              movie: u.personalInterests.movie || '',
              book: u.personalInterests.book || '',
              sport: u.personalInterests.sport || '',
              destination: u.personalInterests.destination || u.personalInterests.travel || '',
              hobby: u.personalInterests.hobby || '',
              game: u.personalInterests.game || '',
              customInterests: Array.isArray(u.personalInterests.customInterests)
                ? u.personalInterests.customInterests
                : [],
            });
          }
        }
      } catch (err: any) {
        console.error('Error fetching profile:', err);
      }
    };

    if (isAuthenticated) {
      loadProfile();
    }
  }, [isAuthenticated]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAvatarCropSource({ src: URL.createObjectURL(file), name: file.name });
      e.target.value = '';
    }
  };

  const handleAvatarCropComplete = (croppedFile: File, previewUrl: string) => {
    if (avatarCropSource?.src.startsWith('blob:')) {
      URL.revokeObjectURL(avatarCropSource.src);
    }
    setAvatarFile(croppedFile);
    setAvatarPreview(previewUrl);
    setAvatarCropSource(null);
  };

  const handleAvatarCameraCapture = (result: CameraCaptureResult) => {
    setIsAvatarCameraOpen(false);
    setAvatarCropSource({ src: result.previewUrl, name: result.file.name });
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  // Education Helpers
  const handleOpenAddEdu = () => {
    setEditingEduIndex(null);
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

  const handleOpenEditEdu = (item: EducationItem, idx: number) => {
    setEditingEduIndex(idx);
    setEduForm({
      institutionName: item.institutionName || item.college || item.school || '',
      institutionType: item.institutionType || 'University',
      degree: item.degree || '',
      major: item.major || item.department || '',
      startYear: item.startYear || new Date().getFullYear() - 4,
      endYear: item.endYear || item.graduationYear || new Date().getFullYear(),
      isCurrentlyStudying: !!item.isCurrentlyStudying,
      description: item.description || '',
    });
    setIsEduModalOpen(true);
  };

  const handleSaveEduModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eduForm.institutionName.trim()) return;

    const parsedItem: EducationItem = {
      institutionName: eduForm.institutionName.trim(),
      institutionType: eduForm.institutionType,
      degree: eduForm.degree.trim(),
      major: eduForm.major.trim(),
      startYear: eduForm.startYear ? Number(eduForm.startYear) : undefined,
      endYear: eduForm.endYear ? Number(eduForm.endYear) : undefined,
      isCurrentlyStudying: !!eduForm.isCurrentlyStudying,
      description: eduForm.description.trim(),
    };

    if (editingEduIndex !== null) {
      const updated = [...education];
      updated[editingEduIndex] = {
        ...updated[editingEduIndex],
        ...parsedItem,
      };
      setEducation(updated);
    } else {
      setEducation([
        ...education,
        {
          _id: `temp_${Date.now()}`,
          ...parsedItem,
        },
      ]);
    }
    setIsEduModalOpen(false);
  };

  const handleDeleteEdu = (idx: number) => {
    setEducation(education.filter((_, i) => i !== idx));
  };

  // Custom Interests
  const addCustomInterest = () => {
    const clean = customInterestInput.trim().replace(/^#/, '');
    if (clean && !personalInterests.customInterests.includes(clean)) {
      setPersonalInterests({
        ...personalInterests,
        customInterests: [...personalInterests.customInterests, clean],
      });
      setCustomInterestInput('');
    }
  };

  const removeCustomInterest = (item: string) => {
    setPersonalInterests({
      ...personalInterests,
      customInterests: personalInterests.customInterests.filter((t) => t !== item),
    });
  };

  // Live username format & availability check
  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (!clean) {
      setUsernameStatus('invalid');
      setUsernameMessage('Username is required.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(clean)) {
      setUsernameStatus('invalid');
      setUsernameMessage('3–30 characters: letters, numbers, underscores only.');
      return;
    }
    if (originalUsername && clean === originalUsername.toLowerCase()) {
      setUsernameStatus('idle');
      setUsernameMessage(null);
      return;
    }

    let cancelled = false;
    setUsernameStatus('checking');
    setUsernameMessage('Checking availability...');
    const timer = setTimeout(async () => {
      try {
        const res = await profileService.checkUsername(clean);
        if (cancelled) return;
        if (res.available) {
          setUsernameStatus('available');
          setUsernameMessage('Username is available.');
        } else {
          setUsernameStatus('taken');
          setUsernameMessage(res.reason || 'Username is already taken.');
        }
      } catch {
        if (!cancelled) {
          setUsernameStatus('idle');
          setUsernameMessage(null);
        }
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, originalUsername]);

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanName) {
      setErrorMsg('Display name is required.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,30}$/.test(cleanUsername)) {
      setErrorMsg('Username must be 3–30 characters (letters, numbers, underscores only).');
      return;
    }
    if (usernameStatus === 'taken') {
      setErrorMsg('That username is already taken. Please choose another.');
      return;
    }

    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      if (avatarFile) {
        await profileService.uploadAvatar(avatarFile);
      }

      if (coverFile) {
        await profileService.uploadCover(coverFile);
      }

      const payload: any = {
        name: cleanName,
        username: cleanUsername,
        headline: headline.trim(),
        location: location.trim(),
        website: website.trim(),
        bio: bio.trim(),
        aboutMe,
        education,
        personalInterests,
      };

      await profileService.updateProfile(payload);
      await Promise.all([
        profileService.updateAbout(aboutMe).catch(() => {}),
        profileService.updateInterests(personalInterests).catch(() => {}),
      ]);

      await refreshUser();
      setSuccessMsg('Profile updated successfully! Redirecting...');
      setTimeout(() => {
        router.push('/profile');
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err.response?.data?.message || 'Failed to update profile. Please check inputs.');
    } finally {
      setSaving(false);
    }
  };

  // Sections navigation list: exactly 4 items in a 2x2 grid
  const sections = [
    { id: 'basic', label: 'Basic Info', icon: UserIcon },
    { id: 'about', label: 'About Me', icon: Sparkles },
    { id: 'education', label: 'Education', icon: GraduationCap },
    { id: 'interests', label: 'Interests', icon: Heart },
  ];

  return (
    <UserLayout maxWidth="max-w-4xl">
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

      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <Link
            href="/profile"
            className="h-9 w-9 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#FAF7F0] dark:hover:bg-[#FAF7F0] flex items-center justify-center text-[#48565C] hover:text-[#263746] transition shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold font-serif text-[#263746]">
              Edit Profile
            </h1>
            <p className="text-xs text-[#48565C]">
              Update your details and privacy settings
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <Link
            href="/profile"
            className="px-4 py-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-xs sm:text-sm font-semibold text-[#48565C] hover:bg-[#FAF7F0] transition"
          >
            Cancel
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={saving || usernameStatus === 'taken' || usernameStatus === 'invalid'}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white font-bold text-xs sm:text-sm transition active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="mb-6 p-4 rounded-xl bg-[#FAF7F0] border border-[#E3DDD0] text-[#263746] text-xs sm:text-sm flex items-center gap-2.5 animate-in fade-in">
          <CheckCircle2 className="h-5 w-5 text-[#174F4B] shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="mb-6 p-4 rounded-xl bg-[#FAF7F0] border border-[#174F4B]/40 text-[#174F4B] text-xs sm:text-sm flex items-center gap-2.5 animate-in fade-in">
          <AlertCircle className="h-5 w-5 text-[#174F4B] shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* RESPONSIVE 2X2 SECTION NAVIGATION (ZERO HORIZONTAL SCROLLING) */}
      <div className="bg-[#FAF7F0] rounded-2xl border border-[#E3DDD0] p-2 mb-6 shadow-xs transition-colors">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {sections.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id as any)}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs sm:text-sm transition cursor-pointer select-none text-center ${
                  isActive
                    ? 'bg-[#174F4B] text-white shadow-xs font-bold'
                    : 'bg-[#FAF7F0] text-[#48565C] hover:text-[#174F4B] hover:bg-[#DCE7DF]/55 font-semibold border border-[#E3DDD0]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{sec.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* FORM CONTENT CONTAINER (NO SIDEWAYS SCROLLING, VERTICAL FLOW) */}
      <div className="bg-[#FAF7F0] rounded-3xl border border-[#E3DDD0] shadow-xs p-5 sm:p-7 mb-8 transition-colors">
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* 1. BASIC INFO */}
          {activeSection === 'basic' && (
            <div className="space-y-5 animate-in fade-in">
              <h3 className="text-base font-bold font-serif text-[#263746] border-b border-[#E3DDD0] pb-3">
                Cover Banner &amp; Avatar
              </h3>

              {/* Cover banner preview & picker */}
              <div>
                <label className="block text-xs font-bold text-[#263746] uppercase tracking-wider mb-2">
                  Cover Banner
                </label>
                <div className="relative h-32 sm:h-44 w-full rounded-2xl overflow-hidden bg-[#FAF7F0] dark:bg-[#FAF7F0] border border-[#E3DDD0] group">
                  <img
                    src={getMediaUrl(coverPreview) || getDefaultCover()}
                    alt="Cover Banner"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = getDefaultCover();
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => coverInputRef.current?.click()}
                    className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/70 hover:bg-black/90 text-white text-xs font-semibold backdrop-blur-md flex items-center gap-1.5 transition shadow"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Change Cover</span>
                  </button>
                </div>
              </div>

              {/* Avatar preview & picker */}
              <div>
                <label className="block text-xs font-bold text-[#263746] uppercase tracking-wider mb-2">
                  Profile Picture
                </label>
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full overflow-hidden border-2 border-[#174F4B] bg-[#FAF7F0] dark:bg-[#FAF7F0] shadow-sm flex items-center justify-center shrink-0">
                    <img
                      src={getMediaUrl(avatarPreview) || getDefaultAvatar(name)}
                      alt="Avatar"
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = getDefaultAvatar(name);
                      }}
                    />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="edit-profile-camera-btn"
                        onClick={() => setIsAvatarCameraOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-white text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Take Photo</span>
                      </button>
                      <button
                        type="button"
                        data-testid="edit-profile-upload-btn"
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:border-[#174F4B] text-[#263746] text-xs font-bold shadow-xs transition cursor-pointer"
                      >
                        <UploadCloud className="h-3.5 w-3.5 text-[#174F4B]" />
                        <span>Upload Photo</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-[#48565C] mt-1.5">
                      Capture with real-time filters or upload JPG, PNG, WEBP up to 5MB
                    </p>
                  </div>
                </div>
              </div>

              {/* Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Full Name <span className="text-[#174F4B]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Username <span className="text-[#174F4B]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))
                    }
                    placeholder="username"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                  {usernameMessage && (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        usernameStatus === 'available'
                          ? 'text-[#E1E2E5]'
                          : usernameStatus === 'checking'
                          ? 'text-[#48565C]'
                          : 'text-[#174F4B]'
                      }`}
                    >
                      {usernameMessage}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Headline / Tagline
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g. Growth Enthusiast & Creative Mind"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="City, Country"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Personal Website / Portfolio
                  </label>
                  <input
                    type="url"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://example.com"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Bio Description
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    maxLength={500}
                    placeholder="Tell members about yourself..."
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] p-3 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                {/* Privacy Notice (Friends-only; public profile toggle removed) */}
                <div className="sm:col-span-2 rounded-2xl border border-[#E3DDD0] bg-[#F5F0E6] p-4 flex items-center gap-3">
                  <AlertCircle className="h-4 w-4 text-[#174F4B] shrink-0" />
                  <p className="text-[11px] text-[#48565C]">
                    Your profile is strictly private to you and your accepted friends.
                  </p>
                </div>
              </div>
              <CameraCaptureModal
                isOpen={isAvatarCameraOpen}
                onClose={() => setIsAvatarCameraOpen(false)}
                onCaptureConfirm={handleAvatarCameraCapture}
                title="Take Profile Photo"
                subtitle="Full-screen camera · Filters & crop"
                confirmLabel="Continue to Crop"
                allowVideo={false}
                defaultFacingMode="user"
                testId="edit-profile-camera-modal"
              />
              <ImageCropperModal
                isOpen={!!avatarCropSource}
                imageSrc={avatarCropSource?.src || ''}
                fileName={avatarCropSource?.name}
                title="Crop & Filter Profile Picture"
                circular={true}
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
            </div>
          )}

          {/* 2. ABOUT ME */}
          {activeSection === 'about' && (
            <div className="space-y-4 animate-in fade-in">
              <h3 className="text-base font-bold font-serif text-[#263746] border-b border-[#E3DDD0] pb-3">
                About Me &amp; Philosophy
              </h3>

              <div>
                <label className="block text-xs font-bold text-[#263746] mb-1">
                  Who I Am
                </label>
                <textarea
                  rows={3}
                  value={aboutMe.whoIAm}
                  onChange={(e) => setAboutMe({ ...aboutMe, whoIAm: e.target.value })}
                  placeholder="Share your background and personal mindset..."
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] p-3 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Personality &amp; Vibe
                  </label>
                  <input
                    type="text"
                    value={aboutMe.personality}
                    onChange={(e) => setAboutMe({ ...aboutMe, personality: e.target.value })}
                    placeholder="e.g. Inquisitive, Focused &amp; Friendly"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Core Strengths
                  </label>
                  <input
                    type="text"
                    value={aboutMe.strengths}
                    onChange={(e) => setAboutMe({ ...aboutMe, strengths: e.target.value })}
                    placeholder="e.g. Critical Thinking, Empathy"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Core Values
                  </label>
                  <input
                    type="text"
                    value={aboutMe.values}
                    onChange={(e) => setAboutMe({ ...aboutMe, values: e.target.value })}
                    placeholder="e.g. Integrity, Curiosity, Discipline"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Primary Goals
                  </label>
                  <input
                    type="text"
                    value={aboutMe.goals}
                    onChange={(e) => setAboutMe({ ...aboutMe, goals: e.target.value })}
                    placeholder="e.g. Master software engineering"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. EDUCATION */}
          {activeSection === 'education' && (
            <div className="space-y-4 animate-in fade-in">
              <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
                <h3 className="text-base font-bold font-serif text-[#263746]">
                  Qualifications &amp; Degrees ({education.length})
                </h3>
                <button
                  type="button"
                  onClick={handleOpenAddEdu}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white shadow-glow text-xs font-bold shadow-xs transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Qualification</span>
                </button>
              </div>

              {education.length > 0 ? (
                <div className="space-y-3">
                  {education.map((edu, idx) => (
                    <div
                      key={edu._id || idx}
                      className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#FAF7F0] border border-[#E3DDD0] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-[#263746] truncate">
                          {edu.institutionName || edu.college || edu.school}
                        </h4>
                        <p className="text-xs text-[#48565C] truncate">
                          {edu.degree} {edu.major ? `• ${edu.major}` : ''}
                        </p>
                        <span className="text-[11px] text-[#48565C]/80 dark:text-[#48565C]/80 font-mono">
                          {edu.startYear || ''} –{' '}
                          {edu.isCurrentlyStudying
                            ? 'Present'
                            : edu.endYear || edu.graduationYear || ''}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditEdu(edu, idx)}
                          className="p-2 rounded-xl text-[#48565C] hover:text-[#174F4B] hover:bg-white dark:hover:bg-[#FAF7F0] border border-transparent hover:border-[#E3DDD0]"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEdu(idx)}
                          className="p-2 rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-8 text-center rounded-2xl bg-[#FAF7F0] dark:bg-[#FAF7F0] border border-dashed border-[#E3DDD0]">
                  <GraduationCap className="h-8 w-8 mx-auto mb-2 text-[#174F4B] opacity-50" />
                  <p className="text-xs text-[#48565C]">
                    No education records added yet.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenAddEdu}
                    className="mt-2 text-xs font-bold text-[#174F4B] hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Add your first qualification</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 4. INTERESTS */}
          {activeSection === 'interests' && (
            <div className="space-y-4 animate-in fade-in">
              <h3 className="text-base font-bold font-serif text-[#263746] border-b border-[#E3DDD0] pb-3">
                Interests &amp; Favorites
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Favourite Food
                  </label>
                  <input
                    type="text"
                    value={personalInterests.food}
                    onChange={(e) =>
                      setPersonalInterests({ ...personalInterests, food: e.target.value })
                    }
                    placeholder="e.g. Sushi, Pasta"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Favourite Colour
                  </label>
                  <input
                    type="text"
                    value={personalInterests.colour}
                    onChange={(e) =>
                      setPersonalInterests({ ...personalInterests, colour: e.target.value })
                    }
                    placeholder="e.g. Reflexa Blue"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Favourite Book
                  </label>
                  <input
                    type="text"
                    value={personalInterests.book}
                    onChange={(e) =>
                      setPersonalInterests({ ...personalInterests, book: e.target.value })
                    }
                    placeholder="e.g. Sapiens, The Alchemist"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Music &amp; Artists
                  </label>
                  <input
                    type="text"
                    value={personalInterests.music}
                    onChange={(e) =>
                      setPersonalInterests({ ...personalInterests, music: e.target.value })
                    }
                    placeholder="e.g. Lo-Fi, Classical, Indie"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Movies &amp; Series
                  </label>
                  <input
                    type="text"
                    value={personalInterests.movie}
                    onChange={(e) =>
                      setPersonalInterests({ ...personalInterests, movie: e.target.value })
                    }
                    placeholder="e.g. Interstellar, Inception"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#263746] mb-1">
                    Travel Destination
                  </label>
                  <input
                    type="text"
                    value={personalInterests.destination}
                    onChange={(e) =>
                      setPersonalInterests({ ...personalInterests, destination: e.target.value })
                    }
                    placeholder="e.g. Kyoto, Japan"
                    className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] dark:bg-[#FAF7F0] px-3.5 py-2 text-xs sm:text-sm text-[#263746] focus:border-[#174F4B] focus:outline-none"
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
                    placeholder="e.g. mindfulness, design"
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
                  {personalInterests.customInterests.map((tag) => (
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

          {/* Form Bottom Action Bar */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t border-[#E3DDD0]">
            <Link
              href="/profile"
              className="px-4 py-2 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-xs sm:text-sm font-semibold text-[#48565C] hover:bg-[#FAF7F0] transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 text-white font-bold text-xs sm:text-sm shadow-glow transition active:scale-95 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* EDUCATION MODAL */}
      {isEduModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="w-full max-w-lg rounded-3xl border border-[#E3DDD0] bg-[#FAF7F0] p-5 sm:p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-3">
              <h3 className="text-base font-bold font-serif text-[#263746]">
                {editingEduIndex !== null ? 'Edit Qualification' : 'Add Qualification'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEduModalOpen(false)}
                className="text-[#48565C] hover:text-[#263746] dark:hover:text-[#263746]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEduModal} className="space-y-4">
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
                  className="px-5 py-2 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white shadow-card transition active:scale-95"
                >
                  Save Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </UserLayout>
  );
}
