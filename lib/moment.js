import { dayCount, hm } from './format';

// The three times of an event, in order, for the glass bar on its page.
export const timesOf = (e) => [['הקמה', e.setup_time], ['התחלה', e.start_time], ['פירוק', e.end_time]].map(([label, t]) => ({ label, time: hm(t) }));

// Which of them comes next: arrival until the crew is there, then the start, then the teardown.
// A time earlier than the one before it is after midnight. -1 once it is all over. Pure but for the clock.
export function nextTime(e, now = new Date()) {
  const [h, m] = now.toLocaleTimeString('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).split(':').map(Number);
  const at = h * 60 + m - dayCount(e.event_date) * 1440;
  let last = -1;
  return timesOf(e).findIndex(({ time }) => {
    if (!time) return false;
    let t = Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    while (t < last) t += 1440;
    last = t;
    return t > at;
  });
}
