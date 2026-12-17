# GoReflexa — Production Infrastructure Scale Readiness Report (Target: 1M Concurrent Users)

- **Audit Date:** 2026-12-03
- **Project Root:** `C:\Users\Hp\Desktop\GoReflexa-Recovered`
- **Production Targets Audited (Read-Only):**
  - Backend API: `https://api.goreflexa.com` (Vercel project `goreflexa-api`, team `thisisnithin99-4399`)
  - Frontend App: `https://app.goreflexa.com` (Vercel project `goreflexa-app`, team `thisisnithin99-4399`)
  - Android App: `com.goreflexa.app` (`frontend/android`)
- **Audit Mode:** Strictly read-only. Zero source/config modifications, zero package installs, zero deployments, zero secret values printed.

---

## Executive Verdict

**Current GoReflexa production architecture is NOT ready for 10,000+ concurrent users—let alone 1,000,000 concurrent users.** It is a functional early-stage MVP architecture built on Vercel Serverless Functions + a single MongoDB Atlas database, currently operating in **degraded fallback mode** across multiple subsystems because key external infrastructure services are either absent from the codebase or unconfigured in production:

- **Pusher is unconfigured in production** (both `goreflexa-api` and `goreflexa-app` lack Pusher env vars), forcing fallback to stateless-incompatible SSE + continuous HTTP polling (`~0.50 req/s` per idle visible user).
- **Cloudinary is unconfigured in production**, forcing 100% of images, voice notes, and videos into MongoDB Atlas GridFS served through Vercel serverless functions.
- **TURN is unconfigured in production** (`hasTurn: false`), leaving WebRTC calls on strict NAT / cellular CGNAT without relay fallback, and group calls use a client-side P2P mesh with no SFU.
- **Redis and Message Queues are not implemented**, leaving rate limits, presence, and AI deduplication in process-local RAM (`Map`/`Set`), while background cron runs once daily (`0 18 * * *`) on an **unauthenticated public endpoint** (`CRON_SECRET` is unset in production).
- **Every single authenticated API request performs a MongoDB write** (`User.findByIdAndUpdate(..., { lastActiveAt })` in `authenticate`), and **every 15 seconds per logged-in user triggers an unindexed `COLLSCAN` on `users`** (`User.find({ 'privacySettings.blockedUsers': userId })`).

---

## Status Classification Summary

### Implemented and Verified
- **MongoDB Atlas Connectivity & Serverless Pooling:** `connectDB` (`backend/src/config/db.ts`), per-request guard (`backend/src/server.ts`), 44 Mongoose models with 204 index declarations. Live `GET https://api.goreflexa.com/api/health` returned `200 OK`.
- **Firebase Admin Backend Initialization:** `initFirebaseAdmin` / `getFirebaseConfigStatus` (`backend/src/utils/firebaseAdmin.ts`), `FIREBASE_SERVICE_ACCOUNT` set in `goreflexa-api` production; verified live via `/api/notifications/diagnostic-status` (`projectId: "goreflexa-app-7e376"`, `status: "matched"`).
- **Android Firebase Configuration:** `frontend/android/app/google-services.json` present (`project_id: "goreflexa-app-7e376"`, `package_name: "com.goreflexa.app"`), `com.google.gms:google-services:4.4.2`, `firebase-messaging:24.0.1`, `GoReflexaFirebaseMessagingService.java`, `AndroidManifest.xml`; `:app:assembleDebug` compiled cleanly.
- **WebRTC Public STUN Configuration:** `getIceConfig` (`backend/src/controllers/callController.ts`); verified live via `GET /api/calls/ice-config` returning 4 public STUN servers (`hasTurn: false`).
- **Production Environment State Verified (Env Var Names Only via `vercel env ls production`):**
  - `goreflexa-app`: **0 env vars configured**.
  - `goreflexa-api`: **17 env vars configured** (`MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL`, `ADMIN_URL`, `CORS_ALLOWED_ORIGINS`, `ENFORCE_SUBSCRIPTION`, `VAPID_*`, `ADMIN_INVITATION_CODE`, `FIREBASE_SERVICE_ACCOUNT`, `SMTP_*`). Confirmed absence of `PUSHER_*`, `CLOUDINARY_*`, `TURN_*`, `CRON_SECRET`, `REDIS_*`.

### Implemented but Unverified
- **Firebase FCM End-to-End Physical Device Delivery & Token Sync:** `registerDeviceToken` (`backend/src/controllers/notificationController.ts`), `sendPushToUserDetailed` (`backend/src/utils/pushService.ts`), `sendNativePush` (`backend/src/utils/firebaseAdmin.ts`), `GoReflexaFirebaseMessagingService.onNewToken` / `onMessageReceived` (`frontend/android/.../GoReflexaFirebaseMessagingService.java`), `nativeNotifications.ts`. Physical device `ZA223BKHL8` was disconnected during audit.
- **1-to-1 WebRTC Audio/Video & In-Call Video Upgrade + Native Audio Routing:** `CallContext.tsx`, `callService.ts`, `callController.ts`, `CallAudioRouter.java`, `MainActivity.java`. Built and deployed, but live two-account physical-device E2E call remains untested.
- **WebRTC P2P Mesh Group Calls:** `groupCallController.ts`, `GroupCall.ts`, `reconcileGroupPeers` (`CallContext.tsx`).
- **MongoDB GridFS Media Upload & Range Streaming:** `uploadBufferToGridFS` (`gridfsStorage.ts`), `getFile` / `getFileMetadata` (`storageController.ts`). Selected in production because Cloudinary is unconfigured, but live upload/video-range benchmark was not executed.
- **Cloudinary & Pusher Code Paths:** Implemented in `cloudStorage.ts`, `realtimeEngine.ts`, `realtimeRoutes.ts`, and `realtimeClient.ts`, but **inactive in production** due to missing production env vars.
- **Vercel Cron Execution:** `backend/vercel.json` (`0 18 * * *` -> `/api/cron/habit-scheduler`), `handleCronJob` (`cronRoutes.ts`), `executeSchedulerTick` (`scheduler.ts`). Live cron execution logs not verified.

### Not Implemented
- **Redis** (no client library, no distributed cache, no distributed rate limiting, no cross-instance presence, no pub/sub adapter).
- **Message Queue / Async Workers** (no SQS, BullMQ, RabbitMQ, Kafka, or DLQ/retry workers).
- **Dedicated Stateful Realtime Gateway** (no Socket.IO, no `ws` WebSocket server, no multi-instance SSE fan-out).
- **Production TURN Relay Infrastructure** (optional env-var hook exists in `callController.ts`, but zero TURN credentials/servers are provisioned in production).
- **WebRTC SFU** (no LiveKit, mediasoup, Janus, Agora, or Twilio Video; group calls are pure client-side P2P mesh).
- **Direct-to-Object-Storage Presigned Uploads & CDN Video Transcoding (S3/R2 + CloudFront/Cloudflare Stream/HLS)** (no `@aws-sdk/client-s3`, no presigned URLs, no adaptive bitrate video pipeline).

---

## 1. MongoDB Atlas Assessment

### 1.1 Connection Pool Configuration
- **Implementation:** `connectDB` (`backend/src/config/db.ts:72-97`) uses Mongoose `^8.9.5` with module-level `cachedPromise` + `mongoose.connection.readyState === 1` reuse and pool options:
  - `maxPoolSize: 10`
  - `serverSelectionTimeoutMS: 10000`
  - `retryWrites: true`
  - `dbName: 'goreflexa'`
- **Serverless Connection Multiplication Bottleneck:** Every concurrent Vercel serverless function instance maintains its own Mongoose connection pool of up to `10` connections (`total_connections <= N_instances * 10`).
  - At **100** concurrent Vercel instances: up to **1,000** connections (exceeds Atlas M0 `500` limit; approaches M10 `1,500` limit).
  - At **500** concurrent Vercel instances: up to **5,000** connections (exceeds Atlas M30 `3,000` limit).
  - At **5,000+** concurrent instances (needed for 100k–1M concurrent users without pooling/gateways): **50,000+** connections (hits even M80/M140 connection limits and causes connection-storm CPU spikes on Atlas primaries during cold starts).

### 1.2 Index Coverage & Proven Slow Query Risks
While 44 models declare **204 indexes** (`backend/src/models/*`), deep inspection of hot query paths reveals **critical unindexed scans, N+1 loops, and write amplification**:

| Risk Severity | File & Function | Exact Query / Pattern | Scaling Failure Mechanism |
|---|---|---|---|
| **CRITICAL** | `backend/src/middleware/authMiddleware.ts` → `authenticate` (L32, L53) | `User.findById(decoded.id)` (non-`.lean()`) **+** `User.findByIdAndUpdate(user._id, { $set: { lastActiveAt: new Date() } }).exec()` | **Every single authenticated API request performs 1 full User read + 1 unthrottled MongoDB write** on the `users` collection. Under polling alone, this creates 500–500,000 writes/sec on a single primary! |
| **CRITICAL** | `backend/src/controllers/messageController.ts` → `getConversations` (L81); `socialController.ts` → `getBlockedUserIds` | `User.find({ 'privacySettings.blockedUsers': userId }).select('_id').lean()` | `privacySettings.blockedUsers` has **NO INDEX** in `backend/src/models/User.ts` (L346). Because `MobileBottomNav.tsx:81` polls `getConversations()` every **15 seconds per logged-in user**, this triggers a **full `users` `COLLSCAN` every 15s per user**. |
| **CRITICAL** | `backend/src/utils/scheduler.ts` → `executeSchedulerTick` (L379), `dispatchReminderNotifications` (L48), `dispatchWindowOpenedNotifications` (L141), `dispatchMidnightExpiryNotifications` (L182) | Unbounded `User.find({ isActive: true })` (no index on `isActive`, no cursor/pagination) + unbounded `Habit.find({ isArchived: false })` + sequential per-user `Notification.findOne({ user, 'metadata.reminderDate': ... })` | Loads all active users and habits into one serverless function's RAM, then runs N+1 sequential queries against unindexed nested `metadata.*` fields (`Notification.ts` only indexes `dedupeKey`, NOT `metadata.reminderDate`/`windowOpenDate`/`expiredDate`). Will OOM and time out well before 10k users. |
| **HIGH** | `backend/src/controllers/socialController.ts` → `getExplore` (L442-444), `messageController.ts` → `getMessages`/`searchMessages` (L396, L982), `adminController.ts` (L384-905) | Unanchored case-insensitive `$regex` (`$options: 'i'`) on `caption`, `hashtags`, `location`, `text`, `name`, `email`, `username` | Cannot use standard B-tree indexes; forces `COLLSCAN` across `posts`, `messages`, and `users` collections. Requires Atlas Search / OpenSearch / indexed text tokens. |
| **HIGH** | `backend/src/controllers/groupCallController.ts` → `getGroupCallState` (L536, L550) | Polled every **1s** per participant; reads entire `GroupCall` doc (including up to 400 `signals`) AND executes `GroupCall.updateOne({ $set: { 'participants.$.lastSeenAt': new Date() } })` | Creates 1 DB write/sec/participant + hot-document write lock contention on a single `GroupCall` document (amplified further by `sendGroupCallSignal` `$push` writes). |
| **HIGH** | `backend/src/utils/gridfsStorage.ts` & `storageController.ts` | Binary media chunks (`media.files`, `media.chunks`) stored in the same MongoDB Atlas cluster as OLTP collections | Large media reads/writes evict hot OLTP indexes (`users`, `messages`, `conversations`) from WiredTiger RAM cache, tanking API p99 latency. |
| **MEDIUM** | `backend/src/utils/notificationDispatcher.ts` → `dispatchNotification` (L74) | `Notification.countDocuments({ user: userId, isRead: false })` + extra `Notification.findById(...).populate(...)` on every dispatched notification | Unnecessary extra read/count per notification; at high messaging rates, `countDocuments` per message adds heavy index scan overhead. |
| **MEDIUM** | `backend/src/controllers/socialController.ts` → `getFeed` (L359, L365) | `Post.countDocuments(query)` + `.skip((page - 1) * limit)` | Offset pagination degrades linearly (`O(skip)`) and `countDocuments` over `$or` + `$in` (large friend lists) slows drastically at scale; must migrate to cursor-based pagination (`createdAt < cursor`). |

### 1.3 Scaling Bottlenecks
- Single MongoDB Atlas replica set primary has a hard ceiling on **sustained write IOPS** (especially with `authMiddleware` writing `lastActiveAt` on every request + `CallLog`/`GroupCall` signaling writes + GridFS chunks).
- Scaling to 1M concurrent users requires: eliminating per-request DB writes, removing GridFS from OLTP DB, moving ephemeral signaling/presence/rate-limits to Redis, adding missing indexes, offloading reads to read-replicas/caches, and eventually **sharding** high-write collections (`messages`, `notifications`, `habitcompletions`, `posts`, `calllogs`) on shard keys like `{ conversation: 1, createdAt: 1 }` or `{ user: 1 }`.

---

## 2. Redis Audit — Every In-Memory State & Coordination Structure

Redis is **`NOT IMPLEMENTED`** anywhere in the codebase. Below is every module-level in-memory state/coordination structure found in `backend/src` that breaks under multi-instance horizontal scaling:

| # | File & Line | Symbol | Current Role | Failure Mode Across Instances / Scale | Must Become Shared in Redis? |
|---|---|---|---|---|---|
| 1 | `backend/src/middleware/invitationRateLimiter.ts:9` | `ipAttempts` (`Map<string, RateLimitRecord>`) | Brute-force lockout (5 attempts / 15m) for admin invitations (`invitationRateLimiter`, `recordFailedInvitationAttempt`, `resetInvitationAttempts`) | Bypassed trivially across serverless instances; **unbounded memory growth** (never prunes expired keys on long-lived servers). | **YES** (Redis atomic `INCR` + `EXPIRE` / sliding window) |
| 2 | `backend/src/controllers/authController.ts:25` | `ipOtpTracker` (`Map<string, { count, resetAt }>`) | IP OTP abuse limiter (25 req / 15m) in `checkIpOtpRateLimit` | Bypassed across Vercel lambdas (enabling OTP email bombing/SMTP quota exhaustion); never prunes expired keys. | **YES** (Redis rate limiter per IP + per email/account) |
| 3 | `backend/src/utils/realtimeEngine.ts:35` | `clients` (`Map<string, Set<Response>>`) | Active SSE streams + online presence (`isUserOnline`, `getOnlineUserIds`, `sendToUser`, `broadcast`) | Strictly process-local. User connected to Instance A appears **offline** on Instance B and never receives events emitted by Instance B. | **YES** (Redis presence keys/sorted sets with TTL heartbeats + Redis Pub/Sub or NATS for multi-node gateway fan-out) |
| 4 | `backend/src/services/aiGoalService.ts:78-88` | `inFlightRequests` (`Set<string>`) & `healthState` | Prevents duplicate concurrent AI Goal Coach calls per user & tracks Gemini circuit-breaker state | Duplicate concurrent requests hitting different instances bypass the lock and double-bill AI APIs; circuit-breaker state diverges per container. | **YES** (Redis distributed lock `SET NX PX` + shared provider health flag) |
| 5 | `backend/src/utils/scheduler.ts:29-30` | `lastExecutedSlot` (`string`) & `schedulerInterval` | Local dev deduplication slot lock (`startScheduler`) | Not shared across cron/worker replicas. | **YES** (Replaced by distributed job queue / Redis lock) |

### Additional High-Impact State That Should Move to Redis at Scale
- **Auth User Snapshot Cache & Throttled `lastActiveAt`:** Cache `{ isActive, role }` in Redis (short TTL + invalidation on ban/role change) and buffer `lastActiveAt` in Redis (flushed to MongoDB every 5–15 minutes) to eliminate `~99%` of `users` read/write traffic in `authMiddleware.ts`.
- **Unread Notification / Conversation Counters & Blocked-User Sets:** Eliminate per-15s `getConversations` polling and `User.find({ 'privacySettings.blockedUsers': userId })` scans.
- **Ephemeral WebRTC Signaling & Call State Locks:** Move ringing/ICE candidate buffers and active-call busy locks out of MongoDB `CallLog`/`GroupCall` hot documents into Redis with short TTLs, persisting only final call metadata (`CallLog`) to MongoDB.

---

## 3. Pusher and SSE Analysis

### 3.1 Actual Production Configuration & Fallback Trace
- **Verified Production Env State (`vercel env ls production --scope thisisnithin99-4399`):**
  - `goreflexa-app`: **No environment variables configured** (`NEXT_PUBLIC_PUSHER_KEY` is unset).
  - `goreflexa-api`: **No `PUSHER_*` variables configured** (`PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER` are all unset).
- **Traced Runtime Path in Production:**
  1. Backend `backend/src/utils/realtimeEngine.ts` (L10–29): `pusherInstance` remains `null`. `POST /api/realtime/pusher/auth` (`backend/src/routes/realtimeRoutes.ts:37-43`) returns `503 Service Unavailable`.
  2. Frontend `frontend/src/utils/realtimeClient.ts` (L162–183): `isRealConfigValue(process.env.NEXT_PUBLIC_PUSHER_KEY)` evaluates to `false`, so **every client falls back to `connectSse()`** (`EventSource` to `https://api.goreflexa.com/api/realtime/events?token=...`).
  3. Backend `GET /api/realtime/events` (`realtimeRoutes.ts:13-34`) registers the HTTP `Response` in process-local `realtimeEngine.clients`. On Vercel (`process.env.VERCEL` truthy), `realtimeEngine.ts:39` disables the 20s heartbeat, and Vercel terminates long-lived serverless HTTP responses at function max duration, triggering frontend exponential reconnect loops (`realtimeClient.ts:127-137`).
  4. Because `POST /api/messages` or `POST /api/calls/initiate` lands on a *different* Vercel serverless instance than the recipient's SSE lambda, `realtimeEngine.sendToUser()` finds no local client and silently drops the SSE event.
  5. To mask this, the frontend runs continuous HTTP polling:
     - `CallContext.tsx:1656-1661, 1814-1821`: **2 requests every 5s** when idle (`getIncomingCalls` + `getActiveGroupCalls`) and **1 request every 1s** during calls (`getCallState` or `getGroupCallState`).
     - `MobileBottomNav.tsx:68-81`: **1 request every 15s** (`getConversations`, even when tab is hidden!).
     - `AlarmManager.tsx:119-123`: **1 request every 30s** (`fetchAlarms`).

### 3.2 Multi-Instance Safety Verdict
- **Can multiple server instances safely handle presence and realtime events today?** **NO.**
  - Presence (`GET /api/realtime/status/:userId`, `POST /api/realtime/batch-status`, `callController.ts:144`, `messageController.ts:117,326`) reads local RAM only (`realtimeEngine.isUserOnline()`), producing false "offline" states across instances.
  - Even if Pusher Channels were enabled via env vars, Pusher would restore multi-instance pub/sub for small-to-medium scale (~1k–30k concurrent), **NOT** presence accuracy (code uses `private-user-*` channels, not Pusher Presence channels, and still checks local `realtimeEngine.isUserOnline()`).
  - For **100k–1M concurrent users**, Pusher Channels pricing scales steeply per concurrent connection and per million messages; a **dedicated horizontally scaled WebSocket cluster** (Node/Go/Rust/Elixir or managed AWS API Gateway WebSockets / Ably / Centrifugo) backed by **Redis Pub/Sub / NATS** is required instead of Vercel serverless SSE or HTTP polling.

---

## 4. Background Jobs & Scheduler Audit

### 4.1 Current Implementation & Schedule
- **Vercel Cron (`backend/vercel.json:9-14`):** Invokes `/api/cron/habit-scheduler` on schedule `"0 18 * * *"` (**once daily at 18:00 UTC**).
- **Route Handler (`backend/src/routes/cronRoutes.ts:12-38`):** `handleCronJob` calls `executeSchedulerTick()` (`backend/src/utils/scheduler.ts:362-429`).
- **Local Dev Fallback (`backend/src/server.ts:105`, `scheduler.ts:431-475`):** `startScheduler()` runs `setInterval(..., 15000)` and hourly `generateAllUpcomingHabitReminders()` **only when `!process.env.VERCEL`**.

### 4.2 Critical Risks Found
1. **CRITICAL Security & Duplicate-Trigger Vulnerability (`CRON_SECRET` Unset in Production):**
   - `cronRoutes.ts:17-22` only validates `Authorization: Bearer <CRON_SECRET>` or `x-vercel-cron` **if `process.env.CRON_SECRET` is truthy**.
   - `vercel env ls production` confirmed **`CRON_SECRET` is NOT set** in `goreflexa-api`. Therefore, **`GET` and `POST https://api.goreflexa.com/api/cron/habit-scheduler` are publicly callable without authentication**, allowing anyone to trigger full-DB scans and race conditions on demand.
2. **Missed Jobs in Production:**
   - Schedule `"0 18 * * *"` runs only once/day (23:30 IST). Consequently:
     - User alarms (`processDueAlarms`) are missed by up to 24 hours server-side.
     - 1-hour / 30-minute `HabitReminder` pushes (`processDueHabitReminders`) are missed by up to 24 hours.
     - 5:00–5:50 PM reminders (`hour === 17`) and 12:00 AM midnight expiries (`hour === 0`) for `Asia/Kolkata` users **never match 23:30 IST** (`hour === 23`), so those notifications never fire via Vercel Cron!
     - `generateAllUpcomingHabitReminders()` (`habitReminderService.ts:353`) is **never called** by `executeSchedulerTick()`, so multi-day upcoming reminders are not regenerated on Vercel unless a habit is manually edited.
3. **Duplicate Execution & Non-Atomic Idempotency Risks:**
   - `processDueAlarms()` (`scheduler.ts:311-327`) properly uses atomic `Alarm.findOneAndUpdate(...)` claiming.
   - **HOWEVER**, `processDueHabitReminders()` (`habitReminderService.ts:266-346`) performs a non-atomic read (`HabitReminder.find({ status: 'pending', ... }).limit(50)`) → creates `Notification` → sends push → sets `reminder.status = 'sent'; await reminder.save()`. Two overlapping runs dispatch **duplicate notifications and pushes**.
   - `dispatchReminderNotifications`, `dispatchWindowOpenedNotifications`, and `dispatchMidnightExpiryNotifications` (`scheduler.ts:84-243`) perform non-atomic `Notification.findOne(...)` followed by `dispatchNotification(...)` without a unique DB index enforcing one notification per `(user, date, slot)`—vulnerable to duplicate sends under concurrent triggers.
4. **Hard Batch Caps, Timeout Risk, and Zero Retry/DLQ:**
   - `processDueAlarms` caps at `.limit(100)` (`scheduler.ts:266`) and `processDueHabitReminders` caps at `.limit(50)` (`habitReminderService.ts:273`) per tick—at 10k+ users, backlogs grow forever.
   - `executeSchedulerTick` loops sequentially through all users and all habits inside a single serverless HTTP execution window, with no cursor checkpointing, no dead-letter queue, and no retry backoff on transient FCM/SMTP/MongoDB failures.

---

## 5. Cloudinary and GridFS Audit

### 5.1 Upload & Retrieval Paths
- **Upload Pipeline:**
  1. `backend/src/config/multer.ts` buffers multipart files in Node RAM via `multer.memoryStorage()` (15 MB cap; accepts images, videos `video/mp4`/`webm`/`quicktime`/`ogg`, audio, PDFs/docs).
  2. Eight controllers (`authController.ts:864`, `profileController.ts:816,845`, `proofController.ts:122`, `messageController.ts:1148`, `socialController.ts:166`, `storyController.ts:29`, `communityController.ts:135,144,302,313,1173`, `adminController.ts:492`) call `uploadBufferToStorage()` (`backend/src/utils/cloudStorage.ts:51-102`).
  3. If `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are non-placeholder → streams to Cloudinary (`resource_type: isVideo ? 'video' : 'auto'`). Otherwise → writes to MongoDB GridFS bucket `media` via `uploadBufferToGridFS()` (`backend/src/utils/gridfsStorage.ts:36-77`), persisting `/api/storage/<objectId>`.
- **Retrieval Pipeline:**
  - Frontend `getMediaUrl()` (`frontend/src/utils/media.ts:33-48`) resolves `/api/storage/<id>` against `https://api.goreflexa.com`.
  - Backend `getFile()` (`backend/src/controllers/storageController.ts:10-108`) streams binary chunks from GridFS with `Accept-Ranges: bytes`, HTTP `206 Partial Content` range seeking, and `Cache-Control: public, max-age=31536000, immutable`.

### 5.2 Actual Provider Selected in Production
- **Verified via `vercel env ls production` on `goreflexa-api`:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are **ALL UNSET**.
- Therefore, **`isCloudinaryConfigured()` is `false` in production and 100% of production media is stored in and streamed from MongoDB Atlas GridFS through Vercel serverless functions.**

### 5.3 Storage, Bandwidth & Video Delivery Bottlenecks
1. **Vercel Serverless Payload Cap (~4.5 MB):** Standard Vercel serverless functions reject HTTP request bodies > 4.5 MB before Express/Multer runs, breaking 5–15 MB video proof/chat uploads despite Multer's 15 MB limit.
2. **Double-Billed Compute & Bandwidth:** Streaming every avatar, feed photo, voice note, and video range chunk through `GET /api/storage/:id` consumes Vercel serverless invocation duration + Vercel egress bandwidth **AND** MongoDB Atlas egress bandwidth + disk IOPS.
3. **Zero CDN Edge Caching / Zero Video Transcoding:** Raw user-uploaded videos (often unoptimized high-bitrate phone MP4s) are served as-is without HLS/DASH adaptive bitrate transcoding, thumbnail generation, or edge CDN shielding. At 10k+ active users viewing stories/feeds/proofs, GridFS + Vercel egress will saturate MongoDB IOPS and create severe egress costs.
4. **Target Architecture for 1M Scale:** Direct client uploads via short-lived presigned URLs to **Amazon S3 or Cloudflare R2** + **CloudFront / Cloudflare CDN** + async video transcoding queue (e.g., MediaConvert / Mux / Cloudflare Stream) emitting HLS manifests and WebP/AVIF thumbnails.

---

## 6. Firebase FCM Audit

### 6.1 Verified Backend & Android Configuration (Zero Secrets)
- **Backend (`backend/src/utils/firebaseAdmin.ts`):**
  - `EXPECTED_FIREBASE_PROJECT_ID = 'goreflexa-app-7e376'` (L24).
  - `FIREBASE_SERVICE_ACCOUNT` is present in `goreflexa-api` production env (`Secret`).
  - Live production `GET /api/notifications/diagnostic-status` confirmed: `isConfigured: true`, `projectId: "goreflexa-app-7e376"`, `isProjectMatched: true`, `status: "matched"`.
  - `sendNativePush` (L242–350+) uses `admin.messaging(app).sendEachForMulticast(message)` with high-priority data-only payloads (TTL 45s) for `incoming_call` / `call_cancelled`, and `pushService.ts:276-288` prunes invalid/expired tokens from `PushSubscription`.
- **Android (`frontend/android`):**
  - `frontend/android/app/google-services.json` verified present on disk with `project_id: "goreflexa-app-7e376"` and `package_name: "com.goreflexa.app"`.
  - `frontend/android/build.gradle`: `com.google.gms:google-services:4.4.2`, `firebaseMessagingVersion = '24.0.1'`.
  - `frontend/android/app/src/main/AndroidManifest.xml`: registers `GoReflexaFirebaseMessagingService`, removes duplicate Capacitor `MessagingService` (`tools:node="remove"`), declares `POST_NOTIFICATIONS`, `USE_FULL_SCREEN_INTENT`, `IncomingCallActivity`, and `CallActionReceiver`.

### 6.2 Still Requiring Physical-Device Testing (`ZA223BKHL8`)
- End-to-end live FCM delivery on Moto G06 Power (Android 15) across **foreground**, **background**, **swiped-away (killed)**, and **locked-screen** states.
- Live `GoReflexaFirebaseMessagingService.onNewToken` -> `POST /api/notifications/register-token` round-trip and token invalidation on logout (`unregisterDeviceToken`).
- Native `CallStyle` Accept/Decline action handling, `RingtonePlayerManager` audio focus/stop behavior, and `call_cancelled` remote dismissal latency.

### 6.3 Scale Considerations for FCM at 1M Users
- Per-user notifications (DMs, incoming calls) scale well via FCM once moved off blocking HTTP request paths into async workers.
- **Mass fan-out risk (e.g., 6:00 PM habit window for 1M users):** Inline sequential `for` loops calling `sendPushToUser` per user (`scheduler.ts`) cannot deliver 1M pushes within a single minute or serverless timeout. Requires async worker pools batching up to 500 FCM tokens per `sendEachForMulticast` call (or FCM Topic Messaging where payload is identical) with exponential backoff on `429` / `5xx` responses.

---

## 7. WebRTC Scaling Audit

### 7.1 STUN / TURN Production State
- **STUN (`backend/src/controllers/callController.ts:28-36`):** 4 public STUN servers (`stun.l.google.com:19302`, `stun1`, `stun2`, `stun.cloudflare.com:3478`). Verified live via `GET https://api.goreflexa.com/api/calls/ice-config`.
- **TURN (`callController.ts:38-54`):** Optional env-var parsing for `TURN_URLS`/`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`/`TURN_PASSWORD`.
  - **Production Confirmation:** `vercel env ls production` on `goreflexa-api` confirmed **zero `TURN_*` env vars exist**, matching live `/api/calls/ice-config` returning **`hasTurn: false`**.
  - **Risk:** Industry telecom experience shows a non-trivial percentage of mobile-to-mobile and corporate-Wi-Fi calls sit behind symmetric NAT / CGNAT where STUN fails completely; without TURN-UDP + TURN-TLS (port 443), these calls fail to connect. Note also that static TURN credentials in env vars should be replaced by **time-limited HMAC ephemeral credentials (RFC 5766 / Coturn `use-auth-secret`)** to prevent credential theft/relay abuse.

### 7.2 P2P Mesh Scaling Limits (`CallContext.tsx` & `groupCallController.ts`)
- **Topology (`CallContext.tsx:347, 1215-1270`):** `reconcileGroupPeers` creates a full peer-to-peer mesh (`groupPeersRef: Map<string, RTCPeerConnection>`).
- **Mathematical Growth for `N` Participants in One Room:**
  - Peer connections per client: `N - 1`
  - Total peer connections in room: `N * (N - 1) / 2`
  - Client uplink video encoders/bandwidth: `(N - 1) * bitrate` (e.g., at 720p ~1.5 Mbps, `N = 5` requires ~6 Mbps sustained uplink + 4 concurrent video encoders + 4 decoders; `N = 8` requires ~10.5 Mbps uplink + 7 encoders/decoders).
  - **Practical Mobile WebView Ceiling:** Typically degrades sharply beyond **3–4 video participants** (audio-only mesh degrades around 6–8) due to mobile CPU/thermal throttling, uplink congestion, and Android WebView memory limits.
- **Signaling Buffer Overflow Bug (`backend/src/controllers/groupCallController.ts:17, 495-503`):**
  - `GroupCall.signals` slices to the last `MAX_SIGNALS_STORED = 400` entries across the entire room.
  - With `N = 8` participants (`28` peer pairs), ICE trickling (~15–25 candidates + SDP offer/answer per pair) generates **420–700+ signals** during room join, silently evicting unread ICE/SDP signals before 1-second pollers fetch them!

### 7.3 Minimum SFU Migration Requirements
To support reliable multi-party calls and scale toward 1M concurrent users:
1. **SFU Media Cluster (LiveKit, mediasoup, or managed LiveKit Cloud):** Dedicated stateful compute nodes (cannot run on Vercel serverless) deployed across multiple geographic regions with UDP port ranges + TCP/TLS fallback.
2. **Geo-Distributed TURN-TLS (Port 443) + Ephemeral Credentials:** Coturn or integrated SFU TURN relays using short-lived HMAC credentials.
3. **WebSocket SFU Signaling:** Replace `GroupCall.signals` MongoDB polling (`getGroupCallState` 1s loop) with persistent WebSocket signaling directly to the SFU cluster.
4. **Simulcast / SVC & Active Speaker Switching:** Publish 1 multi-layer uplink stream per client (`180p` / `360p` / `720p`) so the SFU forwards only appropriate layers for visible tiles, reducing client uplink from `O(N)` to `O(1)`.
5. **Backend Token Minting & Webhook Lifecycle Sync:** Backend mints short-lived room JWTs (verifying accepted friendship / Huddle membership), and SFU webhooks (`participant_joined`, `participant_left`, `room_finished`) persist call logs to MongoDB.

---

## 8. Capacity & Bottleneck Analysis (1k, 10k, 100k, 1M Concurrent Users)

### 8.1 Workload Definitions (Distinct Concurrency Dimensions)
Capacity estimates MUST separate four distinct user states (exact ratios for GoReflexa are **UNKNOWN — require production analytics / load testing**):
- **Connected Users (`C`):** Authenticated clients with app/tab open maintaining realtime channel + background sync loops.
- **Active Users (`A`):** Subset of `C` actively browsing feeds, profiles, habits, notifications, or uploading proofs/media.
- **Messaging Users (`M`):** Subset of `A` actively sending/receiving direct/community messages and typing indicators.
- **Simultaneous Video Participants (`V`):** Subset of `A` actively in 1:1 or group WebRTC video/audio sessions.

### 8.2 Exact Code-Derived Baseline Load (Current Architecture — Before Any User Action)
Derived strictly from inspected polling loops (`CallContext.tsx:1815`, `MobileBottomNav.tsx:81`, `AlarmManager.tsx:123`) and `authMiddleware.ts:32,53`:
- **Per Visible Idle Connected User (`C`):**
  - `0.40 req/s` (`GET /api/calls/incoming` + `GET /api/calls/group/active` every 5s)
  - `+ 0.067 req/s` (`GET /api/messages/conversations` every 15s — **includes 1 unindexed `users` `COLLSCAN`**)
  - `+ 0.033 req/s` (`GET /api/alarms` every 30s)
  - **= `0.50 HTTP req/s` per idle connected user** → **`0.50` MongoDB `users` writes/sec** (`lastActiveAt`) + **`~1.5+` DB reads/sec** + **`0.067` `users` `COLLSCAN`/sec** per idle user!
- **Per Simultaneous Call Participant (`V`):**
  - `1.00 HTTP req/s` (`GET /api/calls/:callId` or `GET /api/calls/group/:roomId/state` every 1s)
  - Group call adds **2 MongoDB writes/sec/participant** (`authMiddleware` + `GroupCall.updateOne(lastSeenAt)`), plus SDP/ICE writes.

### 8.3 Bottleneck Matrix by Scale Tier (Current Architecture As-Is)

| Scale Tier (Connected Users `C`) | Baseline Idle Polling Alone (`0.50 req/s × C`) | Baseline `users` Writes/s (`authMiddleware`) | Unindexed `users` `COLLSCAN`/s (`getConversations`) | First Component to Break (Current Architecture) | Unknowns Requiring Load Tests |
|---|---|---|---|---|---|
| **1,000 Connected** *(e.g., ~200–300 active, ~50–100 messaging, ~20–50 video — illustrative only)* | **~500 req/s** *(plus active/messaging/video traffic)* | **~500 writes/s** | **~67 `COLLSCAN`/s** | 1. **MongoDB Atlas CPU** if `users` collection > 50k docs due to 67 `COLLSCAN`/s + 500 `users` writes/s.<br>2. **Vercel serverless cold starts & MongoDB connection pool** (`N × 10`).<br>3. **Unreliable SSE / missing TURN** causing dropped calls on mobile CGNAT.<br>4. **GridFS video streaming** contending with OLTP RAM.<br>5. **Public `/api/cron/habit-scheduler`** DoS risk & missed alarms. | Actual Atlas cluster tier (M0/M10/M30?), total `users` doc count, actual Vercel plan concurrency limit, p95 query latency under 500 req/s. |
| **10,000 Connected** | **~5,000 req/s** | **~5,000 writes/s** | **~667 `COLLSCAN`/s** | 1. **Total MongoDB Atlas collapse** from 667 `COLLSCAN`/s + 5,000 `users` writes/s + serverless connection exhaustion.<br>2. **Vercel Serverless concurrency & bandwidth limits** breached by polling + GridFS media streaming.<br>3. **`executeSchedulerTick` OOM / timeout** loading all habits & users.<br>4. **Messaging latency & presence completely broken** without multi-instance realtime.<br>5. **Group video calls fail** > 3–4 participants on mobile mesh & drop signals at 400 cap. | Real ratio of `A/C`, `M/C`, `V/C`; average media size & daily upload volume; average friend count per user (affects `$in` feed/conversation queries). |
| **100,000 Connected** | **~50,000 req/s** *(impossible on current polling model)* | **~50,000 writes/s** | **~6,667 `COLLSCAN`/s** | **Architecturally impossible on current stack.** Requires full architectural shift before reaching this tier: eliminate polling via stateful WebSocket gateways + Redis, move API off Vercel Serverless onto autoscaled containers/Kubernetes, externalize media to S3/R2 + CDN, offload async jobs to BullMQ/SQS workers, deploy regional SFU + TURN cluster, and add MongoDB read replicas + Redis caching. | Peak concurrency burst factor (e.g., 6:00 PM IST habit proof upload spike), % of calls requiring TURN relay, regional user distribution, message payload size & fan-out per community/huddle. |
| **1,000,000 Connected** | **~500,000 req/s** *(if polling not removed)* | **~500,000 writes/s** | **~66,667 `COLLSCAN`/s** | **Requires multi-region distributed architecture:**<br>- **Edge/Realtime:** 20–50+ dedicated WebSocket gateway nodes (e.g., 20k–50k conns/node) + sharded Redis Cluster / NATS JetStream.<br>- **Database:** Sharded MongoDB Atlas cluster (e.g., sharded `messages`, `notifications`, `posts`, `habitcompletions`) + Redis read/write-behind cache.<br>- **Media:** Direct S3/R2 presigned uploads + global CDN + async HLS transcoding.<br>- **Jobs/Push:** Partitioned Kafka/SQS/BullMQ worker fleet + FCM batching.<br>- **Video:** Multi-region autoscaled SFU fleet (LiveKit/mediasoup) + global Anycast/geo-routed TURN-TLS. *(Note: Even 1% simultaneous video = 10,000 video participants, requiring dozens of high-NIC SFU media servers and substantial egress capacity.)* | Exact `A/C`, `M/C`, `V/C` ratios at 1M; 6:00 PM IST proof-upload burst concurrency; average video call duration & resolution; Huddle/community max member fan-out size; SLA/multi-region failover requirements. |

---

## Critical Risks (Prioritized)

1. **Unauthenticated Public Cron Endpoint (`CRON_SECRET` unset in production):** `GET/POST https://api.goreflexa.com/api/cron/habit-scheduler` has zero auth protection in production (`cronRoutes.ts:17`), exposing a trivial unauthenticated DoS and duplicate-notification vector.
2. **Per-Request MongoDB Write + 15s Unindexed `users` `COLLSCAN` Polling Storm:** `authenticate` (`authMiddleware.ts:53`) + `MobileBottomNav.tsx:81` (`getConversations` → `messageController.ts:81`) + `CallContext.tsx:1815` create severe write amplification and full collection scans even for completely idle users.
3. **Production Media Stored in OLTP MongoDB GridFS (Cloudinary Unconfigured):** All binary files share primary DB storage/RAM/IOPS and stream through Vercel serverless functions, with a ~4.5 MB Vercel upload ceiling blocking larger videos.
4. **No Production Multi-Instance Realtime (Pusher Unconfigured) & No Redis:** SSE fails across serverless instances; presence and OTP/invitation rate limiters (`ipOtpTracker`, `ipAttempts`, `inFlightRequests`) are local-RAM only and bypassable.
5. **No Production TURN Relay (`hasTurn: false`) & P2P Mesh + 400-Signal Cap:** Calls across strict NAT/cellular networks fail; group video calls cannot scale past ~3–4 mobile participants and silently drop signaling messages above 400 signals.
6. **Broken Production Background Job Scheduling & Non-Atomic Reminders:** Daily-only cron (`0 18 * * *`) misses alarms, 5 PM reminders, midnight expiries, and upcoming reminder generation; `processDueHabitReminders` lacks atomic claim locking.

---

## Recommended Implementation Order

### Phase 0 — Immediate Hardening (Zero/Minimal Infrastructure Spend — Fixes 0→1k Stability)
1. Set `CRON_SECRET` in production `goreflexa-api` and require it strictly (fail closed if unset in production).
2. Add missing MongoDB indexes (`User`: `privacySettings.blockedUsers`, `isActive`; `Notification`: compound dedupe indexes; `ProofSubmission` / `Habit` query patterns).
3. Throttle `lastActiveAt` updates in `authMiddleware.ts` (e.g., update only if > 5 minutes stale, or move to Redis) and switch `authenticate` user lookup to `.lean()` with minimal field projection.
4. Make `processDueHabitReminders` atomic (`findOneAndUpdate` claiming `status: 'pending' -> 'processing'`).
5. Eliminate hidden-tab polling in `MobileBottomNav.tsx` and stop calling full `getConversations()` just to count unread messages (use a lightweight unread-count endpoint + realtime delta updates).
6. Provision production TURN credentials (with ephemeral HMAC auth) and complete physical-device FCM/WebRTC verification on Moto G06 Power (`ZA223BKHL8`).

### Phase 1 — Production External Services & Eliminating Polling (1k → 10k Concurrent)
1. Deploy **Redis** (e.g., Upstash / managed Redis Enterprise / ElastiCache) and migrate `ipOtpTracker`, `ipAttempts`, `inFlightRequests`, `healthState`, presence heartbeats, auth session cache, and unread counters.
2. Migrate media storage off GridFS to **S3 / Cloudflare R2 + CDN** (or enable Cloudinary short-term) with **presigned direct uploads** to bypass Vercel's 4.5 MB limit and protect MongoDB IOPS.
3. Enable a real **multi-instance realtime transport** (Pusher Channels as a rapid bridge for < 10k concurrent, or deploy dedicated WebSocket gateway nodes early) and disable idle 5s/15s/30s HTTP polling when connected.
4. Replace once-daily Vercel Cron with a **durable job queue & worker service** (BullMQ on Redis or AWS SQS + EventBridge Scheduler) with cursor-batched processing, atomic idempotency, retries, and DLQ.

### Phase 2 — Stateful Compute & SFU Migration (10k → 100k Concurrent)
1. Move backend API from Vercel Serverless Functions to **containerized autoscaling compute** (ECS / Kubernetes / Fly.io / Railway / GKE) to keep stable, bounded Mongoose connection pools, eliminate cold starts, and run persistent WebSocket gateways.
2. Deploy **dedicated horizontally scaled WebSocket gateway tier** + Redis Pub/Sub / NATS for messaging, presence, and WebRTC signaling (replacing Pusher before Pusher costs spike).
3. Deploy **SFU cluster** (LiveKit or mediasoup) + geo-distributed **TURN-TLS** for group calls (and optional media relay), removing MongoDB `GroupCall.signals` polling.
4. Replace unanchored `$regex` queries with **MongoDB Atlas Search** (or OpenSearch), convert offset pagination (`.skip()`) to cursor pagination, and route read-heavy feeds/profiles to MongoDB read replicas + Redis cache.
5. Add async video transcoding (HLS/DASH + thumbnail generation) behind CDN.

### Phase 3 — Multi-Region & Sharded Scale (100k → 1M Concurrent)
1. **Shard MongoDB Atlas** on high-volume collections (`messages`, `notifications`, `posts`, `habitcompletions`, `calllogs`) and separate analytics/audit workloads.
2. **Sharded Redis Cluster / NATS JetStream** for cross-node WebSocket routing across 20–50+ gateway instances.
3. **Multi-region SFU + TURN fleet** with geo-DNS routing and autoscaling on active media tracks/NIC utilization.
4. **Partitioned async push/notification worker fleet** (Kafka/SQS) specifically sized for bursty timezone events (e.g., 6:00 PM IST habit window across hundreds of thousands of users simultaneously).

---

## Expected Cost Categories (Scaling to 1M Concurrent)

*(Exact dollar spend depends on load-test benchmarks and real `A/C`, `M/C`, `V/C` ratios; do not purchase reserved capacity before benchmarking.)*

1. **Compute & Realtime Gateways:** Autoscaled API containers + dedicated WebSocket connection gateway fleet (CPU/RAM sized for open TLS sockets + TLS termination load balancers).
2. **Database (MongoDB Atlas):** Dedicated clusters moving from single replica set → high-IOPS NVMe replicas → multi-shard cluster + Atlas Search nodes + backup storage + cross-AZ network transfer.
3. **In-Memory Data / Pub-Sub (Redis / NATS):** High-availability clustered Redis for presence, rate limiting, caching, locks, and pub/sub fan-out.
4. **Object Storage, Video Transcoding & CDN Egress:** S3/R2 storage + CDN bandwidth egress (typically one of the largest variable costs for social/video-proof apps) + per-minute video transcoding (MediaConvert / Mux / Cloudflare Stream).
5. **WebRTC Media Infrastructure (SFU + TURN):** Compute + **high-volume UDP/TCP media egress bandwidth** (generally the single highest per-user variable cost for simultaneous video participants).
6. **Message Queues & Background Workers:** Managed queue operations (SQS / MSK / Redis BullMQ) + worker compute for cron/habit reminders, push fan-out, and media processing.
7. **Transactional Communications:** Transactional email provider (SES / Postmark / Resend — Gmail SMTP will hit daily sending limits immediately at scale) + FCM (free transport, worker compute cost only).
8. **Observability & Load Testing:** Metrics/APM (Prometheus/Grafana/Datadog/OpenTelemetry), structured log aggregation, error tracking, and synthetic load-test runners.

---

## Required Benchmarks Before Purchasing Infrastructure

Do **not** commit to high-tier Atlas clusters, SFU fleets, or reserved compute until these controlled benchmarks are executed and recorded:

1. **MongoDB Query Explain & Hot-Path Benchmark:**
   - Run `.explain("executionStats")` on `getConversations`, `getFeed`, `getExplore`, `getIncomingCalls`, `getCallState`, `getGroupCallState`, `authenticate`, and `executeSchedulerTick` against a synthetic dataset (e.g., 100k users, 1M messages, 500k habits/posts) to verify zero `COLLSCAN`s and measure exact IOPS/RAM per 1,000 req/s.
2. **API & Connection Pool Stress Test (k6 / Artillery / Locust):**
   - Measure p50/p95/p99 latency, error rate, serverless cold-start rate, and Atlas active connection count at **1k**, **5k**, and **10k** simulated concurrent users (distinguishing idle connected vs. active vs. messaging traffic).
3. **WebSocket Gateway Fan-Out Benchmark:**
   - Benchmark max concurrent TLS WebSocket connections per gateway node (RAM/CPU per 10k sockets) and cross-node pub/sub delivery latency under simulated Huddle/DM message bursts.
4. **6:00 PM IST Habit Proof & Reminder Burst Simulation:**
   - Simulate synchronized timezone spike (simultaneous reminder push fan-out + concurrent photo/video proof uploads + feed reads) to measure queue depth, FCM throughput, and upload egress saturation.
5. **Media Upload & Video Streaming Benchmark:**
   - Benchmark direct presigned uploads (1 MB photo, 10–50 MB video) and CDN cache-hit ratio vs. origin egress for GridFS vs. S3/R2 + CDN.
6. **WebRTC Real-Network & SFU Load Benchmark:**
   - Measure real-world TURN relay percentage (Wi-Fi vs. 4G/5G CGNAT on physical Android devices including Moto G06 Power), SFU CPU/NIC bandwidth per 100 concurrent 720p simulcast streams, and P2P vs. SFU break-even cost per participant-minute.
7. **Production Telemetry Baseline:**
   - Instrument actual `Connected : Active : Messaging : Video` ratios, average message rate/user, average upload size/user/day, and peak-to-average traffic ratio so 100k and 1M projections use real GoReflexa user behavior instead of guesses.
