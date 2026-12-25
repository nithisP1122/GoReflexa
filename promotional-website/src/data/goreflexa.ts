export type FeatureStatus = "Live in App" | "In Development";

export interface FeatureCategory {
  id: string;
  slug: string;
  title: string;
  categoryLabel: string;
  status: FeatureStatus;
  shortDescription: string;
  detailedDescription: string;
  iconName:
    | "users"
    | "calendar"
    | "shield-check"
    | "flame"
    | "message-square"
    | "sparkles";
  highlights: string[];
}

export const featureCategories: FeatureCategory[] = [
  {
    id: "private-social",
    slug: "private-social-networking",
    title: "Private Social Networking",
    categoryLabel: "Invite-Only Privacy",
    status: "Live in App",
    shortDescription:
      "Connect exclusively with known friends via permanent 8-digit User IDs. Share photos, videos, and 24-hour Notes without public stranger feeds.",
    detailedDescription:
      "Goreflexa eliminates public follower chases and algorithmic noise. Every member receives a unique 8-digit numeric User ID shared directly with real friends—keeping your Social Feed, Stories, Capture the Moment Notes, and profile circle completely private.",
    iconName: "users",
    highlights: [
      "Direct connection via unique 8-digit numeric User IDs (no public directory)",
      "Private friends-only Social Feed with likes, comments, and saves",
      "Photo sharing (with built-in image cropper) and video clips",
      "24-hour Notes & Capture the Moment updates separate from your Profile gallery",
      "Customizable user profiles with avatar & cover croppers",
    ],
  },
  {
    id: "lifestyle-scheduling",
    slug: "daily-lifestyle-scheduling",
    title: "Daily Lifestyle Scheduling",
    categoryLabel: "My Habits & Alarms",
    status: "Live in App",
    shortDescription:
      "Structure daily and weekly routines inside My Habits with integrated alarms, time slots, and real-time pending or completed task states.",
    detailedDescription:
      "Organize daily activities, weekly routines, and monthly commitments in one uncluttered workspace. Pair every scheduled activity with built-in alarms directly inside My Habits and monitor open, pending, completed, and expired status in real time.",
    iconName: "calendar",
    highlights: [
      "Plan daily, weekly, and monthly routines with custom start & end times",
      "Integrated Alarm panel directly inside My Habits (create, toggle, edit, delete)",
      "1-hour preparation alerts and 6:00 PM daily proof window reminders",
      "Clear view of open, pending, completed, and expired activities",
      "Categorized personal routines across wellness, deep work, learning, and finance",
    ],
  },
  {
    id: "habit-tracking",
    slug: "habit-tracking-consistency",
    title: "Habit Tracking",
    categoryLabel: "Streaks & History",
    status: "Live in App",
    shortDescription:
      "Create personal habits, follow active-day schedules across Monday–Sunday, and review your streak history to build consistent routines.",
    detailedDescription:
      "Turn intentions into repeatable daily rituals. Goreflexa tracks every scheduled occurrence across daily, weekly, and monthly rhythms so you can inspect completion history, protect multi-day streaks, and stay honest with your personal pace.",
    iconName: "flame",
    highlights: [
      "Create daily, weekly (active-day strips), and monthly date-based habits",
      "Real-time streak tracking tied to verified completions",
      "Historical completion records across weeks and months",
      "Clear separation of daily priorities vs. weekly focus routines",
    ],
  },
  {
    id: "honor-score",
    slug: "honor-score-accountability",
    title: "Honor Score and Accountability",
    categoryLabel: "Verified Proof",
    status: "Live in App",
    shortDescription:
      "Submit photo, video, or reflection proof during the daily verification window and earn Honor Points (+10 HP) based on fair backend review.",
    detailedDescription:
      "Tapping a checkbox does not build discipline—showing up does. Goreflexa pairs scheduled routines with a daily 6:00 PM to midnight proof window where real evidence is reviewed transparently to award Honor Points (HP) and record verified progress.",
    iconName: "shield-check",
    highlights: [
      "Submit photo, short video, or written reflection proof for scheduled tasks",
      "Daily 6:00 PM to midnight local proof window with automatic expiry",
      "Backend verification statuses: Pending Review, Approved (+10 HP), or Rejected with feedback",
      "Transparent Honor Score & achievement progress visible on your profile",
      "Companion check-ins (Rosie & Leo) celebrating verified consistency",
    ],
  },
  {
    id: "ai-personalization",
    slug: "ai-personalization",
    title: "AI Personalization",
    categoryLabel: "Smart Guidance Roadmap",
    status: "In Development",
    shortDescription:
      "Thoughtful AI assistance designed to help structure daily schedules, recommend sustainable habits, and surface calm productivity guidance.",
    detailedDescription:
      "As Goreflexa evolves, intelligent personalization will build on your actual verified completion patterns and schedule preferences—suggesting realistic time blocks and sustainable habit progressions without overwhelming your day.",
    iconName: "sparkles",
    highlights: [
      "AI-assisted lifestyle planning tailored to your real daily energy windows",
      "Personalized productivity suggestions grounded in completion history",
      "Intelligent habit recommendations aligned with your current consistency level",
      "Designed to complement—never replace—your human friends and accountability circle",
    ],
  },
  {
    id: "meaningful-connections",
    slug: "meaningful-connections",
    title: "Meaningful Connections",
    categoryLabel: "DMs, Huddles & Calls",
    status: "Live in App",
    shortDescription:
      "Stay close to people you genuinely know via private Direct Messages, 8-digit Huddle groups, and 1-on-1 WebRTC audio and video check-ins.",
    detailedDescription:
      "Accountability deepens when interaction stays intentional. Direct Messages and friends-only Huddles sit side by side inside Messages, backed by real-time WebRTC audio and video check-ins strictly between accepted friends.",
    iconName: "message-square",
    highlights: [
      "Private Direct Messages with image attachments and Clear/Delete Chat controls",
      "Friends-only Huddles discoverable by circle or joined via exact 8-digit Huddle code",
      "1-on-1 WebRTC audio and video calls with mute, camera toggle, and call history",
      "Cross-platform Web Push alerts for incoming calls, messages, and alarms",
    ],
  },
];

export interface HowItWorksStep {
  stepNumber: string;
  title: string;
  summary: string;
  details: string;
  platformDetail: string;
}

export const howItWorksSteps: HowItWorksStep[] = [
  {
    stepNumber: "01",
    title: "Create your profile",
    summary:
      "Register with email OTP verification, personalize your profile, and receive your permanent 8-digit numeric User ID.",
    details:
      "Set your display name, upload and crop your circular avatar and cover banner, and choose your focus interests. Because Goreflexa assigns an 8-digit numeric ID rather than a public search listing, your presence stays private from day one.",
    platformDetail: "Email OTP verification • Permanent 8-digit User ID",
  },
  {
    stepNumber: "02",
    title: "Connect with friends",
    summary:
      "Share your 8-digit User ID directly with trusted friends—no stranger discovery feeds or unsolicited requests.",
    details:
      "Enter a friend's exact 8-digit User ID in Find Friends to send a connection request. Once accepted, you can share updates on your private Social Feed, exchange 24-hour Notes, message directly, or start friends-only Huddles.",
    platformDetail: "Exact 8-digit ID matching • Friends-only Huddle codes",
  },
  {
    stepNumber: "03",
    title: "Plan your lifestyle",
    summary:
      "Organize daily, weekly, and monthly habits inside My Habits with clear schedules and built-in alarms.",
    details:
      "Define start and end times, categorize each routine, choose active days of the week, and toggle integrated Habit Alarms right next to Create Habit so preparation alerts keep your schedule on track.",
    platformDetail: "My Habits scheduler • Built-in alarms & 1-hour prep alerts",
  },
  {
    stepNumber: "04",
    title: "Complete your daily tasks",
    summary:
      "Follow through on your planned routines and submit photo, video, or reflection proof during the verification window.",
    details:
      "Starting at 6:00 PM local time through midnight, submit honest proof directly on your scheduled habit card. Your pending vs. completed state updates cleanly across devices.",
    platformDetail: "6:00 PM–midnight proof window • Photo, video, or reflection",
  },
  {
    stepNumber: "05",
    title: "Build consistency and improve your honor score",
    summary:
      "Earn verified Honor Points (+10 HP per approved proof), maintain multi-day streaks, and grow alongside your circle.",
    details:
      "Backend moderation reviews proof submissions fairly—approving +10 Honor Points or providing constructive feedback if a proof needs clarity. Over weeks and months, your Honor Score reflects genuine effort.",
    platformDetail: "+10 HP per verified proof • Transparent streak & review logs",
  },
];

export interface SchedulePreviewItem {
  id: string;
  day: "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat" | "Sun";
  time: string;
  title: string;
  category: string;
  alarmEnabled: boolean;
  status: "Completed" | "Pending" | "Open";
  honorPoints: number;
}

export const weeklyScheduleDemo: SchedulePreviewItem[] = [
  {
    id: "mon-1",
    day: "Mon",
    time: "06:30 – 07:00",
    title: "Morning Mobility & Deep Breathing",
    category: "Wellness",
    alarmEnabled: true,
    status: "Completed",
    honorPoints: 10,
  },
  {
    id: "mon-2",
    day: "Mon",
    time: "08:00 – 09:30",
    title: "Deep Work Sprint (No Phone)",
    category: "Focus",
    alarmEnabled: true,
    status: "Completed",
    honorPoints: 10,
  },
  {
    id: "mon-3",
    day: "Mon",
    time: "18:30 – 19:15",
    title: "5 km Evening Run & Stretch",
    category: "Fitness",
    alarmEnabled: true,
    status: "Pending",
    honorPoints: 10,
  },
  {
    id: "tue-1",
    day: "Tue",
    time: "07:00 – 07:45",
    title: "Read 20 Pages Non-Fiction",
    category: "Learning",
    alarmEnabled: true,
    status: "Completed",
    honorPoints: 10,
  },
  {
    id: "tue-2",
    day: "Tue",
    time: "19:00 – 20:00",
    title: "Strength Session (Compound Lifts)",
    category: "Fitness",
    alarmEnabled: true,
    status: "Open",
    honorPoints: 10,
  },
  {
    id: "wed-1",
    day: "Wed",
    time: "06:30 – 07:00",
    title: "Morning Mobility & Deep Breathing",
    category: "Wellness",
    alarmEnabled: true,
    status: "Completed",
    honorPoints: 10,
  },
  {
    id: "wed-2",
    day: "Wed",
    time: "20:00 – 20:30",
    title: "Weekly Friends Huddle Check-In",
    category: "Accountability",
    alarmEnabled: true,
    status: "Open",
    honorPoints: 10,
  },
  {
    id: "thu-1",
    day: "Thu",
    time: "08:00 – 09:30",
    title: "Deep Work Sprint (No Phone)",
    category: "Focus",
    alarmEnabled: true,
    status: "Pending",
    honorPoints: 10,
  },
  {
    id: "fri-1",
    day: "Fri",
    time: "18:30 – 19:15",
    title: "Evening Tempo Run",
    category: "Fitness",
    alarmEnabled: true,
    status: "Open",
    honorPoints: 10,
  },
  {
    id: "sat-1",
    day: "Sat",
    time: "09:00 – 10:00",
    title: "Weekly Budget & Expense Audit",
    category: "Finance",
    alarmEnabled: false,
    status: "Open",
    honorPoints: 10,
  },
  {
    id: "sun-1",
    day: "Sun",
    time: "17:00 – 17:45",
    title: "Sunday Weekly Reset & Planning",
    category: "Planning",
    alarmEnabled: true,
    status: "Open",
    honorPoints: 10,
  },
];

export const activatedAccountAccess: string[] = [
  "Unique permanent 8-digit numeric User ID & invite-only friend network",
  "Private friends-only Social Feed, photos, videos & 24-hour Notes",
  "Daily Lifestyle Scheduling & My Habits (daily, weekly, monthly routines)",
  "Integrated Habit Alarms, 1-hour prep alerts & 6:00 PM proof reminders",
  "Habit proof submission & backend-verified Honor Score (+10 HP)",
  "Direct Messages, friends-only 8-digit Huddles & 1-on-1 WebRTC calls",
  "Access across Web Application, Signed Android APK & iOS/Windows PWA",
];

export interface FaqItem {
  id: string;
  category:
    | "Privacy"
    | "Connections"
    | "Scheduling"
    | "Honor Score"
    | "Activation & Downloads"
    | "AI";
  question: string;
  answer: string;
}

export const faqItems: FaqItem[] = [
  {
    id: "privacy-1",
    category: "Privacy",
    question: "How does Goreflexa keep my profile and social feed private?",
    answer:
      "Goreflexa is built as a strictly friends-only network. There is no public browse directory, no algorithmic stranger feed, and no random friend recommendations. Your Social Feed posts, 24-hour Notes, Direct Messages, and Huddles are visible exclusively to accepted friends.",
  },
  {
    id: "connections-1",
    category: "Connections",
    question: "How do I connect with friends using my unique User ID?",
    answer:
      "Every verified Goreflexa account receives a permanent 8-digit numeric User ID. Share your 8-digit ID directly with people you know in real life, or enter a friend's exact 8-digit ID inside Find Friends to send a request. Friendships and Huddles require explicit acceptance.",
  },
  {
    id: "connections-2",
    category: "Connections",
    question: "What are 24-hour Notes and Friends-Only Huddles?",
    answer:
      "Notes appear cleanly at the top of Social Feed for 24 hours so you and your friends can capture quick daily moments without cluttering your Profile gallery. Huddles live inside Messages alongside Direct Messages, letting accepted friends group up or join a friend's Huddle using a permanent 8-digit Huddle code.",
  },
  {
    id: "scheduling-1",
    category: "Scheduling",
    question: "How do daily lifestyle scheduling and habit alarms work?",
    answer:
      "Inside My Habits, you can schedule daily, weekly (choosing specific weekdays), or monthly routines with start and end times. An integrated Alarm panel right next to Create Habit lets you create, toggle, edit, and delete habit reminders—including 1-hour preparation alerts and 6:00 PM proof window notifications.",
  },
  {
    id: "honor-1",
    category: "Honor Score",
    question: "How does the Honor Score and proof verification system work?",
    answer:
      "Instead of unverified checkbox tapping, habit proof opens daily from 6:00 PM until midnight local time. You submit a photo, short video clip, or written reflection note for completed activities. Backend verification reviews submissions transparently—displaying Pending Review, Approved (+10 Honor Points), or Rejected with constructive feedback.",
  },
  {
    id: "honor-2",
    category: "Honor Score",
    question: "Why use backend verification for Honor Points?",
    answer:
      "Accountability only means something when progress is authentic. Fair review ensures your Honor Score and streaks reflect genuine follow-through rather than accidental taps, making personal milestones and friendly check-ins meaningful.",
  },
  {
    id: "activation-1",
    category: "Activation & Downloads",
    question: "How does Goreflexa pricing and account activation work?",
    answer:
      "Goreflexa is a paid platform with one simple account activation model—no complicated tiers or multiple packages. You can activate your account for ₹99 per month during the first two months, after which standard activation is ₹199 per month. When an account is not activated through payment, its status remains Paused until reactivated.",
  },
  {
    id: "activation-2",
    category: "Activation & Downloads",
    question: "What happens when an account status is ACTIVE versus PAUSED?",
    answer:
      "An ACTIVE account means the required payment has been completed and verified, granting access to the platform's available features. A PAUSED account means payment activation is not currently complete; access to protected platform features remains suspended until you complete the required payment to reactivate.",
  },
  {
    id: "activation-3",
    category: "Activation & Downloads",
    question: "How do I install or access Goreflexa on Android, iPhone, and Desktop?",
    answer:
      "Visit the Download page to open the responsive Web Application at app.goreflexa.com, install the official signed Android APK directly, add Goreflexa to your iPhone Home Screen via Safari (iOS 16.4+), or install via Chrome/Edge on desktop. Google Play and Apple App Store links are configurable in site settings as listings go live.",
  },
  {
    id: "ai-1",
    category: "AI",
    question: "How can AI support routines and habit building on Goreflexa?",
    answer:
      "Goreflexa already includes supportive companion check-ins (Rosie & Leo) for milestones. As AI personalization rolls out, it is designed to help suggest realistic time slots, adjust overloaded daily plans, and recommend achievable habits based on your verified completion patterns—without replacing real human accountability.",
  },
];
