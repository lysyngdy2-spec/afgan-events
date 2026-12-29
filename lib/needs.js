import { firstName } from './names';

// What an event needs from whoever is looking, in one place for Home, Events and the event page.
// me = { canEdit, userId }.
export const myStatus = (e, me) => e.event_staff.find((s) => s.user_id === me.userId)?.status;
const nobody = (e) => !e.event_staff.some((s) => s.status !== 'declined');

// The only words a row in a list may carry. No word = nothing to do there.
export function tagOf(e, me) {
  const mine = myStatus(e, me);
  if (mine === 'pending') return { tone: 'y', text: 'ממתין לך' };
  if (me.canEdit) {
    if (nobody(e)) return { tone: '', text: 'בלי צוות' };
    return e.event_staff.some((s) => s.status === 'declined') ? { tone: '', text: 'צריך מחליף' } : null;
  }
  return mine === 'declined' ? { tone: 'm', text: 'לא מגיע' } : null;
}

// todo: things to do, nearest event first. waiting: invites nobody answered yet (editors only).
export function needsOf(events, me) {
  const todo = [], waiting = [];
  for (const e of events) {
    if (myStatus(e, me) === 'pending') todo.push({ key: e.id, kind: 'answer', e });
    if (!me.canEdit) continue;
    if (nobody(e) && !e.event_staff.length) todo.push({ key: `${e.id}-crew`, kind: 'crew', e });
    for (const s of e.event_staff) {
      const who = { id: s.user_id, name: firstName(s.profiles?.name) };
      if (s.status === 'declined') todo.push({ key: `${e.id}-${s.user_id}`, kind: 'swap', e, who });
      else if (s.status === 'pending' && s.user_id !== me.userId) waiting.push({ key: `${e.id}-${s.user_id}`, e, who });
    }
  }
  return { todo, waiting };
}
