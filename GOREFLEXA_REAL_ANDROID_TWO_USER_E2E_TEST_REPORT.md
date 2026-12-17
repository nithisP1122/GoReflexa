# GoReflexa — Real Android + Laptop Two-User Production E2E Test Report

**Execution Window:** `2026-12-03T11:36:13Z` – `2026-12-03T14:15:26Z` (`17:06` – `19:45 IST`)  
**Workspace:** `C:\Users\Hp\Desktop\GoReflexa-Recovered` (zero source files modified; zero deployments, env changes, or production DB resets performed)  
**Production Targets:**
- Frontend: `https://app.goreflexa.com` (`HTTP 200`, `x-vercel-id: bom1::5v5ng-...`)
- Backend: `https://api.goreflexa.com` (`HTTP 200`, `GoReflexa API Server`)

---

## 1. Environment & Account Readiness (Phase 1)

| Component | Verified Value | Status |
|---|---|---|
| **Physical Android User A** | Motorola Moto G06 Power (`model:moto_g06_power`, `product:lagos_gpi`, ADB `ZA223BKHL8`) | **PASS** |
| **Android OS** | Android `15` (API `35`) | **PASS** |
| **Installed APK** | `com.goreflexa.app`, `versionName=1.0.3`, `versionCode=103`, `targetSdk=34`, `lastUpdateTime=2026-12-03 14:19:33` | **PASS** |
| **Android Runtime Permissions** | `POST_NOTIFICATIONS=true`, `USE_FULL_SCREEN_INTENT=true`, `CAMERA=true`, `RECORD_AUDIO=true`; **`SCHEDULE_EXACT_ALARM=false (USER_SET)`** | **PARTIAL** (Exact alarm denied on device) |
| **User A Identity** | `@ranjuuu250` (`ranju`, ID `6b07f1061b019fd52a2f574d`, Display ID `89321401`) | **PASS** |
| **User A FCM Registration** | `androidCount: 1`, masked token `fl8Dnq...8D_b_Y` | **PASS** |
| **Laptop User B Browser** | Chrome `158.0.8127.37`, CDP `http://127.0.0.1:9222/json/list`, tab `https://app.goreflexa.com/dashboard` | **PASS** |
| **Laptop User B Media Hardware** | Mic: `Microphone Array (Intel Smart Sound)` (`live`); Cam: `HP TrueVision HD Camera (30c9:0013)` (`live`); Speaker: `Realtek(R) Audio`; Notifications: `granted` | **PASS** |
| **User B Identity** | `@randiranju12` (`niva`, ID `6b0fff2d8e7ceb47731a2044`, Display ID `49883494`) | **PASS** |
| **User B Push Registration** | `webCount: 2`, `webPushVapid.configured: true`, `keyPairMatch: true` | **PASS** |
| **Accepted Friendship** | Mutual accepted friendship verified via `/api/friends` on both accounts (`friendshipId: 6b0fff8cb930ba5e0db7676c`, `friendsSince: 2026-12-02T11:23:31.012Z`) and `/friends` UI | **PASS** |
| **Backend Health & Firebase Alignment** | `GET /api/health` → `HTTP 200`; Firebase Admin `projectId=goreflexa-app-7e376`, `expectedProjectId=goreflexa-app-7e376`, `isProjectMatched=true`, `status=matched`, `warning=null` | **PASS** |

---

## 2. Test-by-Test Summary Matrix

| Phase | Test Case | Result | Key Evidence / Notes |
|---|---|---|---|
| **Phase 1** | Device, Chrome CDP, Accounts, Friendship, Health & Firebase Match | **PASS** | Both real users authenticated; Firebase project aligned (`goreflexa-app-7e376`). |
| **Phase 2** | DM A → B (Android UI → Laptop UI) | **PASS** | `Live A->B #94722` appeared in Laptop Chrome UI in **2,706 ms**. |
| **Phase 2** | DM B → A (Laptop UI → active Android chat UI) | **FAIL** | Saved to DB & incremented unread count, but did **not** render in open Android chat within `15,070 ms` without re-opening/reloading the chat. |
| **Phase 2** | Unread Count Increment & Read Receipt Clear | **PASS** | Unread count progressed `1 → 2 → 0`; read receipt reflected (`hasSeen: true`, `blueChecks: 8`). |
| **Phase 2** | DM Foreground FCM Notification (Android A on `/dashboard`) | **PASS** | Real FCM push received (`id="0:1796305239876734%6b1172536b117253"`) in **5.72 s**; posted to `goreflexa_messages_v2` (`importance=4`). |
| **Phase 2** | DM Background FCM Notification (`KEYCODE_HOME`) | **PASS** | Real FCM push received & posted to Android status bar (`when=1796305263784`, `goreflexa_messages_v2`, `importance=4`) in **5.48 s**. |
| **Phase 2** | DM Locked-Screen FCM Notification (`mWakefulness=Dozing`, `showing=true`) | **PASS** | Real FCM push received & posted on lock screen (`when=1796305274892`, `vis=PUBLIC`, `importance=4`) in **5.52 s**. |
| **Phase 2** | DM Swiped-Away / Killed Process FCM Cold Wake | **PASS** | Process confirmed terminated (`pidBeforePush=""`); B sent `ColdWake FCM #94722`; Android spawned new PID `10291` and posted notification (`title="niva"`, `text="ColdWake FCM #94722"`) in **5.46 s**. |
| **Phase 3** | Accepted Friendship & Historical Friend Notifications | **PASS** | Confirmed mutual friendship on `/friends` UI & `/api/notifications?type=friends`. |
| **Phase 3** | Live New `friend_request` / `friend_accepted` FCM Dispatch | **BLOCKED** | Accounts are already accepted friends and User A has `0` social posts; firing a new friend-request flow would require unfriending or modifying real user data (forbidden by safety rules). |
| **Phase 4** | 1:1 Audio Call A → B (Ring, Answer, Two-Way Hardware Audio) | **PASS** | Ring on B in **4,381 ms**; ICE connected in **3,343 ms**; genuine bidirectional RTP audio (`A: 278 out / 277 in, energy 2.09`; `B: 280 out / 279 in, energy 0.03`). |
| **Phase 4** | 1:1 Audio Controls (Mute/Unmute, Speaker/Earpiece, End Call Cleanup) | **PASS** | Mute toggled badge & track; Speaker toggled `Speaker → Earpiece → Speaker`; End Call from B closed overlays on both sides. |
| **Phase 4** | 1:1 Incoming Audio Call B → A in **Foreground** (Answering on Android 15) | **FAIL (CRASH)** | **FATAL `IllegalArgumentException` in `GoReflexaFirebaseMessagingService.handleIncomingCall:424`** killed PID `11021` `343 ms` after clicking Accept! |
| **Phase 4** | 1:1 Incoming Audio Call B → A in **Background** + Cancel Cleanup | **PASS** | FCM delivered in **3.97 s** (`goreflexa_voice_calls_v2`, `fullscreenIntent` attached); cancel replaced with `Missed Voice Call`. |
| **Phase 4** | 1:1 Incoming Audio Call B → A on **Locked Screen** + Cancel Cleanup | **PASS** | Woke locked device (`Dozing → Awake`) in **3.76 s**, launched full-screen `IncomingCallActivity` (`+272 ms WARM`); cancel destroyed activity cleanly. |
| **Phase 5** | 1:1 Video Call A → B (Two-Way Camera + Audio, Controls, Switch Camera, Cleanup) | **PASS** | Both hardware cameras active (`A: 720x1280` front→back switch verified; `B: 1280x720` HP webcam); decoded remote video & audio on both sides; clean exit. |
| **Phase 5** | 1:1 Incoming Video Call B → A on **Locked Screen** + Cancel Cleanup | **PASS** | Launched full-screen `IncomingCallActivity` over lock screen with `goreflexa_video_calls_v2` notification (`actions=2`, `vis=PUBLIC`); cancel cleaned up. |
| **Phase 6** | Huddles Tab & Communities API Availability | **PASS** | `GET /api/communities` → `HTTP 200` on both accounts; `/messages?tab=huddles` UI verified (`Create Huddle` & 8-digit code search available). *(No permanent Community created to avoid undeletable production DB data.)* |
| **Phase 6** | Live Multi-Participant Group Audio Huddle (A starts, B joins, Audio, Clean Exit) | **PASS** | Room `grp_mx7mumo9_cd6a9cf1` created by A; B received invite in **4,287 ms**; `"2 joined"` on both; bidirectional WebRTC audio (`33–36` pkts each way); clean exit (`activeRoomsRemaining: 0`). |
| **Phase 7** | Habit Alarm Create, Foreground Fire, Snooze/Dismiss UI & Cleanup | **PASS** | Temporary alarm `E2E Temp Alarm 4528` (`HTTP 201`) fired in foreground at `14:13:31Z` with `Snooze 5m` & `Dismiss` controls; deleted (`HTTP 200`, `0` remaining). |
| **Phase 7** | Habit Alarm Android `AlarmManager` Scheduling & Background/Locked Firing | **FAIL** | **No OS `AlarmManager` entry scheduled** for custom alarm; **did not fire** when backgrounded & locked. Dual cause: `AlarmManager.tsx` only calls `scheduleNativeHabitAlarm()` inside foreground `triggerAlarmUI()` + device `SCHEDULE_EXACT_ALARM=false`. |
| **Phase 8** | Firebase Init, Token Gen, Registration HTTP 200, Channels, Logcat Audit | **PASS** | `FirebaseApp` init OK; token registered (`HTTP 200`); all 6 `goreflexa_*_v2` channels verified; crash & error logcat captured. |
| **Phase 9** | Performance, Telemetry, Navigation Regression & Backend API Sweep | **PARTIAL** | Cold start `1.61–2.11 s`, Hot start `80 ms`, all 5 core routes render cleanly; **11/12 APIs `HTTP 200`**, **`GET /api/calls/incoming-sync` returned `HTTP 400 Invalid call ID`**. |

---

## 3. Actual Timestamps & Measured Timings

| Metric / Event | Timestamp (UTC) | Measured Value |
|---|---|---|
| Android Cold Start #1 (`am start -W`) | `2026-12-03T11:38:33Z` | `TotalTime: 2,108 ms` (`WaitTime: 2,158 ms`) |
| Android Cold Start #2 (clean restart) | `2026-12-03T14:07:28Z` | `TotalTime: 1,609 ms` (`WaitTime: 1,613 ms`) |
| Android Warm/Hot Start (`HOME → Resume`) | `2026-12-03T11:38:48Z` | `TotalTime: 80 ms` (`WaitTime: 84 ms`) |
| Dashboard Navigation Timing (Android A) | `2026-12-03T13:39:48Z` | `domContentLoaded: 1,510 ms`, `loadEvent: 2,026 ms` |
| Dashboard Navigation Timing (Laptop Chrome B) | `2026-12-03T13:39:48Z` | `domContentLoaded: 15,680 ms`, `loadEvent: 19,315 ms` |
| DM Send → Receive Delay (A → B) | `13:43:14.730Z → 13:43:17.912Z` | **`2,706 ms`** |
| DM Foreground FCM Latency (B → A) | `13:40:34.263Z → 13:40:39.983Z` | **`5,720 ms`** |
| DM Background FCM Latency (B → A) | `13:40:58.298Z → 13:41:03.780Z` | **`5,482 ms`** |
| DM Locked-Screen FCM Latency (B → A) | `13:41:09.371Z → 13:41:14.888Z` | **`5,517 ms`** |
| DM Killed-Process Cold-Wake FCM Latency (B → A) | `13:43:54.178Z → 13:43:59.638Z` | **`5,460 ms`** |
| Pure 1:1 Audio Call Ring Delay (A → B) | `2026-12-03T14:08:20Z` | **`4,381 ms`** |
| Pure 1:1 Audio Call ICE Connection Delay | `2026-12-03T14:08:25Z` | **`3,343 ms`** (`RTT: 7–31 ms`) |
| Incoming Audio Call Background FCM Latency (B → A) | `13:55:44.952Z → 13:55:48.925Z` | **`3,973 ms`** |
| Incoming Audio Call Locked-Screen Wake + `IncomingCallActivity` | `13:56:00.821Z → 13:56:05.173Z` | **`3,758 ms` FCM + `272 ms` Activity display** |
| 1:1 Video Call Ring Delay (A → B) | `2026-12-03T14:01:26Z → 14:01:40Z` | **`13,590 ms`** (slow due to `/incoming-sync` 400 fallback) |
| 1:1 Video Call Both-Sides ICE Connection Delay | `2026-12-03T14:01:40Z` | **`6,141 ms`** (`RTT: 4–5 ms`) |
| Group Audio Huddle Invite Delivery (A → B) | `2026-12-03T14:11:08Z` | **`4,287 ms`** |
| Android Core Route Navigation (`/dashboard`, `/habits`, `/messages`, `/friends`, `/settings`) | `2026-12-03T14:14:55Z` | `3,266 – 3,318 ms` each (`0` login redirects, `0` error screens) |
| Android Process Telemetry (`PID 17368`) | `2026-12-03T14:14:49Z` | `PSS: 111.3 MB`, `RSS: 198.7 MB`, `Swap PSS: 22.8 MB`, `Battery: 70% (28.0°C)`, `Standby Bucket: 10 (ACTIVE)` |

---

## 4. Device Logs & Sanitized API Evidence

### Backend API Sweep (Authenticated as `@ranjuuu250`)
| Endpoint | HTTP | Latency | Result |
|---|---:|---:|---|
| `GET /api/health` | `200` | `371 ms` | `{"status":"healthy","app":"GoReflexa API Server"}` |
| `GET /api/auth/me` | `200` | `430 ms` | Profile retrieved (`@ranjuuu250`) |
| `GET /api/habits` | `200` | `643 ms` | `habits: []` |
| `GET /api/alarms` | `200` | `638 ms` | `alarms: []` (after temp alarm cleanup) |
| `GET /api/messages/conversations` | `200` | `1,036 ms` | DM conversation `6b0fffd4b65e045fabb72b8f` |
| `GET /api/friends` | `200` | `1,045 ms` | 2 accepted friends (`@founder`, `@randiranju12`) |
| `GET /api/notifications?limit=5` | `200` | `1,065 ms` | Notifications fetched |
| `GET /api/notifications/diagnostic-status` | `200` | `668 ms` | `firebase.status="matched"`, `androidMaskedTokens=["fl8Dnq...8D_b_Y"]` |
| `GET /api/calls/ice-config` | `200` | `440 ms` | Google + Cloudflare STUN servers returned |
| `GET /api/calls/incoming` | `200` | `632 ms` | `incomingCall: null` |
| `GET /api/calls/incoming-sync` | **`400`** | `437 ms` | **`{"success":false,"message":"Invalid call ID"}`** |
| `GET /api/calls/group/active` | `200` | `630 ms` | `groupCalls: []` |

### Critical Sanitized Crash Log (Phase 4 — Foreground Incoming Call on Android 15)
```text
12-03 19:27:52.510 E/AndroidRuntime(11021): FATAL EXCEPTION: Firebase-Messaging-Intent-Handle
12-03 19:27:52.510 E/AndroidRuntime(11021): Process: com.goreflexa.app, PID: 11021
12-03 19:27:52.510 E/AndroidRuntime(11021): java.lang.IllegalArgumentException: 0|com.goreflexa.app|1020690840|null|10271 Not posted. CallStyle notifications must be for a foreground service or user initated job or use a fullScreenIntent.
12-03 19:27:52.510 E/AndroidRuntime(11021):   at android.app.NotificationManager.notify(NotificationManager.java:682)
12-03 19:27:52.510 E/AndroidRuntime(11021):   at com.goreflexa.app.GoReflexaFirebaseMessagingService.handleIncomingCall(GoReflexaFirebaseMessagingService.java:424)
12-03 19:27:52.510 E/AndroidRuntime(11021):   at com.goreflexa.app.GoReflexaFirebaseMessagingService.onMessageReceived(GoReflexaFirebaseMessagingService.java:284)
12-03 19:27:52.649 I/ActivityManager( 1788): Process com.goreflexa.app (pid 11021) has died: fg  TOP
```

---

## 5. FCM Delivery Proof (Phase 8 — Masked)

- **Firebase Initialization (`logcat`):**
  ```text
  12-03 17:08:33.342 I/FirebaseApp(27846): Device unlocked: initializing all Firebase APIs for app [DEFAULT]
  12-03 17:08:33.362 I/FirebaseInitProvider(27846): FirebaseApp initialization successful
  12-03 17:08:37.305 I/GoReflexaMain(27846): FCM Token retrieved successfully: [fl8Dnq...8D_b_Y]
  12-03 17:08:38.374 I/Capacitor/Console(27846): [NativePush] Device token successfully registered with backend (HTTP 200). Token: [fl8Dnq...8D_b_Y]
  12-03 17:08:38.406 I/Capacitor/Console(27846): [NativePush] Cached token successfully synced with backend (HTTP 200). Token: [fl8Dnq...8D_b_Y]
  ```
- **Android Notification Channels Verified (`dumpsys notification`):**
  - `goreflexa_voice_calls_v2`: `mImportance=4` (HIGH), `mSound=null` (custom ringtone player)
  - `goreflexa_video_calls_v2`: `mImportance=4` (HIGH), `mSound=null` (custom ringtone player)
  - `goreflexa_messages_v2`: `mImportance=4` (HIGH), system notification sound + vibrate
  - `goreflexa_alarms_v2`: `mImportance=4` (HIGH), `raw/tone_morning_horizon` + `USAGE_ALARM`
  - `goreflexa_reminders_v2`: `mImportance=4` (HIGH)
  - `goreflexa_missed_calls_v2`: `mImportance=3` (DEFAULT)
- **Genuine FCM Message Delivery Receipts Observed on `ZA223BKHL8`:**
  - Foreground DM: `id="0:1796305239876734%6b1172536b117253"`, `title="niva"`, `channel=goreflexa_messages_v2`
  - Background DM: `NotificationRecord(0x0c22672c, when=1796305263784, channel=goreflexa_messages_v2, importance=4)`
  - Locked-Screen DM: `NotificationRecord(0x04f1793b, when=1796305274892, channel=goreflexa_messages_v2, vis=PUBLIC)`
  - Killed-Process Cold-Wake DM: `pidBeforePush=""` → Android cold-started `PID 10291` at `19:13:59.492 IST` → posted `title="niva"`, `text="ColdWake FCM #94722"`
  - Background Incoming Voice Call: `id="0:1796306148509514%6b117253426588c9"` → `goreflexa_voice_calls_v2` (`fullscreenIntent` attached) → cancel `id="0:1796306154400336%6b117253c8a4d0b6"` → `Missed Voice Call`
  - Locked-Screen Incoming Voice Call: `id="0:1796306164362621%6b11725368b9f8b2"` → `Displayed com.goreflexa.app/.IncomingCallActivity for user 0: +272ms WARM` → cancel destroyed activity cleanly
  - Locked-Screen Incoming Video Call: `NotificationRecord(0x0e78d2d4, channel=goreflexa_video_calls_v2, actions=2, vis=PUBLIC)` + `topResumedActivity=com.goreflexa.app/.IncomingCallActivity`

---

## 6. Real Audio & Video Media Proof (Phases 4, 5 & 6)

### Pure 1:1 Audio Call (`A → B`, connected `~6s`)
- **Android Moto G06 Power (A):** `ice=connected`, `dur=00:05`, `<audio>` `paused=false, readyState=4, hasSrc=true`, `outAudio: 278 pkts / 20,406 B`, `inAudio: 277 pkts / 22,242 B`, `totalAudioEnergy: 2.0866`, `RTT: 31 ms`.
- **Laptop Chrome 158 (B):** `ice=connected`, `dur=00:06`, `<audio>` `paused=false, readyState=4, hasSrc=true`, `outAudio: 280 pkts / 22,485 B`, `inAudio: 279 pkts / 20,458 B`, `totalAudioEnergy: 0.0305`, `RTT: 7 ms`.
- **Controls (A):** Mute/Unmute toggled `mutedBadge: true → false`; Speaker toggled `Speaker → Earpiece → Speaker`; End Call from B closed both sides cleanly.

### 1:1 Video Call (`A → B`, connected `~7s`)
- **Android Moto G06 Power (A):** `ice=connected`, `RTT: 4 ms`; Local `<video>`: `720x1280`, `readyState=4`, `paused=false`, `camera 1, facing front`; Remote `<video>`: **`640x360`, `readyState=4`, `paused=false`**, `inVideo: 924 pkts / 950,400 B (93 frames decoded @ 17 fps)`, `outVideo: 230 pkts / 158,782 B (270x480 @ 30 fps, 179 encoded)`, `outAudio: 305 pkts / 24,669 B`, `inAudio: 305 pkts / 21,135 B (energy 0.0040)`.
- **Android Hardware Camera Proof (`dumpsys media.camera`):** `Active Camera Clients: Client package: com.goreflexa.app`.
- **Laptop Chrome 158 (B):** `ice=connected`, `RTT: 5 ms`, `dur=00:07`; Local `<video>`: `1280x720`, `HP TrueVision HD Camera (30c9:0013)`; Remote `<video>`: **`270x480`, `readyState=4`, `paused=false`**, `inVideo: 227 pkts / 157,241 B (176 frames decoded @ 30 fps)`, `outVideo: 935 pkts / 961,987 B (640x360 @ 18 fps, 96 encoded)`, `outAudio: 307 pkts / 21,261 B`, `inAudio: 306 pkts / 24,759 B (energy 3.8449)`.
- **Video Controls (A):** Camera Off/On (`track.enabled: false → true`), Camera Switch (`camera 1, facing front → camera 0, facing back`), Mute/Unmute, Speaker toggle, and End Call cleanup (`overlayA=false, overlayB=false`) all verified. *(Minor UI anomaly observed: `duration` stayed `00:00` on A during video call while B showed `00:07`.)*

### Group Audio Huddle (`roomId: grp_mx7mumo9_cd6a9cf1`)
- **Android A:** `"2 joined"`, `dur="00:06"`, `ice=connected`, `outAudioPkts=33`, `inAudioPkts=33`.
- **Laptop B:** `"2 joined"`, `dur="00:05"`, `ice=connected`, `outAudioPkts=36`, `inAudioPkts=36`.
- **Clean Exit:** `leftOverlayA=false`, `leftOverlayB=false`, `activeRoomsRemaining=0`.

---

## 7. Habit Alarm Proof (Phase 7)

- **Temp Alarm Created & Cleaned Up:** `POST /api/alarms` → `HTTP 201` (`_id: 6b1178bf0034d1592b370f1b`, `title: "E2E Temp Alarm 4528"`, `scheduledAt: 2026-12-03T14:13:24.528Z`); deleted at end via `DELETE /api/alarms/6b1178bf0034d1592b370f1b` → `HTTP 200`, `Alarms remaining: 0`.
- **Foreground Firing:** **PASS** — Fired at `14:13:31Z` with in-app ringing banner, `Snooze 5m`, and `Dismiss` buttons; clicking `Dismiss` stopped the alarm cleanly.
- **OS `AlarmManager` Scheduling & Background/Locked Firing:** **FAIL**
  - `dumpsys alarm` before and after creation contained only one unrelated pre-existing habit reminder (`2026-12-04 18:00:32.000`); **no `AlarmManager` entry was scheduled for the temporary alarm**.
  - When backgrounded and locked (`KEYCODE_HOME` + `KEYCODE_SLEEP`) and rescheduled to `+35 s`, **no `goreflexa_alarms_v2` notification fired**.

---

## 8. Exact Blockers, Root Causes & Classification

| # | Issue Observed | Severity | Classification | Exact Root Cause |
|---|---|---|---|---|
| 1 | **Android 15 Crash on Foreground Incoming Call (`PID 11021` died)** | **Critical (P0)** | **Android Native Code** (`GoReflexaFirebaseMessagingService.java`) | On Android 14/15 (`NotificationManagerService.checkDisqualifyingFeatures`), posting a `NotificationCompat.CallStyle` notification without a Foreground Service, User-Initiated Job, or `setFullScreenIntent()` throws an uncaught `IllegalArgumentException` in the installed APK (`line 424`) when an incoming call FCM arrives while the app is in foreground. |
| 2 | **Habit Alarms Do Not Fire in Background / Locked Screen** | **High (P1)** | **Frontend Code + Device Permission + Prod Config** | (a) `frontend/src/components/AlarmManager.tsx` only invokes `scheduleNativeHabitAlarm({ scheduledAt: new Date(Date.now() + 50) })` inside `triggerAlarmUI()` (triggered by a foreground JS `setInterval`), never pre-scheduling future alarms into Android `AlarmManager` on sync/create; (b) `SCHEDULE_EXACT_ALARM` is `granted=false` (`USER_SET`) on Moto G06 Power; (c) Vercel Hobby cron cannot fire per-minute backend alarm pushes. |
| 3 | **`GET /api/calls/incoming-sync` Returns `HTTP 400 Invalid call ID`** | **Medium (P2)** | **Production Deployment Drift** | Local `backend/src/routes/callRoutes.ts` defines `/incoming-sync` before `/:callId`, but the currently deployed production backend routes `"incoming-sync"` into `GET /:callId`, delaying incoming call fallback discovery up to `~13.5 s` when realtime events are missed. |
| 4 | **Active-Chat DM B → A Did Not Render Within `15 s` Without Reload** | **Medium (P2)** | **Code / Realtime Subscription** | Message saved cleanly in DB, triggered Android FCM in `~5.5 s`, and incremented unread count, but did not append into the already-open Android WebView chat thread within `15 s` (appeared upon re-entering `/messages`). Indicates a Pusher/realtime listener gap or stale subscription in Android WebView `/messages`. |
| 5 | **Android Video Call Timer Displayed `00:00` While Laptop Showed `00:07`** | **Low (P3)** | **Frontend Code** | Minor state-sync lag on Android caller duration timer during connected 1:1 video calls. |
| 6 | **Live New `friend_request` FCM Test** | **Info (Blocked by Safety Rule)** | **Test Scope Constraint** | Both real accounts are already accepted friends with `0` posts on User A; altering friendship or creating posts was skipped per safety rules. |

---

## 9. Recommended Next Steps (Awaiting Approval Before Any Edits/Deploys)

1. **Fix Android 15 Foreground `CallStyle` Crash (P0 — Native Android):** In `GoReflexaFirebaseMessagingService.handleIncomingCall()`, when the app is in foreground (or when `fullScreenIntent` is omitted), either suppress duplicate OS `CallStyle` notification (letting the active in-app Call UI ring) or fall back to a non-`CallStyle` high-priority notification, and wrap `nm.notify()` in a safe `try/catch` fallback, then rebuild & reinstall the APK.
2. **Pre-Schedule Future Habit Alarms into Android `AlarmManager` (P1 — Frontend + Android Permission):** Update `AlarmManager.tsx` to call `scheduleNativeHabitAlarm()` for every enabled future alarm on fetch/create/update (and cancel on delete/dismiss), and guide/prompt the user to grant Android 14/15 `Alarms & reminders` (`SCHEDULE_EXACT_ALARM`) permission in Settings.
3. **Deploy Verified Latest Backend to Vercel (P2 — Production Deployment):** Deploying the verified local `backend/` commit will expose `GET /api/calls/incoming-sync` (fixing the `HTTP 400`), along with the already-prepared OTP mailer and Firebase Admin alignment updates.
4. **Investigate Android WebView `/messages` Realtime Subscription (P2 — Frontend):** Audit Pusher connection/channel binding in `frontend/src/app/messages/page.tsx` so incoming DMs append instantaneously in open Android WebView chats without requiring re-navigation.
5. **Re-run Targeted Verification:** After applying approved fixes, re-test foreground incoming call on Android 15, background/locked habit alarm firing, and instant B → A DM rendering on `ZA223BKHL8`.
