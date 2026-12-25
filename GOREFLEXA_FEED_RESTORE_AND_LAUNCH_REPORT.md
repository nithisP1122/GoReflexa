# GoReflexa – Feed UI Restore, Razorpay Live Preparation & Launch Report

**Date:** 2026-12-18  
**Workspace:** `/Users/nithin01/.gemini/antigravity/scratch/GoReflexa`  
**Vercel Frontend Production URL:** `https://app.goreflexa.com` (Deployment `https://goreflexa-hmnfv9hrd-thisisnithin99-4399.vercel.app`)  
**Vercel Backend API URL:** `https://api.goreflexa.com` (Untouched — kept safe until Razorpay Live approval)

---

## 1. Feed Design Restored (`df6efcb` Reference + Left Toggle Arrow)

Inspected Git commit `df6efcb` (`frontend/src/app/feed/page.tsx` and `frontend/src/components/moments/MomentsPanel.tsx`) and restored the previous clean two-column **Social Feed + Left Vertical Moments Panel** layout, replacing the experimental left/right C-curved dual side panels:

- **Files Modified:**
  - `frontend/src/components/moments/MomentsPanel.tsx`
  - `frontend/src/app/feed/page.tsx`
- **Restored Structure & Behavior:**
  - Main Social Feed posts column remains centered and unobstructed (`max-w-2xl`), preserving existing `PostCard` actions (Like, Double-Tap Like, Comment, Share, Save, Hashtag Filter, Create Post), infinite pagination, and vertical scrolling.
  - Left-side **Moments** drawer (`[data-testid="moments-drawer-shell"]`, `[data-testid="moments-vertical-panel"]`) starts **closed** (`data-open="false"`, positioned at `translate3d(-100%, 0, 0)`).
  - Contains in clean vertical order:
    1. **Unseen Moments** (top section, gradient rings)
    2. **Capture the moment** (center circular camera shutter button `[data-testid="capture-moment-btn"]`)
    3. **Viewed Moments** (bottom section, smaller subtle rings)
  - Small, subtle left-side arrow button (`[data-testid="moments-toggle-arrow"]`, `w-6 h-12`) sits cleanly at the left edge (`left-full top-1/2 -translate-y-1/2`).
  - **Arrow Click Toggle:** Clicking the arrow once opens the Moments & Capture the Moment panel (`translate3d(0, 0, 0)`, `data-open="true"` showing a `<` chevron); clicking it again (or clicking the close `×` button / backdrop / pressing `Escape` / swiping left inside the panel) closes it cleanly (`translate3d(-100%, 0, 0)`, `data-open="false"` showing a `>` chevron).
  - **Touch Swipe Support Preserved:** Swiping right from the left edge (`clientX <= 44px`, `dx >= 36px`) opens the panel; swiping left (`dx <= -36px`) closes it; normal vertical scrolling is preserved (`touch-pan-y`, strict horizontal axis ratio `> 1.35`).
  - **Free/Unpaid Guard Preserved:** Unpaid users browsing `/feed` continue seeing the GoReflexa Active Membership preview card (`₹99` / 2 months intro, `₹199/mo` after) and clicking Create Post / Capture routes cleanly to `/payment`.

---

## 2. Arrow Click, Camera Panel & Desktop / Android Verification

| Check | Status | Evidence & Notes |
| --- | --- | --- |
| Initial Feed Render & Arrow Toggle DOM / Camera Modal (`Moto G06 Power ZA223BKHL8` + `1440x900` DevTools) | **PARTIAL → FIXED** | First live test on `ZA223BKHL8` (`484px`) & `1440x900` confirmed `arrowRect` (`24×48` px), `Capture the moment` button, camera modal launch (`cameraModalActive=true`), and zero JS exceptions, **and caught a CSS transform bug** where Tailwind `-translate-x-[104px]` stayed sticky (`panelRect.x = -104`) when `data-open="true"`. Fixed `MomentsPanel.tsx` using explicit `style={{ transform: isOpen ? 'translate3d(0, 0, 0)' : 'translate3d(-100%, 0, 0)' }}` + `left-full` arrow attachment. |
| Post-Fix Live SSR & Markup Verification (`localhost:3000/feed` & `https://app.goreflexa.com/feed`) | **PASS** | Verified HTTP `200` on both local and production `/feed`, confirming `moments-drawer-shell`, `moments-toggle-arrow`, and `Social Feed` markers present in shipped production SSR HTML. |
| Post-Fix Interactive Click Re-Test on Desktop Browser & `ZA223BKHL8` | **BLOCKED (Device Offline / Local Browser Automation Restricted)** | After applying the `translate3d(-100%)` fix and rebuilding, `adb devices -l` showed `ZA223BKHL8` disconnected, desktop Chrome/Chromium is not installed on this MacBook (`browser` MCP `npx` unavailable on PATH), and macOS Safari blocks AppleScript `do JavaScript` unless *Allow JavaScript from Apple Events* is toggled in Safari Developer settings. Reconnect Moto G06 Power or click the arrow directly at `https://app.goreflexa.com/feed` to visually confirm the slide animation. |

---

## 3. Razorpay Live Mode Preparation & Production Webhooks

### Current Live/Test Mode Posture
- **Active Mode (Local):** **Test Mode Only** (`RAZORPAY_KEY_ID=rzp_test_UDUvy4tMmrVjFe`, `RAZORPAY_ALLOW_LIVE_PAYMENTS=false`).
- **Active Mode (Production Backend `https://api.goreflexa.com`):** **Not Configured (`HTTP 503` on webhook probe)** — zero `RAZORPAY_*` environment variables are configured on `goreflexa-api` (`prj_yaIrjhW8rcPp4QIp0coOX911E7l6`), and zero environment variables are set on `goreflexa-app` (`prj_GbBWO9et3nqzh4vj2Tw4HEutRjld`). Live payments were intentionally **NOT** enabled.

### Production Webhook Inspection (`https://api.goreflexa.com/api/payment/webhook`)
- **Code Readiness:** Verified locally in `backend/src/controllers/paymentController.ts` + `backend/src/server.ts`:
  - Raw request body buffer preserved via `express.json({ verify })` (`(req as any).rawBody`).
  - Strict HMAC-SHA256 `x-razorpay-signature` verification (`crypto.timingSafeEqual`).
  - Duplicate event idempotency via `x-razorpay-event-id` + atomic MongoDB order claiming.
  - Handles `payment.captured`, `payment.failed`, `order.paid`, and `refund.created` / `refund.processed` / `refund.failed`.
- **Live Production Probe:** `POST https://api.goreflexa.com/api/payment/webhook` returned **`HTTP 503` — `{"success":false,"message":"Razorpay webhook secret is not configured."}`**, confirming unsigned requests cannot activate any account.

### Required Production Credentials (Missing on Vercel)
When merchant KYC, website/app verification, and bank settlement are approved in Razorpay Dashboard (Live Mode), configure these without reusing Test Mode keys or Test Webhook Secrets:
- **Vercel Backend (`goreflexa-api` Production):**
  - `RAZORPAY_KEY_ID` (`rzp_live_...`)
  - `RAZORPAY_KEY_SECRET` (Live Key Secret — backend only, NEVER in frontend/Android/GitHub)
  - `RAZORPAY_WEBHOOK_SECRET` (fresh Live Webhook Secret from Razorpay Dashboard webhook registration for `https://api.goreflexa.com/api/payment/webhook`)
  - `RAZORPAY_ALLOW_LIVE_PAYMENTS=true`
- **Vercel Frontend (`goreflexa-app` Production):**
  - `NEXT_PUBLIC_RAZORPAY_KEY_ID` (matching `rzp_live_...` public Key ID only)
- **Razorpay Dashboard Live Webhook Configuration:**
  - Endpoint URL: `https://api.goreflexa.com/api/payment/webhook`
  - Required Events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`
- **Important Infrastructure Note (from IP audit):** `goreflexa-api` runs on Vercel Hobby (`iad1`) with dynamic outbound IPs. Do not enable Razorpay Dashboard Server IP Whitelisting until upgrading to a static-outbound-IP backend setup, or server-to-server `/v1/orders` / `/v1/payments/:id` calls may fail.

### Steps for Owner to Generate Live API Keys & Activate
1. Log into Razorpay Dashboard → verify **Live Mode** KYC, business website (`https://goreflexa.com` / `https://app.goreflexa.com`), and bank settlement account show **Activated**.
2. Switch Razorpay Dashboard toggle to **Live Mode** → **Account & Settings → API Keys → Generate Live Key** (download CSV securely; never paste secret in chat).
3. In Razorpay Dashboard (Live Mode) → **Webhooks → Add New Webhook** → URL `https://api.goreflexa.com/api/payment/webhook` → enable `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` → copy the new Live Webhook Secret.
4. Add the 4 Backend env vars (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_ALLOW_LIVE_PAYMENTS=true`) to Vercel `goreflexa-api` Production and `NEXT_PUBLIC_RAZORPAY_KEY_ID` to `goreflexa-app` Production.
5. Also note: local `backend/` holds our audited security/payment upgrades (`paymentController.ts` min amount / server verification / `refund.processed`, `authController.ts`, `mailer.ts`, `firebaseAdmin.ts`, `server.ts`) — deploy `backend` to Vercel alongside setting the production env vars before accepting real customer payments.

---

## 4. Build, Regression & Deployment Results

| Check / Step | Result | Details |
| --- | --- | --- |
| Frontend TypeScript (`tsc --noEmit`) | **PASS** | 0 errors |
| Backend TypeScript (`tsc --noEmit`) | **PASS** | 0 errors |
| Frontend Production Build (`next build`) | **PASS** | 33/33 routes built cleanly |
| Admin Dashboard Production Build (`next build`) | **PASS** | 24/24 routes built cleanly |
| Android Debug APK (`gradle assembleDebug`) | **PASS** | `ANDROID_APK_OK` |
| End-to-End Audit Suite (`verify_complete_product_audit.mjs`) | **PASS** | **31/31 PASS** (Auth, OTP, Reset/Change Password, Subscription Gating, Webhooks, Expiry, Refunds, 1h/10m Reminders, Social/Messages/Huddles, Admin RBAC, Security, Perf) |
| Razorpay Test Mode Suite (`verify_razorpay_live_sandbox.mjs`) | **PASS** | **13/13 PASS** (Test Mode still working after Feed restore) |
| Email & Push Readiness Suite (`verify_email_push_readiness.mjs` + `verify_live_integration_remaining.mjs`) | **PASS** | **10/10 PASS** + Web Push & 1h/10m Reminders verified |
| Git Diff & Secrets Review | **PASS** | 31 modified source files scoped cleanly to audited fixes/features; **0** secrets or `.env` files tracked in Git |
| **Vercel Frontend Deployment (`goreflexa-app`)** | **PASS (LIVE)** | Deployed `https://goreflexa-hmnfv9hrd-thisisnithin99-4399.vercel.app` → Aliased to **`https://app.goreflexa.com`** in 58s; all 11 critical production routes (`/`, `/login`, `/register`, `/dashboard`, `/habits`, `/feed`, `/friends`, `/messages`, `/settings`, `/profile`, `/payment`) return **HTTP 200** |
| Vercel Backend / Admin Deployment | **HELD (Per Rules)** | Not deployed automatically; backend Live Razorpay env vars kept unconfigured (`Test Mode / HOLD`) pending owner Live Mode confirmation |

---

## 5. Remaining Blockers Before Live Customer Charges

1. **Interactive Visual Re-Check of Post-Fix Feed Arrow Slide:** Reconnect `ZA223BKHL8` or open `https://app.goreflexa.com/feed` in your browser and tap the left edge arrow to confirm smooth drawer slide-out and camera modal launch.
2. **Production Backend Deployment + Env Vars:** When ready for Live payments (and SMTP/Resend email + updated `paymentController.ts` hardening), explicitly authorize deploying `backend` (`goreflexa-api`) and `admin-dashboard` to Vercel and adding the Live Razorpay keys + Live Webhook Secret.
3. **Merchant KYC / Website & App Approval:** Owner confirmation in Razorpay Dashboard that Live Mode settlement and KYC are active before switching `RAZORPAY_ALLOW_LIVE_PAYMENTS=true`.
4. **Rotate Compromised Test Key Secret:** Regenerate the local `rzp_test_*` secret that was pasted earlier in chat.
