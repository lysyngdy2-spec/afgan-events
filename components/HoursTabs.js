import Link from 'next/link';
import './events-list.css';

// Admins only: the crew's hours, and their own (some managers also work events).
export default function HoursTabs({ on }) {
  return (
    <nav className="ev-seg" aria-label="תצוגה">
      <Link href="/hours/team" aria-current={on === 'team' ? 'page' : undefined} replace>העובדים</Link>
      <Link href="/hours" aria-current={on === 'mine' ? 'page' : undefined} replace>השעות שלי</Link>
    </nav>
  );
}
