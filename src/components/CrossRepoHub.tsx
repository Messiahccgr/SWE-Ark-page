import SectionNav from './SectionNav';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Boxes, GitMerge, Network, Search } from 'lucide-react';
import {
  SCOPE_INFO,
  format,
  repoColor,
  sceneColor,
  sceneInk,
  shortRepo,
  type CrossRepoUnit,
  type Index,
} from '../types.ts';
import { TOPOLOGY_SHORT, UI, scenarioName, type Lang } from '../i18n.ts';
import ScenarioGuide from './ScenarioGuide.tsx';

interface Props {
  index: Index;
  lang: Lang;
  onScene: (id: string, repo?: string) => void;
  onRepo: (repo: string) => void;
}

const CROSS_SCENARIOS = SCOPE_INFO.cross_repo.scenarios;

export default function CrossRepoHub({ index, lang, onScene, onRepo }: Props) {
  const t = UI[lang];
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [kind, setKind] = useState<'all' | 'spec' | 'pair'>('all');
  const [scenario, setScenario] = useState<string>('all');
  const [query, setQuery] = useState('');

  const units: CrossRepoUnit[] = index.cross_repo_units || [];

  const filteredUnits = useMemo(() => {
    const q = query.trim().toLowerCase();
    return units
      .filter(u => {
        if (kind !== 'all' && u.kind !== kind) return false;
        if (scenario !== 'all' && !u.scenarios.includes(scenario)) return false;
        if (q && !`${u.label} ${u.unit} ${u.repos.join(' ')}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .map(u => ({
        ...u,
        visibleGraphs: scenario === 'all' ? u.graphs : u.graphs.filter(g => g.scenario === scenario),
      }))
      .filter(u => u.visibleGraphs.length > 0);
  }, [units, kind, scenario, query]);

  const totalGraphs = useMemo(() => units.reduce((sum, u) => sum + u.n_graphs, 0), [units]);
  const specCount = useMemo(() => units.filter(u => u.kind === 'spec').length, [units]);
  const pairCount = useMemo(() => units.filter(u => u.kind === 'pair').length, [units]);
  const uniqueRepos = useMemo(() => new Set(units.flatMap(u => u.repos)).size, [units]);

  return (
    <main className="dashboard cross-repo-hub" data-testid="cross-repo-hub">
      <header className="monograph-header">
        <div className="monograph-meta">
          <span className="scope-chip scope-chip-cross_repo">{t.hubKicker}</span>
        </div>
        <h1>{t.hubTitle}</h1>
        <p className="monograph-lead">{t.hubLead}</p>

        <div className="kpi-strip">
          <div className="kpi-cell">
            <span>{t.hubKpiGraphs}</span>
            <strong>{format(totalGraphs)}</strong>
            <small>{t.hubKpiGraphsSub}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.hubKpiSpecs}</span>
            <strong>{format(specCount)}</strong>
            <small>{t.hubKpiSpecsSub}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.hubKpiPairs}</span>
            <strong>{format(pairCount)}</strong>
            <small>{t.hubKpiPairsSub}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.hubKpiRepos}</span>
            <strong>{format(uniqueRepos)}</strong>
            <small>{t.hubKpiReposSub}</small>
          </div>
        </div>
        <SectionNav lang={lang} links={[
          ['cross-groups', lang === 'en' ? 'Browse groups and repositories' : '查看规范组与仓库对'],
        ]} />
      </header>

      <ScenarioGuide scope="cross_repo" lang={lang} counts={index.scenarios} names={index.scenario_names} />

      <section id="cross-groups" className="section-wrap">
        <div className="hub-toolbar">
          <div className="segmented-mini" role="group" aria-label="Unit type">
            <button aria-pressed={kind === 'all'} onClick={() => setKind('all')}>{t.hubAllUnits} · {units.length}</button>
            <button aria-pressed={kind === 'spec'} onClick={() => setKind('spec')}><Boxes size={12} /> {t.hubSpecs} · {specCount}</button>
            <button aria-pressed={kind === 'pair'} onClick={() => setKind('pair')}><GitMerge size={12} /> {t.hubPairs} · {pairCount}</button>
          </div>

          <div className="hub-scenario-pills">
            <button aria-pressed={scenario === 'all'} onClick={() => setScenario('all')}>{t.hubAllScenes}</button>
            {CROSS_SCENARIOS.map(code => {
              const count = index.scenarios[code] || 0;
              return (
                <button
                  key={code}
                  aria-pressed={scenario === code}
                  onClick={() => setScenario(scenario === code ? 'all' : code)}
                >
                  <i style={{ background: sceneColor(code) }} />
                  <b>{code}</b> {scenarioName(code, lang, index.scenario_names)} <span>{count}</span>
                </button>
              );
            })}
          </div>

          <label className="search-field hub-search">
            <Search size={13} />
            <input
              aria-label={t.hubSearchPlaceholder}
              placeholder={t.hubSearchPlaceholder}
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </label>
        </div>

        <div className="hub-units-grid">
          {filteredUnits.map(unit => (
            <article key={unit.unit} className="hub-unit-card">
              <header className="hub-unit-head">
                <div>
                  <div className="hub-unit-kicker">
                    <span className={`unit-kind-badge unit-kind-${unit.kind}`}>
                      {unit.kind === 'spec' ? t.hubUnitSpec : t.hubUnitPair}
                    </span>
                    <span className="unit-stat">
                      {unit.visibleGraphs.length} {t.graphsUnit} · {unit.n_prs} PR
                    </span>
                  </div>
                  <h3>{unit.label}</h3>
                </div>
                <div className="hub-unit-scenarios">
                  {unit.scenarios.map(sc => (
                    <span key={sc} className="mini-sc-tag" style={{ color: sceneInk(sc) }}>
                      {sc} · {unit.scenario_counts[sc]}
                    </span>
                  ))}
                </div>
              </header>

              <div className="hub-repo-chips">
                {unit.repos.map(r => (
                  <button key={r} className="repo-chip" onClick={() => onRepo(r)}>
                    <i style={{ background: repoColor(r) }} />
                    <span>{r}</span>
                  </button>
                ))}
              </div>

              <div className="hub-graph-list">
                {unit.visibleGraphs.slice(0, expanded[unit.unit] ? undefined : 6).map(g => (
                  <button key={g.id} className="hub-graph-row" onClick={() => onScene(g.id, g.repos[0])}>
                    <span className="hg-code" style={{ color: sceneInk(g.scenario), border: `1px solid ${sceneColor(g.scenario)}44` }}>
                      {g.scenario}
                    </span>
                    <span className="hg-main">
                      <strong>{scenarioName(g.scenario, lang, index.scenario_names)}</strong>
                      <small>
                        {g.repos.map(shortRepo).join(' ↔ ')} · {g.n_prs} PR · {g.n_edges} {t.edgesUnit} · {TOPOLOGY_SHORT[g.topology]?.[lang] || g.topology}
                      </small>
                    </span>
                    <ArrowUpRight size={13} className="hg-arrow" />
                  </button>
                ))}
                {unit.visibleGraphs.length > 6 && (
                  <button className="hub-more-graphs" aria-expanded={!!expanded[unit.unit]}
                    onClick={() => setExpanded(old => ({ ...old, [unit.unit]: !old[unit.unit] }))}>
                    {expanded[unit.unit] ? t.guideCollapse : t.hubMoreNote(unit.visibleGraphs.length)}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>

        {filteredUnits.length === 0 && (
          <div className="empty-card">
            <Network size={22} />
            <p>{t.hubEmpty}</p>
          </div>
        )}
      </section>
    </main>
  );
}
