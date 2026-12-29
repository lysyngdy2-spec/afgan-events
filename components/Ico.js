// The few line icons the screens share.
const D = {
  plus: 'M12 5v14M5 12h14',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'm9 6 6 6-6 6', // right to left: back points right
  go: 'm15 6-6 6 6 6',
  check: 'm6 12.5 4 4 8-9',
  calendar: 'M6 4h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3ZM16 2v4M8 2v4M3 10h18',
};
export default function Ico({ name, size = 20, w = 2.4 }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={D[name]} /></svg>;
}
