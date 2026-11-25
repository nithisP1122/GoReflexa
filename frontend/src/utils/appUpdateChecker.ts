import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export interface AppReleaseInfo {
  latestVersion: string;
  latestVersionCode: number;
  apkUrl: string;
  releaseNotes: string;
  mandatoryUpdate: boolean;
  minimumSupportedVersionCode: number;
  fileSize?: string;
  publishedAt?: string;
}

export interface UpdateCheckResult {
  updateAvailable: boolean;
  currentVersion: string;
  currentVersionCode: number;
  release: AppReleaseInfo | null;
  isMandatory: boolean;
  isNativeApp: boolean;
}

/**
 * Inspects the native application wrapper or web environment to determine installed version.
 */
export async function getInstalledAppInfo(): Promise<{
  version: string;
  versionCode: number;
  isNative: boolean;
}> {
  const isNative = Capacitor.isNativePlatform();

  if (!isNative) {
    // Web browser environment
    return {
      version: '1.0.2',
      versionCode: 3,
      isNative: false,
    };
  }

  // Running inside native Capacitor Android shell
  try {
    if (Capacitor.isPluginAvailable('App')) {
      const info = await App.getInfo();
      const parsedBuild = parseInt(info.build, 10);
      const versionCode = !isNaN(parsedBuild) && parsedBuild > 0 ? parsedBuild : 1;
      return {
        version: info.version || '1.0.0',
        versionCode,
        isNative: true,
      };
    }
  } catch (err) {
    console.warn('[AppUpdateChecker] App.getInfo() check failed:', err);
  }

  // Fallback for legacy v1.0.0 or v1.0.1 APKs where @capacitor/app plugin was not compiled into DEX
  return {
    version: '1.0.1',
    versionCode: 2,
    isNative: true,
  };
}

/**
 * Checks backend release configuration and compares against current installed build.
 */
export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const appInfo = await getInstalledAppInfo();

  // If user is on desktop/mobile web browser (not installed APK), skip native APK update modal
  if (!appInfo.isNative) {
    return {
      updateAvailable: false,
      currentVersion: appInfo.version,
      currentVersionCode: appInfo.versionCode,
      release: null,
      isMandatory: false,
      isNativeApp: false,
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
      headers: {
        Accept: 'application/json',
      },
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
    const isNewer = release.latestVersionCode > appInfo.versionCode;
    const isMandatory =
      release.mandatoryUpdate || appInfo.versionCode < release.minimumSupportedVersionCode;

    // Check if optional update was dismissed previously
    if (isNewer && !isMandatory && typeof window !== 'undefined') {
      const dismissedVersion = localStorage.getItem('goreflexa_dismissed_update_version');
      if (dismissedVersion === release.latestVersion) {
        return {
          updateAvailable: false,
          currentVersion: appInfo.version,
          currentVersionCode: appInfo.versionCode,
          release,
          isMandatory: false,
          isNativeApp: true,
        };
      }
    }

    return {
      updateAvailable: isNewer,
      currentVersion: appInfo.version,
      currentVersionCode: appInfo.versionCode,
      release,
      isMandatory,
      isNativeApp: true,
    };
  } catch (error) {
    console.error('[AppUpdateChecker] Update check failed:', error);
    return {
      updateAvailable: false,
      currentVersion: appInfo.version,
      currentVersionCode: appInfo.versionCode,
      release: null,
      isMandatory: false,
      isNativeApp: appInfo.isNative,
    };
  }
}

/**
 * Triggers APK download and OS installer launch on Android.
 */
export function triggerApkDownload(apkUrl: string): void {
  try {
    // Open through Android native system intent / external browser to initiate system package download
    if (typeof window !== 'undefined') {
      window.open(apkUrl, '_system');

      // Also trigger anchor download fallback for WebView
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
