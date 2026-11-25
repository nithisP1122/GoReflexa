'use client';

import React from 'react';
import { X, FileText, Trash2 } from 'lucide-react';
import { PlatformProof } from '../types';
import { getMediaUrl } from '../utils/media';

interface ProofViewerModalProps {
  proof: PlatformProof | null;
  onClose: () => void;
  onDelete: (id: string) => void;
}

export const ProofViewerModal: React.FC<ProofViewerModalProps> = ({ proof, onClose, onDelete }) => {
  if (!proof) return null;

  const fullMediaUrl = getMediaUrl(proof.mediaUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 font-sans">
      <div className="relative w-full max-w-xl rounded-3xl bg-[#141416] p-6 shadow-2xl border border-[#2C2D31] max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-[#2C2D31] pb-3">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#A63D46]">
              Proof Record Verification
            </span>
            <h2 className="text-base font-bold font-serif text-white">{proof.habit?.name || 'Habit Verification'}</h2>
          </div>
          <button onClick={onClose} className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#1A1A1D] hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* User metadata */}
          <div className="flex items-center justify-between rounded-2xl bg-[#1A1A1D] border border-[#2C2D31] p-3.5 text-xs">
            <div className="flex items-center space-x-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#141416] font-bold text-[#A63D46] border border-[#2C2D31]">
                {proof.user?.name?.charAt(0) || 'U'}
              </div>
              <div>
                <p className="font-bold text-white">{proof.user?.name}</p>
                <p className="text-[#8A8D93]">@{proof.user?.username}</p>
              </div>
            </div>

            <div className="text-right text-[#8A8D93]">
              <p className="font-semibold">{new Date(proof.createdAt).toLocaleDateString()}</p>
              <span className="inline-block mt-0.5 rounded-md bg-[#141416] px-2 py-0.5 text-[10px] font-bold text-[#A63D46] uppercase border border-[#2C2D31]">
                {proof.proofType} proof
              </span>
            </div>
          </div>

          {/* Media Content */}
          {proof.proofType === 'photo' && fullMediaUrl && (
            <div className="overflow-hidden rounded-2xl border border-[#2C2D31] bg-black max-h-80 flex items-center justify-center">
              <img src={fullMediaUrl} alt="Photo Proof" className="max-h-80 w-auto object-contain" />
            </div>
          )}

          {proof.proofType === 'video' && fullMediaUrl && (
            <div className="overflow-hidden rounded-2xl border border-[#2C2D31] bg-black">
              <video src={fullMediaUrl} controls className="max-h-80 w-full" />
            </div>
          )}

          {/* Note or Reflection */}
          {proof.note && (
            <div className="rounded-2xl border border-[#2C2D31] bg-[#1A1A1D] p-4">
              <p className="text-xs font-bold text-white mb-1 flex items-center space-x-1">
                <FileText className="h-3.5 w-3.5 text-[#8A8D93]" />
                <span>Submitted Notes & Reflection:</span>
              </p>
              <p className="text-xs text-white whitespace-pre-wrap leading-relaxed">{proof.note}</p>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex items-center justify-between border-t border-[#2C2D31] pt-3">
            <button
              onClick={() => {
                onDelete(proof._id);
                onClose();
              }}
              className="flex items-center space-x-1.5 rounded-xl border border-[#A63D46]/30 bg-[#A63D46]/10 px-3.5 py-2 text-xs font-bold text-[#A63D46] hover:bg-[#A63D46]/20 transition"
            >
              <Trash2 className="h-4 w-4" />
              <span>Remove Submission</span>
            </button>

            <button
              onClick={onClose}
              className="rounded-xl bg-[#A63D46] px-5 py-2 text-xs font-bold text-white hover:bg-[#B64B54] shadow-xs transition"
            >
              Done Reviewing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
