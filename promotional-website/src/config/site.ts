export interface StoreLinkConfig {
  label: string;
  platform: "google-play" | "apple-app-store";
  url: string | null;
  statusNote: string;
  fallbackHref: string;
}

export const siteConfig = {
  brandName: "Goreflexa",
  tagline: "BREAK YOUR LIMITS. BUILD YOUR LIFE.",
  shortTagline: "Where Privacy Meets Purpose",
  aboutTagline: "Goreflexa — Where Privacy Meets Purpose.",
  founder: "Nithin Mudavath",
  description:
    "Goreflexa combines strictly friends-only social networking with daily lifestyle scheduling, habit tracking, proof-verified Honor Scores, and smart routine guidance.",
  url: "https://www.goreflexa.com",
  appUrl: "https://app.goreflexa.com",
  foundedOrigin: "Hyderabad, India",

  contact: {
    supportEmail: "support@goreflexa.com",
    generalEmail: "hello@goreflexa.com",
    privacyEmail: "privacy@goreflexa.com",
    addressPlaceholder:
      "[Registered Office Street Address — Hyderabad, Telangana, India]",
    phonePlaceholder: "[Support Phone Number — To Be Added]",
    legalEntityPlaceholder: "Goreflexa [Legal Entity Name Placeholder]",
    responseTimeNote: "Typical support response within 1–2 business days.",
  },

  /**
   * Configurable application store links.
   * Populate NEXT_PUBLIC_GOOGLE_PLAY_URL / NEXT_PUBLIC_APP_STORE_URL when official store listings are live.
   * Never hardcode unverified store URLs.
   */
  stores: {
    googlePlay: {
      label: "Google Play",
      platform: "google-play",
      url: process.env.NEXT_PUBLIC_GOOGLE_PLAY_URL || null,
      statusNote:
        "Google Play listing link is configurable. In the meantime, Android users can download the official signed APK (v1.0.4) or open the Web App.",
      fallbackHref: "/download#android-apk",
    } satisfies StoreLinkConfig,
    appleAppStore: {
      label: "Apple App Store",
      platform: "apple-app-store",
      url: process.env.NEXT_PUBLIC_APP_STORE_URL || null,
      statusNote:
        "Apple App Store listing link is configurable. iPhone users (iOS 16.4+) can install Goreflexa immediately via Safari Add to Home Screen.",
      fallbackHref: "/download#ios-pwa",
    } satisfies StoreLinkConfig,
  },

  directDistribution: {
    webAppUrl: "https://app.goreflexa.com",
    androidApkUrl:
      "https://app.goreflexa.com/downloads/GoReflexa-v1.0.4-release.apk",
    androidPackageId: "com.goreflexa.app",
    androidVersion: "v1.0.4 (Build 104)",
    androidFileSize: "4.86 MB",
    androidMinOs: "Android 7.0+ (API 24–34)",
    androidSha256:
      "d303669e38fea56f1f7cbe5fd03d30147e7bad7ea2bb0368e906afa20930875a",
    certSubject:
      "CN=GoReflexa Release, OU=Mobile Security, O=GoReflexa, L=Bengaluru, ST=Karnataka, C=IN",
  },

  /**
   * Configurable social media links.
   */
  socialLinks: [
    {
      name: "X (Twitter)",
      href: process.env.NEXT_PUBLIC_TWITTER_URL || "https://twitter.com/goreflexa",
      handle: "@goreflexa",
    },
    {
      name: "LinkedIn",
      href:
        process.env.NEXT_PUBLIC_LINKEDIN_URL ||
        "https://linkedin.com/company/goreflexa",
      handle: "company/goreflexa",
    },
    {
      name: "Instagram",
      href:
        process.env.NEXT_PUBLIC_INSTAGRAM_URL ||
        "https://instagram.com/goreflexa",
      handle: "@goreflexa",
    },
    {
      name: "YouTube",
      href:
        process.env.NEXT_PUBLIC_YOUTUBE_URL || "https://youtube.com/@goreflexa",
      handle: "@goreflexa",
    },
  ],
} as const;

export const primaryNavigation = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Features", href: "/features" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Pricing", href: "/pricing" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact Us", href: "/contact" },
] as const;
