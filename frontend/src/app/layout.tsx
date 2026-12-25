import type { ReactNode } from 'react';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/playfair-display/600.css';
import '@fontsource/playfair-display/700.css';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { CallProvider } from '../context/CallContext';
import { ThemeProvider } from '../context/ThemeContext';
import { CompanionProvider } from '../context/CompanionContext';
import { NotificationPermissionPrompt } from '../components/NotificationPermissionPrompt';
import { UpdateModal } from '../components/UpdateModal';
import { WebUpdateNotification } from '../components/WebUpdateNotification';
import { MobileBottomNav } from '../components/MobileBottomNav';
import { PwaRegister } from '../components/PwaRegister';
import { AlarmManager } from '../components/AlarmManager';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'GoReflexa – Mindful Habit Tracking & Grounded Self-Improvement',
  description:
    'Build enduring daily rituals, verify real habit progress with authentic proof, and cultivate lifelong consistency with GoReflexa.',
  applicationName: 'GoReflexa',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    shortcut: '/favicon.ico',
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'GoReflexa',
  },
};

export const viewport: Viewport = {
  themeColor: '#F5F0E6',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="light"
      suppressHydrationWarning
    >
      <head>
        <link rel="preconnect" href="https://api.goreflexa.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://api.goreflexa.com" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="GoReflexa" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="format-detection" content="telephone=no" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </head>
      <body className="font-sans bg-[#F5F0E6] text-[#263746] min-h-screen selection:bg-[#174F4B] selection:text-[#FAF7F0] transition-colors duration-150">
        <ThemeProvider>
          <AuthProvider>
            <CompanionProvider>
              <CallProvider>
                {children}
                <AlarmManager />
                <NotificationPermissionPrompt />
                <UpdateModal />
                <WebUpdateNotification />
                <MobileBottomNav />
                <PwaRegister />
              </CallProvider>
            </CompanionProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
