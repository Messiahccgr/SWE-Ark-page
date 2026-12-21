import SectionNav from './SectionNav';
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, LoaderCircle, Search } from 'lucide-react';
import { getJson } from '../graph.ts';
import { format } from '../types.ts';
import { UI, type Lang } from '../i18n.ts';
import {
  MECH_FAMILIES,
  PROBLEMS,
  PROBLEM_COLOR,
  PROBLEM_TEXT,
  mechFamily,
  percent,
  type MechFamily,
  type Problem,
  type RectifyBenchDetail,
  type RectifyBenchmark,
  type RectifyIndex,
} from '../rectify.ts';

interface Props {
  index: RectifyIndex;
  slug: string;
  lang: Lang;
  onBack: () => void;
  onError: (message: string) => void;
}

const PAGE = 40;

export default function RectifyBench({ index, slug, lang, onBack, onError }: Props) {
  const t = UI[lang].rx;
  const bench: RectifyBenchmark | undefined = index.benchmarks.find(b => b.slug === slug);
  const [detail, setDetail] = useState<RectifyBenchDetail | null>(null);
  const [filter, setFilter] = useState<Problem | 'all'>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [hFilter, setHFilter] = useState<MechFamily | 'all'>('all');
  const [hQuery, setHQuery] = useState('');
  const [hLimit, setHLimit] = useState(PAGE);

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setFilter('all');
    setQuery('');
    setLimit(PAGE);
    setHFilter('all');
    setHQuery('');
    setHLimit(PAGE);
    if (!bench) return;
    getJson<RectifyBenchDetail>(`./rectify/bench/${slug}.json`)
      .then(value => { if (!cancelled) setDetail(value); })
      .catch(e => { if (!cancelled) onError(String(e)); });
    return () => { cancelled = true; };
  }, [slug, bench, onError]);

  const flagged = useMemo(() => {
    if (!detail) return [];
    const q = query.trim().toLowerCase();
    return detail.flagged.filter(row => {
      if (filter !== 'all' && !row.flags.includes(filter)) return false;
      if (!q) return true;
      // Search the verdict a reader can actually see: matching the Chinese on the English page would
      // return rows whose text holds nothing they typed.
      return row.id.toLowerCase().includes(q) || row.reason[lang].toLowerCase().includes(q);
    });
  }, [detail, filter, query, lang]);

  // The harness side of this benchmark, task by task. The index carries the count (it feeds the KPI
  // before the payload lands); the payload carries the ids and which of Problem 1/2/3 caught each.
  const harnessTotal = bench ? bench.union.both + bench.union.harness_only : 0;
  const harnessRows = useMemo(() => {
    if (!detail) return [];
    const q = hQuery.trim().toLowerCase();
    return detail.harness_tasks.filter(row => {
      if (hFilter !== 'all' && !row.classes.includes(hFilter)) return false;
      return !q || row.id.toLowerCase().includes(q);
    });
  }, [detail, hFilter, hQuery]);
  const harnessByClass = useMemo(() => {
    const counts: Record<MechFamily, number> = { restore: 0, env: 0, grader: 0 };
    for (const row of detail?.harness_tasks || []) for (const key of row.classes) counts[key] += 1;
    return counts;
  }, [detail]);

  if (!bench) {
    return (
      <main className="dashboard rx-dashboard" data-testid="rectify-bench">
        <div className="rx-bench-missing">
          <button className="rx-back" onClick={onBack}><ArrowLeft size={14} /> {t.back}</button>
          <p>{t.notFound}: {slug}</p>
        </div>
      </main>
    );
  }

  const group = index.groups.find(g => g.id === bench.group);
  const visible = flagged.slice(0, limit);

  return (
    <main className="dashboard rx-dashboard" data-testid="rectify-bench">
      <header className="monograph-header rx-bench-header">
        <div className="monograph-meta">
          <button className="rx-back" onClick={onBack}><ArrowLeft size={14} /> {t.back}</button>
          <span className="snapshot-tag">{t.release} {index.generated_at.slice(0, 10)}</span>
        </div>
        <h1>{bench.name}</h1>
        <p className="rx-bench-facts">
          <span className="rx-bench-slug">{bench.slug}</span>
          <span>{bench.lang[lang]}</span>
          {group && <span>{group[lang]}</span>}
          {bench.note[lang] && <span>{bench.note[lang]}</span>}
        </p>

        <div className="kpi-strip rx-bench-kpi">
          <div className="kpi-cell">
            <span>{t.benchTasks}</span>
            <strong>{format(bench.collected)}</strong>
            <small>{t.benchProtocol} {format(bench.protocol_tasks)}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.benchAuditable}</span>
            <strong>{bench.auditable ? format(bench.auditable) : '—'}</strong>
            <small>{bench.excluded ? `− ${format(bench.excluded)} ${t.funnelExcluded}` : t.noExcludedShort}</small>
          </div>
          <div className="kpi-cell kpi-cell-flagged">
            <span>{t.benchFlagged}</span>
            <strong>{format(bench.a)}</strong>
            <small>
              {bench.a_rate === null
                ? t.wholeExcluded
                : t.splitRate(percent(bench.a, bench.auditable, 2))}
            </small>
          </div>
          <div className="kpi-cell kpi-cell-flagged">
            <span>{t.benchHarnessKpi}</span>
            <strong>{format(harnessTotal)}</strong>
            <small>{t.kpiFlaggedSub(percent(harnessTotal, bench.collected, 2))}</small>
          </div>
        </div>

        {bench.a > 0 && (
          <div className="rx-bench-split">
            {PROBLEMS.map(code => {
              const count = bench[code.toLowerCase() as 'p1' | 'p2' | 'p3'];
              return (
                <div key={code} className={`rx-bench-split-cell ${count ? '' : 'is-zero'}`}>
                  <span style={{ color: count ? PROBLEM_COLOR[code] : undefined }}>{code}</span>
                  <b>{format(count)}</b>
                  <small>{PROBLEM_TEXT[code][lang].title}</small>
                  <i><i style={{ width: `${Math.max(count ? 2 : 0, (count / bench.a) * 100)}%`, background: PROBLEM_COLOR[code] }} /></i>
                </div>
              );
            })}
          </div>
        )}
        <SectionNav lang={lang} links={[
          ['findings', lang === 'en' ? 'Findings' : '审计结果'],
          ['scoring', lang === 'en' ? 'Harness errors' : '评测流程问题'],
          ['splits', lang === 'en' ? 'Split errors' : '补丁拆分问题'],
        ]} />
      </header>

      <section id="findings" className="section-wrap" aria-label={t.benchFindingsHead} data-testid="rx-section-bench-findings">
        <div className="section-head">
          <div><h2>{t.benchFindingsHead}</h2></div>
          <span className="rx-count">{bench.findings.length}</span>
        </div>
        {detail?.findings.length ? (
          <div className="rx-mech-grid">
            {detail.findings.map(f => (
              <article className="rx-mech" key={f.id} data-finding={f.id}>
                <div className="rx-mech-head">
                  {/* The audit's own Problem number plus the class name, so a defect card and the task
                      rows below it carry the same label. Never the source's P1/P2/P3 - that numbering
                      means the patch-split classes everywhere else on the page. */}
                  <span className="rx-mech-category">
                    {t.mechCode(MECH_FAMILIES.indexOf(mechFamily(f.category)) + 1)} · {t.mechFamily[mechFamily(f.category)]}
                  </span>
                </div>
                <h3>{f.mechanism[lang]}</h3>
                <p>{f.conclusion[lang]}</p>
                <dl className="rx-mech-stats">
                  <div><dt>{t.mechSample}</dt><dd>{f.sample}</dd></div>
                  <div><dt>{t.mechHits}</dt><dd>{f.hits}</dd></div>
                  <div className="is-scale"><dt>{t.mechScale}</dt><dd>{f.scale[lang]}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        ) : detail ? (
          <p className="rx-empty">{t.noFindings}</p>
        ) : (
          <p className="rx-empty"><LoaderCircle className="spin" size={13} /> {t.loading}</p>
        )}
      </section>

      {/* The tasks this benchmark's harness scores wrong, listed exactly like the patch-split tasks
          below: an instance id and what is wrong with it. The audit's per-variant protocol table used
          to sit here, but "which variant restores test files" is the wiring, not the result. */}
      <section id="scoring" className="section-wrap" aria-label={t.benchHarnessHead} data-testid="rx-section-bench-harness">
        <div className="section-head">
          <div>
            <h2>{t.benchHarnessHead}</h2>
            <p>{t.benchHarnessSub(format(harnessTotal))}</p>
          </div>
          <span className="rx-count">{format(harnessTotal)}</span>
        </div>

        {!!detail?.harness_tasks.length && (
          <div className="rx-toolbar">
            <label className="search-field">
              <Search size={13} />
              <input
                aria-label={t.idSearch}
                placeholder={t.idSearch}
                value={hQuery}
                onChange={e => { setHQuery(e.target.value); setHLimit(PAGE); }}
              />
            </label>
            <div className="rx-chips" role="group" aria-label={t.colHarnessClass}>
              <button aria-pressed={hFilter === 'all'} onClick={() => { setHFilter('all'); setHLimit(PAGE); }}>
                {t.filterAll} <em>{format(detail.harness_tasks.length)}</em>
              </button>
              {MECH_FAMILIES.map((key, i) => (
                <button
                  key={key}
                  aria-pressed={hFilter === key}
                  disabled={!harnessByClass[key]}
                  title={t.mechFamilyEffect[key]}
                  onClick={() => { setHFilter(hFilter === key ? 'all' : key); setHLimit(PAGE); }}
                >
                  <i className={`u-${key}`} />
                  {t.mechCode(i + 1)} <em>{format(harnessByClass[key])}</em>
                </button>
              ))}
            </div>
          </div>
        )}

        {!detail ? (
          <p className="rx-empty"><LoaderCircle className="spin" size={13} /> {t.loading}</p>
        ) : !detail.harness_tasks.length ? (
          // A benchmark whose defects were never pinned to named tasks says so; swe-bench-java, whose
          // 91 the release publishes as a total only, says that instead of showing an empty table.
          <p className="rx-empty">
            {detail.harness_counted ? t.benchHarnessCounted(format(detail.harness_counted)) : t.noHarnessTasks}
          </p>
        ) : (
          <>
            <div className="corpus-table-wrap">
              <table className="corpus-table rx-table rx-task-table">
                <thead>
                  <tr>
                    <th>{t.colTask}</th>
                    <th>{t.colHarnessClass}</th>
                  </tr>
                </thead>
                <tbody>
                  {harnessRows.slice(0, hLimit).map(row => (
                    <tr key={row.id} className="is-static">
                      <td><code className="rx-task-id">{row.id}</code></td>
                      <td>
                        {row.classes.map(key => (
                          <span key={key} className={`rx-hclass u-${key}`}>
                            <em>{t.mechCode(MECH_FAMILIES.indexOf(key) + 1)}</em>
                            {t.mechFamilyEffect[key]}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                  {!harnessRows.length && (
                    <tr className="rx-empty-row is-static"><td colSpan={2}>{t.noMatch}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {harnessRows.length > hLimit && (
              <button className="rx-more" onClick={() => setHLimit(n => n + PAGE * 5)}>
                {t.showMore(Math.min(PAGE * 5, harnessRows.length - hLimit))}
              </button>
            )}
            {detail.harness_counted > 0 && (
              <p className="rx-note">{t.benchHarnessCounted(format(detail.harness_counted))}</p>
            )}
          </>
        )}
      </section>

      <section id="splits" className="section-wrap" aria-label={t.benchFlaggedHead} data-testid="rx-section-bench-flagged">
        <div className="section-head">
          <div>
            <h2>{t.benchFlaggedHead}</h2>
            <p>{t.benchFlaggedSub(format(bench.a))}</p>
          </div>
          <span className="rx-count">{format(flagged.length)}</span>
        </div>

        {bench.a > 0 && (
          <div className="rx-toolbar">
            <label className="search-field">
              <Search size={13} />
              <input
                aria-label={t.taskSearch}
                placeholder={t.taskSearch}
                value={query}
                onChange={e => { setQuery(e.target.value); setLimit(PAGE); }}
              />
            </label>
            <div className="rx-chips" role="group" aria-label={t.colFlags}>
              <button aria-pressed={filter === 'all'} onClick={() => { setFilter('all'); setLimit(PAGE); }}>
                {t.filterAll} <em>{format(bench.a)}</em>
              </button>
              {PROBLEMS.map(code => (
                <button
                  key={code}
                  aria-pressed={filter === code}
                  disabled={!bench[code.toLowerCase() as 'p1' | 'p2' | 'p3']}
                  onClick={() => { setFilter(filter === code ? 'all' : code); setLimit(PAGE); }}
                >
                  <i style={{ background: PROBLEM_COLOR[code] }} />
                  {code} <em>{format(bench[code.toLowerCase() as 'p1' | 'p2' | 'p3'])}</em>
                </button>
              ))}
            </div>
          </div>
        )}

        {!detail ? (
          <p className="rx-empty"><LoaderCircle className="spin" size={13} /> {t.loading}</p>
        ) : !bench.a ? (
          <p className="rx-empty">{t.noFlagged}</p>
        ) : (
          <>
            <div className="corpus-table-wrap">
              <table className="corpus-table rx-table rx-task-table">
                <thead>
                  <tr>
                    <th>{t.colTask}</th>
                    <th>{t.colFlags}</th>
                    <th>{t.colTaskReason}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map(row => (
                    <tr key={row.id} className="is-static">
                      <td><code className="rx-task-id">{row.id}</code></td>
                      <td className="rx-task-flags">
                        {row.flags.map(code => (
                          <em key={code} className="rx-flag" style={{ color: PROBLEM_COLOR[code as Problem] }}>{code}</em>
                        ))}
                      </td>
                      <td className="rx-task-reason">{row.reason[lang] || '—'}</td>
                    </tr>
                  ))}
                  {!visible.length && <tr className="rx-empty-row is-static"><td colSpan={3}>{t.noMatch}</td></tr>}
                </tbody>
              </table>
            </div>
            {flagged.length > visible.length && (
              <button className="rx-more" onClick={() => setLimit(n => n + PAGE * 5)}>
                {t.showMore(Math.min(PAGE * 5, flagged.length - visible.length))}
              </button>
            )}
          </>
        )}
      </section>

      {bench.excluded > 0 && (
        <section className="section-wrap" aria-label={t.benchExcludedHead} data-testid="rx-section-bench-excluded">
          <div className="section-head">
            <div><h2>{t.benchExcludedHead}</h2></div>
            <span className="rx-count">{format(bench.excluded)}</span>
          </div>
          <ul className="rx-excl-list">
            {bench.exclusions.map((row, i) => (
              <li key={i}>
                <div><strong>{row.category[lang]}</strong><b>{format(row.tasks)}</b></div>
                <p>{row.reason[lang]}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
