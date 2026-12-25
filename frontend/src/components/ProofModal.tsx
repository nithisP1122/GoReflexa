'use client';

import React, { useState, useRef } from 'react';
import { X, Camera, FileText, Video, UploadCloud, CheckCircle2, Sparkles, Award, Heart, Clock } from 'lucide-react';
import { ProofType } from '../types';
import { useAuth } from '../context/AuthContext';
import { getCompanionAvatar } from '../utils/companionUtils';
import { CharacterAnimation } from './companion/CharacterAnimation';
import { getISTTimeInfo, PROOF_SUBMISSION_MESSAGE_CLOSED } from '../utils/timeUtils';
import confetti from 'canvas-confetti';

interface ProofModalProps {
  isOpen: boolean;
  habitId: string;
  habitName: string;
  onClose: () => void;
  onSubmit: (formData: FormData) => Promise<any>;
  onSuccess: (result: any) => void;
}

export const ProofModal: React.FC<ProofModalProps> = ({
  isOpen,
  habitId,
  habitName,
  onClose,
  onSubmit,
  onSuccess,
}) => {
  const { user } = useAuth();
  const companion = getCompanionAvatar(user);

  const [proofType, setProofType] = useState<ProofType>('photo');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successResult, setSuccessResult] = useState<any | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const istInfo = getISTTimeInfo();

  // Strict Proof Window Enforcement: 6:00 PM to 11:59 PM IST
  if (!istInfo.isProofWindowOpen) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
        <div className="relative w-full max-w-md rounded-3xl bg-[#FAF7F0] p-6 md:p-8 shadow-2xl border border-[#E3DDD0] text-center space-y-4 text-[#263746]">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 rounded-xl p-2 text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="h-14 w-14 rounded-2xl bg-[#FAF7F0] text-[#174F4B] border border-[#E3DDD0] mx-auto flex items-center justify-center shadow-xs">
            <Clock className="h-7 w-7" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFB547] bg-[#FFB547]/15 border border-[#FFB547]/30 px-3 py-1 rounded-full inline-block mb-2">
              ⏰ Proof Window: 6:00 PM – 11:59 PM IST
            </span>
            <h3 className="text-lg font-bold font-serif text-[#263746]">
              Proof Submission Closed
            </h3>
            <p className="mt-2 text-xs text-[#48565C] leading-relaxed max-w-xs mx-auto">
              {PROOF_SUBMISSION_MESSAGE_CLOSED}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-full rounded-2xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] hover:opacity-90 py-2.5 text-xs font-bold text-white transition shadow-glow cursor-pointer"
          >
            Understood
          </button>
        </div>
      </div>
    );
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      setFile(selected);
      const url = URL.createObjectURL(selected);
      setPreviewUrl(url);
    }
  };

  const handleTypeChange = (type: ProofType) => {
    setProofType(type);
    setFile(null);
    setPreviewUrl(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!getISTTimeInfo().isProofWindowOpen) {
      setError(PROOF_SUBMISSION_MESSAGE_CLOSED);
      return;
    }

    if ((proofType === 'photo' || proofType === 'video') && !file) {
      setError(`Please select a ${proofType} file to upload.`);
      return;
    }

    if (proofType === 'note' && !note.trim()) {
      setError('Please write your proof note / reflection.');
      return;
    }

    try {
      setIsSubmitting(true);
      const formData = new FormData();
      formData.append('habitId', habitId);
      formData.append('proofType', proofType);
      if (note) formData.append('note', note);
      if (file) formData.append('file', file);

      const res = await onSubmit(formData);

      // Trigger Confetti!
      try {
        confetti({
          particleCount: 80,
          spread: 60,
          origin: { y: 0.6 },
        });
      } catch (e) {}

      setSuccessResult(res.data);
      onSuccess(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to submit proof');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    setFile(null);
    setPreviewUrl(null);
    setNote('');
    setError(null);
    setSuccessResult(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg rounded-3xl bg-[#FAF7F0] p-6 md:p-8 shadow-2xl border border-[#E3DDD0] text-[#263746] max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3DDD0] pb-4">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#174F4B] bg-[#FAF7F0] border border-[#E3DDD0] px-2.5 py-0.5 rounded-full inline-block mb-1">Proof Verification</span>
            <h2 className="text-xl font-bold text-[#263746] font-serif">{habitName}</h2>
          </div>
          <button onClick={handleClose} className="rounded-xl p-2 text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* If Submitted and Showing Success State */}
        {successResult ? (
          <div className="py-4 text-center space-y-4">
            <div className="mx-auto flex items-center justify-center">
              <CharacterAnimation
                character={companion.character}
                action="thumbs_up"
                size="md"
                showParticles={true}
              />
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#FFB547] bg-[#FFB547]/15 border border-[#FFB547]/30 px-3 py-1 rounded-full inline-block mb-2">
                ⏳ Pending Admin Review
              </span>
              <h3 className="text-xl font-bold font-serif text-[#263746]">
                Wow! You did it! 🥰
              </h3>
              <div className="mt-2 rounded-2xl bg-[#FAF7F0] border border-[#E3DDD0] p-3.5 text-xs text-[#263746] leading-relaxed max-w-sm mx-auto font-medium">
                Your proof for <span className="font-bold text-[#174F4B]">&ldquo;{habitName}&rdquo;</span> has been submitted! Let&apos;s wait for the admin review. I&apos;m proud of you! 💚
              </div>
              <p className="text-[11px] text-[#48565C] mt-2">
                (+10 Honor Points will be awarded upon admin approval)
              </p>
            </div>

            <button
              onClick={handleClose}
              className="w-full rounded-2xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] py-3 text-sm font-bold text-white shadow-glow hover:opacity-90 transition transform active:scale-98 cursor-pointer"
            >
              Done &amp; Return to My Habits
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
            {error && (
              <div className="rounded-xl border border-[#174F4B]/30 bg-[#174F4B]/10 p-3 text-xs text-[#174F4B] font-medium">
                {error}
              </div>
            )}

            {/* Proof Options Tabs */}
            <div>
              <label className="block text-xs font-bold text-[#263746] mb-2 uppercase tracking-wider">
                Select Proof Mode <span className="text-[#174F4B]">*</span>
              </label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleTypeChange('photo')}
                  className={`flex flex-col items-center space-y-1.5 rounded-2xl border p-3 text-center transition cursor-pointer ${
                    proofType === 'photo'
                      ? 'border-[#174F4B] bg-[#FAF7F0] text-[#174F4B] shadow-glow font-bold'
                      : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
                  }`}
                >
                  <Camera className="h-5 w-5" />
                  <span className="text-xs">1. Photo</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange('note')}
                  className={`flex flex-col items-center space-y-1.5 rounded-2xl border p-3 text-center transition cursor-pointer ${
                    proofType === 'note'
                      ? 'border-[#174F4B] bg-[#FAF7F0] text-[#174F4B] shadow-glow font-bold'
                      : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
                  }`}
                >
                  <FileText className="h-5 w-5" />
                  <span className="text-xs">2. Note / Info</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleTypeChange('video')}
                  className={`flex flex-col items-center space-y-1.5 rounded-2xl border p-3 text-center transition cursor-pointer ${
                    proofType === 'video'
                      ? 'border-[#174F4B] bg-[#FAF7F0] text-[#174F4B] shadow-glow font-bold'
                      : 'border-[#E3DDD0] bg-[#FAF7F0] text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#174F4B]'
                  }`}
                >
                  <Video className="h-5 w-5" />
                  <span className="text-xs">3. Video</span>
                </button>
              </div>
            </div>

            {/* PHOTO OPTION */}
            {proofType === 'photo' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#263746]">Upload Image Proof</label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center cursor-pointer hover:border-[#174F4B] hover:bg-[#DCE7DF]/55 transition"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {previewUrl ? (
                    <div className="relative w-full max-h-48 overflow-hidden rounded-xl border border-[#E3DDD0]">
                      <img src={previewUrl} alt="Proof Preview" className="h-48 w-full object-cover" />
                      <span className="absolute bottom-2 right-2 rounded-lg bg-black/80 px-2 py-1 text-[11px] text-white">
                        Click to change
                      </span>
                    </div>
                  ) : (
                    <>
                      <UploadCloud className="h-10 w-10 text-[#174F4B] mb-2" />
                      <p className="text-sm font-semibold text-[#263746]">Click to select photo proof</p>
                      <p className="text-xs text-[#48565C] mt-1">PNG, JPG, WebP up to 10MB</p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* NOTE OPTION */}
            {proofType === 'note' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#263746]">
                  Proof Information & Reflection <span className="text-[#174F4B]">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe how you completed this habit, key reflections, or measurements (e.g. 'Completed 30 minutes of deep focus study, reviewed notes!')..."
                  className="w-full rounded-2xl border border-[#E3DDD0] bg-[#FAF7F0] p-3.5 text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:bg-[#FAF7F0] focus:outline-none focus:ring-1 focus:ring-[#174F4B]"
                />
              </div>
            )}

            {/* VIDEO OPTION */}
            {proofType === 'video' && (
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#263746]">Upload Video Proof</label>
                <div
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#E3DDD0] bg-[#FAF7F0] p-6 text-center cursor-pointer hover:border-[#174F4B] hover:bg-[#DCE7DF]/55 transition"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {previewUrl ? (
                    <div className="w-full">
                      <video src={previewUrl} controls className="h-48 w-full rounded-xl object-cover bg-black" />
                      <p className="mt-2 text-xs text-[#48565C]">Click anywhere to change video</p>
                    </div>
                  ) : (
                    <>
                      <Video className="h-10 w-10 text-[#174F4B] mb-2" />
                      <p className="text-sm font-semibold text-[#263746]">Click to select video proof</p>
                      <p className="text-xs text-[#48565C] mt-1">MP4, WebM, MOV up to 50MB</p>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Optional note for photo/video */}
            {proofType !== 'note' && (
              <div>
                <label className="block text-xs font-bold text-[#263746] mb-1">
                  Add Note (Optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional brief comment on this session..."
                  className="w-full rounded-xl border border-[#E3DDD0] bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#263746] placeholder-[#48565C] focus:border-[#174F4B] focus:bg-[#FAF7F0] focus:outline-none"
                />
              </div>
            )}

            {/* Action buttons */}
            <div className="flex items-center justify-end space-x-3 pt-4 border-t border-[#E3DDD0]">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl px-4 py-2.5 text-sm font-semibold text-[#48565C] hover:bg-[#DCE7DF]/55 hover:text-[#263746] transition cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center space-x-2 rounded-xl bg-gradient-to-r from-[#174F4B] to-[#1F635D] px-6 py-2.5 text-sm font-semibold text-white shadow-glow hover:opacity-90 transition disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isSubmitting ? 'Verifying...' : 'Submit Proof & Complete'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
