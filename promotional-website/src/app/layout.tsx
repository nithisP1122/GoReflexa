import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  themeColor: "#0B0B0C",
};

export const metadata: Metadata = {
  title: "GoReflexa | Build Better Habits. Stay Connected.",
  description:
    "Friends-only habit accountability platform with My Habits, integrated Alarms, 24h Social Feed Notes, Direct Messages, Huddles, and WebRTC Audio & Video calls.",
  keywords: [
    "Habit Tracker",
    "Habit Accountability",
    "Friends-Only Social Feed",
    "Huddles",
    "Personal Productivity",
    "Habit Alarms",
    "GoReflexa",
  ],
  authors: [{ name: "GoReflexa Team" }],
  creator: "GoReflexa",
  publisher: "GoReflexa",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    apple: "/icon-192.png",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://goreflexa.com",
    title: "GoReflexa — Build Better Habits. Stay Connected.",
    description:
      "Friends-only habit accountability platform with My Habits, integrated Alarms, Social Feed Notes, Direct Messages, Huddles, and Audio & Video calls.",
    siteName: "GoReflexa",
  },
  twitter: {
    card: "summary_large_image",
    title: "GoReflexa — Build Better Habits. Stay Connected.",
    description:
      "Friends-only habit accountability platform with My Habits, Alarms, Social Feed Notes, Huddles, and Audio & Video calls.",
    creator: "@goreflexa",
  },
  metadataBase: new URL("https://goreflexa.com"),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="scroll-smooth dark">
      <body className="min-h-screen bg-[#0B0B0C] text-white font-sans antialiased selection:bg-[#A63D46] selection:text-white">
        {children}
      </body>
    </html>
  );
}
