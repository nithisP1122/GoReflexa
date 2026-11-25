import './globals.css';
import { AdminAuthProvider } from '../context/AdminAuthContext';
import { AdminThemeProvider } from '../context/ThemeContext';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'GoReflexa – Administrator Control Portal',
  description: 'Mission control and moderation suite for GoReflexa.',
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
    title: 'GoReflexa Admin',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B0B0C',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" data-theme="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                document.documentElement.classList.add('dark');
                document.documentElement.setAttribute('data-theme', 'dark');
                document.documentElement.style.colorScheme = 'dark';
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className="bg-[#0B0B0C] text-white antialiased min-h-screen font-sans selection:bg-[#A63D46] selection:text-white transition-colors duration-150">
        <AdminThemeProvider>
          <AdminAuthProvider>{children}</AdminAuthProvider>
        </AdminThemeProvider>
      </body>
    </html>
  );
}
