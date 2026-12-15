import './globals.css';
import AppRuntime from '@/components/AppRuntime';

// One family across the app: Rubik (variable 400-800). Headings use its heavier weights instead of a
// second display face. Self-hosted from public/fonts (declared in globals.css): next/font/google
// fetched it from Google at build time, and Vercel builds started failing on that fetch (Dec 2026).

export const metadata = {
  title: 'Afgan S&L',
  description: 'ניהול אירועים של Afgan Sound & Light',
  appleWebApp: { capable: true, title: 'Afgan S&L', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};
export const viewport = { themeColor: '#08090B', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }) {
  return (
    <html lang="he" dir="rtl">
      <head>
        <link rel="preload" href="/fonts/rubik-hebrew.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/rubik-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}<AppRuntime /></body>
    </html>
  );
}
