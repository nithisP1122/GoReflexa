'use client';

import React, { useState, useRef } from 'react';
import { X, Users, UploadCloud, Globe, Lock } from 'lucide-react';
import { communityService } from '../../services/communityService';

interface CreateCommunityModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCommunityCreated: (community: any) => void;
}

const CATEGORIES = ['Fitness', 'Mindfulness', 'Reading', 'Productivity', 'Nutrition', 'Early Risers', 'General'];

export const CreateCommunityModal: React.FC<CreateCommunityModalProps> = ({
  isOpen,
  onClose,
  onCommunityCreated,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Fitness');
  
  // Single privacy control: Public Huddle ON / OFF. Default: OFF.
  const [isPublic, setIsPublic] = useState(false);

  const [rules, setRules] = useState('Be respectful, encourage each other, share honest habit progress.');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const f = e.target.files[0];
      setAvatarFile(f);
      setAvatarPreview(URL.createObjectURL(f));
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
      formData.append('rules', rules.trim());
      if (avatarFile) formData.append('avatar', avatarFile);

      const res = await communityService.createCommunity(formData);
      if (res.success && res.data?.community) {
        onCommunityCreated(res.data.community);
        handleClose();
      } else {
        setError(res.message || 'Failed to create Huddle');
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create Huddle');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setName('');
    setDescription('');
    setCategory('Fitness');
    setIsPublic(false); // Reset to default OFF
    setAvatarFile(null);
    setAvatarPreview(null);
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-[#FAF7F0] border border-[#E3DDD0] rounded-3xl p-4 sm:p-6 shadow-2xl transition-colors my-auto">
        <div className="flex items-center justify-between pb-3 border-b border-[#E3DDD0]">
          <div className="flex items-center space-x-2">
            <div className="h-8 w-8 rounded-full bg-[#FAF7F0] dark:bg-[#FAF7F0] text-[#174F4B] flex items-center justify-center font-bold">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#263746]">Create Huddle</h3>
              <p className="text-[11px] text-[#48565C]">Start a collective accountability Huddle</p>
            </div>
          </div>
          <button onClick={handleClose} className="p-1 rounded-full text-gray-500 hover:bg-gray-100 dark:hover:bg-[#FAF7F0]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-3 p-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          {/* Avatar Upload */}
          <div className="flex items-center space-x-3">
            <div
              onClick={() => fileInputRef.current?.click()}
              className="h-16 w-16 rounded-2xl border-2 border-dashed border-[#E3DDD0] flex items-center justify-center overflow-hidden cursor-pointer hover:border-[#174F4B] transition bg-[#FAF7F0]"
            >
              {avatarPreview ? (
                <img src={avatarPreview} alt="Huddle Icon" className="h-full w-full object-cover" />
              ) : (
                <UploadCloud className="h-6 w-6 text-[#48565C]" />
              )}
            </div>
            <div className="text-xs">
              <span className="font-bold text-[#263746]">Huddle Icon</span>
              <p className="text-[10px] text-[#48565C]">Tap to upload group badge</p>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#263746] mb-1">
              Huddle Name
            </label>
            <input
              type="text"
              placeholder="e.g. 5 AM Club Runners, Coding 100 Days"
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

          {/* Friends-only informational note (no Public/Private selector) */}
          <div className="p-3 rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] flex items-start gap-2.5">
            <Users className="h-4 w-4 text-[#174F4B] shrink-0 mt-0.5" />
            <div>
              <span className="text-xs font-bold text-[#263746] block">
                Friends-Only Huddle
              </span>
              <p className="text-[11px] text-[#48565C] mt-0.5">
                Automatically visible only to your accepted friends. An invitation code is also generated for inviting friends directly.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#263746] mb-1">
              Description &amp; Purpose
            </label>
            <textarea
              rows={3}
              placeholder="Describe the habit goals, mission, and collective expectations..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-[#263746]"
            />
          </div>

          <div className="flex justify-end space-x-2 pt-2 border-t border-[#E3DDD0]">
            <button type="button" onClick={handleClose} className="px-4 py-2 text-xs text-[#48565C]">
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !name.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white shadow-glow text-xs font-bold rounded-xl shadow-xs hover:opacity-95 disabled:opacity-50 transition cursor-pointer"
            >
              {isSubmitting ? 'Creating...' : 'Create Huddle'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CreateCommunityModal;
