'use client';

import React, { useState, useEffect } from 'react';
import { X, Sparkles, MapPin, Users, Lock } from 'lucide-react';
import { socialService, Post } from '../../services/socialService';

interface EditPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post | null;
  onPostUpdated: (updatedPost: Post) => void;
}

export const EditPostModal: React.FC<EditPostModalProps> = ({
  isOpen,
  onClose,
  post,
  onPostUpdated,
}) => {
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [visibility, setVisibility] = useState<'friends' | 'private'>('friends');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (post && isOpen) {
      setCaption(post.caption || '');
      setLocation(post.location || '');
      const resolved = post.visibility || (post.isPublic === false ? 'private' : 'friends');
      setVisibility(resolved);
      setError(null);
    }
  }, [post, isOpen]);

  if (!isOpen || !post) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setError(null);

      const res = await socialService.updatePost(post._id, {
        caption: caption.trim(),
        location: location.trim(),
      });

      if (res.success && res.data?.post) {
        onPostUpdated(res.data.post);
        onClose();
      }
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to update post');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-[#141416] border border-[#2C2D31] rounded-3xl p-5 sm:p-6 shadow-2xl text-white">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#2C2D31]">
          <div className="flex items-center space-x-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1A1A1D] text-[#A63D46] border border-[#2C2D31]">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="text-base font-extrabold text-white">Edit Post</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white flex items-center justify-center transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="mt-3 p-3 bg-[#A63D46]/10 border border-[#A63D46]/40 rounded-xl text-xs text-[#E5A3A9]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-white mb-1">Caption</label>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Edit your milestone caption..."
              className="w-full px-3.5 py-2.5 rounded-2xl border border-[#2C2D31] bg-[#0B0B0C] text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#A63D46]"
              maxLength={2200}
            />
          </div>

          <div className="flex items-center space-x-2">
            <MapPin className="h-4 w-4 text-[#8A8D93] shrink-0" />
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Add location"
              className="flex-1 px-3 py-2 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs text-white"
            />
          </div>

          {/* Friends-only informational note (no Public/Private selector) */}
          <div className="flex items-center gap-2 rounded-xl bg-[#0B0B0C] border border-[#2C2D31] px-3 py-2 text-[11px] text-[#8A8D93]">
            <Users className="h-3.5 w-3.5 text-[#A63D46] shrink-0" />
            <span>Automatically visible to your accepted friends only.</span>
          </div>

          <div className="pt-2 flex items-center justify-end space-x-2 border-t border-[#2C2D31]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-bold text-[#8A8D93] hover:text-white transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-[#A63D46] hover:bg-[#B64B54] text-white text-xs font-bold rounded-xl disabled:opacity-50 transition flex items-center space-x-1.5 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
