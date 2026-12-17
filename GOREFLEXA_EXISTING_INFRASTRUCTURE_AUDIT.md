# GoReflexa – Existing Infrastructure Implementation Audit

- **Audit Date:** 2026-12-03
- **Audited Workspace:** `C:\Users\Hp\Desktop\GoReflexa-Recovered`
- **Production Targets Inspected (Read-Only):** `https://api.goreflexa.com`, `https://app.goreflexa.com`, Android package `com.goreflexa.app`
- **Audit Mode:** Strictly read-only (no project source files modified, no packages installed, no environment variables or production settings changed, no secrets printed).

---

## Classification Legend

Every infrastructure service and sub-component in this report is classified using strictly one of the following four labels:

- **`IMPLEMENTED AND VERIFIED`** — Code is implemented, wired in production/build configuration, and runtime behavior was directly verified.
- **`IMPLEMENTED BUT NOT VERIFIED`** — Full implementation exists in source code, but live production runtime behavior or production credentials/E2E delivery was not directly verified in this audit.
- **`CONFIGURED ONLY`** — Configuration or hooks exist without an active end-to-end runtime implementation.
- **`NOT IMPLEMENTED`** — Neither installed nor implemented in the codebase (or not provisioned in production).

---

## Executive Summary Table

| # | Infrastructure Area | Component / Provider | Status | Primary Evidence |
|---|---|---|---|---|
| 1 | **MongoDB Atlas** | Mongoose connection, pooling (`maxPoolSize: 10`), 44 models, 204+ indexes | **`IMPLEMENTED AND VERIFIED`** | `backend/src/config/db.ts`, `backend/src/server.ts`, `backend/src/models/*`, live `GET /api/health` (`200 OK`) |
| 2 | **Redis** | Redis client, cache, presence store, Pub/Sub, Socket.IO adapter | **`NOT IMPLEMENTED`** | Zero Redis packages in `package.json`; 0 source references; in-memory `Map` used instead |
| 3 | **Message Queue** | SQS / BullMQ / RabbitMQ / brokered async workers | **`NOT IMPLEMENTED`** | Zero queue packages in `package.json`; 0 producers/consumers |
| 3b | **Background Jobs** | Vercel Cron (`/api/cron/habit-scheduler`) + MongoDB deduplication | **`IMPLEMENTED BUT NOT VERIFIED`** | `backend/vercel.json`, `backend/src/routes/cronRoutes.ts`, `backend/src/utils/scheduler.ts` |
| 4 | **Object Storage** | Cloudinary (`cloudinary ^2.11.0`) | **`IMPLEMENTED BUT NOT VERIFIED`** | `backend/src/utils/cloudStorage.ts` (auto-falls back to GridFS if env vars unset/placeholder) |
| 4b | **Object Storage** | MongoDB GridFS fallback + HTTP Range streaming (`/api/storage/:id`) | **`IMPLEMENTED BUT NOT VERIFIED`** | `backend/src/utils/gridfsStorage.ts`, `backend/src/controllers/storageController.ts`, `backend/src/config/multer.ts` |
| 4c | **Object Storage** | Amazon S3 (`@aws-sdk/client-s3`) | **`NOT IMPLEMENTED`** | Not installed; mentioned only in a migration doc comment |
| 5 | **Firebase FCM** | Firebase Admin backend initialization (`goreflexa-app-7e376`) | **`IMPLEMENTED AND VERIFIED`** | `backend/src/utils/firebaseAdmin.ts`, verified live via `/api/notifications/diagnostic-status` (`matched`) |
| 5b | **Firebase FCM** | Android Firebase config (`google-services.json`, `firebase-messaging`, Manifest) | **`IMPLEMENTED AND VERIFIED`** | `frontend/android/app/google-services.json` (`goreflexa-app-7e376` / `com.goreflexa.app`), `build.gradle`, `AndroidManifest.xml` |
| 5c | **Firebase FCM** | Token registration & native/web push delivery E2E | **`IMPLEMENTED BUT NOT VERIFIED`** | `notificationController.ts`, `pushService.ts`, `GoReflexaFirebaseMessagingService.java`, `nativeNotifications.ts` (physical device `ZA223BKHL8` disconnected) |
| 6 | **WebRTC** | 1-to-1 Audio/Video + in-call video upgrade + native audio routing | **`IMPLEMENTED BUT NOT VERIFIED`** | `frontend/src/context/CallContext.tsx`, `backend/src/controllers/callController.ts`, `CallAudioRouter.java` (E2E device test pending) |
| 6b | **WebRTC** | Group Calls (client-side P2P WebRTC mesh) | **`IMPLEMENTED BUT NOT VERIFIED`** | `backend/src/controllers/groupCallController.ts`, `backend/src/models/GroupCall.ts`, `CallContext.tsx` |
| 6c | **WebRTC** | Signaling (Hybrid REST + Realtime + MongoDB polling) | **`IMPLEMENTED BUT NOT VERIFIED`** | `backend/src/routes/callRoutes.ts`, `CallLog.ts`, `GroupCall.ts` |
| 6d | **WebRTC** | STUN servers | **`IMPLEMENTED AND VERIFIED`** | `callController.ts:28-36`, verified live via `GET /api/calls/ice-config` (4 public STUN servers) |
| 6e | **WebRTC** | TURN relay server | **`CONFIGURED ONLY`** *(env hook in code; `NOT IMPLEMENTED` in production)* | `callController.ts:38-54`; live production `/api/calls/ice-config` returned `hasTurn: false` |
| 6f | **WebRTC** | SFU (LiveKit / mediasoup / Janus / Agora / Twilio) | **`NOT IMPLEMENTED`** | Zero SFU packages or code; group calls use P2P mesh only |
| 7 | **Realtime** | Socket.IO / raw WebSocket server | **`NOT IMPLEMENTED`** | Zero `socket.io`, `socket.io-client`, or `ws` packages/code |
| 7b | **Realtime** | Pusher Channels (managed serverless multi-instance pub/sub) | **`IMPLEMENTED BUT NOT VERIFIED`** | `pusher ^5.3.4`, `pusher-js ^8.6.0`, `realtimeEngine.ts`, `realtimeRoutes.ts`, `realtimeClient.ts` |
| 7c | **Realtime** | Authenticated SSE (`EventSource`) single-instance fallback | **`IMPLEMENTED BUT NOT VERIFIED`** | `GET /api/realtime/events`, in-memory `Map<string, Set<Response>>` in `realtimeEngine.ts` (no multi-instance support) |

---

## Detailed Area-by-Area Findings

### 1. MongoDB Atlas — **`IMPLEMENTED AND VERIFIED`**

- **Installed Package:** `mongoose: ^8.9.5` in `backend/package.json`.
- **Connection Configuration (`backend/src/config/db.ts`):**
  - `getCleanMongoUri()` (lines 29–68) reads `process.env.MONGODB_URI` (local fallback `mongodb://127.0.0.1:27017/goreflexa`), normalizes credentials (including unencoded `@`), ensures database path `/goreflexa`, and sets public DNS resolvers (`8.8.8.8`, `1.1.1.1`) for SRV lookup resilience (lines 4–9).
  - `maskMongoUri()` (lines 17–24) redacts passwords from all diagnostic logs.
  - Serverless request guard in `backend/src/server.ts` (lines 88–98) runs `await connectDB()` on every non-OPTIONS HTTP request before routing.
- **Connection Pooling (`backend/src/config/db.ts`, lines 70–96):**
  - Uses module-scoped `cachedPromise` and `mongoose.connection.readyState === 1` fast-path reuse for Vercel serverless warm invocations.
  - Pool configuration: `{ dbName: 'goreflexa', serverSelectionTimeoutMS: 10000, maxPoolSize: 10, retryWrites: true }`.
- **Actual Database Usage:**
  - **44 Mongoose models** in `backend/src/models/` actively used across **23 controllers** (authentication/users, habits, completions, reminders, proof submissions, messaging, conversations, 1-to-1 calls, group calls, push subscriptions, notifications, communities/huddles, posts, stories, alarms, AI goal coach, payments, admin audit logs).
  - **Live Production Verification:** `GET https://api.goreflexa.com/api/health` returned `200 OK` (`{"status":"healthy","app":"GoReflexa API Server"}`) after executing the `connectDB()` middleware, confirming live MongoDB Atlas connectivity in production.
- **Indexes:**
  - **204 index declarations** (`index: true`, `unique: true`, and explicit compound `.index(...)` definitions) verified across `backend/src/models/`. Notable compound/unique indexes:
    - `CallLog.ts`: `{ caller: 1, createdAt: -1 }`, `{ receiver: 1, createdAt: -1 }`, `{ status: 1, createdAt: -1 }`
    - `GroupCall.ts`: unique `roomId`, `{ status: 1, invitedUsers: 1, updatedAt: -1 }`
    - `Message.ts`: `{ conversation: 1, createdAt: 1 }`, `{ receiver: 1, isRead: 1 }`
    - `Conversation.ts`: `{ participants: 1 }`, `{ updatedAt: -1 }`
    - `Notification.ts`: `{ user: 1, isRead: 1, createdAt: -1 }`, `{ user: 1, dedupeKey: 1, createdAt: -1 }`
    - `PushSubscription.ts`: `user`, `deviceToken`, `{ user: 1, endpoint: 1 }`
    - `HabitCompletion.ts`: unique `{ habit: 1, date: 1 }`, `{ user: 1, date: 1 }`
    - `HabitReminder.ts`: unique dedupe key, `{ status: 1, scheduledTime: 1 }`, `{ habit: 1, occurrenceDate: 1 }`, `{ user: 1, occurrenceDate: 1 }`
    - `Alarm.ts`: `{ user: 1, scheduledAt: 1 }`, `{ isEnabled: 1, scheduledAt: 1 }`
    - `CommunityMember.ts`: unique `{ community: 1, user: 1 }`; `Follow.ts`: unique `{ follower: 1, following: 1 }`; `FriendRequest.ts`: `{ sender: 1, receiver: 1 }`, `{ receiver: 1, status: 1 }`, `{ sender: 1, status: 1 }`.

---

### 2. Redis — **`NOT IMPLEMENTED`**

- **Installed Packages:** None. Neither `backend/package.json` nor `frontend/package.json` contains `redis`, `ioredis`, `@upstash/redis`, or `@socket.io/redis-adapter`.
- **Actual Redis Connection:** None (0 references across `backend/src` and `frontend/src`).
- **Cache & Rate Limiting Implementation (Current Non-Redis Substitute):**
  - No distributed cache exists.
  - Rate limiting (`backend/src/middleware/invitationRateLimiter.ts`, line 9) uses a single-process in-memory `const ipAttempts = new Map<string, RateLimitRecord>()` shared by `authRoutes.ts`, `authController.ts`, and `adminInvitationRoutes.ts`. On Vercel serverless, this state resets on cold starts and is not shared across concurrent instances.
- **Presence Implementation (Current Non-Redis Substitute):**
  - `backend/src/utils/realtimeEngine.ts` (lines 35, 82–89) tracks online users in a local in-memory SSE map: `private clients: Map<string, Set<Response>> = new Map()`.
  - Queried by `backend/src/routes/realtimeRoutes.ts` (`GET /api/realtime/status/:userId`, `POST /api/realtime/batch-status`), `callController.ts` (line 144), `messageController.ts` (lines 117, 326), and `profileController.ts` (lines 242–246, which adds a MongoDB recent-activity fallback).
  - `GroupCall.ts` (line 56) and `groupCallController.ts` persist per-participant `lastSeenAt` timestamps in MongoDB.
  - **Limitation:** In-memory SSE presence is single-instance only and does not reflect online state across Vercel serverless invocations or Pusher-only clients.
- **Pub/Sub or Socket.IO Adapter:** None (`NOT IMPLEMENTED`).

---

### 3. Message Queue — **`NOT IMPLEMENTED`** *(Background Jobs via Vercel Cron: **`IMPLEMENTED BUT NOT VERIFIED`**)*

- **SQS / BullMQ / RabbitMQ / Other Queue:** **`NOT IMPLEMENTED`**.
  - Zero queue libraries (`bullmq`, `bull`, `amqplib`, `@aws-sdk/client-sqs`, `kafkajs`, `pg-boss`) in `backend/package.json`.
  - Zero queue producers, consumers, or background worker processes in `backend/src`.
  - Email OTPs, push notifications, and call events are dispatched inline inside Express route/cron execution rather than through durable retry queues.
- **Existing Background Job Mechanism (Vercel Cron + MongoDB Scheduler — `IMPLEMENTED BUT NOT VERIFIED`):**
  - `backend/vercel.json` (lines 9–14) defines one Vercel Cron trigger:
    - Path: `/api/cron/habit-scheduler`
    - Schedule: `"0 18 * * *"` (once daily at 18:00 UTC).
  - `backend/src/routes/cronRoutes.ts` exposes `GET` and `POST /api/cron/habit-scheduler`, guarded by `CRON_SECRET` Bearer token or `x-vercel-cron` header, calling `executeSchedulerTick()` in `backend/src/utils/scheduler.ts`.
  - `backend/src/utils/scheduler.ts` (lines 1–475) processes due user alarms (`processDueAlarms`), 1-hour/30-minute habit reminders (`processDueHabitReminders`), 5:00–5:50 PM reminders, 6:00 PM proof-window announcements, and 12:00 AM expiries, using MongoDB `Notification` / `HabitReminder` documents for deduplication.
  - Local development fallback (`backend/src/server.ts:105`, `scheduler.ts:431–475`): `startScheduler()` runs an in-process `setInterval(..., 15000)` **only when `!process.env.VERCEL`**.
  - **Operational Gap Found:** `cronRoutes.ts` comments and `scheduler.ts` logic expect 10-minute / minute-level ticks (for alarms and 5:00–5:50 PM reminders), whereas `backend/vercel.json` currently runs only once per day (`0 18 * * *`). Live cron execution logs were not directly inspected.

---

### 4. Object Storage — Cloudinary & GridFS: **`IMPLEMENTED BUT NOT VERIFIED`** | Amazon S3: **`NOT IMPLEMENTED`**

- **Installed Packages (`backend/package.json`):**
  - `cloudinary: ^2.11.0`
  - `multer: ^1.4.5-lts.1`
  - `mongoose: ^8.9.5` (provides `mongoose.mongo.GridFSBucket`)
  - **Amazon S3 (`@aws-sdk/client-s3`):** **`NOT IMPLEMENTED`** (not installed; referenced only in a comment in `backend/src/utils/migrateMediaToCloud.ts`).
- **Upload Pipeline (`backend/src/config/multer.ts` & `backend/src/utils/cloudStorage.ts`):**
  - `multer.memoryStorage()` buffers uploads in memory with a **15 MB** file size limit (`multer.ts:45–50`), accepting images, videos (`video/mp4`, `video/webm`, `video/quicktime`, `video/ogg`), audio/voice notes, and PDF/Office/ZIP documents.
  - `uploadBufferToStorage()` (`cloudStorage.ts:51–102`):
    1. **Primary (Cloudinary):** If `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` are non-placeholder, streams buffers to `cloudinary.uploader.upload_stream({ folder: 'goreflexa/<folder>', resource_type: isVideo ? 'video' : 'auto' })` and returns `result.secure_url`.
    2. **Automatic Fallback (MongoDB GridFS):** If Cloudinary credentials are missing or placeholder, writes binary chunks to MongoDB Atlas GridFS bucket `media` via `uploadBufferToGridFS()` (`backend/src/utils/gridfsStorage.ts:36–77`) and returns `/api/storage/<objectId>`.
- **Download & Streaming Implementation:**
  - `backend/src/routes/storageRoutes.ts` and `backend/src/controllers/storageController.ts` expose:
    - `GET /api/storage/:id` & `HEAD /api/storage/:id` — streams files from GridFS with `Accept-Ranges: bytes`, HTTP `206 Partial Content` range support for video/audio seeking, `Cache-Control: public, max-age=31536000, immutable`, and CORS headers.
    - `GET /api/storage/meta/:id` — returns JSON file metadata.
  - Legacy `/uploads` path in `backend/src/server.ts` (lines 114–125) serves local dev files only if present and returns an SVG fallback in production.
- **Media URL Persistence (Verified Across 8 Controllers):**
  - `authController.ts:864`, `profileController.ts:816,845` (user avatars & covers)
  - `proofController.ts:122` (`ProofSubmission.mediaUrl` for photo/video habit proofs)
  - `messageController.ts:1148` (chat images, videos, voice notes, documents)
  - `socialController.ts:166` (feed posts)
  - `storyController.ts:29` (stories)
  - `communityController.ts:135,144,302,313,1173` (community avatars, covers, posts)
  - `adminController.ts:492` (admin media)
- **Video Storage Assessment:**
  - Code supports video uploads (`proofs/videos`, chat/posts/stories), Cloudinary `resource_type: 'video'`, and GridFS HTTP `206` range streaming.
  - **Limitation & Verification Gap:** Direct uploads pass through Vercel serverless Express functions (subject to Vercel's ~4.5 MB serverless request payload limit on standard plans, below Multer's 15 MB cap), with no presigned client-to-object-storage direct upload flow. Because production `CLOUDINARY_*` env vars were not read/tested via a live upload in this read-only audit, it is not verified whether production currently writes to Cloudinary or falls back to MongoDB GridFS.

---

### 5. Firebase FCM — Backend Init & Android Config: **`IMPLEMENTED AND VERIFIED`** | Token Reg & Delivery E2E: **`IMPLEMENTED BUT NOT VERIFIED`**

- **Firebase Admin Initialization (`backend/src/utils/firebaseAdmin.ts`) — `IMPLEMENTED AND VERIFIED`:**
  - Package: `firebase-admin: ^12.0.0` (`backend/package.json`).
  - `initFirebaseAdmin()` (lines 142–228) supports `FIREBASE_SERVICE_ACCOUNT` (raw JSON or Base64 JSON), individual `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY`, and `GOOGLE_APPLICATION_CREDENTIALS`.
  - Validates initialized `project_id` against `EXPECTED_FIREBASE_PROJECT_ID = 'goreflexa-app-7e376'` (lines 24, 102–113).
  - **Live Production Verification:** Authenticated `GET https://api.goreflexa.com/api/notifications/diagnostic-status` verified `isConfigured: true`, `projectId: "goreflexa-app-7e376"`, `expectedProjectId: "goreflexa-app-7e376"`, `isProjectMatched: true`, `status: "matched"`.
- **Android Configuration — `IMPLEMENTED AND VERIFIED`:**
  - `frontend/android/build.gradle`: `com.google.gms:google-services:4.4.2`, `firebaseMessagingVersion = '24.0.1'`.
  - `frontend/android/app/build.gradle`: `com.google.firebase:firebase-messaging`, conditional application of `com.google.gms.google-services` when `google-services.json` is present.
  - `frontend/android/app/google-services.json`: **Verified present on disk**, matching `project_id: "goreflexa-app-7e376"` and `package_name: "com.goreflexa.app"`.
  - `frontend/android/app/src/main/AndroidManifest.xml`: registers `GoReflexaFirebaseMessagingService` (`com.google.firebase.MESSAGING_EVENT`), removes conflicting `com.capacitorjs.plugins.pushnotifications.MessagingService` (`tools:node="remove"`), declares `POST_NOTIFICATIONS`, `USE_FULL_SCREEN_INTENT`, `IncomingCallActivity`, `CallActionReceiver`, and default channel `goreflexa_messages_v2`.
  - Android `:app:assembleDebug` built cleanly.
- **Token Registration — `IMPLEMENTED BUT NOT VERIFIED`:**
  - Backend: `POST /api/notifications/register-token` and `POST /api/notifications/unregister-token` (`backend/src/routes/notificationRoutes.ts:37-38`, `backend/src/controllers/notificationController.ts:229-303`) upsert/delete tokens in MongoDB `PushSubscription` (`backend/src/models/PushSubscription.ts`).
  - Android native: `GoReflexaFirebaseMessagingService.onNewToken()` (lines 176–190) stores pending token in `SharedPreferences`, forwards to Capacitor `PushNotificationsPlugin`, and syncs to backend when authenticated (`MainActivity.java:99-107`).
  - Frontend Capacitor layer: `frontend/src/utils/nativeNotifications.ts` (`@capacitor/push-notifications ^6.0.0`).
- **Notification Delivery Implementation — `IMPLEMENTED BUT NOT VERIFIED`:**
  - `backend/src/utils/firebaseAdmin.ts` (`sendNativePush`, lines 242–350+) sends FCM multicast messages via `admin.messaging(app).sendEachForMulticast(message)`:
    - High-priority **data-only** FCM (`priority: 'high'`, `ttl: 45000`) for `incoming_call` and `call_cancelled` so `GoReflexaFirebaseMessagingService.onMessageReceived()` runs in foreground, background, locked, and swiped-away states.
    - Standard notification + data payloads for messages, alarms, reminders, and missed calls.
  - `backend/src/utils/pushService.ts` (`sendPushToUserDetailed`, lines 163–340) routes native tokens to FCM, prunes expired/invalid FCM tokens from `PushSubscription`, and dispatches browser endpoints via `web-push ^4.0.0` (VAPID).
  - **Verification Gap:** Live physical-device notification delivery on Moto G06 Power (`ZA223BKHL8`) was not executed in this audit because the ADB device was disconnected.

---

### 6. WebRTC — STUN: **`IMPLEMENTED AND VERIFIED`** | 1:1, Group Mesh & Signaling: **`IMPLEMENTED BUT NOT VERIFIED`** | TURN: **`CONFIGURED ONLY`** *(Not provisioned in prod)* | SFU: **`NOT IMPLEMENTED`**

- **One-to-One Audio/Video Calling (`IMPLEMENTED BUT NOT VERIFIED`):**
  - Frontend: `frontend/src/context/CallContext.tsx` and `frontend/src/services/callService.ts` implement browser/WebView `RTCPeerConnection` audio/video calls, front/rear camera switching, mute/speaker toggling, and in-call audio-to-video upgrade via SDP renegotiation (`video_upgrade_request` / `accept` / `decline` / `cancel`).
  - Android native audio routing: `frontend/android/app/src/main/java/com/goreflexa/app/CallAudioRouter.java` wired through `MainActivity.java` `NativeCallBridge` (`startCallAudio`, `setSpeakerphone`, `stopCallAudio`, `getAudioRouteState`).
  - Backend: `backend/src/controllers/callController.ts`, `backend/src/routes/callRoutes.ts`, `backend/src/models/CallLog.ts`.
  - **Verification Gap:** Backend `tsc`, frontend `next build`, and Android `:app:assembleDebug` all compiled and production was deployed, but real two-account physical-device E2E calls remain unverified while `ZA223BKHL8` is disconnected.
- **Group Calls — P2P Mesh (`IMPLEMENTED BUT NOT VERIFIED`):**
  - Backend: `backend/src/controllers/groupCallController.ts` and `backend/src/models/GroupCall.ts` manage rooms (`/api/calls/group/start`, `/active`, `/:roomId/join`, `/decline`, `/signal`, `/state`, `/media-state`, `/invite`, `/leave`), storing up to `MAX_SIGNALS_STORED = 400` peer signals per room.
  - Frontend: `CallContext.tsx` maintains a client-side full P2P mesh (`groupPeersRef: Map<string, RTCPeerConnection>`).
- **Signaling (`IMPLEMENTED BUT NOT VERIFIED`):**
  - Hybrid serverless-safe signaling:
    1. REST endpoints persist SDP offers/answers, ICE candidates, and renegotiation signals into MongoDB (`CallLog` / `GroupCall`).
    2. Backend pushes immediate events via `realtimeEngine.sendToUser(...)` (`call_incoming`, `call_accepted`, `call_rejected`, `call_ended`, `call_renegotiate`, `ice_candidate`, `group_call_incoming`).
    3. Frontend falls back to HTTP polling (`GET /api/calls/incoming`, `GET /api/calls/:callId`, `GET /api/calls/group/:roomId/state`) when realtime push is unavailable.
- **STUN (`IMPLEMENTED AND VERIFIED`):**
  - `backend/src/controllers/callController.ts` (lines 28–36) returns 4 public STUN servers (`stun.l.google.com:19302`, `stun1.l.google.com:19302`, `stun2.l.google.com:19302`, `stun.cloudflare.com:3478`).
  - **Live Production Verification:** `GET https://api.goreflexa.com/api/calls/ice-config` verified returning these public STUN servers.
- **TURN (`CONFIGURED ONLY` in code / `NOT IMPLEMENTED` in production):**
  - `backend/src/controllers/callController.ts` (lines 38–54) includes optional environment variable parsing for `TURN_URLS` / `TURN_URL`, `TURN_USERNAME`, and `TURN_CREDENTIAL` / `TURN_PASSWORD`.
  - **Live Production Verification:** `GET https://api.goreflexa.com/api/calls/ice-config` returned **`hasTurn: false`** (no TURN relay server configured in production). Calls across strict NAT / mobile carrier CGNAT will have no relay fallback.
- **SFU (`NOT IMPLEMENTED`):**
  - Zero SFU dependencies (`livekit-server-sdk`, `livekit-client`, `mediasoup`, `janus`, `agora`, `twilio-video`) in `backend/package.json` or `frontend/package.json` and 0 references in source code. Group calls do not scale via an SFU.

---

### 7. Realtime — Socket.IO / WebSocket: **`NOT IMPLEMENTED`** | Pusher Channels & SSE Fallback: **`IMPLEMENTED BUT NOT VERIFIED`**

- **Socket.IO / Custom WebSocket Server:** **`NOT IMPLEMENTED`**.
  - Zero `socket.io`, `socket.io-client`, or `ws` packages in `backend/package.json` or `frontend/package.json`, and 0 source references.
- **Actual Realtime Architecture (Pusher Channels + Authenticated SSE Fallback):**
  - **Packages:** `pusher: ^5.3.4` (`backend/package.json`) and `pusher-js: ^8.6.0` (`frontend/package.json`).
  - **Backend (`backend/src/utils/realtimeEngine.ts`, `backend/src/routes/realtimeRoutes.ts`):**
    - **Pusher Channels (`IMPLEMENTED BUT NOT VERIFIED`):** Initialized when `PUSHER_APP_ID`, `PUSHER_KEY`, and `PUSHER_SECRET` are real (non-placeholder) values (`realtimeEngine.ts:10–29`). Triggers events on `private-user-${userId}`, `private-community-${commId}`, and `global-channel`. Channel access is authenticated and authorization-checked via `POST /api/realtime/pusher/auth` (`realtimeRoutes.ts:37–97`), which returns `503` if Pusher is not configured.
    - **SSE Fallback (`IMPLEMENTED BUT NOT VERIFIED`):** `GET /api/realtime/events` (`realtimeRoutes.ts:13–34`) opens a `text/event-stream` response stored in a local `Map<string, Set<Response>>` (`realtimeEngine.ts:35–152`). The 20-second SSE heartbeat timer is disabled when `process.env.VERCEL` is set (`realtimeEngine.ts:39`).
  - **Frontend Connection Management (`frontend/src/utils/realtimeClient.ts`):**
    - Uses a shared, reference-counted per-session bus (`sharedBuses: Map<string, SharedBus>`, lines 61, 141–227) so multiple React contexts/components share one Pusher connection or one `EventSource`.
    - Chooses Pusher if `NEXT_PUBLIC_PUSHER_KEY` is configured (lines 158–181); otherwise opens `EventSource` to `/api/realtime/events?token=...` with exponential-backoff reconnect (`1s` up to `15s`, lines 89–139).
- **Multi-Instance Support:**
  - **With Pusher configured in production:** Multi-instance pub/sub is supported via Pusher Channels (managed external broker).
  - **Without Pusher configured in production (SSE fallback):** **No multi-instance support** — SSE connections are stored only in local process memory (`this.clients`), which breaks across stateless Vercel serverless lambdas. In that mode, realtime reliability depends on MongoDB-backed HTTP polling fallbacks (such as `/api/calls/incoming`). Production `PUSHER_*` / `NEXT_PUBLIC_PUSHER_KEY` presence was not verified in this read-only audit.

---

## Key Architectural Gaps Identified

1. **No TURN Relay in Production (`hasTurn: false`):** Calls between Wi-Fi and symmetric NAT / cellular networks can fail WebRTC ICE negotiation without a provisioned TURN server.
2. **No Redis Layer:** Rate limiting (`invitationRateLimiter.ts`) and SSE online presence (`realtimeEngine.ts`) are process-local in-memory `Map`s that do not share state across Vercel serverless instances.
3. **No Durable Message Queue & Daily-Only Vercel Cron:** `backend/vercel.json` runs `/api/cron/habit-scheduler` only once per day (`0 18 * * *`), which cannot satisfy minute-level alarm triggers or every-10-minute 5:00–5:50 PM habit reminders in Vercel production without a higher-frequency cron or external queue/scheduler.
4. **No SFU for Group Calls:** Multi-party group calls use a client-side P2P mesh (`N-1` peer connections per device), limiting practical scalability and mobile bandwidth/CPU efficiency.
5. **Unverified Production Third-Party Integrations:** Live production credentials/runtime execution for **Cloudinary** (vs. GridFS fallback) and **Pusher Channels** (vs. SSE/polling fallback) were not directly verified in this read-only audit; likewise, end-to-end **FCM** and **WebRTC** tests on Moto G06 Power (`ZA223BKHL8`) require the physical device to be connected.
