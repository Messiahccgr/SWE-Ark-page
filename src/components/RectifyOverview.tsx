import SectionNav from './SectionNav';
import { useMemo, useState, type CSSProperties } from 'react';
import { ArrowRight, ArrowUpRight, Search } from 'lucide-react';
import { format } from '../types.ts';
import { UI, type Lang } from '../i18n.ts';
import {
  PROBLEMS,
  PROBLEM_COLOR,
  PROBLEM_TEXT,
  UNION_PARTS,
  mechFamily,
  percent,
  type RectifyBenchmark,
  type RectifyIndex,
} from '../rectify.ts';

interface Props {
  data: RectifyIndex;
  lang: Lang;
  onBench: (slug: string) => void;
}

type Sort = 'union' | 'share' | 'split' | 'harness' | 'tasks' | 'name';

/** The tasks the harness audit flags for one benchmark: the part of its union that is not split-only. */
const harnessTasks = (b: RectifyBenchmark) => b.union.both + b.union.harness_only;

// The same segment becomes horizontal at smaller widths.
const barStyle = (share: number) => {
  const value = share * 100 + '%';
  return { height: value, '--share': value } as CSSProperties;
};

const accent = (color: string) => ({ '--sc': color }) as CSSProperties;


export default function RectifyOverview({ data, lang, onBench }: Props) {
  const t = UI[lang].rx;
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');
  // The directory ranks counts by default. The chart above ranks rates.
  const [sort, setSort] = useState<Sort>('union');
  const [limit, setLimit] = useState(14);

  const { split, harness, union } = data;

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.benchmarks
      .filter(b => {
        if (group !== 'all' && b.group !== group) return false;
        if (!q) return true;
        return `${b.slug} ${b.name} ${b.lang[lang]}`.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (sort === 'name') return a.name.localeCompare(b.name);
        if (sort === 'union') return b.union.tasks - a.union.tasks || b.a - a.a;
        if (sort === 'tasks') return b.collected - a.collected;
        if (sort === 'split') return b.a / b.collected - a.a / a.collected;
        if (sort === 'harness') return harnessTasks(b) / b.collected - harnessTasks(a) / a.collected;
        return b.union.tasks / b.collected - a.union.tasks / a.collected;
      });
  }, [data.benchmarks, query, group, sort, lang]);

  const visible = rows.slice(0, limit);

  // Section 5 is one list, not two: each of the harness audit's three classes appears exactly once,
  // carrying its own definition, its label count and its task count, with its labels underneath.
  const families = useMemo(
    () => data.harness.classes.map(cls => ({
      ...cls,
      items: data.findings.filter(f => mechFamily(f.category) === cls.key),
    })).filter(cls => cls.items.length),
    [data.findings, data.harness.classes],
  );

  // Rank affected benchmarks by the share of their collected tasks with a confirmed issue.
  const unionRows = useMemo(
    () => data.benchmarks
      .filter(b => b.union.tasks)
      .sort((a, b) => b.union.tasks / b.collected - a.union.tasks / a.collected),
    [data.benchmarks],
  );
  // Section 5: the harness audit's own Problem 1/2/3. A task can land in two classes, so the class
  // task counts sum to a little more than the harness total; the note below the band says by how much.
  const classSum = data.harness.classes.reduce((n, c) => n + c.tasks, 0);
  // Step 1 of the harness audit surveyed two of the three behaviours across the whole corpus: how
  // many tasks run under a harness that restores test files (the risk behind Problem 1) and how many
  // get no rebuild at all (the risk behind Problem 2). Problem 3 is a defect in the code and the data
  // rather than a behaviour, so the audit publishes no such figure and the card does not invent one.
  const coverage = { restore: data.harness.restore.yes, env: data.harness.build.no, grader: 0 };

  const benchName = (slug: string) => data.benchmarks.find(b => b.slug === slug)?.name || slug;

  return (
    <main className="dashboard rx-dashboard" data-testid="rectify-overview">
      <header className="monograph-header">
        <div className="monograph-meta">
          <span className="monograph-kicker">{t.kicker}</span>
          <span className="snapshot-tag">{t.release} {data.generated_at.slice(0, 10)}</span>
        </div>
        <h1>{t.title}</h1>
        <p className="monograph-lead">
          {t.lead(
            data.benchmarks_total,
            format(union.scope),
            format(union.tasks),
            percent(union.tasks, union.scope, 2),
          )}
        </p>

        {/* Every benchmark on this page has a problem, so the headline is just: how many benchmarks,
            how many tasks they hold, and how many of those tasks are certainly wrong. */}
        <div className="kpi-strip is-three">
          <div className="kpi-cell">
            <span>{t.kpiBench}</span>
            <strong>{data.benchmarks_total}</strong>
            <small>{t.kpiBenchSub}</small>
          </div>
          <div className="kpi-cell">
            <span>{t.kpiTasks}</span>
            <strong>{format(union.scope)}</strong>
            <small>{t.kpiTasksSub(format(data.split.auditable))}</small>
          </div>
          <div className="kpi-cell kpi-cell-flagged">
            <span>{t.kpiFlagged}</span>
            <strong>{format(union.tasks)}</strong>
            <small>{t.kpiFlaggedSub(percent(union.tasks, union.scope, 2))}</small>
          </div>
        </div>
        <SectionNav lang={lang} links={[
          ['rates', lang === 'en' ? 'Affected tasks' : '问题占比'],
          ['patches', lang === 'en' ? 'Patch split' : '补丁拆分'],
          ['harness', lang === 'en' ? 'Harness' : '评测流程'],
          ['benchmark-directory', lang === 'en' ? 'Task suites' : '任务集明细'],
          ['exclusions', lang === 'en' ? 'Exclusions' : '排除明细'],
        ]} />
      </header>

      <section id="rates" className="section-wrap" aria-label={t.secUnion} data-testid="rx-section-union">
        <div className="section-head">
          <div>
            <h2>{t.secUnion}</h2>
            <p>{t.secUnionSub}</p>
          </div>
          {/* No rx-count here: the merged total is the figure two lines below, and printing it twice
              two lines apart reads as noise rather than as a section count. */}
        </div>

        {/* The numbers first: the merged total, then the three parts it is made of. */}
        <div className="rx-union-figures">
          <div className="rx-union-fig is-total">
            <span>{t.unionTotal}</span>
            <strong>{format(union.tasks)}</strong>
            <small>{t.unionTotalSub(percent(union.tasks, union.scope, 2), format(union.scope))}</small>
          </div>
          {UNION_PARTS.map(key => (
            <div className={`rx-union-fig u-${key}`} key={key}>
              <span><i className="rx-union-key" />{t.unionPart[key]}</span>
              <strong>{format(union[key])}</strong>
              <small>{t.unionPartSub[key]}</small>
            </div>
          ))}
        </div>
        <p className="rx-union-note">{t.unionSide(format(union.split), format(union.harness), format(union.both))}</p>

        {/* Then the shape of it, benchmark by benchmark. */}
        <div className="rx-union-chart">
          <div className="rx-union-chart-head">
            <h3>{t.unionChartHead}</h3>
            <p>{t.unionChartSub(data.benchmarks_total)}</p>
          </div>
          {/* One column per benchmark, height = the share of that benchmark's own tasks that carry a
              problem, so a 91-task set and a 53,430-task one can be compared. The axis is a plain
              0-100%: every column is read off the same scale, and the counts behind the shares are in
              the per-benchmark table below. */}
          <div className="rx-union-plot">
            {/* Each tick is pinned to the same percentage as its gridline, so the two cannot drift. */}
            <div className="rx-union-axis" aria-hidden="true">
              {[100, 75, 50, 25, 0].map(tick => (
                <span key={tick} style={{ bottom: `${tick}%` }}>{tick}%</span>
              ))}
            </div>
            <ol className="rx-union-cols">
              {unionRows.map(b => (
                  <li key={b.slug}>
                    <button
                      type="button"
                      onClick={() => onBench(b.slug)}
                      aria-label={t.unionRowLabel(
                        b.name,
                        percent(b.union.tasks, b.collected, 1),
                        format(b.union.tasks),
                        format(b.collected),
                        format(b.union.split_only),
                        format(b.union.both),
                        format(b.union.harness_only),
                      )}
                      title={`${b.name} · ${percent(b.union.tasks, b.collected, 1)} · ${format(b.union.tasks)} / ${format(b.collected)}`}
                    >
                      <span className="rx-union-col">
                        {UNION_PARTS.map(key => b.union[key] ? (
                          <i
                            key={key}
                            className={`u-${key}`}
                            style={barStyle(b.union[key] / b.collected)}
                          />
                        ) : null)}
                        {/* The share itself, right above the column: a 2px column and a 20px one both
                            read as "small", and the number is what separates them. It rides the stack
                            as its top item, so it sits on the painted top however the 2px floor and
                            the gaps round the segments out. */}
                        <em className="rx-union-val">{percent(b.union.tasks, b.collected, 1)}</em>
                      </span>
                      <span className="rx-union-col-name">{b.name}</span>
                    </button>
                  </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section id="patches" className="section-wrap" aria-label={t.secSplit} data-testid="rx-section-split">
        <div className="section-head">
          <div>
            <h2>{t.secSplit}</h2>
            <p>{t.secSplitSub}</p>
          </div>
        </div>

        <div className="rx-funnel">
          <div className="rx-funnel-flow">
            <div className="rx-flow-step">
              <span>{t.funnelCollected}</span>
              <strong>{format(split.collected)}</strong>
            </div>
            <ArrowRight className="rx-flow-arrow" size={15} aria-hidden="true" />
            <div className="rx-flow-step is-muted">
              <span>− {t.funnelExcluded}</span>
              <strong>{format(split.excluded)}</strong>
            </div>
            <ArrowRight className="rx-flow-arrow" size={15} aria-hidden="true" />
            <div className="rx-flow-step is-strong">
              <span>{t.funnelAuditable}</span>
              <strong>{format(split.auditable)}</strong>
            </div>
          </div>

          <div className="rx-verdict">
            <div className="rx-verdict-bar" role="img" aria-label={`${t.funnelClean} ${split.c} / ${t.funnelFlagged} ${split.a}`}>
              <i className="rx-verdict-clean" style={{ flex: split.c }} />
              <i className="rx-verdict-flagged" style={{ flex: split.a }} />
            </div>
            <div className="rx-verdict-legend">
              <div>
                <em className="rx-tag rx-tag-c">{t.funnelCleanTag}</em>
                <span>{t.funnelClean}</span>
                <b>{format(split.c)}</b>
                <small>{percent(split.c, split.auditable, 2)}</small>
              </div>
              <div className="is-flagged">
                <em className="rx-tag rx-tag-a">{t.funnelFlaggedTag}</em>
                <span>{t.funnelFlagged}</span>
                <b>{format(split.a)}</b>
                <small>{percent(split.a, split.auditable, 2)}</small>
              </div>
            </div>
          </div>
        </div>

        <div className="rx-problems">
          {PROBLEMS.map(code => {
            const text = PROBLEM_TEXT[code][lang];
            const count = split[code.toLowerCase() as 'p1' | 'p2' | 'p3'];
            return (
              <article key={code} className="rx-problem" style={accent(PROBLEM_COLOR[code])}>
                <div className="rx-problem-head">
                  <span className="rx-problem-code">{code}</span>
                  <i className="rx-problem-hair" aria-hidden="true" />
                  <b>{format(count)}</b>
                </div>
                {/* What the split does to the score first, the mechanism under it: a reader needs
                    "the answer was handed over" before "a deliverable sits in test.patch". */}
                <h3>{text.effect}</h3>
                <p className="rx-problem-mech">{text.title}</p>
                <p>{text.body}</p>
                <p className="rx-problem-example">
                  <em>{t.problemExample}</em>
                  {text.example}
                </p>
              </article>
            );
          })}
        </div>
        <p className="rx-note">{t.splitNote(split.multi_label)}</p>
      </section>

      <section id="harness" className="section-wrap" aria-label={t.secMech} data-testid="rx-section-mech">
        <div className="section-head">
          <div>
            <h2>{t.secMech}</h2>
            <p>{t.secMechSub(format(harness.protocol_tasks))}</p>
          </div>
        </div>

        {families.map((cls, i) => (
          <div className={`rx-family u-${cls.key}`} key={cls.key} data-class={cls.key}>
            <div className="rx-family-head">
              {/* The audit's own Problem 1/2/3, then what it does to the score, then the mechanism —
                  the same order as the patch-split cards in section 2. */}
              <span className="rx-family-code">{t.mechCode(i + 1)}</span>
              <h3>{t.mechFamilyEffect[cls.key]}</h3>
              <i className="rx-family-hair" aria-hidden="true" />
              {/* The label count is what is actually rendered below, not a second figure from the
                  payload that could drift away from it. */}
              <dl className="rx-class-stats">
                <div><dt>{t.classLabels}</dt><dd>{cls.items.length}</dd></div>
                <div className="is-tasks"><dt>{t.classTasks}</dt><dd>{format(cls.tasks)}</dd></div>
              </dl>
            </div>
            <p className="rx-family-mech">{t.mechFamily[cls.key]}</p>
            <p className="rx-family-note">{t.mechFamilyBody[cls.key]}</p>
            {/* How much of the corpus runs under the behaviour this class is about. Problem 1 reads
                it off the harnesses that do restore, Problem 2 off the ones that never rebuild; for
                Problem 3 there is no such behaviour to count, and the copy says so. */}
            <p className="rx-family-exposure">
              {t.mechExposure[cls.key](
                format(coverage[cls.key]),
                percent(coverage[cls.key], harness.protocol_tasks, 1),
                cls.items.length,
              )}
            </p>
            <div className="rx-mech-grid">
              {cls.items.map(f => (
                <article className="rx-mech" key={f.id} data-finding={f.id}>
                  <div className="rx-mech-head">
                    <div className="rx-mech-benches">
                      {f.slugs.map(slug => (
                        <button key={slug} className="rx-bench-chip" onClick={() => onBench(slug)}>
                          {benchName(slug)}
                        </button>
                      ))}
                    </div>
                  </div>
                  <h4>{f.mechanism[lang]}</h4>
                  <p>{f.conclusion[lang]}</p>
                  <dl className="rx-mech-stats">
                    <div><dt>{t.mechSample}</dt><dd>{f.sample}</dd></div>
                    <div><dt>{t.mechHits}</dt><dd>{f.hits}</dd></div>
                    <div className="is-scale"><dt>{t.mechScale}</dt><dd>{f.scale[lang]}</dd></div>
                  </dl>
                </article>
              ))}
            </div>
          </div>
        ))}
        {/* The three task counts above sum to more than the harness side of the union, because a task
            can be hit by two classes at once. Said here rather than quietly reconciled. */}
        <p className="rx-union-note">
          {t.classNote(classSum - union.harness, format(classSum), format(union.harness))}
        </p>
      </section>

      <section id="benchmark-directory" className="section-wrap" aria-label={t.secBench} data-testid="rx-section-bench">
        <div className="section-head">
          <div>
            <h2>{t.secBench}</h2>
            <p>{t.secBenchSub}</p>
          </div>
        </div>

        <div className="rx-toolbar">
          <label className="search-field">
            <Search size={13} />
            <input
              aria-label={t.search}
              placeholder={t.search}
              value={query}
              onChange={e => { setQuery(e.target.value); setLimit(14); }}
            />
          </label>
          <div className="rx-chips" role="group" aria-label={t.groupAll}>
            <button aria-pressed={group === 'all'} onClick={() => { setGroup('all'); setLimit(14); }}>
              {t.groupAll} <em>{data.benchmarks.length}</em>
            </button>
            {data.groups.map(g => (
              <button key={g.id} aria-pressed={group === g.id} onClick={() => { setGroup(g.id); setLimit(14); }}>
                {g[lang]} <em>{g.slugs.length}</em>
              </button>
            ))}
          </div>
          <select aria-label={t.sortUnion} value={sort} onChange={e => setSort(e.target.value as Sort)}>
            <option value="union">{t.sortUnion}</option>
            <option value="share">{t.sortShare}</option>
            <option value="split">{t.sortSplit}</option>
            <option value="harness">{t.sortHarness}</option>
            <option value="tasks">{t.sortTasks}</option>
            <option value="name">{t.sortName}</option>
          </select>
        </div>

        <div className="corpus-table-wrap">
          <table className="corpus-table rx-table">
            <thead>
              <tr>
                <th>{t.colBench}</th>
                <th>{t.colLang}</th>
                <th className="num">{t.colCollected}</th>
                <th className="num">{t.colUnion}</th>
                <th className="num">{t.colShare}</th>
                <th className="num">{t.colSplitRate}</th>
                <th className="num">{t.colHarnessRate}</th>
                <th className="num">P1</th>
                <th className="num">P2</th>
                <th className="num">P3</th>
                <th className="num">{t.colMech}</th>
                <th><span className="sr-only">{UI[lang].colAction}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map(b => (
                <tr key={b.slug} onClick={() => onBench(b.slug)} className={b.split_status === 'excluded' ? 'is-control' : ''}>
                  <td>
                    <span className="tbl-repo">
                      <button className="table-link" onClick={e => { e.stopPropagation(); onBench(b.slug); }}>{b.name}</button>
                      {b.note[lang] && <small>{b.note[lang]}</small>}
                    </span>
                  </td>
                  <td className="rx-lang">{b.lang[lang]}</td>
                  <td className="num">{format(b.collected)}</td>
                  <td className="num tbl-num-strong">{b.union.tasks ? format(b.union.tasks) : <em className="tbl-zero">0</em>}</td>
                  {/* The three shares all read against this benchmark's own collected tasks, so they
                      can be compared across a 91-task set and a 53,430-task one. Split + harness come
                      to more than the total wherever both audits caught the same task. */}
                  <td className="num tbl-num-strong" title={t.colShareHint(format(b.union.tasks), format(b.collected))}>
                    {percent(b.union.tasks, b.collected, 2)}
                  </td>
                  <td className="num">
                    {b.auditable ? (
                      <span title={t.colSplitHint(format(b.a), format(b.collected))}>
                        {percent(b.a, b.collected, 2)}
                      </span>
                    ) : (
                      <em className="rx-control-tag">{t.wholeExcluded}</em>
                    )}
                  </td>
                  <td className="num" title={t.colHarnessHint(format(harnessTasks(b)), format(b.collected))}>
                    {harnessTasks(b) ? percent(harnessTasks(b), b.collected, 2) : <em className="tbl-zero">0</em>}
                  </td>
                  {(['p1', 'p2', 'p3'] as const).map((key, i) => (
                    <td key={key} className="num" title={`${PROBLEMS[i]} ${format(b[key])} · ${percent(b[key], b.collected, 2)}`}>
                      {b[key] ? <b style={{ color: PROBLEM_COLOR[PROBLEMS[i]] }}>{format(b[key])}</b> : <em className="tbl-zero">0</em>}
                    </td>
                  ))}
                  <td className="num">{b.findings.length || <em className="tbl-zero">0</em>}</td>
                  <td><span className="tbl-open-btn"><ArrowUpRight size={13} /></span></td>
                </tr>
              ))}
              {!visible.length && (
                <tr className="rx-empty-row"><td colSpan={12}>{t.noMatch}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {rows.length > visible.length && (
          <button className="rx-more" onClick={() => setLimit(rows.length)}>
            {t.moreRows(rows.length - visible.length)}
          </button>
        )}
      </section>

      <section id="exclusions" className="section-wrap" aria-label={t.secExcluded} data-testid="rx-section-excluded">
        <div className="section-head">
          <div>
            <h2>{t.secExcluded}</h2>
            <p>{t.secExcludedSub}</p>
          </div>
        </div>
        <div className="corpus-table-wrap">
          <table className="corpus-table rx-table rx-excl-table">
            <thead>
              <tr>
                <th>{t.colBench}</th>
                <th>{t.colCategory}</th>
                <th>{t.colReason}</th>
                <th className="num">{t.colTasks}</th>
              </tr>
            </thead>
            <tbody>
              {data.excluded_summary.map((row, i) => (
                <tr key={`${row.benchmark}-${i}`} onClick={() => onBench(row.benchmark)}>
                  <td><strong className="rx-excl-bench">{benchName(row.benchmark)}</strong></td>
                  <td className="rx-excl-cat">{row.category[lang]}</td>
                  <td className="rx-excl-reason">{row.reason[lang]}</td>
                  <td className="num tbl-num-strong">{format(row.tasks)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
