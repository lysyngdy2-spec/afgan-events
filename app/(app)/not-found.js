import Link from 'next/link';

// E.g. a notification about an event that was cancelled and deleted since, or a deleted spec.
export default function NotFound() {
  return (
    <main className="page" style={{ minHeight: '70dvh', justifyContent: 'center', textAlign: 'center' }}>
      <h1 className="display" style={{ fontSize: 26 }}>זה כבר לא כאן</h1>
      <p className="muted">מה שחיפשת נמחק, או שהקישור ישן.</p>
      <Link href="/events" className="btn">לכל האירועים</Link>
    </main>
  );
}
