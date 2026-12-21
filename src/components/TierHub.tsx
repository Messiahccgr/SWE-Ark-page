import SectionNav from './SectionNav';
import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, GitBranch, Layers, LoaderCircle, Search } from 'lucide-react';
import { getPreviews, staticAtlas } from '../atlas-data';
import { previewCount as PREVIEW } from '../atlas-format';
import {
  SCOPE_INFO,
  format,
  scenarioScope,
  sceneColor,
  sceneInk,
  type GraphSummary,
  type Index,
  type Repository,
  type ScopeKey,
} from '../types.ts';
import { SCOPE_TEXT, TOPOLOGY_SHORT, UI, cachedRepoNote, scenarioName, type Lang } from '../i18n.ts';
import ScenarioGuide from './ScenarioGuide.tsx';

interface Props {
  index: Index;
  lang: Lang;
  scope: ScopeKey;
  onScene: (id: string, repo?: string) => void;
  onRepo: (repo: string, initialScope?: ScopeKey | 'all') => void;
}

const PAGE = 12; // repository cards per page

// Graphs are stored grouped by scenario, so a single window of N rows is always N graphs of the same
// scenario. Previews therefore ask for one example per scenario, which also shows the repository's
// coverage at a glance. Requests are cheap (~17ms) but capped so a page of cards cannot flood the server.
let active = 0;
const waiting: (() => void)[] = [];
function schedule<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const run = () => {
      active += 1;
      task().then(resolve, reject).finally(() => {
        active -= 1;
        waiting.shift()?.();
      });
    };
    if (active < 8) run();
    else waiting.push(run);
  });
}

// Same-branch and cross-branch dependencies live inside one repository, so the repository is the unit
// here, mirroring the specification groups / repository pairs of the cross-repository hub.
export default function TierHub({ index, lang, scope, onScene, onRepo }: Props) {
  const t = UI[lang];
  const text = SCOPE_TEXT[scope];
  const [scenario, setScenario] = useState('all');
  const [query, setQuery] = useState('');
  const [cachedOnly, setCachedOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [preview, setPreview] = useState<Record<string, GraphSummary[] | null>>({});
  const [revision, retry] = useState(0);

  const tierScenarios = SCOPE_INFO[scope].scenarios.filter(code => (index.scenarios[code] || 0) > 0);
  const tierCount = (r: Repository) =>
    r.scope_counts?.[scope] ??
    r.scenarios.filter(s => scenarioScope(s) === scope).reduce((sum, s) => sum + (r.scenario_counts?.[s] || 0), 0);

  const repositories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return index.repositories
      .filter(r => {
        if (!tierCount(r)) return false;
        if (cachedOnly && !r.cached) return false;
        if (scenario !== 'all' && !(r.scenario_counts?.[scenario] || 0)) return false;
        if (q && !r.repo.toLowerCase().includes(q)) return false;
        return true;
      })
      // Precomputed repositories open instantly, so they are previewed first.
      .sort((a, b) =>
        Number(Boolean(b.cached)) - Number(Boolean(a.cached)) ||
        tierCount(b) - tierCount(a) ||
        a.repo.localeCompare(b.repo),
      );
  }, [index.repositories, scope, scenario, query, cachedOnly]);

  const visible = repositories.slice(0, limit);
  const previewKey = (repo: string) => `${index.snapshot}|${repo}|${scope}|${scenario}`;

  useEffect(() => {
    let cancelled = false;
    for (const r of visible.filter(item => !(previewKey(item.repo) in preview))) {
      const key = previewKey(r.repo);
      const codes = scenario === 'all'
        ? (r.scenarios || [])
            .filter(s => scenarioScope(s) === scope)
            .sort((a, b) => (r.scenario_counts?.[b] || 0) - (r.scenario_counts?.[a] || 0))
            .slice(0, PREVIEW)
        : [scenario];
      const perCode = scenario === 'all' ? 1 : PREVIEW;
      Promise.all(
        codes.map(code =>
          schedule(() => cancelled ? Promise.resolve([]) : getPreviews(r.repo, scope, code, perCode)),
        ),
      ).then(groups => {
        if (!cancelled) setPreview(old => ({ ...old, [key]: groups.flat().slice(0, PREVIEW) }));
      }).catch(() => {
        if (!cancelled) setPreview(old => ({ ...old, [key]: null }));
      });
    }
    return () => { cancelled = true; };
  }, [visible.map(r => r.repo).join('|'), scope, scenario, index.snapshot, revision]);

  useEffect(() => { setLimit(PAGE); }, [scope, scenario, query, cachedOnly]);

  const tierStats = index.scopes?.[scope];
  const tierGraphs = tierStats?.n_graphs ?? tierScenarios.reduce((sum, code) => sum + (index.scenarios[code] || 0), 0);
  const tierRepos = tierStats?.n_repos ?? index.repositories.filter(r => tierCount(r) > 0).length;
  const cachedCount = useMemo(
    () => index.repositories.filter(r => r.cached && tierCount(r) > 0).length,
    [index.repositories, scope],
  );

  return (
    <main className={`dashboard tier-hub tier-hub-${scope}`} data-testid={`tier-hub-${scope}`}>
      <header className="monograph-header">
        <div className="monograph-meta">
          <span className={`scope-chip scope-chip-${scope}`}>{text.tier}</span>
        </div>
        <h1>{text[lang].label}</h1>
        <p className="monograph-lead">{text[lang].desc}</p>

        <div className="kpi-strip">
          <div className="kpi-cell">
            <span>{t.graphsLabel}</span>
            <strong>{format(tierGraphs)}</strong>
            <small>{t.tierGraphsSub(tierScenarios.length)}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.reposLabel}</span>
            <strong>{format(tierRepos)}</strong>
            <small>{t.tierReposSub}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.subclassesLabel}</span>
            <strong>{format(tierScenarios.length)}</strong>
            <small>{tierScenarios.join(' · ')}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.tierKpiCached}</span>
            <strong>{format(cachedCount)}</strong>
            <small>{t.tierKpiCachedSub}</small>
          </div>
        </div>
        <SectionNav lang={lang} links={[
          ['tier-repos', lang === 'en' ? 'Browse repository previews' : '查看仓库预览'],
        ]} />
      </header>

      <ScenarioGuide scope={scope} lang={lang} counts={index.scenarios} names={index.scenario_names} />

      <section id="tier-repos" className="section-wrap">
        <div className="hub-toolbar">
          <div className="hub-scenario-pills">
            <button aria-pressed={scenario === 'all'} onClick={() => setScenario('all')}>{t.hubAllScenes}</button>
            {tierScenarios.map(code => (
              <button
                key={code}
                aria-pressed={scenario === code}
                onClick={() => setScenario(scenario === code ? 'all' : code)}
              >
                <i style={{ background: sceneColor(code) }} />
                <b>{code}</b> {scenarioName(code, lang, index.scenario_names)} <span>{format(index.scenarios[code] || 0)}</span>
              </button>
            ))}
          </div>

          <div className="hub-toolbar-right">
            {!staticAtlas && cachedCount > 0 && (
              <button className="cache-toggle-btn" aria-pressed={cachedOnly} onClick={() => setCachedOnly(v => !v)}>
                {t.cachedOnly}
              </button>
            )}
            <label className="search-field hub-search">
              <Search size={13} />
              <input
                aria-label={t.tierSearchPlaceholder}
                placeholder={t.tierSearchPlaceholder}
                value={query}
                onChange={e => setQuery(e.target.value)}
              />
            </label>
          </div>
        </div>

        <div className="hub-units-grid">
          {visible.map(r => {
            const rows = preview[previewKey(r.repo)];
            const total = tierCount(r);
            const codes = (r.scenarios || []).filter(s => scenarioScope(s) === scope && (scenario === 'all' || s === scenario));
            const note = r.cached ? cachedRepoNote(r.repo, lang, r.cached_note) : undefined;
            return (
              <article key={r.repo} className={`hub-unit-card ${r.cached ? 'is-cached' : ''}`}>
                <header className="hub-unit-head">
                  <div>
                    <div className="hub-unit-kicker">
                      {r.cached
                        ? <span className="cached-badge" title={t.cachedTitle}>{t.cachedTag}</span>
                        : <span className="live-badge">{t.statusLive}</span>}
                      <span className="unit-stat">
                        {format(total)} {t.graphsUnit}
                        {(r.n_branches || 0) > 1 ? ` · ${t.branchCount(r.n_branches!)}` : ''}
                      </span>
                    </div>
                    <h3>{r.repo}</h3>
                  </div>
                  <div className="hub-unit-scenarios">
                    {codes.map(sc => (
                      <span key={sc} className="mini-sc-tag" style={{ color: sceneInk(sc) }}>
                        {sc} · {format(r.scenario_counts?.[sc] || 0)}
                      </span>
                    ))}
                  </div>
                </header>

                {note && <p className="hub-unit-note">{note}</p>}

                <div className="hub-graph-list">
                  {rows === undefined ? (
                    <div className="hub-more-note"><LoaderCircle size={12} className="spin" /> {t.tierLoading}</div>
                  ) : rows === null ? (
                    <div className="hub-more-note" role="status">
                      {t.previewError}
                      <button onClick={() => {
                        setPreview(old => {
                          const next = { ...old };
                          delete next[previewKey(r.repo)];
                          return next;
                        });
                        retry(n => n + 1);
                      }}>{t.retry}</button>
                    </div>
                  ) : rows.length === 0 ? (
                    <div className="hub-more-note">{t.tierNoPreview}</div>
                  ) : (
                    rows.map(g => (
                      <button key={g.id} className="hub-graph-row" onClick={() => onScene(g.id, r.repo)}>
                        <span className="hg-code" style={{ color: sceneInk(g.scenario), border: `1px solid ${sceneColor(g.scenario)}44` }}>
                          {g.scenario}
                        </span>
                        <span className="hg-main">
                          <strong>{scenarioName(g.scenario, lang, index.scenario_names)}</strong>
                          <small>
                            {g.n_prs} PR · {g.n_edges} {t.edgesUnit} · {TOPOLOGY_SHORT[g.topology]?.[lang] || g.topology}
                            {(g.branches?.length || 0) > 1 ? ` · ${g.branches!.slice(0, 2).join(' → ')}` : ''}
                          </small>
                        </span>
                        <ArrowUpRight size={13} className="hg-arrow" />
                      </button>
                    ))
                  )}
                </div>

                <button className="hub-unit-footer" onClick={() => onRepo(r.repo, scope)}>
                  <GitBranch size={12} /> {t.tierOpenRepo(format(total))}
                </button>
              </article>
            );
          })}
        </div>

        {repositories.length === 0 && (
          <div className="empty-card">
            <Layers size={22} />
            <p>{t.tierEmpty}</p>
          </div>
        )}

        {limit < repositories.length && (
          <button className="load-more-wide" onClick={() => setLimit(n => n + PAGE)}>
            {t.loadMoreRepos(repositories.length - limit)}
          </button>
        )}
      </section>
    </main>
  );
}
