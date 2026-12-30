// The few line icons the screens share.
const D = {
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'm9 6 6 6-6 6', // right to left: back points right
  go: 'm15 6-6 6 6 6',
  check: 'm6 12.5 4 4 8-9',
  waze: 'M3 11 21 3l-8 18-2.6-7.4Z',
  phone: 'M21 16.4v2.7a1.9 1.9 0 0 1-2 1.9A17.4 17.4 0 0 1 3 5a1.9 1.9 0 0 1 1.9-2h2.7a1.5 1.5 0 0 1 1.5 1.2l.7 3a1.5 1.5 0 0 1-.4 1.4L8 10a13.5 13.5 0 0 0 6 6l1.4-1.4a1.5 1.5 0 0 1 1.4-.4l3 .7a1.5 1.5 0 0 1 1.2 1.5Z',
  calendar: 'M6 4h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM16 2v4M8 2v4M3 10h18',
};
export default function Ico({ name, size = 20, w = 2.4 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={D[name]} /></svg>;
}
