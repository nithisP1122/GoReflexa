export interface FeatureModule {
  id: string;
  category: string;
  title: string;
  tagline: string;
  status: 'Live in App' | 'Platform Engine';
  statusBadgeVariant: 'cherry' | 'smoke';
  description: string;
  screenshotUrl: string;
  screenshotAlt: string;
  capabilities: string[];
  honestLimitation?: string;
  iconName: string;
}

export const featureModules: FeatureModule[] = [
  {
    id: 'feature-habits',
    category: 'Habit Scheduling & Alarms',
    title: 'My Habits & Integrated Alarms',
    tagline: 'Daily, weekly, and monthly habits paired with built-in habit alarms right inside My Habits.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'Organize daily disciplines, weekly routines, and monthly commitments with custom schedules, streak tracking, and an inline Alarm panel immediately beside Create Habit.',
    screenshotUrl: '/images/screenshots/daily_habits_compact_desktop.png',
    screenshotAlt: 'GoReflexa My Habits Dashboard and Integrated Alarm Management',
    iconName: 'Flame',
    capabilities: [
      'Create Daily, Weekly, and Monthly habits with custom start/end times and categories',
      'Built-in Alarm button directly inside My Habits to create, edit, toggle, and delete alarms',
      'Real-time habit occurrence status tracking (open, pending, completed, expired)',
      'Scheduled habit alarms, 1-hour preparation alerts, and 6:00 PM proof window notifications',
      'Streak counters and completion history stored securely in MongoDB',
    ],
  },
  {
    id: 'feature-proofs',
    category: 'Authentic Verification & HP',
    title: 'Proof Verification & Honor Points',
    tagline: 'Submit genuine photo, video, or reflection proof and earn +10 Honor Points upon review.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'Replace empty checkbox tapping with real accountability. Submit photo, video, or text proof during the daily proof window and earn Honor Points (HP) once verified.',
    screenshotUrl: '/images/screenshots/companion_habit_created_celebration.png',
    screenshotAlt: 'GoReflexa Habit Proof Verification and Honor Points',
    iconName: 'ShieldCheck',
    capabilities: [
      'Multi-format proof uploads: photos, short video clips, or written reflection notes',
      'Daily 6:00 PM to midnight proof window with automatic midnight expiry',
      'Submission tracker: Pending Review, Approved (+10 HP Points), or Rejected with feedback',
      'Honor Points (HP) balance and achievement milestones tracked on your profile',
      'Expressive 2D companion guidance (Rosie & Leo) for habit celebrations and check-ins',
    ],
  },
  {
    id: 'feature-social',
    category: 'Friends-Only Social',
    title: 'Friends-Only Social Feed & 24h Notes',
    tagline: 'Share photos, videos, and 24-hour Notes privately with accepted friends only.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'GoReflexa removes public noise and stranger feeds. Every post and 24-hour Note is visible strictly to your accepted friends, with Photo, Video, and Note creation unified inside Create Post.',
    screenshotUrl: '/images/screenshots/companion_randy_name_desktop.png',
    screenshotAlt: 'GoReflexa Friends-Only Social Feed and 24h Notes',
    iconName: 'Sparkles',
    capabilities: [
      'Unified Create Post composer supporting Photo (with built-in image cropper), Video, and Note',
      'Dedicated Notes section at the top of Social Feed displaying friends-only 24-hour Notes',
      'Notes stay cleanly in Social Feed and never clutter your Profile photo/video gallery',
      'Strict friends-only visibility across posts, stories, and Notes — no public feed or strangers',
      'Likes, comments, saves, and habit milestone tagging for accepted friends',
    ],
  },
  {
    id: 'feature-messaging',
    category: 'Messaging & Huddles',
    title: 'Direct Messages & Friends-Only Huddles',
    tagline: 'One unified Messages workspace for private DMs and friends-only group Huddles.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'Stay close to your accountability circle with Direct Messages and Huddles side-by-side inside Messages. Manage chats with WhatsApp-style Clear Chat and Delete Chat controls.',
    screenshotUrl: '/images/screenshots/friends_page_counts_desktop.png',
    screenshotAlt: 'GoReflexa Direct Messages and Friends-Only Huddles Workspace',
    iconName: 'MessageSquare',
    capabilities: [
      'Direct Messages and Huddles organized into clean tabs inside the Messages workspace',
      'WhatsApp-style Clear Chat and Delete Chat (affects only your own view; friendship stays intact)',
      'Create friends-only Huddles, invite accepted friends, and discover Friends’ Huddles automatically',
      'Unique permanent 8-digit Huddle code search for joining friends’ Huddles by exact code',
      'Real-time message delivery, image attachments, and strict current-friend authorization',
    ],
  },
  {
    id: 'feature-calls',
    category: 'Voice & Video',
    title: 'One-to-One Audio & Video Calling',
    tagline: 'Real-time WebRTC voice and video check-ins with accepted friends.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'Jump on quick voice or video accountability calls directly from Messages or Huddles with incoming call alerts, mute and camera controls, live duration timers, and call history.',
    screenshotUrl: '/images/screenshots/friends_page_counts_desktop.png',
    screenshotAlt: 'GoReflexa Real-Time Audio and Video Calling',
    iconName: 'Video',
    capabilities: [
      'Live WebRTC 1-on-1 audio and video calls with real-time signaling and ICE exchange',
      'Incoming call alerts with Accept and Decline controls plus missed-call log updates',
      'In-call microphone mute, camera toggle, live duration timer, and clean call hangup',
      'Restricted strictly to accepted friends with persistent call history records',
    ],
    honestLimitation:
      'Peer-to-peer WebRTC media uses STUN ICE negotiation; restrictive corporate or carrier-grade NAT cellular networks benefit from optional dedicated TURN relay configuration in production.',
  },
  {
    id: 'feature-friends',
    category: 'Identity & Privacy',
    title: 'Profile & Exact 8-Digit User ID Friends',
    tagline: 'No public directory or unsolicited requests — connect strictly via exact 8-digit User ID.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'Every GoReflexa account receives a permanent 8-digit numeric User ID. Find Friends requires an exact 8-digit ID match so your profile and circles stay private and intentional.',
    screenshotUrl: '/images/screenshots/friends_page_counts_desktop.png',
    screenshotAlt: 'GoReflexa Exact 8-Digit User ID Friends & Profile',
    iconName: 'Users',
    capabilities: [
      'Exact 8-digit numeric User ID search (no random friend suggestions or public browsing)',
      'Send, accept, decline, or remove friendships with immediate privacy enforcement',
      'Customizable Profile with circular avatar cropper, cover banner cropper, bio, and interests',
      'One-click Edit Profile, Share Profile, and clean read-only subscription status badge',
      'Secure email OTP registration and password reset with explicit manual sign-in',
    ],
  },
  {
    id: 'feature-notifications',
    category: 'Cross-Platform Alerts',
    title: 'Notifications & Cross-Platform Push',
    tagline: 'Real-time in-app alerts and Web Push for Windows Chrome/Edge and iPhone Safari PWA.',
    status: 'Live in App',
    statusBadgeVariant: 'cherry',
    description:
      'Never miss an incoming call, friend request, direct message, Huddle invite, or scheduled habit alarm. Built on Service Worker Web Push and a unified in-app Notification Center.',
    screenshotUrl: '/images/screenshots/admin_profile_sidebar_desktop.png',
    screenshotAlt: 'GoReflexa Cross-Platform Notification Center',
    iconName: 'Bell',
    capabilities: [
      'In-app Notification Center with unread badges, click-through routing, and clear-all controls',
      'Web Push Service Worker supporting incoming calls, missed calls, DMs, Huddles, and habit alarms',
      'Windows Chrome & Edge desktop notifications plus iPhone Safari Home Screen PWA setup guidance',
      'Multi-device push subscription storage with automatic expired endpoint cleanup',
      'Respects browser permission states without repeated intrusive popups',
    ],
    honestLimitation:
      'Closed-app Web Push delivery requires HTTPS and valid production VAPID keys configured on the server; on iPhone (iOS 16.4+), Apple requires installing GoReflexa via Safari "Add to Home Screen".',
  },
  {
    id: 'feature-admin',
    category: 'Platform Operations',
    title: 'Admin Moderation & Verification Suite',
    tagline: 'Dedicated administrative dashboard ensuring authentic habit proof reviews and community integrity.',
    status: 'Platform Engine',
    statusBadgeVariant: 'smoke',
    description:
      'GoReflexa includes a dedicated Admin Dashboard where authorized moderators inspect habit proof submissions, credit Honor Points, and monitor platform health.',
    screenshotUrl: '/images/screenshots/admin_profile_sidebar_desktop.png',
    screenshotAlt: 'GoReflexa Admin Management Dashboard',
    iconName: 'ShieldAlert',
    capabilities: [
      'Proof Verification Queue to inspect submitted photos, videos, and reflection notes',
      'One-click approval (+10 HP credited) or rejection with constructive feedback reasons',
      'Platform metrics covering active users, habit completions, and verification throughput',
      'Role-based admin authentication and secure auditability backed by MongoDB',
    ],
  },
];
