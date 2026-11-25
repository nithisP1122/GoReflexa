export interface FAQItem {
  question: string;
  answer: string;
  category: 'General' | 'Habits & Proofs' | 'Social & Messaging' | 'Download & Pricing';
}

export const faqData: FAQItem[] = [
  {
    question: "What is GoReflexa?",
    answer:
      "GoReflexa is a friends-only personal growth and habit accountability platform. It brings together daily/weekly/monthly habit tracking, built-in habit alarms inside My Habits, proof verification with Honor Points (HP), a friends-only Social Feed with 24-hour Notes, Direct Messages, friends-only Huddles, and real-time WebRTC audio and video calling.",
    category: "General",
  },
  {
    question: "How do I create a habit and set an alarm?",
    answer:
      "Open My Habits from the navigation sidebar and click Create Habit to configure your habit name, category, schedule (daily, weekly, or monthly), and start/end time. Right next to Create Habit is the Alarm button, which opens the integrated alarm panel so you can create, edit, toggle, or delete habit alarms without leaving My Habits.",
    category: "Habits & Proofs",
  },
  {
    question: "When can I submit habit proof and how do Honor Points (HP) work?",
    answer:
      "Habit proof submission unlocks daily at 6:00 PM local time and stays open until midnight. You can submit a photo, video clip, or written reflection note. Once verified, you earn +10 Honor Points (HP) per eligible approved occurrence and keep your streak alive.",
    category: "Habits & Proofs",
  },
  {
    question: "How do Social Feed Notes work?",
    answer:
      "At the top of Social Feed, the Notes section shows active 24-hour Notes from you and your accepted friends. Click Add Note or open Create Post and choose Photo, Video, or Note. Notes appear in the Social Feed Notes section for 24 hours, are visible strictly to accepted friends, and never appear in your Profile media gallery.",
    category: "Social & Messaging",
  },
  {
    question: "How do I connect with friends? Are profiles public?",
    answer:
      "GoReflexa is strictly friends-only with no public stranger feed or random suggestions. Every user has a permanent 8-digit numeric User ID. Enter a friend's exact 8-digit User ID in Find Friends to send a request. Only accepted friends can view your Social Feed posts, Notes, Direct Messages, or Huddles.",
    category: "Social & Messaging",
  },
  {
    question: "Where are Huddles located and how do Huddle codes work?",
    answer:
      "Huddles live right inside the Messages page alongside Direct Messages. You can switch between the Direct Messages and Huddles tabs, create a friends-only Huddle, automatically discover Huddles hosted by your accepted friends, or join a friend's Huddle using its unique 8-digit Huddle code.",
    category: "Social & Messaging",
  },
  {
    question: "Does GoReflexa support Direct Message management and audio/video calls?",
    answer:
      "Yes. Direct Messages include WhatsApp-style Clear Chat and Delete Chat options that update only your own view without removing your friendship or deleting the other person's history. You can also place 1-on-1 WebRTC audio and video calls with accepted friends, complete with incoming call alerts, mute, camera toggle, and call logs.",
    category: "Social & Messaging",
  },
  {
    question: "How do push notifications work on Windows and iPhone?",
    answer:
      "GoReflexa uses a Service Worker and Web Push API for incoming calls, messages, friend requests, Huddle invites, and habit alarms. On Windows, allow notifications in Chrome or Edge (or install the desktop PWA). On iPhone (iOS 16.4+), open GoReflexa in Safari, tap Share → Add to Home Screen, launch from the Home Screen icon, and enable notifications in Settings.",
    category: "Download & Pricing",
  },
  {
    question: "Can I download GoReflexa on Android, Windows, and iPhone?",
    answer:
      "Yes! Visit the Download page to grab the official signed Android APK directly, install the lightweight Windows Desktop PWA via Edge or Chrome, or add GoReflexa to your iPhone Home Screen through Safari — all completely free to download.",
    category: "Download & Pricing",
  },
  {
    question: "How can I contact support?",
    answer:
      "Reach our support team anytime at support@goreflexa.com, send general inquiries to hello@goreflexa.com, or visit the Contact Us page.",
    category: "General",
  },
];
