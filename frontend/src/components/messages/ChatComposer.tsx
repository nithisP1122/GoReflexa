'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Send, Image as ImageIcon, X, Reply, AlertCircle } from 'lucide-react';
import { MessageItem } from '../../types';
import { unlockChatAudio } from '../../utils/chatSounds';

interface ChatComposerProps {
  conversationId: string;
  replyingTo: MessageItem | null;
  onCancelReply: () => void;
  attachmentFile: File | null;
  attachmentPreview: string | null;
  uploadError: string | null;
  onClearUploadError: () => void;
  onAttachmentSelect: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: () => void;
  onTypingActivity: (hasText: boolean) => void;
  onSend: (text: string) => void;
}

/**
 * Isolated memoized chat composer so typing NEVER re-renders the message list or sidebar.
 * Keeps the Android/mobile soft keyboard locked open across consecutive sends by:
 * 1. Preventing focus steal on Send button press (onPointerDown / onMouseDown preventDefault).
 * 2. Never toggling the HTML `disabled` attribute on the Send button (which dismisses Android IME).
 * 3. Re-asserting focus synchronously inside the user-gesture submit handler.
 */
export const ChatComposer: React.FC<ChatComposerProps> = React.memo(function ChatComposer({
  conversationId,
  replyingTo,
  onCancelReply,
  attachmentFile,
  attachmentPreview,
  uploadError,
  onClearUploadError,
  onAttachmentSelect,
  onRemoveAttachment,
  onTypingActivity,
  onSend,
}) {
  const [text, setText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clear draft when switching to a different conversation
  useEffect(() => {
    setText('');
  }, [conversationId]);

  // Focus input smoothly when starting a reply
  useEffect(() => {
    if (replyingTo) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [replyingTo]);

  const canSend = Boolean(text.trim() || attachmentFile);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setText(val);
    onTypingActivity(val.trim().length > 0);
  };

  const keepKeyboardOpen = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch {
      el.focus();
    }
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        try {
          inputRef.current?.focus({ preventScroll: true });
        } catch {
          inputRef.current?.focus();
        }
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    unlockChatAudio();
    const trimmed = text.trim();
    if (!trimmed && !attachmentFile) {
      keepKeyboardOpen();
      return;
    }

    // Clear input & keep keyboard open synchronously inside the user gesture
    setText('');
    onSend(trimmed);
    keepKeyboardOpen();
  };

  return (
    <>
      {/* Reply Preview Banner */}
      {replyingTo && (
        <div className="px-4 py-2 bg-[#141416] border-t border-[#2C2D31] flex items-center justify-between text-xs animate-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-2 min-w-0 border-l-4 border-[#A63D46] pl-2.5">
            <Reply className="h-3.5 w-3.5 text-[#A63D46] flex-shrink-0" />
            <div className="min-w-0">
              <span className="font-bold text-white block truncate">
                Replying to {replyingTo.sender.name}
              </span>
              <span className="text-[#8A8D93] truncate block">
                {replyingTo.text || 'Photo attachment'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="p-1 rounded-lg hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Upload Error Banner */}
      {uploadError && (
        <div className="px-4 py-2 bg-[#FDF4F2] dark:bg-[#341d1a] border-t border-[#F1C2BC] dark:border-[#522924] text-xs text-[#C25447] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 flex-shrink-0" />
            <span>{uploadError}</span>
          </div>
          <button
            type="button"
            onClick={onClearUploadError}
            className="p-1 hover:text-black dark:hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Attachment Preview thumbnail before sending */}
      {attachmentPreview && (
        <div className="px-4 py-2 bg-[#141416] border-t border-[#2C2D31] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src={attachmentPreview}
              alt="Preview"
              className="h-12 w-12 rounded-lg object-cover border border-[#2C2D31]"
            />
            <div>
              <span className="text-xs text-white font-bold block">
                {attachmentFile?.name}
              </span>
              <span className="text-[11px] text-[#8A8D93]">
                {attachmentFile ? `${(attachmentFile.size / 1024).toFixed(1)} KB` : ''} • Ready to send
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onRemoveAttachment}
            className="h-7 w-7 rounded-full hover:bg-[#1A1A1D] flex items-center justify-center text-[#8A8D93] hover:text-[#A63D46]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Message Composer Bar (Safe-area aware, keeps keyboard locked open on send) */}
      <form
        onSubmit={handleSubmit}
        className="p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4 border-t border-[#2C2D31] bg-[#141416] flex items-center gap-2 shrink-0"
      >
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            unlockChatAudio();
            fileInputRef.current?.click();
          }}
          className="h-10 w-10 rounded-xl border border-[#2C2D31] bg-[#141416] hover:bg-[#1A1A1D] text-[#8A8D93] hover:text-white flex items-center justify-center transition flex-shrink-0 cursor-pointer"
          title="Attach an image (Auto-optimized for fast upload)"
          aria-label="Attach image"
        >
          <ImageIcon className="h-5 w-5" />
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={onAttachmentSelect}
          className="hidden"
        />

        <input
          ref={inputRef}
          type="text"
          data-testid="chat-message-input"
          enterKeyHint="send"
          autoComplete="off"
          placeholder={
            replyingTo
              ? `Reply to ${replyingTo.sender.name}...`
              : 'Type a mindful message...'
          }
          value={text}
          onFocus={unlockChatAudio}
          onChange={handleChange}
          className="flex-1 min-w-0 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] px-3.5 sm:px-4 py-2.5 text-sm text-white placeholder-[#8A8D93] focus:border-[#A63D46] outline-none transition"
        />

        <button
          type="submit"
          data-testid="chat-send-button"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          aria-disabled={!canSend}
          className={`h-10 w-10 rounded-xl bg-[#A63D46] text-white flex items-center justify-center transition active:scale-95 flex-shrink-0 cursor-pointer ${
            canSend ? 'hover:bg-[#8F333B] opacity-100' : 'opacity-45'
          }`}
          title="Send message"
          aria-label="Send message"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </>
  );
});
