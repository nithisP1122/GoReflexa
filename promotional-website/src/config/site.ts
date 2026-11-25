export const siteConfig = {
  name: "GoReflexa",
  tagline: "Build Better Habits. Stay Connected. Become Your Best Self.",
  description:
    "A friends-only habit accountability platform combining My Habits, integrated Habit Alarms, Social Feed & 24h Notes, Direct Messages, Huddles, and Audio & Video calls.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://goreflexa.com",
  launchDate: "2026-11-08T00:00:00+05:30",
  launchDateFormatted: "November 2026",
  timezone: "Asia/Kolkata",
  navItems: [
    { label: "Home", href: "/#hero" },
    { label: "Features", href: "/#features" },
    { label: "How It Works", href: "/#how-it-works" },
    { label: "Pricing", href: "/pricing" },
    { label: "Download", href: "/download" },
    { label: "FAQ", href: "/faq" },
  ],
  footerLinks: {
    product: [
      { label: "My Habits & Alarms", href: "/#feature-habits" },
      { label: "Proof Verification & HP", href: "/#feature-proofs" },
      { label: "Friends-Only Social Feed & Notes", href: "/#feature-social" },
      { label: "Direct Messages & Huddles", href: "/#feature-messaging" },
      { label: "Audio & Video Calls", href: "/#feature-calls" },
      { label: "Download App", href: "/download" },
    ],
    company: [
      { label: "About GoReflexa", href: "/about" },
      { label: "Contact Us", href: "/contact" },
      { label: "Pricing & Plans", href: "/pricing" },
      { label: "Frequently Asked Questions", href: "/faq" },
    ],
    legal: [
      { label: "Terms & Conditions", href: "/terms" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Refund & Cancellation Policy", href: "/refund-policy" },
    ],
  },
  socials: {
    twitter: "https://twitter.com/goreflexa",
    linkedin: "https://linkedin.com/company/goreflexa",
    instagram: "https://instagram.com/goreflexa",
    youtube: "https://youtube.com/@goreflexa",
  },
  contactEmail: "hello@goreflexa.com",
  supportEmail: "support@goreflexa.com",
  privacyEmail: "privacy@goreflexa.com",
};
