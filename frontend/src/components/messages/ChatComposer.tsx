'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Send, Image as ImageIcon, X, Reply, AlertCircle, ChevronUp, RotateCcw } from 'lucide-react';
import { MessageItem } from '../../types';
import { ActiveUndoEntry } from '../../utils/voiceOnlyMode';
import { unlockChatAudio } from '../../utils/chatSounds';

const VOICE_HINT_SEEN_KEY = 'goreflexa_voice_mode_hint_seen';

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
  onActivateVoiceMode: () => void;
  isVoiceModeActive?: boolean;
  liveVoiceText?: string;
  activeUndo?: ActiveUndoEntry | null;
  undoSecondsRemaining?: number;
  onRecallLastSent?: () => void;
  onDismissUndo?: () => void;
  restoredDraftText?: string | null;
  onRestoredDraftApplied?: () => void;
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
  onActivateVoiceMode,
  isVoiceModeActive = false,
  liveVoiceText = '',
  activeUndo,
  undoSecondsRemaining = 0,
  onRecallLastSent,
  onDismissUndo,
  restoredDraftText,
  onRestoredDraftApplied,
}) {
  const [text, setText] = useState('');
  const [showVoiceHint, setShowVoiceHint] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const swipeStartYRef = useRef<number | null>(null);
  const swipeTriggeredRef = useRef(false);

  // Clear draft when switching to a different conversation
  useEffect(() => {
    setText('');
  }, [conversationId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setShowVoiceHint(localStorage.getItem(VOICE_HINT_SEEN_KEY) !== '1');
    } catch {
      setShowVoiceHint(false);
    }
  }, []);

  useEffect(() => {
    if (restoredDraftText !== null && restoredDraftText !== undefined) {
      setText(restoredDraftText);
      onRestoredDraftApplied?.();
    }
  }, [restoredDraftText, onRestoredDraftApplied]);

  const dismissVoiceHint = () => {
    setShowVoiceHint(false);
    try {
      localStorage.setItem(VOICE_HINT_SEEN_KEY, '1');
    } catch {
      // ignore
    }
  };

  const triggerVoiceMode = () => {
    dismissVoiceHint();
    try {
      inputRef.current?.blur();
    } catch {
      // ignore
    }
    onActivateVoiceMode();
  };

  // Focus input smoothly when starting a reply
  useEffect(() => {
    if (replyingTo) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [replyingTo]);

  const displayedText = isVoiceModeActive ? liveVoiceText : text;
  const canSend = Boolean(displayedText.trim() || attachmentFile);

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
    if (isVoiceModeActive) return;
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
        <div className="px-4 py-2 bg-[#FAF7F0] border-t border-[#E3DDD0] flex items-center justify-between text-xs animate-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-2 min-w-0 border-l-4 border-[#174F4B] pl-2.5">
            <Reply className="h-3.5 w-3.5 text-[#174F4B] flex-shrink-0" />
            <div className="min-w-0">
              <span className="font-bold text-[#263746] block truncate">
                Replying to {replyingTo.sender.name}
              </span>
              <span className="text-[#48565C] truncate block">
                {replyingTo.text || 'Photo attachment'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            className="p-1 rounded-lg hover:bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] cursor-pointer"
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
            className="p-1 hover:text-black dark:hover:text-[#263746]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Attachment Preview thumbnail before sending */}
      {attachmentPreview && (
        <div className="px-4 py-2 bg-[#FAF7F0] border-t border-[#E3DDD0] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src={attachmentPreview}
              alt="Preview"
              className="h-12 w-12 rounded-lg object-cover border border-[#E3DDD0]"
            />
            <div>
              <span className="text-xs text-[#263746] font-bold block">
                {attachmentFile?.name}
              </span>
              <span className="text-[11px] text-[#48565C]">
                {attachmentFile ? `${(attachmentFile.size / 1024).toFixed(1)} KB` : ''} • Ready to send
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onRemoveAttachment}
            className="h-7 w-7 rounded-full hover:bg-[#DCE7DF]/55 flex items-center justify-center text-[#48565C] hover:text-[#174F4B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Undo Banner after Auto-Send (matches Reference Image 3 right phone) */}
      {activeUndo && onRecallLastSent && (
        <div
          data-testid="chat-undo-banner"
          className="mx-3 sm:mx-4 mb-2 rounded-2xl bg-[#174F4B] text-[#FAF7F0] px-3.5 py-2.5 shadow-md flex items-center justify-between gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <RotateCcw className="h-4 w-4 text-[#DCE7DF] shrink-0" />
            <div className="min-w-0">
              <p className="text-xs font-extrabold leading-tight">
                Message sent ({undoSecondsRemaining}s)
              </p>
              <p className="text-[11px] text-[#DCE7DF] truncate">
                Say &ldquo;Oops&rdquo; or tap Undo to cancel.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="chat-undo-recall-btn"
              onClick={onRecallLastSent}
              className="px-3 py-1 rounded-full bg-[#FAF7F0] hover:bg-[#DCE7DF] text-[#174F4B] text-xs font-extrabold cursor-pointer transition"
            >
              Undo
            </button>
            {onDismissUndo && (
              <button
                type="button"
                onClick={onDismissUndo}
                aria-label="Dismiss undo notice"
                className="p-1 text-[#DCE7DF] hover:text-[#FAF7F0] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Message Composer Bar (Safe-area aware, keeps keyboard locked open on send, swipe up above Send for Voice Mode) */}
      <form
        onSubmit={handleSubmit}
        className="relative p-3 sm:p-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-4 border-t border-[#E3DDD0] bg-[#FAF7F0] flex items-center gap-2 shrink-0"
      >
        <button
          type="button"
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            unlockChatAudio();
            fileInputRef.current?.click();
          }}
          className="h-10 w-10 rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] hover:bg-[#DCE7DF]/55 text-[#48565C] hover:text-[#263746] flex items-center justify-center transition flex-shrink-0 cursor-pointer"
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
          readOnly={isVoiceModeActive}
          placeholder={
            isVoiceModeActive
              ? 'Listening... speech appears here'
              : replyingTo
              ? `Reply to ${replyingTo.sender.name}...`
              : 'Type a mindful message...'
          }
          value={displayedText}
          onFocus={unlockChatAudio}
          onChange={handleChange}
          className="flex-1 min-w-0 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] px-3.5 sm:px-4 py-2.5 text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] outline-none transition"
        />

        {/* Send Button + Upward Chevron Gesture Trigger for Voice Only Mode */}
        <div
          className="relative flex flex-col items-center shrink-0"
          onTouchStart={(e) => {
            swipeStartYRef.current = e.touches[0]?.clientY ?? null;
            swipeTriggeredRef.current = false;
          }}
          onTouchMove={(e) => {
            if (swipeStartYRef.current === null || swipeTriggeredRef.current) return;
            const curY = e.touches[0]?.clientY ?? swipeStartYRef.current;
            if (swipeStartYRef.current - curY >= 24) {
              swipeTriggeredRef.current = true;
              triggerVoiceMode();
            }
          }}
          onTouchEnd={() => {
            swipeStartYRef.current = null;
          }}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' || e.pointerType === 'touch') {
              swipeStartYRef.current = e.clientY;
              swipeTriggeredRef.current = false;
            }
          }}
          onPointerMove={(e) => {
            if (swipeStartYRef.current === null || swipeTriggeredRef.current) return;
            if (e.buttons === 1 && swipeStartYRef.current - e.clientY >= 24) {
              swipeTriggeredRef.current = true;
              triggerVoiceMode();
            }
          }}
          onPointerUp={() => {
            swipeStartYRef.current = null;
          }}
        >
          {/* First-time tooltip pill: Swipe up to Voice Only Mode */}
          {showVoiceHint && (
            <div
              data-testid="voice-swipe-hint"
              className="absolute -top-16 right-0 z-20 whitespace-nowrap rounded-2xl border border-[#174F4B]/25 bg-[#FAF7F0] px-3 py-1.5 shadow-md flex items-center gap-2 animate-in fade-in"
            >
              <button
                type="button"
                onClick={triggerVoiceMode}
                className="text-[11px] font-bold text-[#263746] hover:text-[#174F4B] cursor-pointer"
              >
                Swipe up to Voice Only Mode.
              </button>
              <button
                type="button"
                onClick={dismissVoiceHint}
                aria-label="Dismiss voice mode hint"
                className="text-[#48565C] hover:text-[#263746] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Small Upward Chevron immediately above Send button */}
          <button
            type="button"
            data-testid="voice-mode-chevron-btn"
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={triggerVoiceMode}
            title="Activate Voice Only Mode (or swipe up)"
            aria-label="Activate Voice Only Mode"
            className="mb-0.5 h-5 w-8 rounded-full bg-[#DCE7DF]/80 hover:bg-[#174F4B] text-[#174F4B] hover:text-[#FAF7F0] border border-[#174F4B]/25 flex items-center justify-center transition cursor-pointer"
          >
            <ChevronUp className="h-3.5 w-3.5 stroke-[2.5]" />
          </button>

          <button
            type="submit"
            data-testid="chat-send-button"
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            aria-disabled={!canSend}
            className={`h-10 w-10 rounded-xl bg-[#174F4B] text-white flex items-center justify-center transition active:scale-95 flex-shrink-0 cursor-pointer ${
              canSend ? 'hover:bg-[#1F635D] opacity-100' : 'opacity-45'
            }`}
            title="Send message"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </>
  );
});
