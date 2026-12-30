import { useCallback, useEffect, useRef, useState } from 'react';

const MS = 280;

// Nested folds, one open at a time on each level, with nothing jumping under the finger.
// Heights and page scroll move in the same frames: when a fold above the tapped one closes,
// the tapped header stays where it is, and a list longer than the screen glides to the top.
// Inside `root`, a fold is [data-fold=id] holding a header and [data-panel=id].
// Panels are rendered with a constant `hidden`; from then on only this hook shows and hides them
// (React leaves an attribute alone while its prop doesn't change).
export function useFold(root) {
  const [open, setOpen] = useState({ cat: null, sub: null });
  const now = useRef(open);
  const finish = useRef(null);
  useEffect(() => () => finish.current?.(), []);

  const toggle = useCallback((id, isSub = false) => {
    finish.current?.();
    const box = root.current;
    if (!box) return;
    const panelOf = (k) => box.querySelector(`[data-panel="${k}"]`);
    const { cat, sub } = now.current;
    const was = isSub ? sub : cat;
    const opening = was !== id;
    const next = isSub ? { cat, sub: opening ? id : null } : { cat: opening ? id : null, sub: null };
    now.current = next;
    setOpen(next);

    const node = box.querySelector(`[data-fold="${id}"]`);
    const panel = panelOf(id);
    const pinned = box.querySelector('.gp-sub > h3');
    const safe = (pinned && parseFloat(getComputedStyle(pinned).top)) || 0;
    const top = node.getBoundingClientRect().top - safe;
    const y0 = window.scrollY;
    const moves = [];
    let above = 0;
    if (was) {
      const p = panelOf(was), h = p.offsetHeight;
      if (was !== id && p.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) above = h;
      moves.push({ p, from: h, to: 0, hide: true });
      // An open type inside a closing category goes with it, without a move of its own.
      if (!isSub && sub) { const q = panelOf(sub); moves.push({ p: q, from: q.offsetHeight, to: q.offsetHeight, hide: true }); }
    }
    let y1 = y0;
    if (opening) {
      panel.hidden = false;
      const h = panel.offsetHeight;
      moves.push({ p: panel, from: 0, to: h });
      const fits = top > 0 && top + safe + node.firstElementChild.offsetHeight + h < window.innerHeight - 100;
      y1 = Math.max(0, fits ? y0 - above : y0 + top - above - 10);
    } else if (top < 0) y1 = Math.max(0, y0 + top - 10); // its header was pinned while the list was scrolled

    let hands = false; // the person started scrolling: leave the page to them
    const grab = () => { hands = true; };
    window.addEventListener('touchstart', grab, { passive: true });
    window.addEventListener('wheel', grab, { passive: true });
    let raf = 0;
    const set = (e) => {
      for (const m of moves) m.p.style.height = `${m.from + (m.to - m.from) * e}px`;
      if (!hands && y1 !== y0) window.scrollTo(0, y0 + (y1 - y0) * e);
    };
    finish.current = () => {
      finish.current = null;
      cancelAnimationFrame(raf);
      window.removeEventListener('touchstart', grab);
      window.removeEventListener('wheel', grab);
      set(1);
      for (const m of moves) { m.p.style.height = ''; if (m.hide) m.p.hidden = true; }
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish.current();
    const t0 = performance.now();
    set(0);
    const step = (t) => {
      const k = Math.min(1, Math.max(0, (t - t0) / MS));
      if (k === 1) return finish.current?.();
      set(1 - (1 - k) ** 3);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }, [root]);

  // From the stage straight to a type's list, however far down it is.
  const go = useCallback((cat, sub) => {
    finish.current?.();
    const box = root.current;
    if (!box) return;
    const panelOf = (k) => box.querySelector(`[data-panel="${k}"]`);
    for (const k of [now.current.cat, now.current.sub]) if (k) panelOf(k).hidden = true;
    panelOf(cat).hidden = false;
    panelOf(sub).hidden = false;
    now.current = { cat, sub };
    setOpen(now.current);
    const head = box.querySelector(`[data-fold="${sub}"] .gp-head`);
    const safe = parseFloat(getComputedStyle(head.parentElement).top) || 0;
    head.focus({ preventScroll: true });
    window.scrollTo({
      top: window.scrollY + head.getBoundingClientRect().top - safe - 10,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    });
  }, [root]);

  return [open, toggle, go];
}
