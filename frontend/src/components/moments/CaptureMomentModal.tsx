'use client';

import React, { useState } from 'react';
import { User } from 'lucide-react';
import { storyService } from '../../services/storyService';
import { CameraCaptureModal, CameraCaptureResult } from '../camera/CameraCaptureModal';

interface CaptureMomentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMomentCreated: () => void;
  onOpenMyMomentsProfile?: () => void;
}

export const CaptureMomentModal: React.FC<CaptureMomentModalProps> = ({
  isOpen,
  onClose,
  onMomentCreated,
  onOpenMyMomentsProfile,
}) => {
  const [caption, setCaption] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleClose = () => {
    setCaption('');
    setSubmitError(null);
    onClose();
  };

  const handleConfirmMoment = async (result: CameraCaptureResult) => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);

      const formData = new FormData();
      formData.append('media', result.file);
      formData.append('caption', caption.trim());
      formData.append('privacy', 'friends');

      await storyService.createStory(formData);
      window.dispatchEvent(new Event('goreflexa_moment_created'));
      onMomentCreated();
      if (result.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(result.previewUrl);
      }
      handleClose();
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || err?.message || 'Failed to share Moment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CameraCaptureModal
      isOpen={isOpen}
      onClose={handleClose}
      onCaptureConfirm={handleConfirmMoment}
      title="Capture the moment"
      subtitle="Friends only · 24h"
      confirmLabel="Share Moment"
      allowVideo
      initialMode="photo"
      defaultFacingMode="user"
      maxVideoSeconds={15}
      isSubmitting={isSubmitting}
      submitError={submitError}
      testId="capture-moment-modal"
      swipeCloseDirection="right"
      slideTransition="right"
      renderHeaderAction={
        onOpenMyMomentsProfile
          ? () => (
              <button
                type="button"
                data-testid="capture-moment-profile-btn"
                onClick={() => {
                  handleClose();
                  onOpenMyMomentsProfile();
                }}
                aria-label="Open My Moments Profile"
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-black/55 border border-white/20 text-white hover:bg-black/80 text-[11px] font-bold transition cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-[#174F4B]" />
                <span>Profile</span>
              </button>
            )
          : undefined
      }
      renderPreviewExtras={() => (
        <input
          type="text"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Add a caption to your Moment..."
          maxLength={200}
          className="w-full px-3.5 py-2.5 rounded-xl border border-[#E3DDD0] bg-[#F5F0E6] text-xs text-[#263746] placeholder-[#6F737A] focus:outline-none focus:border-[#174F4B]"
        />
      )}
    />
  );
};
