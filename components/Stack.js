'use client';
import { Children, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import './stack.css';

// A pile of cards folded into its top one. Tap the top card and the cards behind it slide out below.
// One pile is open at a time per screen: every pile of a screen gets the same `state` from useOpen.
const GAP = 8, PEEK = 8;
// Used for the first (server) paint only. The real heights are measured before anything is shown moving.
const TOP = 72, CARD = 64;
const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;

// Kept outside the screen, so coming back from an event finds the same pile open.
const memory = {};
export function useOpen(screen, initial = null) {
  const [open, set] = useState(() => (screen in memory ? memory[screen] : initial));
  return [open, (id) => { memory[screen] = id; set(id); }];
}

// While one pile closes and another opens, hold the tapped card under the finger.
function hold(el) {
  const from = el.getBoundingClientRect().top;
  const end = performance.now() + 650;
  let stop = false;
  const quit = () => { stop = true; };
  window.addEventListener('touchstart', quit, { once: true, passive: true });
  window.addEventListener('wheel', quit, { once: true, passive: true });
  const step = () => {
    if (!stop && el.isConnected && performance.now() < end) {
      const off = el.getBoundingClientRect().top - from;
      if (Math.abs(off) > 0.5) window.scrollBy(0, off);
      requestAnimationFrame(step);
    } else {
      window.removeEventListener('touchstart', quit);
      window.removeEventListener('wheel', quit);
    }
  };
  requestAnimationFrame(step);
}

export default function Stack({ id, title, sub, count, tone = '', state, children }) {
  const [openId, setOpen] = state;
  const open = openId === id;
  const cards = Children.toArray(children);
  const n = cards.length;
  const box = useRef(null);
  const uid = useId();
  const [h, setH] = useState(null); // measured heights: [top card, ...cards]
  const [live, setLive] = useState(false);

  useIsoLayout(() => {
    const els = [...box.current.children];
    const read = () => setH((old) => {
      const now = els.map((e) => e.offsetHeight);
      return old?.length === now.length && old.every((v, i) => v === now[i]) ? old : now;
    });
    read();
    const ro = new ResizeObserver(read);
    els.forEach((e) => ro.observe(e));
    return () => ro.disconnect();
  }, [n]);
  useEffect(() => {
    let f = requestAnimationFrame(() => { f = requestAnimationFrame(() => setLive(true)); });
    return () => cancelAnimationFrame(f);
  }, []);

  const top = h?.[0] ?? TOP;
  let y = top;
  const place = cards.map((_, i) => {
    const mine = h?.[i + 1] ?? CARD;
    const level = Math.min(i + 1, 2);
    const at = open ? y + GAP : top - mine + PEEK * level;
    y += GAP + mine;
    return {
      transform: `translate3d(0,${at}px,0) scale(${open ? 1 : 1 - level * 0.05})`,
      opacity: open || i < 2 ? 1 : 0,
      // A card taller than the top one must not stick out above it while folded.
      clipPath: `inset(${open ? 0 : Math.max(0, mine - top)}px 0 0 0 round 22px)`,
      zIndex: n - i,
      transitionDelay: open ? `${Math.min(i, 7) * 18}ms` : '0ms',
    };
  });

  return (
    <section ref={box} className={`pile${open ? ' open' : ''}${live ? ' live' : ''}`} style={{ height: open ? y : top + PEEK * Math.min(n, 2) }}>
      <h2 className="pile-top" style={{ zIndex: n + 1 }}>
        <button type="button" aria-expanded={open} aria-controls={n ? uid : undefined} onClick={(e) => { hold(e.currentTarget); setOpen(open ? null : id); }}>
          <span className="pile-t">
            <b>{title}</b>
            <span className="pile-sub"><span aria-hidden={open}>{sub}</span><span aria-hidden={!open}>הצג פחות</span></span>
          </span>
          {count != null && <bdi className={`pile-n ${tone}`}>{count}</bdi>}
          <svg className="pile-chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h2>
      {cards.map((c, i) => <div key={c.key ?? i} id={i ? undefined : uid} className="pile-card" style={place[i]} inert={!open}>{c}</div>)}
    </section>
  );
}
