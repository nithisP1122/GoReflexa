'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import {
  checkForUpdates,
  startAppUpdate,
  cancelAppUpdate,
  openAndroidUnknownSourcesSettings,
  retryPendingNativeInstall,
  savePendingUpdateAttempt,
  saveDismissedOptionalUpdateCode,
  clearPendingUpdateAttempt,
  AppReleaseInfo,
  NativeUpdateEventDetail,
} from '../utils/appUpdateChecker';
import {
  Sparkles,
  Download,
  AlertCircle,
  X,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
  Settings,
} from 'lucide-react';

type UpdateUiStage =
  | 'idle'
  | 'downloading'
  | 'verifying'
  | 'permission_required'
  | 'installing'
  | 'completed'
  | 'cancelled'
  | 'failed'
  | 'interrupted';

export const UpdateModal: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [release, setRelease] = useState<AppReleaseInfo | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string>('');
  const [currentVersionCode, setCurrentVersionCode] = useState<number>(0);
  const [installedFromPlayStore, setInstalledFromPlayStore] = useState<boolean>(false);
  const [isMandatory, setIsMandatory] = useState<boolean>(false);

  const [stage, setStage] = useState<UpdateUiStage>('idle');
  const [progress, setProgress] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string>('');

  // Session-only hide flag when user taps "Later" on an OPTIONAL update before starting download.
  // NEVER suppresses the popup after the user actually clicks "Update Now" or on a future release.
  const hiddenThisSessionVersionRef = useRef<number>(0);
  const activeAttemptRef = useRef<boolean>(false);
  const lastCheckAtRef = useRef<number>(0);
  const releaseRef = useRef<AppReleaseInfo | null>(null);
  releaseRef.current = release;

  const verifyUpdateStatus = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastCheckAtRef.current < 60_000) {
      return;
    }
    lastCheckAtRef.current = now;
    try {
      const result = await checkForUpdates({ force });

      if (!result.updateAvailable || !result.release) {
        // Installed version is verified >= latest release -> automatically dismiss popup!
        activeAttemptRef.current = false;
        setIsOpen(false);
        setRelease(null);
        setStage('idle');
        setProgress(0);
        setStatusMessage('');
        return;
      }

      const targetCode = Number(result.release.latestVersionCode);
      setRelease(result.release);
      setCurrentVersion(result.currentVersion);
      setCurrentVersionCode(result.currentVersionCode);
      setInstalledFromPlayStore(result.installedFromPlayStore);
      setIsMandatory(result.isMandatory);

      // If an update attempt was started and user returned without completing install,
      // keep the popup open and inform them clearly so they can retry.
      if (result.previousAttemptIncomplete) {
        activeAttemptRef.current = true;
        setStage('interrupted');
        setStatusMessage(
          `Update to v${result.release.latestVersion} was not completed yet. Tap Retry Update to finish installing.`
        );
        setIsOpen(true);
        return;
      }

      if (!result.isMandatory && hiddenThisSessionVersionRef.current === targetCode) {
        return;
      }

      setIsOpen(true);
    } catch (err) {
      console.error('[UpdateModal] Check error:', err);
    }
  }, []);

  // 1. Startup version check + low-frequency periodic check (3 min)
  useEffect(() => {
    const timer = setTimeout(() => {
      verifyUpdateStatus(false);
    }, 2000);

    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        verifyUpdateStatus(true);
      }
    }, 180_000);

    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [verifyUpdateStatus]);

  // 2. Listen for native Android AppUpdateInstaller progress/verification/error events
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onNativeUpdateEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<NativeUpdateEventDetail>)?.detail;
      if (!detail || !detail.stage) return;

      setStage(detail.stage);
      if (typeof detail.progress === 'number') {
        setProgress(Math.max(0, Math.min(100, detail.progress)));
      }
      if (detail.message) {
        setStatusMessage(detail.message);
      }

      const rel = releaseRef.current;
      if (detail.stage === 'completed') {
        activeAttemptRef.current = false;
        clearPendingUpdateAttempt();
        verifyUpdateStatus(true);
        return;
      }

      if (rel) {
        savePendingUpdateAttempt({
          targetVersion: rel.latestVersion,
          targetVersionCode: Number(rel.latestVersionCode),
          startedAt: Date.now(),
          stage: detail.stage,
          lastError:
            detail.stage === 'failed' ||
            detail.stage === 'interrupted' ||
            detail.stage === 'cancelled'
              ? detail.message
              : undefined,
        });
      }
    };

    window.addEventListener('goreflexa_app_update_event', onNativeUpdateEvent);
    return () => {
      window.removeEventListener('goreflexa_app_update_event', onNativeUpdateEvent);
    };
  }, []);

  // 3. Re-verify actual installed version when user returns from Android Package Installer or Settings
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleResumeCheck = () => {
      // If user was granting 'Install unknown apps' permission, retry pending verified APK install
      if (stage === 'permission_required' && retryPendingNativeInstall()) {
        return;
      }
      // Force-verify OS PackageManager immediately if returning from installer or permissions;
      // bypasses 60s modal cooldown & 8s passive cache so completed updates dismiss immediately!
      const forceVerify =
        activeAttemptRef.current || stage === 'installing' || stage === 'permission_required';
      verifyUpdateStatus(forceVerify);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        handleResumeCheck();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', handleResumeCheck);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('App')) {
      App.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          handleResumeCheck();
        }
      })
        .then((handle) => {
          appStateHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', handleResumeCheck);
      if (appStateHandle) {
        appStateHandle.remove().catch(() => {});
      }
    };
  }, [stage, verifyUpdateStatus]);

  if (!isOpen || !release) {
    return null;
  }

  const requiresOneTimeKeyMigration = Boolean(
    !installedFromPlayStore &&
      currentVersionCode > 0 &&
      currentVersionCode < 104 &&
      Number(release.latestVersionCode) >= 104
  );

  // Optional session-only + persistent dismissal (NEVER marks update completed and NEVER allowed if mandatory or mid-download)
  const canCloseTemporarily =
    !isMandatory && stage !== 'downloading' && stage !== 'verifying';

  const handleCloseLater = () => {
    if (!canCloseTemporarily) return;
    const targetCode = Number(release.latestVersionCode);
    hiddenThisSessionVersionRef.current = targetCode;
    saveDismissedOptionalUpdateCode(targetCode);
    if (activeAttemptRef.current || stage === 'failed' || stage === 'interrupted') {
      activeAttemptRef.current = false;
      clearPendingUpdateAttempt();
    }
    setIsOpen(false);
  };

  // Clicking "Update Now" NEVER dismisses the popup — it stays visible until
  // Android completes installation and version verification confirms installed >= latest.
  const handleUpdateNow = () => {
    activeAttemptRef.current = true;
    setProgress(0);

    const mode = startAppUpdate(release, installedFromPlayStore);
    if (mode === 'play_store') {
      setStage('installing');
      setStatusMessage(
        'Opening Google Play Store. Complete the update there and return to GoReflexa — your account and data remain safe.'
      );
    } else if (mode === 'native_apk') {
      setStage('downloading');
      setStatusMessage('Starting secure verified download...');
    } else {
      setStage('installing');
      setStatusMessage(
        requiresOneTimeKeyMigration
          ? 'Download started. Because this release upgrades app signing security, uninstall your older GoReflexa app first, then open the downloaded APK and sign back in. Your account, habits, friends, messages, and subscription remain safe.'
          : 'Download started. Open the downloaded GoReflexa APK from your notification bar to install in-place without losing your account or data.'
      );
    }
  };

  const isBusy = stage === 'downloading' || stage === 'verifying';
  const hasProblem = stage === 'failed' || stage === 'interrupted' || stage === 'cancelled';

  const handleCancelDownload = () => {
    cancelAppUpdate();
    activeAttemptRef.current = false;
    setStage('cancelled');
    setProgress(0);
    setStatusMessage('Download cancelled. Tap Retry Update whenever you are ready.');
  };

  return (
    <div
      data-testid="app-update-modal"
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm transition-opacity duration-300"
      onClick={() => {
        if (canCloseTemporarily && !activeAttemptRef.current) handleCloseLater();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-modal-title"
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-[#FAF7F0] border border-[#E3DDD0] p-6 sm:p-7 shadow-2xl text-[#263746] transition-all transform animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Temporary Dismiss Button (Only if optional & not currently downloading) */}
        {canCloseTemporarily && (
          <button
            type="button"
            onClick={handleCloseLater}
            aria-label="Remind me later"
            className="absolute top-4 right-4 p-2 rounded-full text-[#48565C] hover:text-[#263746] hover:bg-white/5 transition cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        )}

        {/* Brand & App Icon Header */}
        <div className="flex items-center gap-3.5 mb-5">
          <div className="h-12 w-12 rounded-2xl bg-[#DCE7DF] flex items-center justify-center shadow-md shadow-[#174F4B]/15 shrink-0 border border-[#174F4B]/30">
            <Sparkles className="h-6 w-6 text-[#174F4B]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#174F4B]">
                {installedFromPlayStore ? 'Android App Update' : 'Native APK Update'}
              </span>
              {isMandatory && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-[#92400E] border border-amber-500/30">
                  Required
                </span>
              )}
            </div>
            <h2 id="update-modal-title" className="text-xl font-bold tracking-tight text-[#263746]">
              New Android Release Available
            </h2>
          </div>
        </div>

        {/* Version Comparison Card */}
        <div className="mb-4 p-3.5 rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-[#48565C] block">Installed Version</span>
            <span className="text-sm font-semibold text-[#48565C]">
              {currentVersion ? `v${currentVersion}` : 'Installed'}
              {currentVersionCode > 0 ? ` (${currentVersionCode})` : ''}
            </span>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#174F4B] text-white text-xs font-bold">
            <span>&rarr;</span>
          </div>
          <div className="text-right">
            <span className="text-[11px] font-medium text-[#48565C] block">Latest Version</span>
            <span className="text-sm font-bold text-[#174F4B]">
              v{release.latestVersion} ({release.latestVersionCode})
            </span>
          </div>
        </div>

        {/* Mandatory Notice */}
        {isMandatory && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-[#92400E]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              This update is required to keep notifications, alarms, and habit tracking synchronized.
            </span>
          </div>
        )}

        {/* Legacy Signing Key Migration Notice (v1.0.0-v1.0.2 -> v1.0.4+) */}
        {requiresOneTimeKeyMigration && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-[#92400E]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
            <span>
              <strong>One-Time Upgrade Step:</strong> Download v{release.latestVersion}, uninstall the legacy v{currentVersion || '1.0.2'} APK, then install the new APK and sign back in. Your habits, messages, friends, moments, and subscription stay safe on your GoReflexa account.
            </span>
          </div>
        )}

        {/* Release Notes */}
        <div className="mb-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#48565C] block mb-1.5">
            What&apos;s New
          </span>
          <div className="p-3.5 rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] text-xs leading-relaxed text-[#263746] max-h-32 overflow-y-auto">
            {release.releaseNotes}
          </div>
          {release.fileSize && !installedFromPlayStore && (
            <div className="mt-2 flex items-center justify-between text-[11px] text-[#48565C] px-1">
              <span>Verified package size:</span>
              <span className="font-semibold text-[#263746]">{release.fileSize}</span>
            </div>
          )}
        </div>

        {/* Live Progress / Verification / Permission / Error Feedback */}
        {isBusy && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#F5F0E6] border border-[#E3DDD0] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#263746]">
                {stage === 'verifying' ? 'Verifying Package...' : 'Downloading Update...'}
              </span>
              <span className="font-bold text-[#174F4B]">{progress}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#DCE7DF]/55 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#174F4B] to-[#1F635D] transition-all duration-200"
                style={{ width: `${Math.max(8, progress)}%` }}
              />
            </div>
            {statusMessage && <p className="text-[11px] text-[#48565C]">{statusMessage}</p>}
          </div>
        )}

        {stage === 'permission_required' && (
          <div className="mb-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs text-[#92400E]">
            <div className="flex items-start gap-2">
              <Settings className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <span>{statusMessage}</span>
            </div>
            <button
              type="button"
              onClick={openAndroidUnknownSourcesSettings}
              className="w-full py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[#92400E] font-semibold text-xs border border-amber-500/40 transition cursor-pointer"
            >
              Open Android Install Settings
            </button>
          </div>
        )}

        {stage === 'installing' && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#DCE7DF]/60 border border-[#174F4B]/30 flex items-start gap-2.5 text-xs text-[#263746]">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-[#174F4B]" />
            <div>
              <strong className="block text-[#174F4B] mb-0.5">Ready to Finish Installation</strong>
              <span>{statusMessage}</span>
            </div>
          </div>
        )}

        {hasProblem && (
          <div className="mb-4 p-3.5 rounded-2xl bg-[#174F4B]/10 border border-[#174F4B]/30 flex items-start gap-2.5 text-xs text-[#263746]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#174F4B]" />
            <div>
              <strong className="block text-[#263746] mb-0.5">
                {stage === 'cancelled'
                  ? 'Download Cancelled'
                  : stage === 'interrupted'
                  ? 'Update Not Completed'
                  : 'Update Failed'}
              </strong>
              <span>{statusMessage || 'Please check your connection and try again.'}</span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
          <button
            type="button"
            data-testid="update-now-btn"
            onClick={handleUpdateNow}
            disabled={isBusy}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-[#174F4B] hover:bg-[#1F635D] active:scale-[0.99] text-white font-semibold text-sm transition-all shadow-md shadow-[#174F4B]/25 disabled:opacity-70 cursor-pointer"
          >
            {isBusy ? (
              <>
                <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{stage === 'verifying' ? 'Verifying...' : `Downloading ${progress}%`}</span>
              </>
            ) : hasProblem || stage === 'installing' ? (
              <>
                <RefreshCw className="h-4 w-4" />
                <span>{hasProblem ? 'Retry Update' : 'Install Again'}</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" />
                <span>Update Now</span>
              </>
            )}
          </button>

          {stage === 'downloading' && (
            <button
              type="button"
              data-testid="update-cancel-download-btn"
              onClick={handleCancelDownload}
              className="w-full sm:w-auto px-5 py-3 rounded-2xl text-xs font-semibold text-[#48565C] hover:text-[#263746] border border-[#E3DDD0] hover:bg-[#DCE7DF]/40 transition cursor-pointer"
            >
              Cancel
            </button>
          )}

          {canCloseTemporarily && (
            <button
              type="button"
              data-testid="update-later-btn"
              onClick={handleCloseLater}
              className="w-full sm:w-auto px-5 py-3 rounded-2xl text-xs font-semibold text-[#48565C] hover:text-[#263746] hover:bg-white/5 transition cursor-pointer"
            >
              Later
            </button>
          )}
        </div>

        {/* Security & Data Preservation Footer */}
        <div className="mt-4 pt-3 border-t border-[#E3DDD0] flex items-center justify-center gap-1.5 text-[10px] text-[#48565C] text-center">
          <ShieldCheck className="h-3.5 w-3.5 text-[#174F4B] shrink-0" />
          <span>
            {requiresOneTimeKeyMigration
              ? 'Account, Habits & Subscription Preserved on Server • Sign Back In After Install'
              : 'In-Place Update • Preserves Your Login, Habits & Data'}
          </span>
        </div>
      </div>
    </div>
  );
};

export default UpdateModal;
