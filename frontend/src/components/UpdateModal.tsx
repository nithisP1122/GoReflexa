'use client';

import React, { useEffect, useState } from 'react';
import {
  checkForUpdates,
  triggerApkDownload,
  AppReleaseInfo,
} from '../utils/appUpdateChecker';
import {
  Sparkles,
  Download,
  AlertCircle,
  X,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
} from 'lucide-react';

export const UpdateModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [isMandatory, setIsMandatory] = useState<boolean>(false);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [downloadStarted, setDownloadStarted] = useState<boolean>(false);

  useEffect(() => {
    let isMounted = true;

    async function runCheck() {
      try {
        const result = await checkForUpdates();
        if (isMounted && result.updateAvailable && result.release) {
          setRelease(result.release);
          setCurrentVersion(result.currentVersion);
          setIsMandatory(result.isMandatory);
          setIsOpen(true);
        }
      } catch (err) {
        console.error('[UpdateModal] Check error:', err);
      }
    }

    // Delay slightly to let app initialize smoothly
    const timer = setTimeout(() => {
      runCheck();
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, []);

  if (!isOpen || !release) {
    return null;
  }

  const handleDismiss = () => {
    if (isMandatory) return;
    try {
      if (typeof window !== 'undefined' && release) {
        localStorage.setItem('goreflexa_dismissed_update_version', release.latestVersion);
      }
    } catch (e) {
      console.warn('Could not store dismissal preference:', e);
    }
    setIsOpen(false);
  };

  const handleUpdateNow = () => {
    setDownloading(true);
    triggerApkDownload(release.apkUrl);
    setTimeout(() => {
      setDownloading(false);
      setDownloadStarted(true);
    }, 1200);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm transition-opacity duration-300"
      onClick={() => {
        if (!isMandatory) handleDismiss();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-[#0B0B0C] dark:bg-[#141416] border border-[#2C2D31] dark:border-[#2C2D31] p-6 sm:p-7 shadow-2xl text-[#A63D46] dark:text-white transition-all transform animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dismiss Button (Only if update is optional) */}
        {!isMandatory && (
          <button
            onClick={handleDismiss}
            aria-label="Close update prompt"
            className="absolute top-4 right-4 p-2 rounded-full text-[#8A8D93] hover:text-[#A63D46] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        {/* Brand & App Icon Header */}
        <div className="flex items-center gap-3.5 mb-5">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#A63D46] to-[#141416] flex items-center justify-center shadow-md shadow-[#A63D46]/20 shrink-0">
            <Sparkles className="h-6 w-6 text-[#F7FAFE]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#A63D46] dark:text-[#A63D46]">
                GoReflexa Update
              </span>
              {isMandatory && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                  Required
                </span>
              )}
            </div>
            <h2 id="update-modal-title" className="text-xl font-bold tracking-tight text-[#A63D46] dark:text-white">
              New Version Available
            </h2>
          </div>
        </div>

        {/* Version Comparison Card */}
        <div className="mb-4 p-3.5 rounded-2xl bg-white dark:bg-[#0B0B0C] border border-[#2C2D31] dark:border-[#2C2D31] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-[#8A8D93] dark:text-[#8A8D93] block">
              Current Build
            </span>
            <span className="text-sm font-semibold text-[#8A8D93] dark:text-[#8A8D93]">
              v{currentVersion || '1.0.1'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#0B0B0C] dark:bg-[#A63D46] text-[#1E40AF] dark:text-white text-xs font-medium">
            <span>&rarr;</span>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-medium text-[#8A8D93] dark:text-[#8A8D93] block">
              Latest Release
            </span>
            <span className="text-sm font-bold text-[#A63D46] dark:text-[#16A779]">
              v{release.latestVersion} (Build {release.latestVersionCode})
            </span>
          </div>
        </div>

        {/* Mandatory notice */}
        {isMandatory && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              This update is mandatory to ensure continued compatibility with notifications and habit tracking services.
            </span>
          </div>
        )}

        {/* Release Notes */}
        <div className="mb-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#8A8D93] dark:text-[#8A8D93] block mb-1.5">
            What&apos;s New
          </span>
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B0B0C] border border-[#2C2D31] dark:border-[#2C2D31] text-xs leading-relaxed text-white dark:text-[#E2E8F0] max-h-36 overflow-y-auto">
            {release.releaseNotes}
          </div>
          {release.fileSize && (
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#8A8D93] dark:text-[#8A8D93] px-1">
              <span>Download package:</span>
              <span className="font-semibold text-[#A63D46] dark:text-white">
                {release.fileSize}
              </span>
            </div>
          )}
        </div>

        {/* Download Guide Notice once triggered */}
        {downloadStarted && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#0B0B0C] dark:bg-[#A63D46]/60 border border-[#DCE7F7] dark:border-[#2C2D31] flex items-start gap-2.5 text-xs text-[#A63D46] dark:text-white animate-in fade-in duration-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#1E40AF] dark:text-[#16A779]" />
            <div>
              <strong className="block mb-0.5">Download in progress!</strong>
              <span>
                Tap the downloaded file in your notification bar or Downloads folder to install. Your existing account and habits remain safe.
              </span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <button
            onClick={handleUpdateNow}
            disabled={downloading}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#A63D46] hover:bg-[#B64B54] active:scale-[0.99] text-white font-semibold text-sm transition-all shadow-md shadow-[#A63D46]/20 disabled:opacity-70 cursor-pointer"
          >
            {downloading ? (
              <>
                <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Opening Download...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>{downloadStarted ? 'Download Again' : 'Update Now'}</span>
              </>
            )}
          </button>

          {!isMandatory && (
            <button
              onClick={handleDismiss}
              className="w-full sm:w-auto px-5 py-3 rounded-2xl text-xs font-semibold text-[#8A8D93] hover:text-[#A63D46] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5 transition"
            >
              Later
            </button>
          )}
        </div>

        {/* Security badge footer */}
        <div className="mt-4 pt-3 border-t border-[#2C2D31] dark:border-[#2C2D31] flex items-center justify-center gap-1.5 text-[10px] text-[#8A8D93] dark:text-[#8A8D93]">
          <ShieldCheck className="h-3 w-3 text-[#A63D46] dark:text-[#A63D46]" />
          <span>Official Signed Release &bull; Safe In-Place Update</span>
        </div>
      </div>
    </div>
  );
};

export default UpdateModal;
