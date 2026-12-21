import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Download, GitBranch, LoaderCircle, Minus, Network, Plus, RotateCw, Scan, Tag } from 'lucide-react';
import { CanvasEngine, type Hover } from '../canvas/engine';
import { type LayoutResult } from '../diagram.ts';
import { getLayout } from '../layout-client';
import { preparedLayout } from '../prepared-layout';
import { atlasFile, staticAtlas } from '../atlas-data';
import { saveSvg } from '../export-svg';
import {
  branchColor,
  displayTitle,
  format,
  repoColor,
  shortRepo,
  type GraphData,
  type GraphEdge,
  type GraphNode,
} from '../types.ts';
import { UI, relationLabel, type Lang } from '../i18n.ts';

interface Props {
  dataLoading: boolean;
  inspectorOpen: boolean;
  controls: (actions: ReactNode) => ReactNode;
  data: GraphData;
  repo: string;
  lang: Lang;
  direction: 'RIGHT' | 'DOWN';
  theme: 'light' | 'dark';
  edgeKinds: Set<string>;
  selectedNode: string | null;
  selectedEdge: string | null;
  highlighted?: Set<string> | null;
  onNode: (node: GraphNode) => void;
  onEdge: (edge: GraphEdge) => void;
  onClear: () => void;
  onDoubleNode: (node: GraphNode) => void;
  onToggleKind: (kind: string) => void;
}

const EMPTY: LayoutResult = { positions: {}, routes: {}, frames: [] };

export default function GraphCanvas(props: Props) {
  const t = UI[props.lang];
  const lastRevision = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null), engine = useRef<CanvasEngine | null>(null), latest = useRef(props);
  latest.current = props;
  const [layout, setLayout] = useState(EMPTY);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [applied, setApplied] = useState<{ data: GraphData; direction: string; repo: string; revision: number } | null>(null);
  const [source, setSource] = useState('');
  const [revision, setRevision] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [hover, setHover] = useState<Hover | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [highlightKey, setHighlightKey] = useState<{ kind: 'repo' | 'branch'; value: string } | null>(null);

  const pending = busy || props.dataLoading || applied?.data !== props.data || applied?.direction !== props.direction || applied?.repo !== props.repo || applied?.revision !== revision;
  const [slowPending, setSlowPending] = useState(false);

  useEffect(() => { setHighlightKey(null); }, [props.data]);

  useEffect(() => {
    setSlowPending(false);
    if (!pending) return;
    const timeout = setTimeout(() => setSlowPending(true), 5000);
    return () => clearTimeout(timeout);
  }, [pending, revision]);

  const legend = useMemo(() => {
    const repoCounts = new Map<string, number>();
    const branchCounts = new Map<string, number>();
    for (const n of props.data.nodes) {
      if (n.kind === 'scene') continue;
      if (n.repo) repoCounts.set(n.repo, (repoCounts.get(n.repo) || 0) + 1);
      if (n.branch) branchCounts.set(n.branch, (branchCounts.get(n.branch) || 0) + 1);
    }
    return {
      repos: [...repoCounts.entries()].sort((a, b) => b[1] - a[1]),
      branches: [...branchCounts.entries()].sort((a, b) => b[1] - a[1]),
    };
  }, [props.data.nodes]);

  const effectiveHighlight = useMemo(() => {
    if (props.highlighted) return props.highlighted;
    if (!highlightKey) return null;
    const ids = props.data.nodes
      .filter(n => (highlightKey.kind === 'repo' ? n.repo === highlightKey.value : n.branch === highlightKey.value))
      .map(n => n.id);
    return ids.length ? new Set(ids) : null;
  }, [props.highlighted, highlightKey, props.data.nodes]);

  const edgeStats = useMemo(() => {
    let crossRepo = 0, crossBranch = 0;
    for (const e of props.data.edges) {
      if (e.cross_repo) crossRepo++;
      else if (e.cross_branch) crossBranch++;
    }
    return { crossRepo, crossBranch };
  }, [props.data.edges]);

  const nodeMap = useRef(new Map<string, GraphNode>());
  const edgeMap = useRef(new Map<string, GraphEdge>());

  useEffect(() => {
    const value = new CanvasEngine(canvas.current!, {
      onNode: (id, double) => {
        const node = nodeMap.current.get(id);
        if (node) { setHover(null); (double ? latest.current.onDoubleNode : latest.current.onNode)(node); }
      },
      onEdge: id => { const edge = edgeMap.current.get(id); if (edge) latest.current.onEdge(edge); },
      onClear: () => { setHighlightKey(null); latest.current.onClear(); },
      onHover: setHover,
      onZoom: setZoom,
    });
    engine.current = value;
    void document.fonts.ready.then(() => value.refreshFonts());
    window.__devAtlasCanvas = value.diagnostics();
    const fit = () => value.fitView();
    const locate = (event: Event) => value.focusNode((event as CustomEvent<string>).detail);
    window.addEventListener('atlas-fit', fit);
    window.addEventListener('atlas-locate', locate);
    return () => {
      value.destroy();
      engine.current = null;
      delete window.__devAtlasCanvas;
      window.removeEventListener('atlas-fit', fit);
      window.removeEventListener('atlas-locate', locate);
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError('');
    setHover(null);
    nodeMap.current = new Map(props.data.nodes.map(n => [n.id, n]));
    edgeMap.current = new Map(props.data.edges.map(e => [e.id, e]));
    if (!props.data.nodes.length) {
      setLayout(EMPTY);
      setSource('');
      engine.current?.setData(props.data, EMPTY, props.direction, props.repo);
      setApplied({ data: props.data, direction: props.direction, repo: props.repo, revision });
      setBusy(false);
      return () => controller.abort();
    }
    const rect = canvas.current?.getBoundingClientRect();
    const force = revision !== lastRevision.current;
    lastRevision.current = revision;
    Promise.resolve()
      .then(async () => {
        const layout = !force && staticAtlas && props.data.layout_path
          ? await atlasFile<LayoutResult>(props.data.layout_path + '.' + props.direction)
          : undefined;
        const ready = force ? undefined : preparedLayout(props.data, props.direction, layout);
        return ready
          ? { layout: ready, source: 'prepared' }
          : getLayout(
              {
                nodes: props.data.nodes.map(n => ({ id: n.id })),
                edges: props.data.edges.map(({ id, source, target, kind, weight }) => ({ id, source, target, kind, weight })),
                components: props.data.components,
                direction: props.direction,
                relationMode: props.data.nodes[0]?.kind === 'scene',
                aspectRatio: rect ? rect.width / rect.height : 1.6,
              },
              controller.signal,
              force,
            );
      })
      .then(async result => {
        if (controller.signal.aborted) return;
        await engine.current?.setData(props.data, result.layout, props.direction, props.repo, controller.signal);
        if (controller.signal.aborted) return;
        setLayout(result.layout);
        setSource(result.source);
        setApplied({ data: props.data, direction: props.direction, repo: props.repo, revision });
        setBusy(false);
      })
      .catch(e => {
        if (!controller.signal.aborted) {
          setError(String(e));
          setApplied({ data: props.data, direction: props.direction, repo: props.repo, revision });
          setBusy(false);
        }
      });
    return () => controller.abort();
  }, [props.data, props.direction, props.repo, revision]);

  useEffect(() => {
    engine.current?.setStyle(
      props.theme === 'dark',
      props.edgeKinds,
      props.selectedNode,
      props.selectedEdge,
      effectiveHighlight,
      props.inspectorOpen,
      showLabels,
      props.lang,
    );
    if (props.selectedNode || props.selectedEdge) setHover(null);
  }, [props.theme, props.edgeKinds, props.selectedNode, props.selectedEdge, effectiveHighlight, props.inspectorOpen, showLabels, props.lang, layout]);

  const exportSvg = useCallback(() => {
    const e = engine.current;
    if (e && !pending && !error) saveSvg(props.data, layout, e.edges.filter(edge => props.edgeKinds.has(edge.kind)), props.repo, props.theme, props.lang);
  }, [props.data, layout, props.edgeKinds, props.repo, props.theme, props.lang, pending, error]);

  useEffect(() => {
    window.addEventListener('atlas-export', exportSvg);
    return () => window.removeEventListener('atlas-export', exportSvg);
  }, [exportSvg]);

  const showRepoBar = legend.repos.length > 1;
  const showBranchBar = !showRepoBar && legend.branches.length > 1;
  const showDualBranchBar = showRepoBar && legend.branches.length > 1 && legend.branches.length <= 6;

  return (
    <div
      className="canvas"
      data-testid="graph-canvas"
      data-renderer="canvas"
      data-layout-busy={pending}
      data-layout-source={source}
      data-node-count={props.data.nodes.length}
      data-edge-count={props.data.edges.filter(e => props.edgeKinds.has(e.kind)).length}
    >
      <canvas
        ref={canvas}
        aria-label="Development graph canvas"
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === '+' || e.key === '=') engine.current?.zoomBy(1.25);
          if (e.key === '-') engine.current?.zoomBy(0.8);
          if (e.key === '0') engine.current?.fitView();
        }}
      />
      <div className="canvas-top">
        {props.controls(
          <>
            <button aria-label={t.btnLabels} aria-pressed={showLabels} title={t.btnLabels} onClick={() => setShowLabels(v => !v)}>
              <Tag size={13} />
            </button>
            <button aria-label={t.btnRelayout} title={t.btnRelayout} disabled={pending} onClick={() => setRevision(n => n + 1)}>
              <RotateCw size={13} />
            </button>
            <button aria-label="Export SVG" title={t.btnExportSvg} disabled={pending || !!error || !props.data.nodes.length} onClick={exportSvg}>
              <Download size={13} />
              <span>{t.btnExportSvg}</span>
            </button>
          </>,
        )}

        {(showRepoBar || showBranchBar) && !pending && (
          <div className="context-legend glass" aria-label="Repository and branch legend">
            {showRepoBar && (
              <div className="legend-row">
                <span className="legend-label"><Network size={11} /> {t.legendRepos}</span>
                {legend.repos.slice(0, 8).map(([r, count]) => {
                  const active = highlightKey?.kind === 'repo' && highlightKey.value === r;
                  return (
                    <button
                      key={r}
                      className="legend-chip"
                      aria-pressed={active}
                      onClick={() => setHighlightKey(active ? null : { kind: 'repo', value: r })}
                    >
                      <i style={{ background: repoColor(r, props.repo) }} />
                      <span>{shortRepo(r)}</span>
                      <small>{count}</small>
                    </button>
                  );
                })}
                {legend.repos.length > 8 && <span className="legend-more">+{legend.repos.length - 8}</span>}
              </div>
            )}
            {(showBranchBar || showDualBranchBar) && (
              <div className="legend-row">
                <span className="legend-label"><GitBranch size={11} /> {t.legendBranches}</span>
                {legend.branches.slice(0, 7).map(([b, count]) => {
                  const active = highlightKey?.kind === 'branch' && highlightKey.value === b;
                  return (
                    <button
                      key={b}
                      className="legend-chip"
                      aria-pressed={active}
                      onClick={() => setHighlightKey(active ? null : { kind: 'branch', value: b })}
                    >
                      <i style={{ background: branchColor(b, props.theme === 'dark') }} />
                      <span>{b}</span>
                      <small>{count}</small>
                    </button>
                  );
                })}
                {legend.branches.length > 7 && <span className="legend-more">+{legend.branches.length - 7}</span>}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="canvas-footer">
        <div className="canvas-bottom glass">
          <button aria-label="Zoom out" onClick={() => engine.current?.zoomBy(0.8)}><Minus size={14} /></button>
          <button className="zoom-value" onClick={() => engine.current?.zoomTo(1)}>{zoom < 10 ? zoom.toFixed(1) : Math.round(zoom)}%</button>
          <button aria-label="Zoom in" onClick={() => engine.current?.zoomBy(1.25)}><Plus size={14} /></button>
          <button aria-label="Fit view" onClick={() => engine.current?.fitView()}><Scan size={14} /></button>
          <div className="edge-toggles">
            {(props.data.nodes[0]?.kind === 'scene'
              ? [['shared', t.edgeShared]]
              : [['dev', t.edgeDev], ['annotation', t.edgeAnn], ['context', t.edgeCtx]]
            ).map(([kind, label]) => (
              <label key={kind}>
                <input type="checkbox" checked={props.edgeKinds.has(kind)} onChange={() => props.onToggleKind(kind)} />
                {label}
              </label>
            ))}
          </div>
          {(edgeStats.crossBranch > 0 || edgeStats.crossRepo > 0) && (
            <div className="edge-scope-legend">
              {edgeStats.crossBranch > 0 && <span className="esl-branch"><i /> {t.edgeCrossBranch} {edgeStats.crossBranch}</span>}
              {edgeStats.crossRepo > 0 && <span className="esl-repo"><i /> {t.edgeCrossRepo} {edgeStats.crossRepo}</span>}
            </div>
          )}
        </div>

        <div className="canvas-counts">
          {format(props.data.nodes.length)} {t.nodesUnit} · {format(props.data.edges.filter(e => props.edgeKinds.has(e.kind)).length)} {t.edgesUnit}
          {source === 'prepared' && <span className="source-cached-tag"> · {t.cachedSourceTag}</span>}
        </div>
      </div>

      {hover && !pending && !(props.inspectorOpen && hover.node?.id === props.selectedNode) && (
        <div
          className="graph-tooltip"
          style={{
            left: Math.max(8, Math.min(hover.x + 16, (canvas.current?.clientWidth || 350) - 324)),
            top: Math.max(60, Math.min(hover.y + 18, (canvas.current?.clientHeight || 300) - 180)),
          }}
        >
          {hover.node ? (
            <>
              <div className="tooltip-top">
                <b>{hover.node.pr ? `PR #${hover.node.pr}` : hover.node.scenarios.join(' · ')}</b>
                {hover.node.repo && hover.node.repo !== props.repo && (
                  <span className="tooltip-pill tooltip-pill-repo">↗ {t.externalRepoTag}</span>
                )}
                {hover.node.branch && <span className="tooltip-pill">{hover.node.branch}</span>}
              </div>
              <strong>{displayTitle(hover.node.title)}</strong>
              <small>{hover.node.repo || props.repo}</small>
              {hover.node.kind === 'scene' ? (
                <span>{t.sceneAssocDeg(hover.incoming + hover.outgoing)}</span>
              ) : (
                <span>
                  {hover.node.scenarios.join(' · ')}　
                  <span className="upstream">↑ {hover.incoming} {t.upstreamDeg}</span>　
                  <span className="downstream">↓ {hover.outgoing} {t.downstreamDeg}</span>
                </span>
              )}
            </>
          ) : hover.edge ? (
            <>
              <div className="tooltip-top">
                <b>{hover.edge.kind === 'shared' ? `${hover.edge.weight} ${t.edgeShared}` : relationLabel(hover.edge.relation, props.lang)}</b>
                {hover.edge.cross_repo && <span className="tooltip-pill tooltip-pill-repo">{t.edgeCrossRepo}</span>}
                {hover.edge.cross_branch && <span className="tooltip-pill tooltip-pill-branch">{t.edgeCrossBranch}</span>}
                {hover.edge.confirmation && (
                  <span className="tooltip-pill">{hover.edge.confirmation === 'llm' ? t.llmTag : t.ruleTag}</span>
                )}
              </div>
              {hover.edge.cross_repo && hover.edge.source_repo && hover.edge.target_repo && (
                <small>{hover.edge.source_repo} → {hover.edge.target_repo}</small>
              )}
              {hover.edge.cross_branch && hover.edge.source_branch && hover.edge.target_branch && (
                <small>{hover.edge.source_branch} → {hover.edge.target_branch}</small>
              )}
              <span>{t.clickEdgeHint}</span>
            </>
          ) : null}
        </div>
      )}

      {pending && (
        <div className="canvas-progress" role="status">
          <LoaderCircle className="spin" size={15} />
          {props.dataLoading ? t.loadingGraph : t.computingLayout(format(props.data.nodes.length))}
          {slowPending && !props.dataLoading && <button onClick={() => setRevision(n => n + 1)}>{t.retry}</button>}
        </div>
      )}
      {error && (
        <div className="canvas-error" role="alert">
          {t.layoutFailed}{error}
          <button onClick={() => setRevision(n => n + 1)}>{t.retry}</button>
        </div>
      )}
      {!pending && !props.data.nodes.length && <div className="canvas-empty">{t.emptyCanvas}</div>}
    </div>
  );
}
