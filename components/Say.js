'use client';
import { useEffect, useState } from 'react';
import './stack.css';

// One short confirmation above the tab bar: say('עידן שובץ').
export const say = (text) => window.dispatchEvent(new CustomEvent('afgan:say', { detail: text }));

export default function Say() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let t;
    const on = (e) => { setMsg({ text: e.detail, at: Date.now() }); clearTimeout(t); t = setTimeout(() => setMsg(null), 2600); };
    window.addEventListener('afgan:say', on);
    return () => { clearTimeout(t); window.removeEventListener('afgan:say', on); };
  }, []);
  return <div className="say-box" role="status">{msg && <p key={msg.at} className="say-pop">{msg.text}</p>}</div>;
}
