'use client';
import { monthLabel, shiftMonth } from '@/lib/hours';

const Chevron = ({ d }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;

// Right to left: the past is on the right. Stops at the first month with events and at this month.
export default function MonthBar({ month, min, max, onChange }) {
  return (
    <div className="hr-bar" role="group" aria-label="בחירת חודש">
      <button type="button" aria-label="החודש הקודם" disabled={month <= min} onClick={() => onChange(shiftMonth(month, -1))}><Chevron d="m9 6 6 6-6 6" /></button>
      <h2 aria-live="polite">{monthLabel(month)}</h2>
      <button type="button" aria-label="החודש הבא" disabled={month >= max} onClick={() => onChange(shiftMonth(month, 1))}><Chevron d="m15 6-6 6 6 6" /></button>
    </div>
  );
}
