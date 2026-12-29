'use client';
import { useState } from 'react';

export default function CopyAddress({ address }) {
  const [said, setSaid] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(address); setSaid('הועתק'); } catch { setSaid('לא הועתק. סמן את הכתובת והעתק ידנית'); }
    setTimeout(() => setSaid(''), 2500);
  };
  return (
    <>
      <code dir="ltr" style={{ padding: 12, borderRadius: 14, background: 'var(--surface-2)', fontSize: 14, overflowWrap: 'anywhere', textAlign: 'left', userSelect: 'all', WebkitUserSelect: 'all' }}>{address}</code>
      <button type="button" className="btn accent full" onClick={copy} aria-live="polite">{said || 'העתק כתובת'}</button>
    </>
  );
}
