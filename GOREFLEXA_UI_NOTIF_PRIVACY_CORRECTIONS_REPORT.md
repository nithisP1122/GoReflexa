# GoReflexa — UI, Notification & Profile Privacy Corrections Report

**Date:** 2026-12-05  
**Project:** `C:\Users\Hp\Desktop\GoReflexa-Recovered`  
**Scope:** Local source changes, automated verification, and local Android debug APK build only (**NOT deployed, NOT committed/pushed, app NOT uninstalled/cleared, NO production Firebase/env/DNS/DB/index changes**)

---

## 1. Summary of Implemented Changes

### 1. Removed Messages-Header Bell Icon
- **`frontend/src/app/messages/page.tsx`**: Removed the small bell icon button and unread-count badge (`setIsNotificationCenterOpen(true)`) inside the **Direct Messages** header (`Quick Actions`).
- **Preserved:** Group Call button, New Chat (`+`) button, global notification bell in `frontend/src/components/Navbar.tsx`, global `/notifications` page, and all call-related notification flows.

### 2. Corrected Android Push Notification Permission Flow
- **`frontend/android/app/src/main/java/com/goreflexa/app/MainActivity.java`**:
  - Gated `shouldRequestNotificationPermissionOnLaunch(sdkInt, isAuthenticated, alreadyGranted, alreadyPrompted)` on `hasAuthenticatedSession()` so Android 13+ `POST_NOTIFICATIONS` is requested **after signup/signin on the first authenticated app launch**, rather than interrupting the unauthenticated login/signup screen.
  - Triggered `requestNotificationPermissionOnFirstLaunch()` immediately when `syncAuthTokenFromWebView()` syncs an authenticated session, guarded by `KEY_NOTIF_PERMISSION_PROMPTED` and `mNotifPromptInFlight` to prevent duplicate system dialogs.
  - On permission grant (or when re-enabled via Android Settings and returning to the app in `onResume()`), calls existing `GoReflexaFirebaseMessagingService.ensureChannels(this)` and `queryFcmToken()` to register the FCM token with `/api/notifications/register-token`.
  - If already granted or previously denied / disabled through Android Settings, does **not** repeatedly prompt.
- **`frontend/src/components/NotificationPermissionPrompt.tsx`**:
  - On native Android 13+, invokes `GoReflexaNative.requestNotificationPermission()` once on first authenticated launch when status is `'prompt'`, initializes native push on grant, and does **not** display repeated in-app permission dialogs or toggles when denied or disabled in Android Settings.

### 3. Removed In-App "Device Push Notifications" Card
- **`frontend/src/app/notifications/page.tsx`**: Removed the entire `Device Push Notifications` card (heading, `Disabled`/`Active` badge, explanatory text, `Enable Push Notifications` / `Disable Push` / `Test` buttons) along with unused push state, handlers, and imports.
- **Preserved:** Notification filter tabs (`All`, `Unread`, `Friends`, `Messages`, `Calls`, `Huddles`, `Habits`), notification history list, `Mark all read`, `Clear All`, row navigation, and global notification center.

### 4. Notification Delivery Rules (Message Push Disabled, Calls / Huddles / Friends / Alarms Preserved)
- **`backend/src/utils/notificationDispatcher.ts`**:
  - Removed `'message'` from `pushEligibleTypes`.
  - Explicitly blocked push delivery for direct messages (`type === 'message'`) and group chat messages (`metadata.isGroupMessage === true || metadata.groupType === 'discussion' || metadata.groupType === 'chat'`) while continuing to create in-app notifications and realtime events.
  - Preserved push eligibility for `huddle_invite`, non-chat `community` events, `friend_request`, `friend_accepted`, `alarm`, `habit`, `proof_approved`, and `proof_rejected`.
- **`backend/src/utils/pushService.ts`**:
  - Added gateway-level defense-in-depth suppression for direct/group message payloads while explicitly keeping `incoming_call`, `voice_call`, `video_call`, `call_cancelled`, and `missed_call` untouched on their high-priority channels (`goreflexa_voice_calls_v2`, `goreflexa_video_calls_v2`, `goreflexa_missed_calls_v2`).
  - Changed fallback `nativeData.notificationType` from `'message'` to `'general'` so non-message notifications cannot be misclassified as messages.
- **`backend/src/controllers/messageController.ts`**: Passed `skipPush: true` explicitly on direct message notifications (`realtimeEngine.sendToUserAsync(..., 'new_message', ...)` remains fully active).
- **`backend/src/controllers/communityController.ts`**: Passed `skipPush: targetGroup === 'discussion'` and `isGroupMessage: targetGroup === 'discussion'` on Huddle group chat messages (`realtimeEngine.sendToCommunity(..., 'new_message', ...)` remains fully active; Huddle invites and board announcements remain push-enabled).
- **`frontend/android/app/src/main/java/com/goreflexa/app/GoReflexaFirebaseMessagingService.java`**:
  - Added `isSuppressedMessagePushType(rawType, isGroupMessageFlag, groupType)` to suppress any direct/group message push payloads on-device while explicitly keeping `incoming_call` / `voice_call` / `video_call` routed first to `handleIncomingCall()` (`CHANNEL_VOICE_CALLS` / `CHANNEL_VIDEO_CALLS`, `RingtonePlayerManager`, `CallStyle` + `setFullScreenIntent(fullScreenPi, true)` for locked/backgrounded screens, Android 15 foreground crash guard), `call_cancelled` / `missed_call`, `alarm` (`CHANNEL_ALARMS`), friend requests, and Huddles.
  - Renamed `CHANNEL_MESSAGES` user-facing channel label to `"Friends & Huddles"` (preserving channel ID `goreflexa_messages_v2`).

### 5. Owner-Only User ID (`displayId`) Profile Privacy
- **Backend enforcement (audited & verified):**
  - `backend/src/controllers/profileController.ts`: `getMyProfile` (`GET /api/profile/me`) returns `displayId` for the signed-in owner only; `getUserProfile` (`GET /api/profile/:username`) omits `displayId` completely for all non-owners — both restricted non-friend profiles and accepted friends (`...(isSelf ? { displayId: targetUser.displayId } : {})`).
  - `backend/src/controllers/friendController.ts`: `searchUsers`, `getFriends`, `getReceivedRequests`, and `getSentRequests` never expose another user's `displayId`.
  - Audited all non-admin `.populate(...)` queries across backend controllers: none expose `displayId` on other users.
- **Frontend enforcement:**
  - `frontend/src/app/profile/page.tsx`: Displays the signed-in owner's 8-digit User ID (`data-testid="own-profile-user-id"`, clickable copy button with `Copied` feedback) on their **own** profile only, copying strictly `profileData?.user?.displayId`.
  - `frontend/src/app/profile/[username]/page.tsx`: Removed unused `copiedId` and `handleCopyUserId` (`profileData?.displayId || profileData?._id`) and verified zero rendering or copying of another user's or friend's User ID while preserving username, display name, bio, posts, friend status, messaging, and call actions.

---

## 2. Backups Created Before Modification

All **11 modified files** were backed up prior to editing in:  
`C:\Users\Hp\.gemini\antigravity\brain\a0990acf-2718-4138-9214-6581a14815f8\scratch\backups_ui_notif_privacy_20261204\`

| # | Modified File |
|---|---|
| 1 | `frontend/src/app/messages/page.tsx` |
| 2 | `frontend/src/app/notifications/page.tsx` |
| 3 | `frontend/src/components/NotificationPermissionPrompt.tsx` |
| 4 | `frontend/src/app/profile/page.tsx` |
| 5 | `frontend/src/app/profile/[username]/page.tsx` |
| 6 | `frontend/android/app/src/main/java/com/goreflexa/app/MainActivity.java` |
| 7 | `frontend/android/app/src/main/java/com/goreflexa/app/GoReflexaFirebaseMessagingService.java` |
| 8 | `backend/src/utils/notificationDispatcher.ts` |
| 9 | `backend/src/utils/pushService.ts` |
| 10 | `backend/src/controllers/messageController.ts` |
| 11 | `backend/src/controllers/communityController.ts` |

---

## 3. Verification & Test Results

### A. Executed Automated Builds & Tests (All Passed)

| Check / Suite | Result | Evidence |
|---|---|---|
| Backend TypeScript build (`cd backend; npm.cmd run build`) | **PASS** | `tsc` exited 0, 0 errors (also caught `targetGroup === 'discussion'` union type accurately) |
| Backend unit tests (`node dist/src/utils/testLogic.js`) | **PASS** | **71 / 71 PASS** |
| Frontend TypeScript check (`cd frontend; npx.cmd tsc --noEmit`) | **PASS** | Exited 0, 0 errors |
| Frontend Next.js production build (`cd frontend; npm.cmd run build`) | **PASS** | Exited 0, 33/33 pages compiled (`/notifications` 6.95 kB, `/profile` 14.7 kB, `/messages` 26.6 kB) |
| UI, Notification Delivery & Profile Privacy Suite (`test_ui_notif_privacy.js`) | **PASS** | **17 / 17 PASS** covering: Direct Messages bell removal & Navbar bell preservation; Android permission policy matrix (unauthenticated, first auth launch Android 13/14/15, already granted, denied, disabled in Settings); Device Push card removal; DM & group (`discussion`/`chat`) push suppression + call/Huddle/friend/alarm push preservation in both `notificationDispatcher.ts` and `pushService.ts`; Android FCM call vs message channel separation; User A own profile (`displayId` visible), User B viewing User A (`displayId` omitted), User A viewing friend User B (`displayId` omitted), Stranger viewing User A (`displayId` omitted) |
| Chat Send Performance & `waitUntil` Suite (`test_chat_send_perf.js`) | **PASS** | **19 / 19 PASS** (zero regressions) |
| Prior 5 QA Defect Regression Suite (`test_qa_defect_fixes.js`) | **PASS** | **21 / 21 PASS** (includes Android 15 foreground/background/locked `CallStyle` matrix) |
| Android Debug APK Build (`gradlew.bat assembleDebug --no-daemon`) | **PASS** | `BUILD SUCCESSFUL in 1m 17s` — `frontend\android\app\build\outputs\apk\debug\app-debug.apk` (`5,277,143 bytes`) |

### B. Physical-Device & Live Two-User Tests (Explicitly Reported as BLOCKED)

| Test Scenario | Status | Exact Reason |
|---|---|---|
| Physical device Android 13+ first-launch permission dialog, denied, and Settings-disabled live flow | **BLOCKED** | Testing a fresh first-launch `POST_NOTIFICATIONS` state requires uninstalling or clearing app data on the device (`ZA223BKHL8`), which is explicitly forbidden by safety rule *"Do not uninstall the app or clear its data"*. Additionally, the newly built debug APK was built locally only and not installed/deployed to production. |
| Physical device live message-push-disabled vs incoming call (unlocked, locked, backgrounded) FCM test | **BLOCKED** | Local backend & frontend changes have **not** been deployed to `https://api.goreflexa.com` / `https://app.goreflexa.com` (per strict rule *"Local source changes and local builds only. Do not deploy or push commits"*), and Chrome remote debugging for a second real User B session is not active. Logic and channel/payload routing were verified via `test_ui_notif_privacy.js` (`R4.1–R4.5`) and `test_qa_defect_fixes.js` (`P0.1–P0.9`). |
| Live two-user UI check (User A own profile, User B viewing User A, User A viewing User B) | **BLOCKED** | Undeployed local changes + no second authenticated Chrome User B session attached. Backend API and frontend component enforcement were verified via `test_ui_notif_privacy.js` (`R5.1–R5.5`). |

---

## 4. Safety Confirmation

- [x] Every modified file (11/11) was backed up prior to editing.
- [x] Local source changes and local builds only — **no Vercel deployment, no Git commit/push**.
- [x] **No** production Firebase settings, environment variables, DNS records, MongoDB data, or production indexes were changed.
- [x] Android app was **not** uninstalled and app data was **not** cleared.
- [x] Unrelated screens, global notification center, call notifications, Huddle invites, friend requests, habit alarms, and existing profile/friend features remain intact.
