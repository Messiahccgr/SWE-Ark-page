import { Fragment, type ReactNode } from 'react';
// React escapes all source text; only explicit http(s) links become anchors.
function inline(text: string): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>]+)/g).map((part, i) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const match = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (match) return <a key={i} href={match[2]} target="_blank" rel="noreferrer">{match[1]}</a>;
    if (/^https?:\/\//.test(part)) return <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}
export default function MarkdownLite({ text }: { text: string }) {
  const lines = text.split('\n'), blocks: ReactNode[] = []; let i = 0;
  while (i < lines.length) {
    const line = lines[i++];
    if (line.startsWith('```')) { const code: string[] = []; while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++]); i++; blocks.push(<pre key={i}><code>{code.join('\n')}</code></pre>); }
    else if (/^#{1,6}\s/.test(line)) blocks.push(<h4 key={i}>{inline(line.replace(/^#+\s/, ''))}</h4>);
    else if (/^\s*([-*+] |\d+\. )/.test(line)) { const entries = [line]; while (i < lines.length && /^\s*([-*+] |\d+\. )/.test(lines[i])) entries.push(lines[i++]); blocks.push(<ul key={i}>{entries.map((item, n) => <li key={n}>{inline(item.replace(/^\s*([-*+] |\d+\. )/, ''))}</li>)}</ul>); }
    else if (/^>/.test(line)) blocks.push(<blockquote key={i}>{inline(line.replace(/^>\s?/, ''))}</blockquote>);
    else if (line.trim()) blocks.push(<p key={i}>{inline(line)}</p>);
  }
  return <div className="markdown-body">{blocks}</div>;
}
