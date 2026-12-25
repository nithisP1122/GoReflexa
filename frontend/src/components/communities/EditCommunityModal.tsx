'use client';

import React, { useState, useRef, useEffect } from 'react';
import { X, Users, UploadCloud, Globe, Lock, MessageSquare, Megaphone, Shield } from 'lucide-react';
import { communityService, Community } from '../../services/communityService';
import { getMediaUrl } from '../../utils/media';

interface EditCommunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  community: Community | null;
  onCommunityUpdated: (updated: Community) => void;
}

const CATEGORIES = ['Fitness', 'Mindfulness', 'Reading', 'Productivity', 'Nutrition', 'Early Risers', 'General'];

export const EditCommunityModal: React.FC<EditCommunityModalProps> = ({
  isOpen,
  onClose,
  community,
  onCommunityUpdated,
}) => {
  const [name, setName] = useState(community?.name || '');
  const [description, setDescription] = useState(community?.description || '');
  const [category, setCategory] = useState(community?.category || 'Fitness');
  
  // Single privacy control: Public Huddle ON / OFF
  const [isPublic, setIsPublic] = useState(Boolean(community?.isPublic));

  // Admin / Owner messaging controls
  const [allowMemberDiscussions, setAllowMemberDiscussions] = useState(
    community?.allowMemberDiscussions !== false
  );
  const [moderatorCanAnnounce, setModeratorCanAnnounce] = useState(
    Boolean(community?.moderatorCanAnnounce)
  );

  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    community?.avatar ? getMediaUrl(community.avatar) : null
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(
    community?.coverImage ? getMediaUrl(community.coverImage) : null
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (community) {
      setName(community.name);
      setDescription(community.description || '');
      setCategory(community.category || 'Fitness');
      setIsPublic(Boolean(community.isPublic));
      setAllowMemberDiscussions(community.allowMemberDiscussions !== false);
      setModeratorCanAnnounce(Boolean(community.moderatorCanAnnounce));
      setAvatarPreview(community.avatar ? getMediaUrl(community.avatar) : null);
      setCoverPreview(community.coverImage ? getMediaUrl(community.coverImage) : null);
      setAvatarFile(null);
      setCoverFile(null);
      setError(null);
    }
  }, [community]);

  if (!isOpen || !community) return null;

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setAvatarFile(f);
      setAvatarPreview(URL.createObjectURL(f));
    }
  };

  const handleCoverChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setCoverFile(f);
      setCoverPreview(URL.createObjectURL(f));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      setIsSubmitting(true);
      setError(null);

      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('description', description.trim());
      formData.append('category', category);
      formData.append('allowMemberDiscussions', String(allowMemberDiscussions));
      formData.append('moderatorCanAnnounce', String(moderatorCanAnnounce));
      if (avatarFile) formData.append('avatar', avatarFile);
      if (coverFile) formData.append('cover', coverFile);

      const res = await communityService.updateCommunity(community._id, formData);
      if (res.success && res.data?.community) {
        onCommunityUpdated(res.data.community);
        onClose();
      } else {
        setError(res.message || 'Failed to update Huddle');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to update Huddle');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-4 sm:p-6 shadow-2xl transition-colors max-h-[90dvh] overflow-y-auto my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#E3DDD0]">
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] flex items-center justify-center font-bold">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#263746]">Edit Huddle</h3>
              <p className="text-[11px] text-[#48565C]">Manage Huddle details, permissions & visibility</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-[#FAF7F0]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 p-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Cover & Avatar Images */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-[#263746]">
              Huddle Images
            </label>
            <div className="relative rounded-2xl overflow-hidden border border-[#E3DDD0] bg-gray-50 dark:bg-[#FAF7F0]">
              {/* Cover Banner */}
              <div
                onClick={() => coverInputRef.current?.click()}
                className="h-24 w-full bg-linear-to-r from-[#174F4B]/20 to-[#1F635D]/20 flex items-center justify-center cursor-pointer relative overflow-hidden"
              >
                {coverPreview ? (
                  <img src={coverPreview} alt="Cover" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[11px] text-[#48565C] font-medium flex items-center gap-1">
                    <UploadCloud className="h-3.5 w-3.5" /> Upload Cover Banner
                  </span>
                )}
                <input ref={coverInputRef} type="file" accept="image/*" onChange={handleCoverChange} className="hidden" />
              </div>

              {/* Avatar overlay */}
              <div className="p-3 flex items-center gap-3">
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="h-14 w-14 rounded-2xl border-2 border-white dark:border-[#FAF7F0] shadow-md bg-[#FAF7F0] flex items-center justify-center overflow-hidden cursor-pointer -mt-7 relative z-10 hover:opacity-90 transition"
                >
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Huddle Icon" className="h-full w-full object-cover" />
                  ) : (
                    <UploadCloud className="h-5 w-5 text-[#48565C]" />
                  )}
                  <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                </div>
                <div>
                  <span className="text-xs font-bold text-[#263746]">Huddle Icon</span>
                  <p className="text-[10px] text-[#48565C]">Tap icon or banner to replace image</p>
                </div>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#263746] mb-1">
              Huddle Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#263746] mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746]"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* FRIENDS-ONLY NOTICE (No Public/Private selector) */}
          <div className="p-3 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0]">
            <div className="flex items-start gap-2.5">
              <Users className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-bold text-[#263746]">
                  Friends-Only Huddle
                </span>
                <p className="text-[11px] text-[#48565C] mt-0.5">
                  Automatically accessible only to you and your accepted friends.
                </p>
              </div>
            </div>
          </div>

          {/* MESSAGING PERMISSION CONTROLS */}
          <div className="space-y-2 p-3 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0]">
            <span className="text-xs font-bold text-[#263746] flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-[#174F4B]" /> Huddle Permissions
            </span>

            {/* Allow Member Discussions */}
            <div className="flex items-center justify-between pt-1">
              <div>
                <span className="text-xs font-semibold text-[#263746] flex items-center gap-1">
                  <MessageSquare className="h-3.5 w-3.5 text-blue-500" /> Huddle Chat Discussions
                </span>
                <p className="text-[10px] text-[#48565C]">
                  Allow regular members to send messages in Huddle Chat
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={allowMemberDiscussions}
                  onChange={(e) => setAllowMemberDiscussions(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-[#23335A] peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#174F4B]"></div>
              </label>
            </div>

            {/* Moderator Announcements */}
            <div className="flex items-center justify-between pt-2 border-t border-[#E3DDD0]">
              <div>
                <span className="text-xs font-semibold text-[#263746] flex items-center gap-1">
                  <Megaphone className="h-3.5 w-3.5 text-amber-500" /> Guardian Announcements
                </span>
                <p className="text-[10px] text-[#48565C]">
                  Allow Huddle Guardians to publish in Huddle Board
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={moderatorCanAnnounce}
                  onChange={(e) => setModeratorCanAnnounce(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-[#23335A] peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#174F4B]"></div>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#263746] mb-1">
              Description &amp; Purpose
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#E3DDD0]">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs text-[#48565C]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow text-xs font-bold rounded-xl shadow-xs hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EditCommunityModal;
