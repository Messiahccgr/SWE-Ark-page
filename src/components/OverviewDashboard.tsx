import SectionNav from './SectionNav';
import { useMemo, useState } from 'react';
import { ArrowUpRight, GitBranch, Layers, LayoutGrid, Network, Search, Table2 } from 'lucide-react';
import {
  SCOPE_INFO,
  SCOPE_ORDER,
  format,
  scenarioScope,
  sceneColor,
  sceneInk,
  shortRepo,
  type GraphSummary,
  type Index,
  type ScopeKey,
} from '../types.ts';
import {
  SCOPE_TEXT,
  TOPOLOGY_SHORT,
  TOPOLOGY_TEXT,
  UI,
  cachedRepoNote,
  scenarioName,
  type Lang,
} from '../i18n.ts';

interface Props {
  index: Index;
  lang: Lang;
  onRepo: (repo: string, initialScope?: ScopeKey | 'all') => void;
  onScene: (id: string, repo?: string) => void;
  onTierHub: (scope: ScopeKey) => void;
}

export default function OverviewDashboard({ index, lang, onRepo, onScene, onTierHub }: Props) {
  const t = UI[lang];
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'default' | 'graphs' | 'prs' | 'cross_repo' | 'cross_branch' | 'scenarios' | 'name'>('default');
  const [scopeFilter, setScopeFilter] = useState<ScopeKey | 'all'>('all');
  const [scenario, setScenario] = useState('');
  const [topology, setTopology] = useState('');
  const [cachedOnly, setCachedOnly] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'table' | 'cards'>('table');
  const [limit, setLimit] = useState(25);

  const scopeStats = useMemo(() => {
    const out: Record<ScopeKey, { n_graphs: number; n_prs: number; n_repos: number }> = {
      same_branch: { n_graphs: 0, n_prs: 0, n_repos: 0 },
      cross_branch: { n_graphs: 0, n_prs: 0, n_repos: 0 },
      cross_repo: { n_graphs: 0, n_prs: 0, n_repos: 0 },
    };
    if (index.scopes) {
      for (const key of SCOPE_ORDER) {
        if (index.scopes[key]) {
          out[key] = {
            n_graphs: index.scopes[key].n_graphs,
            n_prs: index.scopes[key].n_prs,
            n_repos: index.scopes[key].n_repos,
          };
        }
      }
      return out;
    }
    for (const [code, count] of Object.entries(index.scenarios)) out[scenarioScope(code)].n_graphs += count;
    for (const r of index.repositories) {
      for (const key of SCOPE_ORDER) {
        if ((r.scope_counts?.[key] || 0) > 0 || r.scenarios.some(sc => scenarioScope(sc) === key)) out[key].n_repos += 1;
      }
    }
    return out;
  }, [index]);

  const cachedCount = useMemo(() => index.repositories.filter(r => r.cached).length, [index.repositories]);

  const repositories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return index.repositories
      .filter(r => {
        if (q && !r.repo.toLowerCase().includes(q) && !(r.partner_repos || []).some(p => p.toLowerCase().includes(q))) return false;
        if (cachedOnly && !r.cached) return false;
        if (scopeFilter !== 'all') {
          const count = r.scope_counts?.[scopeFilter] ?? r.scenarios.filter(sc => scenarioScope(sc) === scopeFilter).length;
          if (!count) return false;
        }
        if (scenario && !r.scenarios.includes(scenario)) return false;
        if (topology && !r.topology_counts?.[topology]) return false;
        return true;
      })
      .sort((a, b) => {
        if (q) {
          const aDirect = a.repo.toLowerCase().includes(q);
          const bDirect = b.repo.toLowerCase().includes(q);
          if (aDirect !== bDirect) return aDirect ? -1 : 1;
        }
        if (sort === 'default') {
          if (Boolean(a.cached) !== Boolean(b.cached)) return a.cached ? -1 : 1;
          return b.n_graphs - a.n_graphs || a.repo.localeCompare(b.repo);
        }
        if (sort === 'name') return a.repo.localeCompare(b.repo);
        if (sort === 'prs') return b.n_prs - a.n_prs;
        if (sort === 'cross_repo') return (b.scope_counts?.cross_repo || 0) - (a.scope_counts?.cross_repo || 0) || b.n_graphs - a.n_graphs;
        if (sort === 'cross_branch') return (b.scope_counts?.cross_branch || 0) - (a.scope_counts?.cross_branch || 0) || b.n_graphs - a.n_graphs;
        if (sort === 'scenarios') return b.scenarios.length - a.scenarios.length || b.n_graphs - a.n_graphs;
        return b.n_graphs - a.n_graphs;
      });
  }, [index.repositories, query, sort, scopeFilter, scenario, topology, cachedOnly]);

  const maxScenario = Math.max(1, ...Object.values(index.scenarios));
  const featured: GraphSummary[] = index.featured || [];

  const getScopeCounts = (r: Index['repositories'][number]) =>
    r.scope_counts || {
      same_branch: r.scenarios.filter(s => scenarioScope(s) === 'same_branch').reduce((a, s) => a + (r.scenario_counts?.[s] || 0), 0),
      cross_branch: r.scenarios.filter(s => scenarioScope(s) === 'cross_branch').reduce((a, s) => a + (r.scenario_counts?.[s] || 0), 0),
      cross_repo: r.scenarios.filter(s => scenarioScope(s) === 'cross_repo').reduce((a, s) => a + (r.scenario_counts?.[s] || 0), 0),
    };

  return (
    <main className="dashboard" data-testid="overview-dashboard">
      <header className="monograph-header">
        <div className="monograph-meta">
          <span className="monograph-kicker">{t.ovKicker}</span>
          <span className="snapshot-tag">{t.snapshotLabel} {index.snapshot.slice(0, 8)} · {index.generated_at.slice(0, 10)}</span>
        </div>
        <h1>{t.ovTitle}</h1>
        <p className="monograph-lead">
          {t.ovLead(format(index.n_repos), format(index.n_graphs), format(index.n_prs))}
        </p>

        <div className="kpi-strip">
          <div className="kpi-cell">
            <span>{t.kpiGraphs}</span>
            <strong>{format(index.n_graphs)}</strong>
            <small>{t.kpiGraphsSub(Object.keys(index.scenarios).length)}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.kpiPrs}</span>
            <strong>{format(index.n_prs)}</strong>
            <small>{t.kpiPrsSub}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.kpiRepos}</span>
            <strong>{format(index.n_repos)}</strong>
            <small>{t.kpiReposSub(cachedCount)}</small>
          </div>
          <button className="kpi-cell kpi-cell-action" onClick={() => onTierHub('cross_repo')}>
            <span>{t.kpiCross}</span>
            <strong>{format(index.n_cross_repo_units || index.cross_repo_units?.length || 0)}</strong>
            <small>{t.kpiCrossSub} <ArrowUpRight size={12} /></small>
          </button>
        </div>
        <SectionNav lang={lang} links={[
          ['taxonomy', lang === 'en' ? 'Settings' : '开发情境'],
          ['distributions', lang === 'en' ? 'Distributions' : '分布统计'],
          ['repo-index', lang === 'en' ? 'Repository index' : '仓库索引'],
        ]} />
      </header>

      <section id="taxonomy" className="section-wrap" aria-label={t.secTaxonomy}>
        <div className="section-head">
          <div>
            <h2>{t.secTaxonomy}</h2>
            <p>{t.secTaxonomySub}</p>
          </div>
        </div>
        <div className="scope-matrix">
          {SCOPE_ORDER.map(key => {
            const info = SCOPE_INFO[key];
            const txt = SCOPE_TEXT[key];
            const stat = scopeStats[key];
            const ratio = index.n_graphs ? (stat.n_graphs / index.n_graphs) * 100 : 0;
            return (
              <article key={key} className={`scope-col scope-${key}`}>
                <div className="scope-col-top">
                  <span className="scope-tier-label">
                    <i style={{ background: info.color }} />
                    {txt.tier}
                  </span>
                  <span className="scope-share">{ratio < 1 && ratio > 0 ? ratio.toFixed(2) : ratio.toFixed(1)}%</span>
                </div>
                <h3>{txt[lang].label}</h3>
                <p className="scope-col-desc">{txt[lang].desc}</p>
                <div className="scope-stats-row">
                  <div><b>{format(stat.n_graphs)}</b><span>{t.graphsLabel}</span></div>
                  <div><b>{format(stat.n_repos)}</b><span>{t.reposLabel}</span></div>
                  <div><b>{info.scenarios.length}</b><span>{t.subclassesLabel}</span></div>
                </div>
                <div className="scope-bar">
                  <i style={{ width: `${Math.max(stat.n_graphs > 0 ? 2 : 0, ratio)}%`, background: info.color }} />
                </div>
                <div className="scope-col-actions">
                  <button className={`scope-jump-btn scope-jump-${key}`} onClick={() => onTierHub(key)}>
                    {key === 'cross_repo' ? t.openCrossHub : t.openTierHub} <ArrowUpRight size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section id="distributions" className="section-wrap analytics-grid">
        <div className="panel-card">
          <div className="panel-card-head">
            <div>
              <h2>{t.secScenarios}</h2>
              <small>{t.secScenariosSub}</small>
            </div>
            {scenario && <button className="subtle-btn" onClick={() => setScenario('')}>{t.clearItem(scenario)} ×</button>}
          </div>
          <div className="scenario-groups">
            {SCOPE_ORDER.map(scopeKey => {
              const info = SCOPE_INFO[scopeKey];
              const txt = SCOPE_TEXT[scopeKey];
              const codes = info.scenarios.filter(code => (index.scenarios[code] || 0) > 0);
              return (
                <div className="scenario-group" key={scopeKey}>
                  <div className="scenario-group-title">
                    <i style={{ background: info.color }} />
                    <span>{txt[lang].label}</span>
                    <small>{codes.length} · n = {format(scopeStats[scopeKey].n_graphs)}</small>
                  </div>
                  <div className="scenario-bars">
                    {codes.map(code => {
                      const count = index.scenarios[code] || 0;
                      const pct = Math.max(3, (Math.log10(count + 1) / Math.log10(maxScenario + 1)) * 100);
                      const label = scenarioName(code, lang, index.scenario_names);
                      return (
                        <button
                          key={code}
                          className="scenario-row"
                          aria-pressed={scenario === code}
                          title={`${code} ${label} · n = ${format(count)}`}
                          onClick={() => { setScenario(scenario === code ? '' : code); setLimit(25); }}
                        >
                          <span className="sc-code" style={{ color: sceneInk(code) }}>{code}</span>
                          <span className="sc-name">{label}</span>
                          <span className="sc-track"><i style={{ width: `${pct}%`, background: sceneColor(code) }} /></span>
                          <span className="sc-count">{format(count)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="side-analytics">
          <div className="panel-card">
            <div className="panel-card-head">
              <div>
                <h2>{t.secTopology}</h2>
                <small>{t.secTopologySub}</small>
              </div>
              {topology && <button className="subtle-btn" onClick={() => setTopology('')}>{t.clearItem(TOPOLOGY_SHORT[topology]?.[lang] || topology)} ×</button>}
            </div>
            <div className="topology-bars">
              {Object.entries(index.topologies)
                .filter(([key]) => key !== 'invalid')
                .sort((a, b) => b[1] - a[1])
                .map(([key, count]) => (
                  <button
                    key={key}
                    className="topology-row"
                    aria-pressed={topology === key}
                    onClick={() => { setTopology(topology === key ? '' : key); setLimit(25); }}
                  >
                    <span className="topo-label">{TOPOLOGY_TEXT[key]?.[lang] || key}</span>
                    <span className="topo-track">
                      <i style={{ width: `${Math.max(2, (count / Math.max(1, index.n_graphs)) * 100)}%` }} />
                    </span>
                    <span className="topo-count">{format(count)}</span>
                  </button>
                ))}
            </div>
          </div>

          {featured.length > 0 && (
            <div className="panel-card">
              <div className="panel-card-head">
                <div>
                  <h2>{t.secSpecimens}</h2>
                  <small>{t.secSpecimensSub}</small>
                </div>
              </div>
              <div className="featured-list">
                {featured.slice(0, 6).map(g => {
                  const scScope = g.scope || scenarioScope(g.scenario);
                  return (
                    <button key={g.id} className="featured-item" onClick={() => onScene(g.id, g.repos[0])}>
                      <span className="featured-badges">
                        <em className={`scope-chip scope-chip-${scScope}`}>{SCOPE_TEXT[scScope][lang].short}</em>
                        <strong style={{ color: sceneInk(g.scenario) }}>{g.scenario}</strong>
                        <small>{TOPOLOGY_SHORT[g.topology]?.[lang] || g.topology}</small>
                      </span>
                      <span className="featured-title">{scenarioName(g.scenario, lang, index.scenario_names)}</span>
                      <span className="featured-meta">
                        {g.repos.slice(0, 2).map(shortRepo).join(' ↔ ')} · {g.n_prs} PR
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <section id="repo-index" className="section-wrap repo-directory">
        <div className="wall-toolbar">
          <div className="wall-title">
            <h2>{t.secCorpus}</h2>
            <span className="count-pill">{repositories.length} / {index.repositories.length}</span>
            {cachedCount > 0 && <span className="cache-legend">{t.cachedLegend(cachedCount, index.repositories.length)}</span>}
          </div>
          <div className="wall-controls">
            <div className="segmented-mini" role="group" aria-label={t.filterScope}>
              <button aria-pressed={scopeFilter === 'all'} onClick={() => { setScopeFilter('all'); setLimit(25); }}>{t.allLabel}</button>
              {SCOPE_ORDER.map(key => (
                <button
                  key={key}
                  aria-pressed={scopeFilter === key}
                  onClick={() => { setScopeFilter(key); setLimit(25); }}
                >
                  <i style={{ background: SCOPE_INFO[key].color }} />
                  {SCOPE_TEXT[key][lang].short}
                </button>
              ))}
            </div>
            {cachedCount > 0 && cachedCount < index.repositories.length && (
              <button className="cache-toggle-btn" aria-pressed={cachedOnly} onClick={() => { setCachedOnly(v => !v); setLimit(25); }}>
                {t.cachedOnly}
              </button>
            )}
            <label className="search-field">
              <Search size={13} />
              <input
                aria-label={t.searchRepoPlaceholder}
                value={query}
                placeholder={t.searchRepoPlaceholder}
                onChange={e => { setQuery(e.target.value); setLimit(25); }}
              />
            </label>
            <select aria-label="Sort repositories" value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
              <option value="default">{t.sortDefault}</option>
              <option value="graphs">{t.sortGraphs}</option>
              <option value="cross_repo">{t.sortCrossRepo}</option>
              <option value="cross_branch">{t.sortCrossBranch}</option>
              <option value="prs">{t.sortPrs}</option>
              <option value="scenarios">{t.sortScenarios}</option>
              <option value="name">{t.sortName}</option>
            </select>
            <div className="segmented-mini" role="group" aria-label="Display mode">
              <button aria-pressed={layoutMode === 'table'} onClick={() => setLayoutMode('table')} title={t.viewTable}>
                <Table2 size={13} /> {t.viewTable}
              </button>
              <button aria-pressed={layoutMode === 'cards'} onClick={() => setLayoutMode('cards')} title={t.viewCards}>
                <LayoutGrid size={13} /> {t.viewCards}
              </button>
            </div>
          </div>
        </div>

        {(scopeFilter !== 'all' || scenario || topology || cachedOnly || query) && (
          <div className="active-filters">
            {scopeFilter !== 'all' && <button onClick={() => setScopeFilter('all')}>{SCOPE_TEXT[scopeFilter][lang].label} ×</button>}
            {scenario && <button onClick={() => setScenario('')}>{scenario} {scenarioName(scenario, lang, index.scenario_names)} ×</button>}
            {topology && <button onClick={() => setTopology('')}>{TOPOLOGY_TEXT[topology]?.[lang] || topology} ×</button>}
            {cachedOnly && <button onClick={() => setCachedOnly(false)}>{t.cachedOnly} ×</button>}
            {query && <button onClick={() => setQuery('')}>"{query}" ×</button>}
            <button className="clear-all" onClick={() => { setScopeFilter('all'); setScenario(''); setTopology(''); setCachedOnly(false); setQuery(''); }}>
              {t.clearAllFilters}
            </button>
          </div>
        )}

        {layoutMode === 'table' ? (
          <div className="corpus-table-wrap">
            <table className="corpus-table" data-testid="repository-table">
              <thead>
                <tr>
                  <th>{t.colRepo}</th>
                  <th>{t.colStatus}</th>
                  <th className="num">{t.colGraphs}</th>
                  <th className="num">{t.colPrs}</th>
                  <th className="num">{t.colComps}</th>
                  <th className="num">{t.colBranches}</th>
                  <th className="num">{t.colSame}</th>
                  <th className="num">{t.colCrossBr}</th>
                  <th className="num">{t.colCrossRp}</th>
                  <th>{t.colMix}</th>
                  <th className="num"><span className="sr-only">{t.colAction}</span></th>
                </tr>
              </thead>
              <tbody>
                {repositories.slice(0, limit).map(r => {
                  const sc = getScopeCounts(r);
                  const note = r.cached ? cachedRepoNote(r.repo, lang, r.cached_note) : undefined;
                  return (
                    <tr
                      key={r.repo}
                      className={`repository-row ${r.cached ? 'is-cached' : ''}`}
                      onClick={() => onRepo(r.repo, scopeFilter)}
                    >
                      <td>
                        <div className="tbl-repo">
                          <button className="table-link" onClick={e => { e.stopPropagation(); onRepo(r.repo, scopeFilter); }}>{r.repo}</button>
                          {note && <small>{note}</small>}
                        </div>
                      </td>
                      <td>
                        {r.cached ? (
                          <span className="cached-badge" title={t.cachedTitle}>{t.statusCached}</span>
                        ) : (
                          <span className="live-badge">{t.statusLive}</span>
                        )}
                      </td>
                      <td className="num tbl-num-strong">{format(r.n_graphs)}</td>
                      <td className="num">{format(r.n_prs)}</td>
                      <td className="num">{format(r.n_components)}</td>
                      <td className="num">{format(r.n_branches || 1)}</td>
                      <td className={`num ${sc.same_branch ? 'tbl-same' : 'tbl-zero'}`}>{format(sc.same_branch)}</td>
                      <td className={`num ${sc.cross_branch ? 'tbl-branch' : 'tbl-zero'}`}>{format(sc.cross_branch)}</td>
                      <td className={`num ${sc.cross_repo ? 'tbl-repo-cnt' : 'tbl-zero'}`}>{format(sc.cross_repo)}</td>
                      <td className="tbl-mix">
                        <div className="scope-stack-bar" title={`${t.colSame} ${sc.same_branch} · ${t.colCrossBr} ${sc.cross_branch} · ${t.colCrossRp} ${sc.cross_repo}`}>
                          {SCOPE_ORDER.map(k => sc[k] > 0 && (
                            <i key={k} style={{ flex: Math.max(sc[k], r.n_graphs * 0.06), background: SCOPE_INFO[k].color }} />
                          ))}
                        </div>
                      </td>
                      <td className="num">
                        <button
                          className="tbl-open-btn"
                          aria-label={t.colAction + ' ' + r.repo}
                          onClick={e => { e.stopPropagation(); onRepo(r.repo, scopeFilter); }}
                        >
                          {t.colAction} <ArrowUpRight size={11} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="repository-grid">
            {repositories.slice(0, limit).map(r => {
              const sc = getScopeCounts(r);
              const [owner, name] = r.repo.split('/');
              const note = r.cached ? cachedRepoNote(r.repo, lang, r.cached_note) : undefined;
              return (
                <button
                  className={`repository-card ${r.cached ? 'is-cached' : ''}`}
                  key={r.repo}
                  onClick={() => onRepo(r.repo, scopeFilter)}
                >
                  <div className="repo-card-head">
                    <div className="repo-card-title">
                      <small>{owner}</small>
                      <h3>{name || r.repo}</h3>
                    </div>
                    <div className="repo-card-badges">
                      {r.cached && <span className="cached-badge" title={t.cachedTitle}>{t.cachedTag}</span>}
                      <ArrowUpRight size={15} />
                    </div>
                  </div>
                  {note && <p className="repo-card-note">{note}</p>}
                  <div className="repo-card-stats">
                    <span><b>{format(r.n_graphs)}</b> {t.graphsLabel}</span>
                    <span><b>{format(r.n_prs)}</b> PR</span>
                    <span><b>{format(r.n_components)}</b> {t.colComps}</span>
                    {(r.n_branches || 0) > 1 && <span><GitBranch size={11} /> {t.branchCount(r.n_branches!)}</span>}
                    {(r.partner_repos?.length || 0) > 0 && (
                      <span className="linked-stat"><Network size={11} /> {t.linkedCount(r.partner_repos!.length)}</span>
                    )}
                  </div>
                  <div className="scope-stack-bar">
                    {SCOPE_ORDER.map(k => sc[k] > 0 && (
                      <i key={k} style={{ flex: Math.max(sc[k], r.n_graphs * 0.04), background: SCOPE_INFO[k].color }} />
                    ))}
                  </div>
                  <div className="repo-scope-pills">
                    {SCOPE_ORDER.map(k => (
                      <span key={k} className={`mini-scope ${sc[k] > 0 ? '' : 'is-zero'}`}>
                        <i style={{ background: SCOPE_INFO[k].color }} />
                        {SCOPE_TEXT[k][lang].short} {format(sc[k])}
                      </span>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {repositories.length === 0 && (
          <div className="empty-card">
            <Layers size={22} />
            <p>{t.noRepoMatch}</p>
          </div>
        )}

        {limit < repositories.length && (
          <button className="load-more-wide" onClick={() => setLimit(n => n + 25)}>
            {t.loadMoreRepos(repositories.length - limit)}
          </button>
        )}
      </section>
    </main>
  );
}
