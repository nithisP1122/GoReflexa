import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { CallProvider } from '../context/CallContext';
import { ThemeProvider } from '../context/ThemeContext';
import { CompanionProvider } from '../context/CompanionContext';
import { NotificationPermissionPrompt } from '../components/NotificationPermissionPrompt';
import { UpdateModal } from '../components/UpdateModal';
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
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'GoReflexa',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B0B0C',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="GoReflexa" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="format-detection" content="telephone=no" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var theme = localStorage.getItem('goreflexa-theme');
                var isDark = theme ? (theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) : true;
                if (isDark) {
                  document.documentElement.classList.add('dark');
                  document.documentElement.setAttribute('data-theme', 'dark');
                  document.documentElement.style.colorScheme = 'dark';
                } else {
                  document.documentElement.classList.remove('dark');
                  document.documentElement.setAttribute('data-theme', 'light');
                  document.documentElement.style.colorScheme = 'light';
                }
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="bg-[#0B0B0C] text-[#FFFFFF] antialiased min-h-screen selection:bg-[#A63D46] selection:text-white transition-colors duration-150">
        <ThemeProvider>
          <AuthProvider>
            <CompanionProvider>
              <CallProvider>
                {children}
                <AlarmManager />
                <NotificationPermissionPrompt />
                <UpdateModal />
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
