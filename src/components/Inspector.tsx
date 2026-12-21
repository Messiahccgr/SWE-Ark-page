import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  ExternalLink,
  GitBranch,
  GitPullRequest,
  Link2,
  LoaderCircle,
  MousePointer2,
  Network,
  ScanSearch,
  X,
} from 'lucide-react';
import { getGraphFile, getGraphSummary } from '../atlas-data';
import MarkdownLite from './MarkdownLite';
import EvidenceCards from './EvidenceCards';
import {
  branchColor,
  displayTitle,
  repoColor,
  scenarioScope,
  sceneColor,
  sceneInk,
  shortRepo,
  type Details,
  type GraphEdge,
  type GraphNode,
  type GraphSummary,
  type Index,
} from '../types.ts';
import {
  KIND_TEXT,
  NATURE_TEXT,
  ROLE_TEXT,
  SCOPE_TEXT,
  TOPOLOGY_SHORT,
  UI,
  applicabilityLabel,
  relationLabel,
  scenarioName,
  type Lang,
} from '../i18n.ts';

interface Props {
  node: GraphNode | null;
  edge: GraphEdge | null;
  index: Index;
  lang: Lang;
  nodes: Map<string, GraphNode>;
  edges: GraphEdge[];
  summaries: Map<string, GraphSummary>;
  activeGraph: string;
  onScene: (id: string) => void;
  onHighlight: (id: string) => void;
  onLocate: (id: string) => void;
  onFocus: (id: string, depth: number) => void;
  onPath: (id: string) => void;
  onClose: () => void;
}

const jsonText = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));
const requirementText = (value: unknown, lang: Lang) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.entries(value)
        .map(([key, item]) => {
          const headings: Record<string, { zh: string; en: string }> = {
            goal: { zh: '目标', en: 'Goal' },
            acceptance_criteria: { zh: '验收条件', en: 'Acceptance criteria' },
            context: { zh: '背景', en: 'Context' },
          };
          return `### ${headings[key]?.[lang] || key}\n${
            Array.isArray(item) ? item.map(v => '- ' + jsonText(v)).join('\n') : jsonText(item)
          }`;
        })
        .join('\n\n')
    : jsonText(value);

function SourceButton({ graph, lang, names, onClick }: { graph: GraphSummary; lang: Lang; names: Record<string, string>; onClick: () => void }) {
  const sc = graph.scope || scenarioScope(graph.scenario);
  return (
    <button className="source-graph" onClick={onClick}>
      <span className="scene-code" style={{ color: sceneInk(graph.scenario) }}>{graph.scenario}</span>
      <span>
        <b>{scenarioName(graph.scenario, lang, names)}</b>
        <small>
          <em className={`inline-scope inline-scope-${sc}`}>{SCOPE_TEXT[sc][lang].short}</em> · {graph.n_prs} PR · {TOPOLOGY_SHORT[graph.topology]?.[lang] || graph.topology} · {graph.id.split('#').pop()}
        </small>
      </span>
    </button>
  );
}

export default function Inspector(props: Props) {
  const { node, edge, index, lang } = props;
  const t = UI[lang];
  const [source, setSource] = useState('');
  const [detail, setDetail] = useState<Details | null>(null);
  const [extra, setExtra] = useState(new Map<string, GraphSummary>());
  const [membershipLimit, setMembershipLimit] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const ids = node?.graph_ids || edge?.graph_ids || (props.activeGraph ? [props.activeGraph] : []);
  const graphs = ids.map(id => props.summaries.get(id) || extra.get(id)).filter((g): g is GraphSummary => !!g);
  const sourceId = ids.includes(source) ? source : ids[0];
  const summary = props.summaries.get(sourceId) || extra.get(sourceId);

  useEffect(() => {
    let cancelled = false;
    const missing = ids.slice(0, membershipLimit).filter(id => !props.summaries.has(id) && !extra.has(id));
    if (missing.length) {
      Promise.all(missing.map(getGraphSummary))
        .then(values => {
          if (!cancelled) setExtra(old => new Map([...old, ...values.map(g => [g.id, g] as const)]));
        })
        .catch(e => { if (!cancelled) setError(String(e)); });
    }
    return () => { cancelled = true; };
  }, [ids.join('|'), props.summaries, index.snapshot, membershipLimit]);

  useEffect(() => { setMembershipLimit(8); }, [node?.id, edge?.id]);

  useEffect(() => {
    let cancelled = false;
    setDetail(null);
    setError('');
    if (!summary || (!node && !edge) || node?.kind === 'scene' || edge?.kind === 'shared') {
      setLoading(false);
      return;
    }
    setLoading(true);
    getGraphFile<Details>(summary.detail_path)
      .then(data => { if (!cancelled) setDetail(data); })
      .catch(e => { if (!cancelled) setError(String(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [summary?.detail_path, node?.id, edge?.id]);

  const neighbors = useMemo(() => {
    if (!node || node.kind === 'scene') return { upstream: [], downstream: [] };
    const upstream: { edge: GraphEdge; other: GraphNode }[] = [];
    const downstream: { edge: GraphEdge; other: GraphNode }[] = [];
    for (const e of props.edges) {
      if (e.kind === 'shared') continue;
      if (e.target === node.id) {
        const other = props.nodes.get(e.source);
        if (other) upstream.push({ edge: e, other });
      } else if (e.source === node.id) {
        const other = props.nodes.get(e.target);
        if (other) downstream.push({ edge: e, other });
      }
    }
    return { upstream, downstream };
  }, [node, props.edges, props.nodes]);

  const raw = node && detail?.nodes[node.id];
  const evidence = edge && detail?.edges[edge.id];
  const srcNode = edge ? props.nodes.get(edge.source) : undefined;
  const dstNode = edge ? props.nodes.get(edge.target) : undefined;
  const edgeKindLabel = (k: string) => ({ dev: t.edgeDev, annotation: t.edgeAnn, context: t.edgeCtx }[k] || k);

  return (
    <aside className="inspector" aria-label={t.inspectorTitle}>
      <div className="panel-heading">
        <span><BookOpen size={14} /> {t.inspectorTitle}</span>
        <button className="icon-button" aria-label={t.closeInspector} onClick={props.onClose}><X size={15} /></button>
      </div>

      {!node && !edge && !summary ? (
        <div className="inspector-welcome">
          <div className="welcome-icon"><MousePointer2 size={22} /></div>
          <h3>{t.insWelcomeTitle}</h3>
          <p>{t.insWelcomeBody}</p>
          <div className="inspector-guide">
            <span><GitPullRequest size={14} /> {t.insGuide1}</span>
            <span><Link2 size={14} /> {t.insGuide2}</span>
            <span><ScanSearch size={14} /> {t.insGuide3}</span>
          </div>
          <div className="scope-note">{t.insReadOnly}</div>
        </div>
      ) : (
        <div className="inspector-content">
          {node && node.kind !== 'scene' && (
            <>
              <div className="eyebrow">
                <span>{KIND_TEXT[node.kind]?.[lang] || node.kind} {node.pr != null ? `#${node.pr}` : ''}</span>
                {node.nature && NATURE_TEXT[node.nature] && <span className="nature-tag">{NATURE_TEXT[node.nature][lang]}</span>}
              </div>
              <h2>{displayTitle(node.title)}</h2>
              <div className="node-identity-strip">
                {node.repo && (
                  <span className="identity-chip">
                    <i style={{ background: repoColor(node.repo) }} />
                    {node.repo}
                  </span>
                )}
                {node.branch && (
                  <span className="identity-chip">
                    <GitBranch size={11} style={{ color: branchColor(node.branch) }} />
                    {node.branch}
                  </span>
                )}
              </div>
              <div className="badges">
                {(node.scopes || [...new Set(node.scenarios.map(scenarioScope))]).map(sc => (
                  <span key={sc} className={`scope-chip scope-chip-${sc}`}>{SCOPE_TEXT[sc][lang].label}</span>
                ))}
                {node.roles.map(role => <span className="badge" key={role}>{ROLE_TEXT[role]?.[lang] || role}</span>)}
                {node.author && <span className="badge">@{node.author}</span>}
              </div>
              {node.date && <p className="metadata">{t.mergedAt} · {node.date.slice(0, 19).replace('T', ' ')}</p>}
              <div className="action-row">
                <button onClick={() => props.onFocus(node.id, 1)}>{t.focus1}</button>
                <button onClick={() => props.onFocus(node.id, 2)}>{t.focus2}</button>
                <button onClick={() => props.onPath(node.id)}>{t.focusPath}</button>
                <button onClick={() => window.dispatchEvent(new CustomEvent('atlas-locate', { detail: node.id }))}>{t.focusLocate}</button>
              </div>
              {node.kind === 'pr' && (
                <a className="external-link" href={`https://github.com/${node.repo}/pull/${node.pr}`} target="_blank" rel="noreferrer">
                  {t.viewOnGithub} <ExternalLink size={12} />
                </a>
              )}

              {(neighbors.upstream.length > 0 || neighbors.downstream.length > 0) && (
                <section className="detail-section">
                  <h3>{t.directNeighbors} <span>{neighbors.upstream.length + neighbors.downstream.length}</span></h3>
                  <div className="neighbor-links">
                    {neighbors.upstream.slice(0, 5).map(({ edge: e, other }) => (
                      <button key={e.id + other.id} className="neighbor-btn" onClick={() => props.onLocate(other.id)}>
                        <ArrowUp size={13} className="upstream" />
                        <span className="nb-main">
                          <b>{other.pr ? `#${other.pr} ` : ''}{displayTitle(other.title)}</b>
                          <small>
                            {t.upstreamPrefix} · {relationLabel(e.relation, lang)}
                            {e.cross_repo && ` · ↗ ${shortRepo(other.repo)}`}
                            {e.cross_branch && other.branch && ` · ⎇ ${other.branch}`}
                          </small>
                        </span>
                      </button>
                    ))}
                    {neighbors.downstream.slice(0, 5).map(({ edge: e, other }) => (
                      <button key={e.id + other.id} className="neighbor-btn" onClick={() => props.onLocate(other.id)}>
                        <ArrowDown size={13} className="downstream" />
                        <span className="nb-main">
                          <b>{other.pr ? `#${other.pr} ` : ''}{displayTitle(other.title)}</b>
                          <small>
                            {t.downstreamPrefix} · {relationLabel(e.relation, lang)}
                            {e.cross_repo && ` · ↗ ${shortRepo(other.repo)}`}
                            {e.cross_branch && other.branch && ` · ⎇ ${other.branch}`}
                          </small>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          {(node?.kind === 'scene' || (!node && !edge)) && summary && (
            <>
              <div className="eyebrow">
                <span>{summary.scenario} · {KIND_TEXT.scene[lang]}</span>
                <span className={`scope-chip scope-chip-${summary.scope || scenarioScope(summary.scenario)}`}>
                  {SCOPE_TEXT[summary.scope || scenarioScope(summary.scenario)][lang].short}
                </span>
              </div>
              <h2>{scenarioName(summary.scenario, lang, index.scenario_names)}</h2>
              <p className="muted break">{summary.repos.join(' ↔ ')}</p>
              <div className="badges">
                <span className="badge">{summary.n_prs} PR</span>
                <span className="badge">{summary.n_edges} {t.edgesUnit}</span>
                <span className="badge">{TOPOLOGY_SHORT[summary.topology]?.[lang] || summary.topology}</span>
                {(summary.branches?.length || 0) > 1 && <span className="badge">{t.branchCount(summary.branches!.length)}</span>}
              </div>
              <p className="metadata break">{summary.id}</p>
              <div className="action-row">
                <button className="primary-button" onClick={() => props.onScene(summary.id)}>{t.openSceneSolo}</button>
                <button onClick={() => props.onHighlight(summary.id)}>{t.highlightInRepo}</button>
              </div>
              {summary.validation_error && <p role="alert" className="error-text">{summary.validation_error}</p>}
            </>
          )}

          {edge && (
            <>
              <div className="eyebrow">
                <span>{edge.kind === 'shared' ? t.edgeShared : t.evidenceRecord}</span>
                {edge.cross_repo ? (
                  <span className="scope-chip scope-chip-cross_repo"><Network size={10} /> {t.scopeTransitionCrossRepo}</span>
                ) : edge.cross_branch ? (
                  <span className="scope-chip scope-chip-cross_branch"><GitBranch size={10} /> {t.scopeTransitionCrossBranch}</span>
                ) : edge.kind !== 'shared' ? (
                  <span className="scope-chip scope-chip-same_branch">{t.scopeTransitionSame}</span>
                ) : null}
              </div>
              <h2>{relationLabel(edge.relation, lang)}</h2>

              {edge.kind === 'shared' ? (
                <>
                  <p className="muted">{t.sharedPrDesc(edge.shared_prs?.length || 0)}</p>
                  <div className="shared-prs">
                    {edge.shared_prs?.slice(0, membershipLimit).map(pr => (
                      <button key={pr} onClick={() => props.onLocate(pr)}>{pr.replace('pr:', '')}</button>
                    ))}
                  </div>
                  {(edge.shared_prs?.length || 0) > membershipLimit && (
                    <button onClick={() => setMembershipLimit(n => n + 16)}>{t.moreSharedPrs}</button>
                  )}
                </>
              ) : (
                <>
                  <div className="transition-card">
                    <button className="endpoint-box" onClick={() => props.onLocate(edge.source)}>
                      <small>{srcNode?.repo ? shortRepo(srcNode.repo) : ''}{srcNode?.branch ? ` · ${srcNode.branch}` : ''}</small>
                      <strong>{srcNode?.pr ? `#${srcNode.pr} ` : ''}{srcNode?.title ? displayTitle(srcNode.title) : edge.source}</strong>
                    </button>
                    <div className="transition-arrow">
                      <ArrowRight size={13} />
                      <span>{relationLabel(edge.relation, lang)}</span>
                      {edge.cross_repo && edge.source_repo && edge.target_repo && (
                        <em>{shortRepo(edge.source_repo)} → {shortRepo(edge.target_repo)}</em>
                      )}
                      {edge.cross_branch && edge.source_branch && edge.target_branch && (
                        <em>{edge.source_branch} → {edge.target_branch}</em>
                      )}
                    </div>
                    <button className="endpoint-box" onClick={() => props.onLocate(edge.target)}>
                      <small>{dstNode?.repo ? shortRepo(dstNode.repo) : ''}{dstNode?.branch ? ` · ${dstNode.branch}` : ''}</small>
                      <strong>{dstNode?.pr ? `#${dstNode.pr} ` : ''}{dstNode?.title ? displayTitle(dstNode.title) : edge.target}</strong>
                    </button>
                  </div>

                  <div className="badges">
                    <span className="badge">{edgeKindLabel(edge.kind)}</span>
                    {edge.confirmation === 'llm' && <span className="badge badge-llm">{t.llmTag}</span>}
                    {edge.confirmation === 'rule' && <span className="badge">{t.ruleTag}</span>}
                    {edge.applicability && <span className="badge">{t.applicabilityPrefix}{applicabilityLabel(edge.applicability, lang)}</span>}
                    {edge.adaptation_level && <span className="badge">{t.adaptationPrefix}{edge.adaptation_level}</span>}
                    {edge.scenarios.map(s => (
                      <span className="badge" key={s} style={{ color: sceneInk(s), borderColor: sceneColor(s) + '55' }}>{s}</span>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {graphs.length > 0 && (
            <section className="detail-section">
              <h3>{t.belongsToScenes} <span>{graphs.length}</span></h3>
              {graphs.slice(0, membershipLimit).map(g => (
                <SourceButton key={g.id} graph={g} lang={lang} names={index.scenario_names} onClick={() => props.onScene(g.id)} />
              ))}
              {ids.length > membershipLimit && (
                <button onClick={() => setMembershipLimit(n => n + 8)}>{t.moreScenes(ids.length - membershipLimit)}</button>
              )}
            </section>
          )}

          {(node || edge) && node?.kind !== 'scene' && edge?.kind !== 'shared' && graphs.length > 1 && (
            <label className="detail-source-label">
              {t.materialSource}
              <select aria-label={t.materialSource} value={sourceId} onChange={e => setSource(e.target.value)}>
                {graphs.map(g => (
                  <option key={g.id} value={g.id}>{g.scenario} · {g.id.split('#').pop()}</option>
                ))}
              </select>
            </label>
          )}

          {loading && <p className="loading-inline"><LoaderCircle size={15} className="spin" /> {t.loadingMaterial}</p>}
          {error && <p role="alert" className="error-text">{error}</p>}

          {raw && (
            <>
              {node?.memberships?.[sourceId] && (
                <p className="metadata">
                  {t.roleInSource}
                  {ROLE_TEXT[node.memberships[sourceId].role]?.[lang] || node.memberships[sourceId].role}
                </p>
              )}
              <section className="detail-section">
                <h3>{raw.requirement ? t.reqContent : t.prBody}</h3>
                <MarkdownLite text={raw.body ? jsonText(raw.body) : requirementText(raw.requirement || t.noBody, lang)} />
              </section>
              {Array.isArray(raw.files) && (
                <details className="detail-section">
                  <summary>{t.changedFiles} · {raw.files.length}</summary>
                  <div className="file-list">
                    {raw.files.map((f: string | { path?: string; filename?: string; status?: string; additions?: number; deletions?: number }, i: number) => {
                      const record = typeof f === 'string' ? { path: f } : f;
                      const path = record.path || record.filename || '';
                      const cut = path.lastIndexOf('/');
                      const plus = record.additions || 0;
                      const minus = record.deletions || 0;
                      return (
                        <div key={i}>
                          <code><span>{path.slice(0, cut + 1)}</span><b>{path.slice(cut + 1)}</b></code>
                          <small><span className="added">+{plus}</span> <span className="removed">−{minus}</span>{record.status ? ` · ${record.status}` : ''}</small>
                          <div className="diff-bar"><i style={{ flex: plus || 0.01 }} /><i style={{ flex: minus || 0.01 }} /></div>
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}
              <details className="detail-section">
                <summary>{t.rawNodeFields}</summary>
                <pre>{jsonText(raw)}</pre>
              </details>
            </>
          )}

          {evidence?.map((record, i) => (
            <section className="detail-section" key={i}>
              <h3>{t.evidenceRecord} {evidence.length > 1 ? i + 1 : ''}</h3>
              <div className="badges">
                <span className="badge">
                  {record.confirmation === 'llm' || record.confirmed_by === 'llm'
                    ? t.llmTag
                    : record.confirmation === 'rule' || record.confirmed_by === 'rule'
                      ? t.ruleTag
                      : t.evidenceRecord}
                </span>
                {typeof record.rule_id === 'string' && record.rule_id && <span className="badge">{record.rule_id}</span>}
                {typeof record.applicability === 'string' && record.applicability && (
                  <span className="badge">{applicabilityLabel(record.applicability, lang)}</span>
                )}
              </div>
              <EvidenceCards record={record} lang={lang} />
              <details>
                <summary>{t.fullEdgeRecord}</summary>
                <pre>{jsonText(record)}</pre>
              </details>
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
