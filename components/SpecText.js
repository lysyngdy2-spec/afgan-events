import { lineDir, specLines } from '@/lib/specText';

// <bdi> per line: an all-English line keeps its own order while the list stays right-aligned.
export default function SpecText({ text }) {
  return (
    <div className="spec-text">
      {specLines(text).map((l, i) => (l.kind === 'gap'
        ? <div key={i} className="gap" aria-hidden />
        : <p key={i} className={l.kind}><bdi dir={lineDir(l.parts.map((p) => p.text).join(''))}>{l.parts.map((p, j) => (p.bold ? <b key={j}>{p.text}</b> : p.text))}</bdi></p>))}
    </div>
  );
}
