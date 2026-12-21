import { useEffect, useState } from 'react';
import { ArrowUpRight, GitBranch, Network } from 'lucide-react';
import { SCOPE_ORDER, scenarioScope, sceneColor, type Component, type GraphData, type ScopeKey } from '../types.ts';
import { SCOPE_TEXT, UI, type Lang } from '../i18n.ts';

export default function ComponentGrid({ data, lang, onOpen }: { data: GraphData; lang: Lang; onOpen: (id: string) => void }) {
  const t = UI[lang];
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [data]);
  const nodes = new Map(data.nodes.map(n => [n.id, n]));
  const count = 12;
  const pages = Math.max(1, Math.ceil(data.components.length / count));

  const colors = (c: Component) => {
    const counts = new Map<string, number>();
    for (const id of c.node_ids) {
      for (const s of nodes.get(id)?.scenarios || []) counts.set(s, (counts.get(s) || 0) + 1);
    }
    return [...counts];
  };

  const scopesOf = (c: Component): ScopeKey[] => {
    if (c.scopes?.length) return c.scopes;
    const set = new Set<ScopeKey>(c.scenarios.map(scenarioScope));
    return SCOPE_ORDER.filter(s => set.has(s));
  };

  const isScene = data.nodes[0]?.kind === 'scene';

  return (
    <div className="component-grid-view" data-testid="component-grid">
      <div className="grid-heading">
        <div className="eyebrow">{t.gridKicker}</div>
        <h1>{t.gridTitle}</h1>
        <p>{t.gridSub(data.components.length)}</p>
      </div>
      <div className="component-grid">
        {data.components.slice(page * count, (page + 1) * count).map((c, i) => {
          const scopes = scopesOf(c);
          return (
            <button className="component-card" key={c.id} onClick={() => onOpen(c.id)}>
              <div className="component-card-top">
                <span className="component-rank">#{String(page * count + i + 1).padStart(2, '0')}</span>
                <div className="component-scope-tags">
                  {scopes.map(sc => (
                    <span key={sc} className={`scope-chip scope-chip-${sc}`}>{SCOPE_TEXT[sc][lang].short}</span>
                  ))}
                </div>
                <ArrowUpRight size={15} />
              </div>
              <h2>
                {isScene ? c.n_nodes : c.n_prs} <small>{isScene ? t.graphsLabel : 'PR'}</small>
              </h2>
              <p>
                {c.n_nodes} {t.nodesUnit} · {c.graph_ids.length} {t.graphsUnit}
                {(c.branches?.length || 0) > 1 && <> · <GitBranch size={11} /> {c.branches!.length}</>}
                {(c.repos?.length || 0) > 1 && <> · <Network size={11} /> {c.repos!.length}</>}
              </p>
              <div className="scenario-bar">
                {colors(c).map(([s, n]) => (
                  <i key={s} style={{ flex: n, background: sceneColor(s) }} title={`${s}: ${n}`} />
                ))}
              </div>
              <span className="component-scenes">{c.scenarios.join(' · ')}</span>
              <strong>{t.gridOpen} →</strong>
            </button>
          );
        })}
      </div>
      <div className="pagination">
        <button aria-label={t.prevPage} disabled={!page} onClick={() => setPage(n => n - 1)}>← {t.prevPage}</button>
        <span>{page + 1} / {pages}</span>
        <button aria-label={t.nextPage} disabled={page + 1 >= pages} onClick={() => setPage(n => n + 1)}>{t.nextPage} →</button>
      </div>
    </div>
  );
}
