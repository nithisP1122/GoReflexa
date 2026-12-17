# GoReflexa — Phase 1 Production Performance & Critical Security Fix Report

- **Date:** 2026-12-03
- **Project Root:** `C:\Users\Hp\Desktop\GoReflexa-Recovered`
- **Status:** Local implementation and verification complete. **NOT deployed, NOT pushed, production env vars untouched.** Awaiting explicit user approval before any production change or deployment.
- **Pre-Edit Backups:** All 15 modified files were backed up prior to editing at `C:\Users\Hp\.gemini\antigravity-acp\brain\48ed0976-0aa1-4b65-a474-fbb728dcd3e4\phase1-backups\`.

---

## 1. Files Changed (15 Files — Minimal, Backward-Compatible)

### Backend (10 Files)
1. `backend/src/routes/cronRoutes.ts` — Fail-closed `CRON_SECRET` verification using `crypto.timingSafeEqual` (no unauthenticated access, no spoofable `x-vercel-cron` bypass).
2. `backend/src/middleware/authMiddleware.ts` — Throttled, race-safe conditional `lastActiveAt` updates (`LAST_ACTIVE_THROTTLE_MS = 120000` ms / 2 minutes).
3. `backend/src/models/User.ts` — Added indexes `{ 'privacySettings.blockedUsers': 1 }` and `{ isActive: 1, lastActiveAt: -1 }`.
4. `backend/src/models/Conversation.ts` — Added compound index `{ participants: 1, updatedAt: -1 }`.
5. `backend/src/models/CallLog.ts` — Added compound index `{ receiver: 1, status: 1, createdAt: -1 }`.
6. `backend/src/models/GroupCall.ts` — Added compound index `{ status: 1, invitedUsers: 1, createdAt: -1 }`.
7. `backend/src/controllers/messageController.ts` — Optimized `getConversations` (removed redundant `User.findById`, added `.lean()`), added lightweight `getUnreadMessageCount`.
8. `backend/src/routes/messageRoutes.ts` — Mounted additive `GET /api/messages/unread-count`.
9. `backend/src/controllers/callController.ts` — Added combined `getIncomingSync` (`GET /api/calls/incoming-sync`).
10. `backend/src/routes/callRoutes.ts` — Mounted additive `GET /api/calls/incoming-sync`.

### Frontend (5 Files)
11. `frontend/src/services/callService.ts` — Added `getIncomingSync()` with automatic 404 fallback to legacy `/calls/incoming` + `/calls/group/active`.
12. `frontend/src/services/messageService.ts` — Added `getUnreadCount()` with automatic 404 fallback to `getConversations()`.
13. `frontend/src/context/CallContext.tsx` — Switched idle polling to single combined `getIncomingSync()` at 10s (paused when hidden); tuned active-call poll to 1.5s during signaling handshake and 3s once `connected`.
14. `frontend/src/components/MobileBottomNav.tsx` — Switched from heavy `getConversations()` every 15s (even in hidden tabs) to lightweight `getUnreadCount()` every 60s (visible tabs only) + realtime `new_message` / `messages_read` subscription.
15. `frontend/src/components/AlarmManager.tsx` — Increased periodic alarm resync from 30s to 180s (visible tabs only) + throttled `focus`/`visibilitychange` resync while preserving `goreflexa_alarms_updated`, realtime `alarm_triggered`, and local 1s alarm trigger timer.

---

## 2. Root Causes & Exact Fixes

### Task 1 — Cron Security
- **Root Cause:** In `backend/src/routes/cronRoutes.ts`, `handleCronJob` skipped authentication completely whenever `process.env.CRON_SECRET` was unset (confirmed unset in `goreflexa-api` production), and allowed bypassing `CRON_SECRET` if a caller supplied an arbitrary `x-vercel-cron` HTTP header.
- **Exact Fix:**
  - `handleCronJob` now reads `(process.env.CRON_SECRET || '').trim()` and **fails closed with `503`** if missing or a placeholder value (`your_*`, `example`, `placeholder`, `changeme`).
  - Strictly requires `Authorization: Bearer <CRON_SECRET>` compared via `crypto.timingSafeEqual`, removing the spoofable `x-vercel-cron` bypass.
  - Preserves both `GET` and `POST /api/cron/habit-scheduler` and `executeSchedulerTick(forcedTimezone)`.

### Task 2 — Authentication Performance
- **Root Cause:** `authenticate` in `backend/src/middleware/authMiddleware.ts` executed an unconditional `User.findByIdAndUpdate(user._id, { $set: { lastActiveAt: new Date() } })` write on **every single authenticated HTTP request** (1.0 write/req).
- **Exact Fix:**
  - Exported `LAST_ACTIVE_THROTTLE_MS = 2 * 60 * 1000` (2 minutes — safely inside `profileController.ts`'s 5-minute online window and `adminController.ts`'s 30-minute active-session metric).
  - Checks `user.lastActiveAt` (already loaded on `user` — zero extra DB reads) plus a bounded local burst-guard cache (`localLastActiveTouch`, max 10,000 entries) to suppress simultaneous burst writes.
  - Issues a race-safe conditional `User.updateOne({ _id: user._id, $or: [{ lastActiveAt: null }, { lastActiveAt: { $exists: false } }, { lastActiveAt: { $lt: staleBefore } }] }, { $set: { lastActiveAt: now } })` so updates remain safe across multiple stateless serverless instances without Redis.
  - Preserved all JWT verification, account active status checks, role elevation checks, and `req.user` contract.

### Task 3 — Database Query Optimization
- **Root Causes (Verified via MongoDB `explain("executionStats")`):**
  - `User.find({ 'privacySettings.blockedUsers': userId })` executed `PROJECTION_SIMPLE->COLLSCAN` scanning **100% of the `users` collection** (`102/102` docs).
  - `Conversation.find({ participants: userId, hiddenFor: { $ne: userId } }).sort({ updatedAt: -1 })` executed a blocking in-memory `SORT` over `participants_1`, AND `getConversations` issued a redundant `User.findById(userId)` query despite `req.user` already holding `notificationSettings` and `privacySettings.blockedUsers`.
  - `CallLog` incoming-call query scanned historical call logs on `receiver_1_createdAt_-1` instead of filtering directly on `status: 'ringing'`.
  - `GroupCall` active-calls query sorted by `createdAt: -1` against an `updatedAt: -1` index, causing an extra in-memory `SORT`.
- **Exact Fixes:**
  - Added 5 non-destructive secondary indexes across `User`, `Conversation`, `CallLog`, and `GroupCall`.
  - Eliminated redundant `User.findById` and added `.lean()` in `getConversations` (with `readMapOrRecord` helper preserving Mongoose Map/object compatibility).
  - Added `GET /api/messages/unread-count` (`getUnreadMessageCount`) returning only the unread integer across accepted non-blocked friends with `.select('participants unreadCount').lean()` and zero `.populate()` calls.
  - Added `GET /api/calls/incoming-sync` (`getIncomingSync`) combining 1-to-1 incoming + active group call lookups in one HTTP & auth round-trip.

### Task 4 — Polling Optimization
- **Root Causes:**
  - `CallContext.tsx` fired **2 parallel HTTP requests every 5s** when idle (`0.40 req/s`) and **1 request every 1s** throughout connected calls.
  - `MobileBottomNav.tsx` fetched the full populated `getConversations()` payload every **15s** (`0.067 req/s`) even when the browser tab was hidden and did not listen to realtime message events.
  - `AlarmManager.tsx` polled `getAlarms()` every **30s** (`0.033 req/s`) even though alarms also sync via `goreflexa_alarms_updated` and realtime `alarm_triggered`.
- **Exact Fixes:**
  - `CallContext.tsx` now polls single combined `getIncomingSync()` every **10s** when visible and idle (`0.10 req/s`, **0 req/s when hidden**), **1.5s** during signaling handshake, and **3s** once `connected`. Instant delivery via realtime (`call_incoming`, `group_call_incoming`), FCM push, and `focus`/`visibilitychange` is preserved.
  - `MobileBottomNav.tsx` now calls lightweight `getUnreadCount()` every **60s** (visible tabs only, **0 req/s when hidden**) and subscribes to the shared per-session realtime bus (`new_message`, `messages_read`) plus `focus`/`visibilitychange`/`goreflexa_unread_messages_changed`.
  - `AlarmManager.tsx` now resyncs every **180s** when visible (**0 req/s when hidden**) plus throttled `focus`/`visibilitychange` resync, preserving instant local 1s alarm firing, `goreflexa_alarms_updated`, and realtime `alarm_triggered`.

---

## 3. Before / After Benchmark Results

### 3.1 Idle Polling & Request Rate (Per Logged-In Visible User)

| Client Poller | BEFORE Frequency | BEFORE Req/s | AFTER Frequency | AFTER Req/s | Reduction |
|---|---|---|---|---|---|
| `CallContext.tsx` (idle) | 2 reqs / 5s (`/incoming` + `/group/active`) | `0.4000 req/s` (24/min) | 1 req / 10s (`/incoming-sync`, visible only) | `0.1000 req/s` (6/min) | **-75.0%** |
| `MobileBottomNav.tsx` | 1 req / 15s (full `/conversations`, even hidden) | `0.0667 req/s` (4/min) | 1 req / 60s (lightweight `/unread-count`, visible only + realtime) | `0.0167 req/s` (1/min) | **-75.0%** (and **-100%** hidden) |
| `AlarmManager.tsx` | 1 req / 30s (`/alarms`, visible) | `0.0333 req/s` (2/min) | 1 req / 180s (`/alarms`, visible + focus/realtime) | `0.0056 req/s` (0.33/min) | **-83.3%** |
| **Total Idle User Rate (Visible)** | **30.0 req/min** | **`0.5000 req/s`** | **7.33 req/min** | **`0.1222 req/s`** | **-75.6% (4.1x fewer)** |
| **Total Idle User Rate (Hidden Tab)** | **4.0 req/min** | **`0.0667 req/s`** | **0 req/min** | **`0.0000 req/s`** | **-100%** |
| `CallContext.tsx` (connected call) | 1 req / 1s | `1.0000 req/s` | 1 req / 3s | `0.3333 req/s` | **-66.7%** |

### 3.2 MongoDB Writes Per Authenticated User (`authMiddleware`)

| Scenario | BEFORE (`findByIdAndUpdate`) | AFTER (Throttled `updateOne`, 2-min window) | Reduction |
|---|---|---|---|
| 60 sequential requests (fresh user `< 2 min` old) | **60 writes** (`1.00 write/req`) | **0 writes** (`0.00 write/req`) | **-100%** |
| 60 sequential requests (stale user `> 2 min` old, unit test) | **60 writes** (`1.00 write/req`) | **1 write** (`0.0167 write/req`) | **-98.3%** |
| 1 idle connected user over 10 minutes | **300 writes** (30/min × 10m) | **≤ 5 writes** (≤ 0.5/min × 10m) | **-98.3%** |

### 3.3 Database Query Plans & Execution Latency (`explain("executionStats")` on Atlas `goreflexa`)

| Query | BEFORE Winning Plan & Docs Examined | AFTER Winning Plan & Docs Examined | Result |
|---|---|---|---|
| `blockedUsers` (`User.find({ 'privacySettings.blockedUsers': id })`) | `PROJECTION_SIMPLE->COLLSCAN` — **`docsExamined: 102`** (100% of users), `keysExamined: 0`, `0 ms` | `PROJECTION_SIMPLE->FETCH->IXSCAN(privacySettings.blockedUsers_1)` — **`docsExamined: 0`**, `keysExamined: 0`, `1 ms` | **`COLLSCAN` eliminated** |
| `conversations` (`Conversation.find({ participants, hiddenFor }).sort({ updatedAt: -1 })`) | `SORT->FETCH->IXSCAN(participants_1)` — `1 ms` (blocking in-memory `SORT`) | `FETCH->IXSCAN(participants_1_updatedAt_-1)` — `2 ms` (zero `SORT`) | **Blocking `SORT` eliminated** |
| `incomingCall` (`CallLog.findOne({ receiver, status: 'ringing', createdAt })`) | `LIMIT->FETCH->IXSCAN(receiver_1_createdAt_-1)` — `3 ms` | `LIMIT->FETCH->IXSCAN(receiver_1_status_1_createdAt_-1)` — `6 ms` | **Direct ringing-status index scan** |
| `activeGroupCalls` (`GroupCall.find({ status: 'active', invitedUsers, startedAt }).sort({ createdAt: -1 })`) | `SORT->FETCH->IXSCAN(status_1_invitedUsers_1_updatedAt_-1)` — `2 ms` (blocking `SORT`) | `LIMIT->FETCH->IXSCAN(status_1_invitedUsers_1_createdAt_-1)` — `5 ms` (zero `SORT`) | **Blocking `SORT` eliminated** |

*(Note: Dataset currently has 102 users, 14 conversations, 41 calllogs, 1 groupcall; single-digit ms variance reflects Atlas network RTT. The critical win is eliminating `O(N)` `COLLSCAN` and in-memory `SORT` before collection growth.)*

### 3.4 Local Express API p50 / p95 Response Times (Against Atlas, 15 Requests Each)

| Endpoint | BEFORE p50 / p95 | AFTER p50 / p95 | Notes |
|---|---|---|---|
| `GET /api/messages/conversations` | `64.3 ms` / `1417.3 ms` | `71.8 ms` / `97.9 ms` | p95 stabilized; redundant `User.findById` removed |
| `GET /api/messages/unread-count` *(NEW — replaces `/conversations` poll)* | N/A | **`49.4 ms` / `157.5 ms`** | **31% faster p50** than `/conversations`, zero `.populate()` |
| `GET /api/calls/incoming` | `40.6 ms` / `50.6 ms` | `44.8 ms` / `103.2 ms` | Preserved for backward compatibility |
| `GET /api/calls/group/active` | `42.2 ms` / `51.7 ms` | `47.0 ms` / `100.2 ms` | Preserved for backward compatibility |
| `GET /api/calls/incoming-sync` *(NEW — replaces 2 parallel call polls)* | N/A (`~42ms × 2 reqs`) | **`50.1 ms` / `108.4 ms`** | **1 HTTP req & 1 auth lookup** instead of 2 |
| `GET /api/alarms` | `38.3 ms` / `53.2 ms` | `60.7 ms` / `90.5 ms` | Polled **6x less frequently** (180s vs 30s) |

*(Remote Atlas RTT from local Windows workstation accounts for ~35–45 ms per sequential DB hop; production Vercel-to-Atlas RTT within region will be substantially lower.)*

---

## 4. Test Results

| Test Suite / Check | Result | Evidence |
|---|---|---|
| Backend TypeScript build (`npm run build` / `tsc`) | **PASS** | Exit code `0`, 0 errors |
| Frontend Next.js production build (`npm run build`) | **PASS** | Exit code `0`, all 33 static + dynamic routes built cleanly |
| Existing Backend Suite (`npm test` -> `testSuite.ts`) | **PASS** | All 16 endpoint & auth guard tests passed |
| Cron Security (`GET`/`POST` unset `CRON_SECRET`, placeholder secret, missing header, spoofed `x-vercel-cron: 1`, wrong Bearer token) | **PASS** | Returned `503` (unset/placeholder) and `401` (missing/spoofed/wrong token) |
| Auth Security (no JWT, malformed JWT, expired JWT, valid JWT) | **PASS** | Returned `401`, `401`, `401`, and `200` respectively |
| Auth Throttling Unit Test (stale user `lastActiveAt` = 5 min ago, 60 requests) | **PASS** | `60/60` requests passed auth; **1** conditional atomic `User.updateOne` triggered (`$lt: staleBefore`) |
| Messaging & Block/Privacy Equivalence | **PASS** | `GET /api/messages/unread-count` matched exact sum of `unreadCount` from `GET /api/messages/conversations` (`unreadMatchesConversations: true`) |
| Calls Sync Equivalence | **PASS** | `GET /api/calls/incoming-sync` matched legacy `/calls/incoming` + `/calls/group/active` (`syncMatchesLegacy: true`) |
| Habits & Alarms Endpoints (`GET /api/habits`, `GET /api/alarms`) | **PASS** | Both returned `200 OK` |

### Honestly Reported Untested Behavior (Requires Separate Verification / Production Approval)
- **Authorized `CRON_SECRET` end-to-end execution of `executeSchedulerTick()`:** Not triggered against the shared Atlas database to avoid sending real notifications/reminders to existing users.
- **Physical Android device E2E tests (Moto G06 Power `ZA223BKHL8`):** Device was disconnected; live two-account incoming calls, FCM push delivery, and Capacitor WebView polling reduction were not exercised on hardware.
- **Browser multi-tab / background-tab UI verification:** Polling reduction in `CallContext.tsx`, `MobileBottomNav.tsx`, and `AlarmManager.tsx` was verified via TypeScript compilation, Next.js production build, and backend endpoint equivalence, but not under a live multi-user browser load test.
- **Production Vercel deployment & `CRON_SECRET` env var setup:** Explicitly deferred pending user approval.

---

## 5. Remaining Risks & Pre-Deployment Prerequisite

1. **MANDATORY BEFORE DEPLOYING `cronRoutes.ts`:** Because `CRON_SECRET` is currently **not set** in Vercel production (`goreflexa-api`), deploying `cronRoutes.ts` without first adding a strong `CRON_SECRET` environment variable in Vercel Production will cause Vercel's scheduled cron job to fail closed with `503` (intentionally preventing public unauthenticated execution).
2. **Phase 2+ Scale Gaps Still Present (Out of Scope for Phase 1):**
   - No Redis (rate limiters `ipOtpTracker`/`ipAttempts` and SSE presence remain process-local).
   - Pusher, Cloudinary, and TURN remain unconfigured in production (`hasTurn: false`, GridFS active, SSE single-instance).
   - `backend/vercel.json` still runs cron once daily (`0 18 * * *`), and `processDueHabitReminders` remains non-atomic.
   - Group calls still use a client-side P2P mesh without an SFU.
3. **Database Scale Testing:** Query plans are now index-backed (`IXSCAN`, zero `COLLSCAN` / zero `SORT` on the optimized paths), but real p95 latencies under 100k+ documents and 1k–10k concurrent load still require a dedicated staging load test.
