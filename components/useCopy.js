'use client';
import { useEffect, useRef, useState } from 'react';

// Copies text and says so for a moment: [what to say, copy(text) => did it work].
export function useCopy() {
  const [said, setSaid] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text) => {
    let done = true;
    try { await navigator.clipboard.writeText(text); } catch { done = false; }
    setSaid(done ? 'הועתק' : 'לא הועתק, מסמנים ומעתיקים ידנית');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(''), 2500);
    return done;
  };
  return [said, copy];
}
