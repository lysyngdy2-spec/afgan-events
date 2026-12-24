// "On the way": a thin bar on top and a dimmed link from the tap until the next screen is up.
// Drawn from an attribute on <html>, so it works for every link and router call without React.
let delay = null, limit = null, link = null;

export function stopMoving() {
  clearTimeout(delay);
  clearTimeout(limit);
  delete document.documentElement.dataset.moving;
  if (link) delete link.dataset.going;
  link = null;
}

export function startMoving(url) {
  const to = new URL(url, window.location.href);
  if (to.pathname + to.search === window.location.pathname + window.location.search) return stopMoving(); // back to this screen: the earlier move is off
  const tapped = link;
  stopMoving();
  link = tapped;
  // A screen that is already here shows within a frame or two; don't flash the bar for it.
  delay = setTimeout(() => {
    document.documentElement.dataset.moving = '1';
    if (link) link.dataset.going = '1';
  }, 90);
  limit = setTimeout(stopMoving, 20000);
}

if (typeof window !== 'undefined') {
  // Remembers which link was tapped (a new tap replaces the last one).
  document.addEventListener('click', (e) => {
    if (link) delete link.dataset.going;
    link = e.target.closest?.('a[href]') || null;
  }, true);
  // Back from another site to a page the phone kept in memory.
  window.addEventListener('pageshow', (e) => { if (e.persisted) stopMoving(); });
}
