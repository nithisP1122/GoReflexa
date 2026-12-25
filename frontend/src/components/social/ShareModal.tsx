'use client';

import React, { useState } from 'react';
import { X, Copy, Check, Share2, MessageCircle } from 'lucide-react';
import { Post } from '../../services/socialService';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  post: Post | null;
}

export const ShareModal: React.FC<ShareModalProps> = ({ isOpen, onClose, post }) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen || !post) return null;

  const postUrl = typeof window !== 'undefined' ? `${window.location.origin}/feed#post-${post._id}` : '';

  const handleCopy = () => {
    navigator.clipboard.writeText(postUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Post by ${post.user.name} on GoReflexa`,
          text: post.caption || 'Check out this habit update on GoReflexa!',
          url: postUrl,
        });
      } catch {
        // non-blocking
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm bg-white dark:bg-[#FAF7F0] border border-[#E3DDD0] dark:border-[#E3DDD0] rounded-3xl p-5 shadow-2xl transition-colors">
        <div className="flex items-center justify-between pb-3 border-b border-[#E3DDD0] dark:border-[#E3DDD0]">
          <h3 className="text-sm font-bold text-[#263746] dark:text-[#263746] flex items-center space-x-1.5">
            <Share2 className="h-4 w-4 text-[#174F4B] dark:text-[#174F4B]" />
            <span>Share Post</span>
          </h3>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100 dark:hover:bg-[#FAF7F0] text-gray-500">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <div className="flex items-center space-x-2 p-2 bg-[#FAF7F0] dark:bg-[#FAF7F0] rounded-xl border border-[#E3DDD0] dark:border-[#E3DDD0]">
            <input
              type="text"
              readOnly
              value={postUrl}
              className="flex-1 bg-transparent text-xs text-[#263746] dark:text-[#263746] outline-hidden truncate"
            />
            <button
              onClick={handleCopy}
              className="px-3 py-1.5 bg-[#174F4B] dark:bg-[#174F4B] text-white dark:text-white text-xs font-bold rounded-lg flex items-center space-x-1 hover:opacity-90 transition"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <button
            onClick={handleNativeShare}
            className="w-full py-2.5 bg-[#FAF7F0] dark:bg-[#FAF7F0] hover:bg-[#FAF7F0] text-[#174F4B] dark:text-[#174F4B] font-bold text-xs rounded-xl flex items-center justify-center space-x-2 transition"
          >
            <Share2 className="h-4 w-4" />
            <span>Share via Apps...</span>
          </button>
        </div>
      </div>
    </div>
  );
};
