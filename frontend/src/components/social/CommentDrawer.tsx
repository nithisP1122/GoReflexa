'use client';

import React, { useState, useEffect } from 'react';
import { X, Send, Heart, CornerDownRight, Edit3, Trash2, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { socialService, PostComment } from '../../services/socialService';
import { getMediaUrl, getDefaultAvatar } from '../../utils/media';

interface CommentDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  postId: string;
  onCommentAdded?: () => void;
}

export const CommentDrawer: React.FC<CommentDrawerProps> = ({
  isOpen,
  onClose,
  postId,
  onCommentAdded,
}) => {
  const { user } = useAuth();
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [commentText, setCommentText] = useState('');
  const [replyingTo, setReplyingTo] = useState<PostComment | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Comment edit state
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentText, setEditCommentText] = useState('');
  const [isEditingSaving, setIsEditingSaving] = useState(false);

  const currentUserId = user?.id || (user as any)?._id;

  const loadComments = async () => {
    if (!postId) return;
    try {
      setLoading(true);
      const res = await socialService.getComments(postId);
      if (res.success && res.data) {
        setComments(res.data.comments || []);
      }
    } catch {
      // non-blocking
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && postId) {
      loadComments();
    }
  }, [isOpen, postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || submitting) return;

    try {
      setSubmitting(true);
      const res = await socialService.addComment(
        postId,
        commentText.trim(),
        replyingTo?._id
      );

      if (res.success && res.data?.comment) {
        setComments((prev) => [...prev, res.data.comment]);
        setCommentText('');
        setReplyingTo(null);
        if (onCommentAdded) onCommentAdded();
      }
    } catch (err: any) {
      alert(err.message || 'Failed to submit comment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (c: PostComment) => {
    setEditingCommentId(c._id);
    setEditCommentText(c.text);
  };

  const handleSaveEdit = async (commentId: string) => {
    if (!editCommentText.trim() || isEditingSaving) return;

    try {
      setIsEditingSaving(true);
      const res = await socialService.updateComment(postId, commentId, editCommentText.trim());
      if (res.success && res.data?.comment) {
        setComments((prev) =>
          prev.map((c) => (c._id === commentId ? { ...c, text: res.data.comment.text } : c))
        );
        setEditingCommentId(null);
        setEditCommentText('');
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update comment');
    } finally {
      setIsEditingSaving(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!confirm('Are you sure you want to delete this comment?')) return;
    try {
      await socialService.deleteComment(postId, commentId);
      setComments((prev) => prev.filter((c) => c._id !== commentId));
    } catch (err: any) {
      alert(err.message || 'Failed to delete comment');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs transition-opacity">
      <div
        className="w-full max-w-md h-full bg-[#FAF7F0] border-l border-[#E3DDD0] flex flex-col justify-between shadow-2xl transition-transform"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between p-4 border-b border-[#E3DDD0]">
          <h3 className="text-sm font-extrabold text-[#263746]">
            Comments ({comments.length})
          </h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Comments List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {loading ? (
            <div className="flex justify-center py-10">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent" />
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center py-12 text-xs text-[#48565C]">
              No comments yet. Be the first to start the conversation!
            </div>
          ) : (
            comments.map((c) => {
              const isOwnComment = c.user?._id === currentUserId;
              const isEditing = editingCommentId === c._id;

              return (
                <div key={c._id} className="flex space-x-3 text-xs">
                  <div className="h-8 w-8 rounded-full overflow-hidden shrink-0 border border-[#E3DDD0]">
                    <img
                      src={getMediaUrl(c.user.avatar) || getDefaultAvatar(c.user.name)}
                      alt={c.user.name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="bg-[#FAF7F0] p-3 rounded-2xl border border-[#E3DDD0]">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-[#263746]">
                          {c.user.name}
                        </span>
                        <span className="text-[10px] text-[#48565C]">
                          {new Date(c.createdAt).toLocaleDateString([], {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>

                      {isEditing ? (
                        <div className="mt-1 space-y-2">
                          <input
                            type="text"
                            value={editCommentText}
                            onChange={(e) => setEditCommentText(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] text-xs text-[#263746] focus:outline-hidden focus:ring-1 focus:ring-[#174F4B]"
                            autoFocus
                          />
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handleSaveEdit(c._id)}
                              disabled={isEditingSaving || !editCommentText.trim()}
                              className="px-2.5 py-1 bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white rounded-lg text-[10px] font-bold flex items-center space-x-1"
                            >
                              <Check className="h-3 w-3" />
                              <span>Save</span>
                            </button>
                            <button
                              onClick={() => setEditingCommentId(null)}
                              className="px-2.5 py-1 bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] rounded-lg text-[10px] font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[#48565C] leading-relaxed break-words">
                          {c.text}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center space-x-3 mt-1 px-2 text-[11px] text-[#48565C]">
                      <button
                        onClick={() => setReplyingTo(c)}
                        className="hover:text-[#174F4B] font-semibold flex items-center space-x-0.5 cursor-pointer"
                      >
                        <CornerDownRight className="h-3 w-3" />
                        <span>Reply</span>
                      </button>

                      {isOwnComment && !isEditing && (
                        <>
                          <button
                            onClick={() => handleStartEdit(c)}
                            className="hover:text-[#174F4B] font-semibold flex items-center space-x-0.5 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            onClick={() => handleDeleteComment(c._id)}
                            className="hover:text-[#174F4B] font-semibold flex items-center space-x-0.5 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Input Field */}
        <div className="p-3 border-t border-[#E3DDD0] bg-[#FAF7F0]">
          {replyingTo && (
            <div className="flex items-center justify-between px-3 py-1 mb-2 bg-[#DCE7DF]/55 border border-[#E3DDD0] rounded-lg text-[11px] text-[#174F4B]">
              <span>Replying to @{replyingTo.user.username}</span>
              <button onClick={() => setReplyingTo(null)} className="hover:text-[#174F4B] cursor-pointer">
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          <form onSubmit={handleSubmit} className="flex items-center space-x-2">
            <input
              type="text"
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Write a comment..."
              className="flex-1 px-3.5 py-2.5 rounded-full border border-[#E3DDD0] bg-[#FAF7F0] text-xs text-[#263746] placeholder-[#48565C] focus:outline-hidden focus:ring-2 focus:ring-[#174F4B]"
            />
            <button
              type="submit"
              disabled={submitting || !commentText.trim()}
              className="h-9 w-9 rounded-full bg-gradient-to-r from-[#174F4B] to-[#1F635D] text-white flex items-center justify-center disabled:opacity-40 hover:opacity-95 transition cursor-pointer shadow-xs"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
