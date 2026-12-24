'use client';
import './globals.css';
import ErrorScreen from '@/components/ErrorScreen';

// Last resort, when the frame around the screens failed too.
export default function GlobalError({ error }) {
  return (
    <html lang="he" dir="rtl">
      <body><ErrorScreen error={error} retry={() => window.location.reload()} /></body>
    </html>
  );
}
