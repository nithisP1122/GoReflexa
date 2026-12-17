# GoReflexa – Final QA, Android Notification Permission & Production Deployment Report

**Project Root:** `C:\Users\Hp\Desktop\GoReflexa-Recovered`  
**Date:** December 4, 2026  
**Deployment Scope (Explicitly Approved):** `goreflexa-app` (`frontend/`) → Team `thisisnithin99-4399` → `https://app.goreflexa.com`  
**Excluded from Deployment:** `admin-dashboard`, `go-reflexa-bumg`, and `backend` API (not deployed).

---

## 1. Exact Files Changed & Backup Locations

### Pre-Edit Backups (Created Before Editing)
1. **5 QA Defect Fixes Backups:** `C:\Users\Hp\.gemini\antigravity\brain\a0990acf-2718-4138-9214-6581a14815f8\scratch\backups_qa_fixes_20261204\`
2. **Android Notification Permission Backups:** `C:\Users\Hp\.gemini\antigravity\brain\a0990acf-2718-4138-9214-6581a14815f8\scratch\backups_android_notif_20261204\`
   - `frontend/android/app/src/main/java/com/goreflexa/app/MainActivity.java`
   - `frontend/src/utils/nativeNotifications.ts`
   - `frontend/src/app/dashboard/page.tsx`
   - `frontend/src/components/NotificationPermissionPrompt.tsx`
   - `frontend/src/app/settings/page.tsx`

### Files Modified in This Phase (Android 13+ Notification Permission)
1. `frontend/android/app/src/main/java/com/goreflexa/app/MainActivity.java`
2. `frontend/src/utils/nativeNotifications.ts`
3. `frontend/src/app/dashboard/page.tsx`
4. `frontend/src/components/NotificationPermissionPrompt.tsx`
5. `frontend/src/app/settings/page.tsx`

### Files Preserved Intact from Previous QA Defect Remediation (Verified Unregressed)
1. `frontend/android/app/src/main/java/com/goreflexa/app/GoReflexaFirebaseMessagingService.java` (P0 Android 15 CallStyle crash fix)
2. `frontend/src/components/UserLayout.tsx` & `frontend/src/components/Navbar.tsx` (P1 sticky navbar fix)
3. `frontend/src/utils/callHistoryUtils.ts` & `frontend/src/app/messages/page.tsx` (P1 client-side `peerId` filtering, P2 Calls tab row navigation, P2 mobile chat synthetic history cleanup)

---

## 2. Android 13+ `POST_NOTIFICATIONS` Permission Implementation Details

### Native Android (`MainActivity.java`)
- **First-Launch Policy (`shouldRequestNotificationPermissionOnLaunch(sdkInt, alreadyGranted, alreadyPrompted)`):**
  - **Android < 13 (`API < 33`):** Returns `false` — never requests `POST_NOTIFICATIONS` (permission does not exist below Android 13). Checks real OS status via `NotificationManagerCompat.from(this).areNotificationsEnabled()`.
  - **Already Granted:** Returns `false` — never displays a permission dialog again.
  - **Already Prompted Once (`SharedPreferences` key `post_notifications_prompted`):** Returns `false` — never repeatedly prompts after the user has made a decision.
  - **Android 13, 14, 15 First Meaningful Launch:** Calls `ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1002)` after UI attaches (`+600ms`), showing the official Android system permission dialog.
- **No Duplicate Requests:** Removed `POST_NOTIFICATIONS` from `requestRequiredAppPermissions()` (which only handles `RECORD_AUDIO` / `CAMERA`).
- **Decision Persistence & Realtime Sync:** `onRequestPermissionsResult(1002, ...)` records the real user decision, runs `ensureChannels(this)` + `queryFcmToken()` when granted, and dispatches `goreflexa_native_notif_permission_changed` to WebView. `onResume()` also re-dispatches real OS permission state so returning from Android Settings updates the app immediately.
- **Native JS Bridge (`window.GoReflexaNative`):**
  - `getNotificationPermissionState()` — returns real OS JSON (`supported`, `sdkInt`, `granted`, `notificationsEnabled`, `status`, `hasPrompted`, `canRequest`). Zero fake states.
  - `requestNotificationPermission()` — triggers official Android dialog if still askable, or returns `"settings_required"` when permanently denied.
  - `openNotificationSettings()` — launches `Settings.ACTION_APP_NOTIFICATION_SETTINGS` (`Settings.EXTRA_APP_PACKAGE = com.goreflexa.app`), with fallback to `Settings.ACTION_APPLICATION_DETAILS_SETTINGS`.

### Frontend Integration (`nativeNotifications.ts`, `dashboard/page.tsx`, `NotificationPermissionPrompt.tsx`, `settings/page.tsx`)
- **`nativeNotifications.ts`:** Reads real OS permission state via `GoReflexaNative.getNotificationPermissionState()`, skips duplicate JS channel creation when native `GoReflexaFirebaseMessagingService.ensureChannels()` owns the 6 official channels, and routes `openDeviceNotificationSettings()` to Android `Settings.ACTION_APP_NOTIFICATION_SETTINGS` (replacing the iOS-only `app-settings:` URL on Android).
- **`dashboard/page.tsx`:** Replaced unconditional `requestNativeNotificationPermissions()` on every dashboard mount with read-only `checkNativeNotificationPermission()` so revisiting `/dashboard` never triggers duplicate permission prompts.
- **`NotificationPermissionPrompt.tsx` & `settings/page.tsx`:** When Android notification permission is denied, normal app usage continues unhindered without repeated dialogs, and the user sees a clear explanation with an **Open Notification Settings** button calling `openDeviceNotificationSettings()`.

---

## 3. Verification & Regression Test Results

| Suite | Command | Result | Status |
|---|---|---|---|
| **5 QA Defect Regression Tests** | `node ...\scratch\test_qa_defect_fixes.js` | **21 / 21 PASS** — Verified Android 15 CallStyle guard & fallback, `UserLayout` direct sticky `<Navbar />`, compiled `callHistoryUtils.ts` multi-peer/malformed/duplicate filtering, Calls tab row button accessibility & sibling stopPropagation, and mobile chat history stack cleanup simulation | **PASS** |
| **Android 13+ Notification Permission Regression Tests** | `node ...\scratch\test_android_notif_permission.js` | **12 / 12 PASS** — Verified API 30/32/33/34/35 policy matrix, single-prompt SharedPreferences guard, removal of duplicate dashboard/media permission requests, native channel ownership, and denied-state Settings UX | **PASS** |
| **Frontend TypeScript Check** | `cd frontend; npx.cmd tsc --noEmit` | Exit code `0` (zero errors) | **PASS** |
| **Frontend Production Build** | `cd frontend; npm.cmd run build` | `33 / 33` routes compiled & typechecked cleanly | **PASS** |
| **Live Multi-Viewport Chromium Audit** | `node ...\scratch\qa_audit_live.js` | **27 / 27 PASS** across `360×800`, `375×812`, `412×915`, `768×1024`, `1280×800` (`0px` overflow, `0` JS exceptions, `0` console errors) | **PASS** |

---

## 4. Android Build & Physical Device Verification (`ZA223BKHL8`)

### Build & Installation
- **Command:** `cd frontend\android; .\gradlew.bat assembleDebug --no-daemon --offline`
  - **Result:** **`BUILD SUCCESSFUL in 37s`** (`146 actionable tasks: 4 executed, 142 up-to-date`)
- **Target Physical Device:** Motorola Moto G06 Power (`ZA223BKHL8`, `model:moto_g06_power`, **Android 15 / SDK 35**)
- **Install Command (Preserving App Data, No Uninstall):**
  - `adb -s ZA223BKHL8 install -r frontend\android\app\build\outputs\apk\debug\app-debug.apk`
  - **Result:** `Performing Streamed Install` → **`Success`** (`lastUpdateTime=2026-12-04 19:57:19`)

### Actual Notification Permission & Launch Test Results on `ZA223BKHL8`
- **Cold Launch:** `am start -W -n com.goreflexa.app/.MainActivity` → `Status: ok`, `LaunchState: COLD`, `TotalTime: 1953 ms`.
- **Already-Granted Non-Reprompt Test (Live on Android 15):** **PASS**
  - `dumpsys package com.goreflexa.app`: `android.permission.POST_NOTIFICATIONS: granted=true`, `android.permission.USE_FULL_SCREEN_INTENT: granted=true`.
  - `topResumedActivity`: `com.goreflexa.app/.MainActivity` (no `GrantPermissionsActivity` permission dialog appeared when permission was already granted).
- **FCM & Crash Check (Live `logcat`):** **PASS**
  - `FirebaseInitProvider: FirebaseApp initialization successful`
  - `GoReflexaMain: Android 14+ USE_FULL_SCREEN_INTENT permission granted=true`
  - `GoReflexaMain: Core media runtime permissions (AUDIO, CAMERA) already granted.`
  - `GoReflexaMain: FCM Token retrieved successfully: [fP0lhW...7ixwEE]`
  - `GoReflexaFCM: FCM token [fP0lhW...7ixwEE] already registered for current session; skipping duplicate POST.`
  - `AndroidRuntime:E`: `0` crashes.
- **Notification Channels Check (`dumpsys notification`):** **PASS**
  - Verified exact **6** non-duplicate `goreflexa_*_v2` channels: `goreflexa_voice_calls_v2`, `goreflexa_video_calls_v2`, `goreflexa_messages_v2`, `goreflexa_alarms_v2`, `goreflexa_reminders_v2`, `goreflexa_missed_calls_v2`.
- **First-Time OS Prompt Dialog & Denied-State Flow on Physical Android 15:** **NOT TESTED LIVE ON DEVICE**
  - Because preserving existing app data and avoiding app uninstall / altering user permission settings on `ZA223BKHL8` was required, `POST_NOTIFICATIONS` remained `granted=true` on the physical device. The first-launch dialog path, denied-state Settings button, and `< API 33` guard were verified via code compilation, APK build, and automated policy tests (`12/12 PASS`), NOT via revoking permission on `ZA223BKHL8`.

---

## 5. Production Frontend Deployment & Live HTTP Verification

### Vercel Deployment Details
- **Team / Scope:** `thisisnithin99-4399`
- **Project:** `goreflexa-app` (`prj_GbBWO9et3nqzh4vj2Tw4HEutRjld`, Root Directory: `frontend`)
- **Command Executed:** `vercel.cmd deploy --prod --yes --scope thisisnithin99-4399`
- **Deployment ID:** **`dpl_TLLXuk7PwyAmLo7uNxTbb38noVTc`**
- **Deployment Status:** **`READY`** (`target: production`)
- **Deployment URL:** `https://goreflexa-grl8b5exg-thisisnithin99-4399.vercel.app`
- **Aliased Production URL:** **`https://app.goreflexa.com`**
- **Inspector URL:** `https://vercel.com/thisisnithin99-4399/goreflexa-app/TLLXuk7PwyAmLo7uNxTbb38noVTc`
- **Not Deployed (Per Instructions):** `admin-dashboard`, `go-reflexa-bumg`, and `backend` (`goreflexa-api`).

### Live HTTP Verification Results
| Endpoint | HTTP Status | Vercel Edge ID | Notes |
|---|---:|---|---|
| `https://app.goreflexa.com/` | **`200`** | `bom1::mg688-1796394703363-0ff4e248e338` | `17,189 B` — Live |
| `https://app.goreflexa.com/login` | **`200`** | `bom1::trcmn-1796394704251-faee7d01c4f5` | `16,919 B` — Live |
| `https://app.goreflexa.com/register` | **`200`** | `bom1::z2pk4-1796394705060-52687b7c6d56` | `25,240 B` — Confirmed `register-password-toggle=True` & `Show password` ARIA live in deployed SSR HTML |
| `https://app.goreflexa.com/change-password` | **`200`** | `bom1::2fqrp-1796394705661-af7244fcaed6` | `16,875 B` — Live |
| `https://app.goreflexa.com/about` | **`200`** | `bom1::85ctd-1796394706583-f9d285daae87` | `28,741 B` — Live |
| `https://api.goreflexa.com/api/health` | **`200`** | `bom1::iad1::v99xz-1796394707232-89653f33fb71` | Healthy (backend untouched) |

---

## 6. Remaining BLOCKED / NOT TESTED Items

1. **First-Time Android 13/14/15 `POST_NOTIFICATIONS` System Dialog & Denied-State Settings Button on Physical Device:** **NOT TESTED LIVE ON DEVICE** — `ZA223BKHL8` already had `POST_NOTIFICATIONS: granted=true`; revoking or uninstalling was avoided to preserve app data.
2. **Physical Android 15 Live Foreground Incoming Call Crash Re-Test (Two-User Call):** **BLOCKED** — Requires a second live authenticated user session (Chrome CDP `9222` is not running) to place a real call to `ZA223BKHL8` while foregrounded.
3. **Authenticated Live Web UI Flows (`/dashboard`, `/habits`, `/messages`, `/friends`, `/profile`, `/settings`, `/notifications`):** **BLOCKED** — No authenticated Chrome CDP session available (synthetic accounts and auth bypasses were not used).
4. **Backend-Dependent Features on Production API (`goreflexa-api` not deployed per instructions):**
   - `GET /api/calls/incoming-sync` (fixed locally in `backend/`, un-deployed in production).
   - `GET /api/profile/check-username` (implemented locally in `backend/`, un-deployed in production — frontend gracefully ignores 404 until backend is deployed).
   - Server-side `GET /api/calls/history?peerId=...` (implemented locally in `backend/`; deployed frontend's defensive client-side `filterCallsForConversation()` protects chat call history in the meantime).

---

## 7. Safety Confirmation

- **No MongoDB or production database modifications** were performed.
- **No Firebase project settings, credentials, `.env` files, environment variables, or DNS records** were modified.
- **No Git commit, push, or merge** was performed.
- **Only `goreflexa-app` (`frontend/`)** was deployed to Vercel (`admin-dashboard`, `go-reflexa-bumg`, and `backend` were NOT deployed).
- **Existing Android app data on `ZA223BKHL8` was preserved** (`adb install -r`, zero uninstall).
