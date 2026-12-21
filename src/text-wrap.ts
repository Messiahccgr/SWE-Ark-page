// Keep Latin words together, allowing breaks after hyphens/slashes and between CJK characters.
// Opening quotes/brackets stay attached to the word that follows them and closing punctuation to
// the word before it, so `Identifier` or (note) is never split from its delimiter. Dotted names and
// versions (v2.0.1, README.md) are single tokens. Only split a word when it cannot fit on an empty line.
// The pieces are regex literals (via .source) so the backtick needs no escaping.
const WORD = /[\p{Script=Latin}\p{N}\p{M}_]+/u.source;
const OPEN = /[\p{Ps}\p{Pi}"'`]*/u.source;
const CLOSE = /[\p{Pe}\p{Pf}"'`.,;:!?]*/u.source;
const TOKEN = new RegExp(String.raw`${OPEN}${WORD}(?:['’]${WORD})*(?:\.${WORD})*[-/]?${CLOSE}|\s+|[^\s]`, 'gu');
// A line never starts with closing punctuation; it hangs past the margin instead.
const CLOSING = /^[\p{Pe}\p{Pf}.,;:!?。，、；：！？]$/u;

export function wrapText(text: string, width: number, measure: (value: string) => number, limit = 2): string[] {
  const tokens = text.match(TOKEN) || [];
  const result: string[] = [];
  let line = '';
  const push = () => { if (line.trim()) result.push(line.trimEnd()); line = ''; };
  for (const token of tokens) {
    if (/^\s+$/.test(token)) { if (line) line += ' '; continue; }
    if (measure(line + token) > width && !(line && CLOSING.test(token))) push();
    if (measure(token) <= width) line += token;
    else for (const char of token) {
      if (line && measure(line + char) > width) push();
      line += char;
    }
    if (result.length >= limit) break;
  }
  push();
  if (result.length > limit) {
    let last = result[limit - 1];
    while (last && measure(last + '…') > width) last = Array.from(last).slice(0, -1).join('');
    result[limit - 1] = last.trimEnd() + '…';
  }
  return result.slice(0, limit);
}
