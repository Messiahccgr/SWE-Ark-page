import { wrapText } from './text-wrap.ts';
import { CARD, type LayoutResult } from './diagram.ts';
import { darkTint, displayTitle, repoColor, sceneColor, shortRepo, type GraphData } from './types.ts';
import { UI, type Lang } from './i18n.ts';

const escape = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);

function lines(text: string, limit = 33) {
  return wrapText(text, limit, value => Array.from(value).reduce((total, char) => total + (char.charCodeAt(0) > 255 ? 1.8 : 1), 0));
}

export function saveSvg(
  data: GraphData,
  layout: LayoutResult,
  paths: { id: string; path: string; color: string; dashed: string | undefined; directed: boolean }[],
  repo: string,
  theme: 'light' | 'dark' = 'light',
  lang: Lang = 'zh',
) {
  const t = UI[lang];
  const background = theme === 'dark' ? '#0B1321' : '#F5F7FB';
  const card = theme === 'dark' ? '#111D31' : '#FFFFFF';
  const ink = theme === 'dark' ? '#EDF3FF' : '#101C37';
  const border = theme === 'dark' ? '#2E4162' : '#C3CFE3';
  const muted = theme === 'dark' ? '#A2B1C9' : '#5A6780';
  const positions = Object.values(layout.positions);
  if (!positions.length) return;
  const multiRepo = new Set(data.nodes.map(n => n.repo).filter(Boolean)).size > 1;
  const width = Math.max(680, ...positions.map(p => p.x + CARD.width), ...layout.frames.map(f => f.x + f.width)) + 96;
  const height = Math.max(...positions.map(p => p.y + CARD.height), ...layout.frames.map(f => f.y + f.height)) + 164;
  const legendLine = lang === 'en'
    ? `${data.nodes.length} nodes · ${paths.length} edges · SWE-Ark · Blue: same-branch · Teal: cross-branch · Dashed crimson: cross-repository`
    : `${data.nodes.length} 个节点 · ${paths.length} 条边 · SWE-Ark · 蓝色：同分支 · 青绿色：跨分支 · 红色虚线：跨仓库`;

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.min(1800, width)}" height="${(Math.min(1800, width) * height) / width}" viewBox="0 0 ${width} ${height}">`,
    `<title>${escape(repo)} — SWE-Ark</title>`,
    `<desc>${data.nodes.length} nodes, ${paths.length} edges. Software development graph from SWE-Ark dev scenarios.</desc>`,
    `<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8Z" fill="${muted}"/></marker></defs>`,
    `<rect width="100%" height="100%" fill="${background}"/>`,
    `<g font-family="Inter Variable,Inter,Arial,Noto Sans SC Variable,Noto Sans SC,sans-serif">`,
    `<text x="48" y="42" font-size="21" font-weight="700" fill="${ink}">${escape(repo)} · ${escape(data.id || (lang === 'en' ? 'Development graph' : '开发图'))}</text>`,
    `<text x="48" y="66" font-size="12.5" fill="${muted}">${escape(legendLine)}</text>`,
    `<g transform="translate(48 100)">`,
  ];
  for (const f of layout.frames) {
    parts.push(`<rect x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" rx="4" fill="${card}" stroke="${border}"/><text x="${f.x + 16}" y="${f.y + 26}" font-size="12.5" font-family="monospace" fill="${muted}">${escape(t.componentPrefix(String(f.index + 1).padStart(2, '0')))} · ${f.count} ${escape(t.nodesUnit)}</text>`);
  }
  for (const e of paths) {
    parts.push(`<path d="${escape(e.path)}" fill="none" stroke="${e.color}" stroke-width="1.5"${e.dashed ? ` stroke-dasharray="${e.dashed}"` : ''}${e.directed ? ' marker-end="url(#arrow)"' : ''}/>`);
  }
  for (const n of data.nodes) {
    const p = layout.positions[n.id];
    if (!p) continue;
    const base = multiRepo && n.repo ? repoColor(n.repo, repo) : sceneColor(n.scenarios[0] || '');
    const accent = theme === 'dark' ? darkTint(base) : base;
    const codeColor = sceneColor(n.scenarios[0] || '');
    const footerRight = multiRepo && n.repo ? shortRepo(n.repo) : n.branch || (n.kind === 'scene' ? `${n.n_prs || 0} PR` : '');
    parts.push(`<g transform="translate(${p.x} ${p.y})"><title>${escape(displayTitle(n.title))}</title><rect width="${CARD.width}" height="${CARD.height}" rx="4" fill="${card}" stroke="${border}"/><rect x="0" y="1" width="3.5" height="${CARD.height - 2}" fill="${accent}"/><text x="14" y="25" font-size="13" font-family="monospace" font-weight="700" fill="${accent}">${escape(n.kind === 'pr' ? `#${n.pr}` : n.scenarios[0] || n.kind)}</text>`);
    lines(displayTitle(n.title)).forEach((line, i) => parts.push(`<text x="14" y="${52 + i * 20}" font-size="13" fill="${ink}">${escape(line)}</text>`));
    parts.push(`<text x="14" y="112" font-size="11" font-family="monospace" fill="${theme === 'dark' ? darkTint(codeColor) : codeColor}">${escape(n.scenarios.slice(0, 3).join(' · '))}</text><text x="${CARD.width - 12}" y="112" text-anchor="end" font-size="10.5" font-family="monospace" fill="${muted}">${escape(footerRight)}</text></g>`);
  }
  parts.push('</g></g></svg>');
  const url = URL.createObjectURL(new Blob(parts, { type: 'image/svg+xml;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `swe-ark-${repo.replace(/[^a-zA-Z0-9_-]/g, '-')}.svg`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
