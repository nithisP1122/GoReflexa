import assert from 'node:assert/strict';
import {
  evaluateWebUpdateDecision,
  evaluateAppUpdateDecision,
  startAppUpdate,
  cancelAppUpdate,
  triggerApkDownload,
  AppReleaseInfo,
} from './appUpdateChecker';

const BASE_RELEASE: AppReleaseInfo = {
  packageId: 'com.goreflexa.app',
  latestVersion: '1.0.6',
  latestVersionCode: 106,
  apkUrl: 'https://app.goreflexa.com/downloads/GoReflexa-v1.0.6-release.apk',
  distributionChannel: 'apk',
  updateType: 'flexible',
  releaseNotes: 'Permanent update verification & Asia/Kolkata one-day habit lifecycle.',
  mandatoryUpdate: false,
  minimumSupportedVersionCode: 1,
  fileSize: '5.98 MB',
  sha256: 'b0ef933aa573d9e0a69c4f8df88bf18b04ddfc6b171ec665f3e2d3e92c5c96bb',
};

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
    removeItem: (k: string) => { store.delete(k); },
    clear: () => { store.clear(); },
  };
}

function runUpdateNotificationTests() {
  // 1. Old app versions (multiple users e.g. v1.0.2/102, v1.0.4/104, v1.0.5/105) all receive popup
  for (const oldApp of [
    { version: '1.0.2', versionCode: 102 },
    { version: '1.0.4', versionCode: 104 },
    { version: '1.0.5', versionCode: 105 },
  ]) {
    const decision = evaluateAppUpdateDecision({
      installed: {
        ...oldApp,
        installedFromPlayStore: false,
        isNative: true,
        versionResolved: true,
      },
      release: BASE_RELEASE,
    });
    assert.equal(decision.updateAvailable, true);
    assert.equal(decision.release?.apkUrl, BASE_RELEASE.apkUrl);
  }
  console.log('✅ App Update Test 1 & 8 PASS: Multiple older versions (102, 104, 105) receive popup with verified v1.0.6 URL');

  // 2. Successful update removes popup, marks completed, and survives restarts & phone reboots without repeating
  const installed106 = {
    version: '1.0.6',
    versionCode: 106,
    installedFromPlayStore: false,
    isNative: true,
    versionResolved: true,
  };
  const verifiedAfterInstall = evaluateAppUpdateDecision({
    installed: installed106,
    release: BASE_RELEASE,
    pendingAttempt: {
      targetVersion: '1.0.6',
      targetVersionCode: 106,
      startedAt: Date.now() - 5000,
      stage: 'installing',
    },
    nativeState: {
      installedVersionCode: 106,
      installedVersionName: '1.0.6',
      lastCompletedCode: 106,
    },
  });
  assert.equal(verifiedAfterInstall.updateAvailable, false);
  assert.equal(verifiedAfterInstall.justVerifiedUpdated, true);

  // Simulate app restart & phone reboot with fresh empty/stale pending storage
  const afterReboot = evaluateAppUpdateDecision({
    installed: installed106,
    release: BASE_RELEASE,
    pendingAttempt: null,
    nativeState: {
      installedVersionCode: 106,
      installedVersionName: '1.0.6',
      lastCompletedCode: 106,
    },
  });
  assert.equal(afterReboot.updateAvailable, false);

  // Even if localStorage claims completion (e.g. restored backup), OS PackageManager (105 < 106) stays authoritative
  const bogusStorageLowerCode = evaluateAppUpdateDecision({
    installed: {
      version: '1.0.5',
      versionCode: 105,
      installedFromPlayStore: false,
      isNative: true,
      versionResolved: true,
    },
    release: BASE_RELEASE,
    nativeState: { lastCompletedCode: 106 },
  });
  assert.equal(bogusStorageLowerCode.updateAvailable, true);
  assert.equal(bogusStorageLowerCode.justVerifiedUpdated, false);
  console.log('✅ App Update Test 3, 4 & 5 PASS: Verified install removes popup permanently across restarts & reboots; never trusts storage over OS PackageManager');

  // 3. Cancelled, failed, and interrupted downloads handled cleanly + no simultaneous downloads
  const interrupted = evaluateAppUpdateDecision({
    installed: {
      version: '1.0.5',
      versionCode: 105,
      installedFromPlayStore: false,
      isNative: true,
      versionResolved: true,
    },
    release: BASE_RELEASE,
    pendingAttempt: {
      targetVersion: '1.0.6',
      targetVersionCode: 106,
      startedAt: Date.now(),
      stage: 'downloading',
    },
    dismissedOptionalVersionCode: 106,
  });
  assert.equal(interrupted.updateAvailable, true);
  assert.equal(interrupted.previousAttemptIncomplete, true);

  const cancelled = evaluateAppUpdateDecision({
    installed: {
      version: '1.0.5',
      versionCode: 105,
      installedFromPlayStore: false,
      isNative: true,
      versionResolved: true,
    },
    release: BASE_RELEASE,
    pendingAttempt: {
      targetVersion: '1.0.6',
      targetVersionCode: 106,
      startedAt: Date.now(),
      stage: 'cancelled',
    },
  });
  assert.equal(cancelled.updateAvailable, true);
  assert.equal(cancelled.previousAttemptIncomplete, false);

  // Mock browser/native bridge to verify single download invocation (Update Now -> destinations & dedup)
  const memStorage = createMemoryStorage();
  const startedPayloads: string[] = [];
  let cancelCalled = 0;
  let openedUrls = 0;
  let clickedLinks = 0;
  const origWindow = (globalThis as any).window;
  const origDocument = (globalThis as any).document;
  try {
    (globalThis as any).window = {
      localStorage: memStorage,
      open: () => {
        openedUrls++;
        return null;
      },
      GoReflexaNative: {
        hasNativeAppUpdater: () => true,
        getNativeUpdateState: () =>
          JSON.stringify({ isDownloading: startedPayloads.length > 0 && cancelCalled === 0 }),
        startNativeApkUpdate: (json: string) => {
          startedPayloads.push(json);
        },
        cancelNativeApkUpdate: () => {
          cancelCalled++;
        },
      },
    };
    (globalThis as any).document = {
      createElement: () => ({
        attributes: {} as Record<string, string>,
        setAttribute(k: string, v: string) { this.attributes[k] = v; },
        click() { clickedLinks++; },
      }),
      body: {
        appendChild() {},
        removeChild() {},
      },
    };

    const mode1 = startAppUpdate(BASE_RELEASE, false);
    const mode2 = startAppUpdate(BASE_RELEASE, false); // rapid duplicate tap while downloading
    assert.equal(mode1, 'native_apk');
    assert.equal(mode2, 'native_apk');
    assert.equal(startedPayloads.length, 1, 'Simultaneous duplicate download must be blocked');
    const parsedPayload = JSON.parse(startedPayloads[0]);
    assert.equal(parsedPayload.apkUrl, BASE_RELEASE.apkUrl);
    assert.equal(parsedPayload.targetVersionCode, 106);

    cancelAppUpdate();
    assert.equal(cancelCalled, 1);

    // Verify legacy fallback trigger does not double-download (only 1 trigger even on rapid call)
    triggerApkDownload(BASE_RELEASE.apkUrl, '1.0.6');
    triggerApkDownload(BASE_RELEASE.apkUrl, '1.0.6');
    assert.equal(openedUrls + clickedLinks, 1, 'Fallback download must fire once, never window.open + anchor together');
  } finally {
    (globalThis as any).window = origWindow;
    (globalThis as any).document = origDocument;
  }
  console.log('✅ App Update Test 2 & 6 PASS: Update Now routes to verified APK URL, prevents simultaneous downloads, and handles cancel cleanly');

  // 4. Genuinely newer release (1.0.7 / 107) triggers new popup even after dismissing 106 or completing 106
  const release107: AppReleaseInfo = {
    ...BASE_RELEASE,
    latestVersion: '1.0.7',
    latestVersionCode: 107,
    apkUrl: 'https://app.goreflexa.com/downloads/GoReflexa-v1.0.7-release.apk',
  };
  const newer107 = evaluateAppUpdateDecision({
    installed: installed106,
    release: release107,
    dismissedOptionalVersionCode: 106,
  });
  assert.equal(newer107.updateAvailable, true);
  assert.equal(newer107.release?.latestVersionCode, 107);
  console.log('✅ App Update Test 7 PASS: Genuinely newer release (107 > 106) triggers new popup');

  // 5. Web/PWA independent build notification + Mandatory APK enforcement
  const webUpToDate = evaluateWebUpdateDecision({
    clientBuildId: '20261225-100000',
    clientVersion: '1.0.6',
    serverManifest: { buildId: '20261225-100000', version: '1.0.6' },
    dismissedBuildId: '20261224-094005',
  });
  assert.equal(webUpToDate.updateAvailable, false);
  assert.equal(webUpToDate.shouldClearDismissal, true);

  const webNewer = evaluateWebUpdateDecision({
    clientBuildId: '20261224-094005',
    clientVersion: '1.0.6',
    serverManifest: { buildId: '20261225-100000', version: '1.0.6' },
    dismissedBuildId: '',
  });
  assert.equal(webNewer.updateAvailable, true);

  const nativeMandatory = evaluateAppUpdateDecision({
    installed: {
      version: '1.0.4',
      versionCode: 104,
      installedFromPlayStore: false,
      isNative: true,
      versionResolved: true,
    },
    release: { ...BASE_RELEASE, mandatoryUpdate: true },
    dismissedOptionalVersionCode: 106,
  });
  assert.equal(nativeMandatory.updateAvailable, true);
  assert.equal(nativeMandatory.isMandatory, true);
  console.log('✅ Edge Case PASS: Web/PWA isolation and mandatory APK enforcement verified');

  console.log('ALL UPDATE NOTIFICATION SCENARIO TESTS PASSED (8/8 + EDGE CASES)');
}

runUpdateNotificationTests();
