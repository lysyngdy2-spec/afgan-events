// Pasted spec text -> lines to show. Text copied from Claude or ChatGPT carries Markdown marks
// (**, ##, | tables |); people on site should see a clean list, not the marks.
// specLines(text) -> [{ kind: 'head' | 'item' | 'line' | 'gap', parts: [{ text, bold }] }]. Pure.
const inline = (s) => s
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/`([^`]*)`/g, '$1')
  .split(/(\*\*[^*]+\*\*|__[^_]+__)/)
  .filter(Boolean)
  .map((p) => (/^(\*\*|__).+\1$/s.test(p) ? { text: p.slice(2, -2), bold: true } : { text: p, bold: false }));

export function specLines(input) {
  const out = [];
  for (const raw of String(input || '').split(/\r?\n/)) {
    let s = raw.trim();
    if (/^```/.test(s) || /^([-*_]\s*){3,}$/.test(s) || /^\|?[\s:|-]*-{2,}[\s:|-]*$/.test(s)) continue;
    if (!s) { if (out.length && out[out.length - 1].kind !== 'gap') out.push({ kind: 'gap', parts: [] }); continue; }
    if (/^\|.*\|$/.test(s)) s = '- ' + s.slice(1, -1).split('|').map((c) => c.trim()).filter(Boolean).join(' · ');
    s = s.replace(/^>\s*/, '');
    // A heading: ## x, a line that is all bold, or a short line ending in a colon.
    const head = s.match(/^#{1,6}\s+(.+?)\s*#*$/) || s.match(/^\*\*([^*]+)\*\*:?$/) || s.match(/^([^-*•●▪:]{2,40}):$/);
    const item = s.match(/^[-*•●▪]\s+(.+)$/);
    if (head) out.push({ kind: 'head', parts: [{ text: head[1].replace(/\*\*/g, '').replace(/:$/, ''), bold: false }] });
    else out.push({ kind: item ? 'item' : 'line', parts: inline(item ? item[1] : s) });
  }
  while (out.length && out[out.length - 1].kind === 'gap') out.pop();
  return out;
}

// The same text without the marks, for the box where it is pasted and edited.
export const cleanSpec = (input) => specLines(input).map((l) => {
  const t = l.parts.map((p) => p.text).join('');
  return l.kind === 'head' ? `${t}:` : l.kind === 'item' ? `- ${t}` : t;
}).join('\n');

// "auto" goes by the first letter, so "2x רמקולים" would be laid out left to right.
export const lineDir = (s) => (!s || /[\u0590-\u05ff]/.test(s) ? 'rtl' : 'ltr');
