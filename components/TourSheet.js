'use client';
import { useEffect, useRef } from 'react';

// The sheet every tour runs in: dots, a moving scene, a title, a line of text and the buttons.
// The tour itself (Tour, ClaudeTour) holds the slides and decides what the buttons do.
export default function TourSheet({ slides, i, dir, go, onClose, closeLabel, title, text, scene, extra, children }) {
  const box = useRef(null);
  const startX = useRef(null);
  const now = useRef({});
  now.current = { go, onClose };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    box.current?.focus();
    const key = (e) => {
      if (e.key === 'Escape') now.current.onClose();
      // RTL: the left arrow moves forward.
      if (e.key === 'ArrowLeft') now.current.go(1);
      if (e.key === 'ArrowRight') now.current.go(-1);
    };
    window.addEventListener('keydown', key);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', key); };
  }, []);

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-title" ref={box} tabIndex={-1}
      onPointerDown={(e) => { startX.current = e.clientX; }}
      onPointerUp={(e) => {
        if (startX.current == null) return;
        const dx = e.clientX - startX.current; startX.current = null;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
      }}>
      <div className="tour-sheet">
        <div className="row" style={{ minHeight: 42 }}>
          <div className="tour-dots" aria-hidden="true">{slides.map((id, j) => <span key={id} className={j === i ? 'on' : j < i ? 'past' : ''} />)}</div>
          {closeLabel && <button type="button" className="tour-skip" onClick={onClose}>{closeLabel}</button>}
        </div>
        <div key={slides[i]} className={`tour-body ${dir > 0 ? 'fwd' : 'back'}`}>
          <div className="tour-scene" aria-hidden="true">{scene}</div>
          <h2 id="tour-title" className="display" style={{ fontSize: 26, lineHeight: 1.2 }}>{title}</h2>
          <p className="muted" style={{ fontSize: 16, lineHeight: 1.55 }}>{text}</p>
          {extra}
        </div>
        <p className="sr-only" aria-live="polite">שלב {i + 1} מתוך {slides.length}</p>
        <div className="row" style={{ gap: 10 }}>
          {i > 0 ? <button type="button" className="btn ghost" onClick={() => go(-1)} style={{ flex: '0 0 auto' }}>הקודם</button> : <span />}
          {children}
        </div>
      </div>
    </div>
  );
}
