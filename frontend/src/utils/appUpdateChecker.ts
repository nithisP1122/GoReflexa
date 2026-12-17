import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export type AppDistributionChannel = 'apk' | 'play_store' | 'hybrid';
export type AppUpdateType = 'flexible' | 'immediate';

export interface AppReleaseInfo {
  packageId?: string;
  latestVersion: string;
  latestVersionCode: number;
  apkUrl: string;
  playStoreUrl?: string;
  distributionChannel?: AppDistributionChannel;
  updateType?: AppUpdateType;
  releaseNotes: string;
  mandatoryUpdate: boolean;
  minimumSupportedVersionCode: number;
  fileSize?: string;
  sha256?: string;
  publishedAt?: string;
}

export interface InstalledAppInfo {
  version: string;
  versionCode: number;
  packageName: string;
  installerPackage: string;
  installedFromPlayStore: boolean;
  isNative: boolean;
  versionResolved: boolean;
}

export interface PendingUpdateAttempt {
  targetVersion: string;
  targetVersionCode: number;
  startedAt: number;
  stage: 'downloading' | 'verifying' | 'permission_required' | 'installing' | 'failed' | 'interrupted';
  lastError?: string;
}

export interface UpdateCheckResult {
  updateAvailable: boolean;
  currentVersion: string;
  currentVersionCode: number;
  installedFromPlayStore: boolean;
  release: AppReleaseInfo | null;
  isMandatory: boolean;
  isNativeApp: boolean;
  previousAttemptIncomplete: boolean;
  justVerifiedUpdated: boolean;
}

export interface NativeUpdateEventDetail {
  stage: 'downloading' | 'verifying' | 'permission_required' | 'installing' | 'failed' | 'interrupted';
  progress: number;
  message: string;
  targetVersionCode: number;
  targetVersion: string;
}

const PENDING_UPDATE_KEY = 'goreflexa_pending_update_state';
const VERIFIED_VERSION_CODE_KEY = 'goreflexa_verified_version_code';
// Legacy dismissal keys cleared whenever an upgrade completes or a newer release arrives
const LEGACY_DISMISSED_VERSION_KEY = 'goreflexa_dismissed_update_version';
const LEGACY_DISMISSED_BUILD_KEY = 'goreflexa_dismissed_update_build';

/**
 * Compares two semantic version strings (e.g. "1.0.1" vs "1.0.0", "1.10.0" vs "1.2.0").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a?: string, b?: string): number {
  const parse = (v?: string): number[] =>
    String(v || '0.0.0')
      .trim()
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map((part) => {
        const n = parseInt(part, 10);
        return Number.isNaN(n) ? 0 : n;
      });

  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Pure deterministic update evaluation engine (shared by runtime & automated tests).
 * - Compares both numeric versionCode (primary) and semver versionName.
 * - Never suppresses the popup merely because the user previously clicked "Update Now".
 * - Automatically signals dismissal (`updateAvailable: false`) ONLY when installed >= latest.
 */
export function evaluateAppUpdateDecision(params: {
  installed: Pick<InstalledAppInfo, 'version' | 'versionCode' | 'installedFromPlayStore' | 'isNative' | 'versionResolved'>;
  release: AppReleaseInfo | null;
  pendingAttempt?: PendingUpdateAttempt | null;
}): UpdateCheckResult {
  const { installed, release, pendingAttempt } = params;

  if (!installed.isNative || !installed.versionResolved || installed.versionCode <= 0 || !release) {
    return {
      updateAvailable: false,
      currentVersion: installed.version,
      currentVersionCode: installed.versionCode,
      installedFromPlayStore: installed.installedFromPlayStore,
      release: null,
      isMandatory: false,
      isNativeApp: installed.isNative,
      previousAttemptIncomplete: false,
      justVerifiedUpdated: false,
    };
  }

  const latestCode = Number(release.latestVersionCode);
  const minSupportedCode = Number(release.minimumSupportedVersionCode || 1);

  if (Number.isNaN(latestCode) || latestCode <= 0) {
    return {
      updateAvailable: false,
      currentVersion: installed.version,
      currentVersionCode: installed.versionCode,
      installedFromPlayStore: installed.installedFromPlayStore,
      release,
      isMandatory: false,
      isNativeApp: true,
      previousAttemptIncomplete: false,
      justVerifiedUpdated: false,
    };
  }

  // Update is available when latestVersionCode > installedVersionCode,
  // OR when versionCodes match but semver versionName is strictly newer.
  const semverDelta = compareSemver(release.latestVersion, installed.version);
  const isNewerAvailable =
    latestCode > installed.versionCode ||
    (latestCode === installed.versionCode && semverDelta > 0);

  if (!isNewerAvailable) {
    const justVerifiedUpdated = Boolean(
      pendingAttempt &&
        (installed.versionCode >= pendingAttempt.targetVersionCode ||
          compareSemver(installed.version, pendingAttempt.targetVersion) >= 0)
    );
    return {
      updateAvailable: false,
      currentVersion: installed.version,
      currentVersionCode: installed.versionCode,
      installedFromPlayStore: installed.installedFromPlayStore,
      release,
      isMandatory: false,
      isNativeApp: true,
      previousAttemptIncomplete: false,
      justVerifiedUpdated,
    };
  }

  const isMandatory =
    Boolean(release.mandatoryUpdate) ||
    release.updateType === 'immediate' ||
    installed.versionCode < minSupportedCode;

  const previousAttemptIncomplete = Boolean(
    pendingAttempt &&
      pendingAttempt.targetVersionCode === latestCode &&
      installed.versionCode < latestCode
  );

  return {
    updateAvailable: true,
    currentVersion: installed.version,
    currentVersionCode: installed.versionCode,
    installedFromPlayStore: installed.installedFromPlayStore,
    release,
    isMandatory,
    isNativeApp: true,
    previousAttemptIncomplete,
    justVerifiedUpdated: false,
  };
}

export function readPendingUpdateAttempt(): PendingUpdateAttempt | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_UPDATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.targetVersionCode === 'number') {
      return parsed as PendingUpdateAttempt;
    }
  } catch {}
  return null;
}

export function savePendingUpdateAttempt(attempt: PendingUpdateAttempt): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_UPDATE_KEY, JSON.stringify(attempt));
  } catch {}
}

export function clearPendingUpdateAttempt(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_UPDATE_KEY);
    window.localStorage.removeItem(LEGACY_DISMISSED_VERSION_KEY);
    window.localStorage.removeItem(LEGACY_DISMISSED_BUILD_KEY);
  } catch {}
}

/**
 * Inspects the native Android wrapper to determine the real installed versionName,
 * versionCode, and Play Store installer provenance.
 */
export async function getInstalledAppInfo(): Promise<InstalledAppInfo> {
  const isNative = Capacitor.isNativePlatform();

  if (!isNative) {
    return {
      version: 'web',
      versionCode: 0,
      packageName: '',
      installerPackage: '',
      installedFromPlayStore: false,
      isNative: false,
      versionResolved: false,
    };
  }

  let version = '';
  let versionCode = 0;
  let packageName = 'com.goreflexa.app';
  let installerPackage = '';
  let installedFromPlayStore = false;

  // 1. Primary: Direct Android PackageManager bridge exposed by MainActivity
  //    (provides versionName, versionCode, packageName, and Play Store provenance)
  if (typeof window !== 'undefined') {
    try {
      const bridge = (window as any).GoReflexaNative;
      if (bridge && typeof bridge.getAppVersionInfo === 'function') {
        const raw = bridge.getAppVersionInfo();
        if (typeof raw === 'string' && raw.trim().startsWith('{')) {
          const parsed = JSON.parse(raw);
          const code = Number(parsed.versionCode);
          if (!Number.isNaN(code) && code > 0) {
            version = String(parsed.versionName || '');
            versionCode = code;
            packageName = String(parsed.packageName || 'com.goreflexa.app');
            installerPackage = String(parsed.installerPackage || '');
            installedFromPlayStore = Boolean(parsed.installedFromPlayStore);
          }
        }
      }
    } catch (err) {
      console.warn('[AppUpdateChecker] Native bridge getAppVersionInfo() failed:', err);
    }
  }

  // 2. Fallback / Cross-check: Official @capacitor/app plugin (reads Android PackageInfo)
  if (versionCode <= 0) {
    try {
      if (Capacitor.isPluginAvailable('App')) {
        const info = await App.getInfo();
        const parsedBuild = parseInt(String(info.build || ''), 10);
        if (!Number.isNaN(parsedBuild) && parsedBuild > 0) {
          version = info.version || '';
          versionCode = parsedBuild;
          packageName = info.id || 'com.goreflexa.app';
        }
      }
    } catch (err) {
      console.warn('[AppUpdateChecker] App.getInfo() check failed:', err);
    }
  }

  return {
    version,
    versionCode,
    packageName,
    installerPackage,
    installedFromPlayStore,
    isNative: true,
    versionResolved: versionCode > 0,
  };
}

// Single-flight deduplication + passive check throttle to prevent redundant network calls
let inFlightCheck: Promise<UpdateCheckResult> | null = null;
let lastCheckCompletedAt = 0;
let lastCheckResult: UpdateCheckResult | null = null;
const PASSIVE_CHECK_MIN_INTERVAL_MS = 8000;

/**
 * Checks backend release configuration and compares against the real installed build.
 * Deduplicates concurrent requests and automatically clears pending update state once
 * Android completes installation and version verification succeeds.
 */
export async function checkForUpdates(options?: { force?: boolean }): Promise<UpdateCheckResult> {
  const force = Boolean(options?.force);

  if (inFlightCheck) {
    return inFlightCheck;
  }

  if (
    !force &&
    lastCheckResult &&
    Date.now() - lastCheckCompletedAt < PASSIVE_CHECK_MIN_INTERVAL_MS
  ) {
    return lastCheckResult;
  }

  inFlightCheck = (async () => {
    const appInfo = await getInstalledAppInfo();

    if (!appInfo.isNative || !appInfo.versionResolved || appInfo.versionCode <= 0) {
      return {
        updateAvailable: false,
        currentVersion: appInfo.version,
        currentVersionCode: appInfo.versionCode,
        installedFromPlayStore: appInfo.installedFromPlayStore,
        release: null,
        isMandatory: false,
        isNativeApp: appInfo.isNative,
        previousAttemptIncomplete: false,
        justVerifiedUpdated: false,
      };
    }

    try {
      const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || 'https://api.goreflexa.com/api';
      const baseUrl = rawApiUrl.replace(/\/$/, '');
      const endpoint = baseUrl.endsWith('/api')
        ? `${baseUrl}/app-version/latest`
        : `${baseUrl}/api/app-version/latest`;

      const res = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error(`Failed to fetch app version: ${res.status}`);
      }

      const json = await res.json();
      if (!json.success || !json.data) {
        throw new Error('Invalid version response structure');
      }

      const release: AppReleaseInfo = json.data;
      const pendingAttempt = readPendingUpdateAttempt();
      const decision = evaluateAppUpdateDecision({
        installed: appInfo,
        release,
        pendingAttempt,
      });

      // Automatically clear pending update state ONLY after verifying installed >= latest
      if (!decision.updateAvailable) {
        clearPendingUpdateAttempt();
        if (typeof window !== 'undefined') {
          try {
            window.localStorage.setItem(VERIFIED_VERSION_CODE_KEY, String(appInfo.versionCode));
          } catch {}
        }
      }

      lastCheckResult = decision;
      lastCheckCompletedAt = Date.now();
      return decision;
    } catch (error) {
      console.error('[AppUpdateChecker] Update check failed:', error);
      return {
        updateAvailable: false,
        currentVersion: appInfo.version,
        currentVersionCode: appInfo.versionCode,
        installedFromPlayStore: appInfo.installedFromPlayStore,
        release: null,
        isMandatory: false,
        isNativeApp: appInfo.isNative,
        previousAttemptIncomplete: false,
        justVerifiedUpdated: false,
      };
    } finally {
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

export function hasNativeApkUpdater(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as any).GoReflexaNative;
  return Boolean(
    bridge &&
      typeof bridge.hasNativeAppUpdater === 'function' &&
      bridge.hasNativeAppUpdater() &&
      typeof bridge.startNativeApkUpdate === 'function'
  );
}

/**
 * Initiates the appropriate supported Android update flow:
 * - Google Play Store installs -> Google Play Store update listing
 * - Direct APK installs (v1.0.4+ native bridge) -> Verified in-app HTTPS download,
 *   SHA-256 + package ID verification, and Android FileProvider installer
 * - Legacy APK installs (v1.0.0-v1.0.3) -> System HTTPS download with resume verification
 */
export function startAppUpdate(
  release: AppReleaseInfo,
  installedFromPlayStore: boolean
): 'play_store' | 'native_apk' | 'browser_apk' {
  const usePlayStore =
    installedFromPlayStore || release.distributionChannel === 'play_store';

  savePendingUpdateAttempt({
    targetVersion: release.latestVersion,
    targetVersionCode: Number(release.latestVersionCode),
    startedAt: Date.now(),
    stage: usePlayStore ? 'installing' : 'downloading',
  });

  if (typeof window === 'undefined') return 'browser_apk';
  const bridge = (window as any).GoReflexaNative;

  if (usePlayStore) {
    const storeUrl =
      release.playStoreUrl || 'https://play.google.com/store/apps/details?id=com.goreflexa.app';
    if (bridge && typeof bridge.openPlayStoreUpdate === 'function') {
      bridge.openPlayStoreUpdate(storeUrl);
    } else {
      window.open(storeUrl, '_system');
    }
    return 'play_store';
  }

  if (hasNativeApkUpdater()) {
    bridge.startNativeApkUpdate(
      JSON.stringify({
        apkUrl: release.apkUrl,
        sha256: release.sha256 || '',
        targetVersionCode: Number(release.latestVersionCode),
        targetVersion: release.latestVersion,
      })
    );
    return 'native_apk';
  }

  // Fallback for older installed APKs without AppUpdateInstaller native bridge
  triggerApkDownload(release.apkUrl);
  return 'browser_apk';
}

export function openAndroidUnknownSourcesSettings(): void {
  if (typeof window === 'undefined') return;
  const bridge = (window as any).GoReflexaNative;
  if (bridge && typeof bridge.openUnknownSourcesSettings === 'function') {
    bridge.openUnknownSourcesSettings();
  }
}

export function retryPendingNativeInstall(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as any).GoReflexaNative;
  if (bridge && typeof bridge.retryPendingApkInstall === 'function') {
    return Boolean(bridge.retryPendingApkInstall());
  }
  return false;
}

/**
 * Triggers HTTPS APK download on legacy Android APKs without native FileProvider installer.
 */
export function triggerApkDownload(apkUrl: string): void {
  if (!apkUrl || !apkUrl.startsWith('https://')) return;
  try {
    if (typeof window !== 'undefined') {
      window.open(apkUrl, '_system');

      const link = document.createElement('a');
      link.href = apkUrl;
      link.setAttribute('download', 'GoReflexa-release.apk');
      link.setAttribute('target', '_blank');
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  } catch (err) {
    console.error('[AppUpdateChecker] Failed to trigger download:', err);
    if (typeof window !== 'undefined') {
      window.location.href = apkUrl;
    }
  }
}
