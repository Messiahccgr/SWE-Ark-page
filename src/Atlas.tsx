import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  CircleHelp,
  LayoutGrid,
  GitBranch,
  LoaderCircle,
  Maximize2,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRight,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import './diagram.css';
import GraphCanvas from './components/GraphCanvas';
import Inspector from './components/Inspector';
import OverviewDashboard from './components/OverviewDashboard';
import CrossRepoHub from './components/CrossRepoHub';
import TierHub from './components/TierHub';
import ComponentGrid from './components/ComponentGrid';
import CommandPalette from './components/CommandPalette';
import type { AtlasRoute } from './navigation';
import { getCatalog, getGraphFile, getGraphSummary, staticAtlas } from './atlas-data';
import { connected, DataRequestError, devPath, getJson, neighbors, subset } from './graph.ts';
import {
  HUB_MODES,
  SCOPE_INFO,
  SCOPE_ORDER,
  displayTitle,
  format,
  scenarioScope,
  sceneColor,
  type GraphData,
  type GraphEdge,
  type GraphNode,
  type GraphSummary,
  type Index,
  type Mode,
  type ScopeKey,
} from './types.ts';
import {
  SCOPE_TEXT,
  TOPOLOGY_SHORT,
  UI,
  cachedRepoNote,
  scenarioName,
  type Lang,
} from './i18n.ts';

const EMPTY: GraphData = { nodes: [], edges: [], components: [] };
const SIDEBAR_PAGE_SIZE = 8;

function BranchFilter({ branches, lang, value, onChange }: {
  branches: [string, number][];
  lang: Lang;
  value: string;
  onChange: (name: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  // Populate the native picker before it opens, including for keyboard users.
  // Keep the selected branch mounted when focus returns to the graph.
  const options = expanded ? branches : branches.filter(([name]) => name === value);
  return (
    <select aria-label={lang === 'zh' ? '筛选分支' : 'Branch filter'} value={value}
      onPointerDown={() => setExpanded(true)} onFocus={() => setExpanded(true)}
      onBlur={() => setExpanded(false)} onChange={e => onChange(e.target.value)}>
      <option value="all">{UI[lang].allBranches(branches.length)}</option>
      {options.map(([name, count]) => <option key={name} value={name}>{name} ({count} PR)</option>)}
    </select>
  );
}

// One entry per tier, then the repository index. `repository`, `scene` and `relations` stay reachable as
// drill-in destinations but do not take a navigation slot.
const NAV_MODES: Mode[] = ['cross_repo', 'cross_branch', 'same_branch', 'overview'];
const isHub = (mode: Mode): mode is ScopeKey => HUB_MODES.includes(mode as ScopeKey);

interface Props {
  initial: AtlasRoute;
  lang: Lang;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  toggleLang: () => void;
  onChange: (route: AtlasRoute) => void;
}

export default function Atlas({ initial, lang, theme, toggleTheme, toggleLang, onChange }: Props) {
  const t = UI[lang];
  const [index, setIndex] = useState<Index | null>(null);
  const [repo, setRepo] = useState(initial.repo || '');
  const [mode, setMode] = useState<Mode>(initial.mode);
  const isFullPageView = mode === 'overview' || isHub(mode);
  const [graphId, setGraphId] = useState(initial.graph || '');
  const [repoData, setRepoData] = useState<GraphData | null>(null);
  const [sceneData, setSceneData] = useState<GraphData | null>(null);
  const [relationData, setRelationData] = useState<GraphData | null>(null);
  const [remoteSummary, setRemoteSummary] = useState<GraphSummary | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const [scopeFilter, setScopeFilter] = useState<ScopeKey | 'all'>(initial.scopeFilter || 'all');
  const [scenario, setScenario] = useState('all');
  const [topology, setTopology] = useState('all');
  const [branchFilter, setBranchFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<GraphEdge | null>(null);
  const [activeGraph, setActiveGraph] = useState('');
  const [componentId, setComponentId] = useState('');
  const [focus, setFocus] = useState<{ id: string; depth: number } | null>(null);
  const [grid, setGrid] = useState(false);
  const [direction, setDirection] = useState<'RIGHT' | 'DOWN'>(() => window.innerWidth <= 640 ? 'DOWN' : 'RIGHT');
  const [sidebarTab, setSidebarTab] = useState<'components' | 'graphs'>(initial.mode === 'scene' ? 'graphs' : 'components');
  const [listLimit, setListLimit] = useState(SIDEBAR_PAGE_SIZE);
  const [rail, setRail] = useState(window.innerWidth > 960);
  const [presentation, setPresentation] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [command, setCommand] = useState(false);
  const [help, setHelp] = useState(false);
  const [edgeKinds, setEdgeKinds] = useState(new Set(['dev', 'annotation', 'context', 'shared']));
  const [pendingPR, setPendingPR] = useState('');

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCommand(v => !v); }
      if (e.key === 'Escape') {
        if (command) setCommand(false);
        else if (help) setHelp(false);
        else if (inspectorOpen) setInspectorOpen(false);
        else if (window.innerWidth <= 960 && rail) setRail(false);
        else setPresentation(false);
      }
      if (!e.repeat && mode !== 'overview' && !isHub(mode) && e.key.toLowerCase() === 'f' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) && !e.metaKey && !e.ctrlKey) {
        setPresentation(v => !v);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [mode, command, help, inspectorOpen, rail]);

  useEffect(() => {
    const media = window.matchMedia('(max-width: 960px)');
    const change = () => { if (media.matches) { setRail(false); setInspectorOpen(false); } };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    onChange({ product: 'atlas', mode, repo, graph: mode === 'scene' ? graphId : undefined, scopeFilter });
  }, [mode, repo, graphId, scopeFilter, onChange]);

  useEffect(() => {
    let cancelled = false;
    if (index) return;
    setError('');
    getCatalog()
      .then(value => {
        if (!cancelled) {
          setIndex(value);
          const known = [...(value.featured || []), ...(value.cross_repo_graphs || [])].find(g => g.id === graphId);
          setRepo(old => {
            if (old && value.repositories.some(r => r.repo === old) && (!known || known.repos.includes(old))) return old;
            if (mode === 'scene' && graphId) return known?.repos.find(r => value.repositories.some(item => item.repo === r)) || '';
            if (old && !isFullPageView) return old;
            return value.repositories[0]?.repo || '';
          });
        }
      })
      .catch(e => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [retryKey]);

  const repository = index?.repositories.find(r => r.repo === repo);
  const listingPath = mode === 'repository' ? undefined : repository?.listing_path;
  const summaryMap = useMemo(
    () =>
      new Map(
        [
          ...(index?.graphs || []),
          ...(index?.featured || []),
          ...(index?.cross_repo_graphs || []),
          ...(repoData?.graphs || []),
          ...(remoteSummary ? [remoteSummary] : []),
        ].map(g => [g.id, g]),
      ),
    [index, repoData, remoteSummary],
  );
  const selectedSummary = summaryMap.get(graphId);
  useEffect(() => {
    if (!repository || isFullPageView) { setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setError('');
    setRepoData(null);
    setRelationData(null);
    const targetUrl = listingPath || repository.cached_path || repository.path;
    getGraphFile<GraphData>(targetUrl)
      .then(value => {
        if (!cancelled) {
          setRepoData(value);
          setGraphId(old => old || value.graphs?.[0]?.id || '');
        }
      })
      .catch(() => {
        if (!listingPath && targetUrl !== repository.path) {
          return getGraphFile<GraphData>(repository.path).then(value => {
            if (!cancelled) {
              setRepoData(value);
              setGraphId(old => old || value.graphs?.[0]?.id || '');
            }
          });
        }
        throw new Error(`Failed to load repository: ${repository.repo}`);
      })
      .catch(e => { if (!cancelled) setError(String(e)); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; setLoading(false); };
  }, [repository?.path, repository?.cached_path, listingPath, isFullPageView, retryKey]);

  useEffect(() => {
    if (mode !== 'scene' || !graphId || selectedSummary || !index) return;
    let cancelled = false;
    setError('');
    getGraphSummary(graphId)
      .then(g => {
        if (!cancelled) {
          setRemoteSummary(g);
          const target = g.repos.find(r => index.repositories.some(item => item.repo === r));
          if (!g.repos.includes(repo) && target) setRepo(target);
        }
      })
      .catch(e => {
        if (!cancelled) setError(e instanceof DataRequestError && e.status === 404 ? 'graph-missing' : String(e));
      });
    return () => { cancelled = true; };
  }, [mode, graphId, selectedSummary, index, repo, retryKey]);

  useEffect(() => {
    if (mode !== 'scene' || !selectedSummary) return;
    let cancelled = false;
    setSceneData(null);
    setError('');
    getGraphFile<GraphData>(selectedSummary.path)
      .then(value => { if (!cancelled) setSceneData(value); })
      .catch(e => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [mode, selectedSummary?.path, repo, graphId, retryKey]);

  useEffect(() => {
    if (mode !== 'relations' || !repository) return;
    let cancelled = false;
    setRelationData(null);
    setError('');
    const relUrl = repository.cached && repository.cached_relations_path ? repository.cached_relations_path : repository.relations_path;
    getGraphFile<GraphData>(relUrl)
      .catch(() => (relUrl !== repository.relations_path ? getGraphFile<GraphData>(repository.relations_path) : Promise.reject(new Error('Failed to load relations'))))
      .then(value => { if (!cancelled) setRelationData(value); })
      .catch(e => { if (!cancelled) setError(String(e)); });
    return () => { cancelled = true; };
  }, [mode, repository?.relations_path, repository?.cached_relations_path, retryKey]);

  const clearSelection = useCallback(() => { setSelectedNode(null); setSelectedEdge(null); setActiveGraph(''); }, []);
  const resetRange = () => { setInspectorOpen(false); setComponentId(''); setFocus(null); setGrid(false); clearSelection(); setListLimit(SIDEBAR_PAGE_SIZE); };

  const openHub = (value: Mode) => {
    setMode(value);
    setSidebarTab('components');
    setError('');
    setHelp(false);
    setPresentation(false);
    setSearch('');
    setScopeFilter('all');
    resetRange();
  };

  const chooseRepo = (value: string, initialScope: ScopeKey | 'all' = 'all') => {
    setError('');
    setRepo(value);
    if (value !== repo) setRepoData(null);
    setSceneData(null);
    setRelationData(null);
    setRemoteSummary(null);
    setMode('repository');
    setSidebarTab('components');
    setGraphId('');
    setScopeFilter(initialScope);
    setScenario('all');
    setTopology('all');
    setBranchFilter('all');
    setSearch('');
    resetRange();
    if (innerWidth <= 960) setRail(false);
  };

  const openScene = (id: string, targetRepo?: string) => {
    setError('');
    const g = summaryMap.get(id);
    const knownRepo = [targetRepo, ...(g?.repos || [])].find(r => index?.repositories.some(item => item.repo === r));
    if (knownRepo && (targetRepo || !g?.repos.includes(repo))) {
      setRepo(knownRepo);
      if (knownRepo !== repo) setRepoData(null);
    }
    if (id !== graphId || mode !== 'scene') setSceneData(null);
    setSearch('');
    if (innerWidth <= 960) setRail(false);
    setGraphId(id);
    setMode('scene');
    setSidebarTab('graphs');
    setScopeFilter('all');
    setScenario('all');
    setTopology('all');
    setBranchFilter('all');
    resetRange();
  };

  // While switching from a scene to the full repository, the old sidebar
  // listing must never be rendered as a graph or used for node inspection.
  const fullRepo = staticAtlas && !repoData?.layout_path ? null : repoData;
  const activeData = mode === 'scene' ? sceneData : mode === 'relations' ? relationData : fullRepo;
  const dataLoading = !activeData;
  const source = activeData || EMPTY;

  const availableGraphs = useMemo(
    () =>
      (repoData?.graphs || []).filter(g => {
        const gScope = g.scope || scenarioScope(g.scenario);
        if (scopeFilter !== 'all' && gScope !== scopeFilter) return false;
        if (scenario !== 'all' && g.scenario !== scenario) return false;
        if (topology !== 'all' && g.topology !== topology) return false;
        if (branchFilter !== 'all' && !(g.branches || []).includes(branchFilter)) return false;
        return true;
      }),
    [repoData, scopeFilter, scenario, topology, branchFilter],
  );

  const filtered = useMemo(() => {
    if (mode === 'scene' || (scopeFilter === 'all' && scenario === 'all' && topology === 'all' && branchFilter === 'all')) {
      return source;
    }
    const allowed = new Set(availableGraphs.map(g => g.id));
    const nodes = source.nodes.filter(n => n.graph_ids.some(id => allowed.has(id)));
    const ids = new Set(nodes.map(n => n.id));
    const edges = source.edges.filter(
      e => ids.has(e.source) && ids.has(e.target) && (mode === 'relations' || e.graph_ids.some(id => allowed.has(id))),
    );
    return { ...source, nodes, edges, components: connected(nodes, edges) };
  }, [source, mode, scopeFilter, scenario, topology, branchFilter, availableGraphs]);

  const component = filtered.components.find(c => c.id === componentId);
  const visual = useMemo(
    () =>
      focus
        ? subset(filtered, focus.depth === -1 ? devPath(filtered, focus.id) : neighbors(filtered, focus.id, focus.depth))
        : component
          ? subset(filtered, new Set(component.node_ids))
          : filtered,
    [filtered, component, focus],
  );

  const nodeMap = useMemo(() => new Map(source.nodes.map(n => [n.id, n])), [source]);
  const highlighted = useMemo(
    () => (activeGraph ? new Set(visual.nodes.filter(n => n.graph_ids.includes(activeGraph)).map(n => n.id)) : null),
    [activeGraph, visual],
  );

  const onNode = (node: GraphNode) => {
    setSelectedNode(node);
    setSelectedEdge(null);
    setActiveGraph('');
    setInspectorOpen(true);
  };

  const locate = (id: string) => {
    const node = source.nodes.find(n => n.id === id) || fullRepo?.nodes.find(n => n.id === id);
    if (!node && listingPath && repoData?.nodes.some(n => n.id === id)) {
      setPendingPR(id);
      setMode('repository');
      return;
    }
    if (node) {
      setGrid(false);
      if (innerWidth <= 960) setRail(false);
      if (mode !== 'scene' || !source.nodes.some(n => n.id === id)) {
        setMode('repository');
        setScopeFilter('all'); setScenario('all'); setTopology('all'); setBranchFilter('all');
        setComponentId(''); setFocus({ id, depth: 1 });
      }
      onNode(node);
      window.dispatchEvent(new CustomEvent('atlas-locate', { detail: id }));
    } else if (summaryMap.has(id)) {
      openScene(id);
    }
  };

  useEffect(() => {
    if (pendingPR && fullRepo?.repo === repo && fullRepo.nodes.some(n => n.id === pendingPR)) {
      locate(pendingPR);
      setPendingPR('');
    }
  }, [pendingPR, fullRepo, repo]);

  const query = search.toLowerCase().trim().replace(/^#/, '');
  const matchingNodes = useMemo(
    () => (query ? (repoData?.nodes || []).filter(n => n.kind === 'pr' && `${n.id} ${n.title} ${n.branch || ''}`.toLowerCase().includes(query)) : []),
    [repoData, query],
  );
  const searchNodes = matchingNodes.slice(0, 6);
  const matchingIds = new Set(matchingNodes.map(n => n.id));
  const matches = useMemo(() => {
    const ids = new Set(matchingNodes.flatMap(n => n.graph_ids));
    return availableGraphs.filter(g => !query || g.id.toLowerCase().includes(query) || ids.has(g.id));
  }, [availableGraphs, query, matchingNodes]);
  const visibleComponents = query ? filtered.components.filter(c => c.node_ids.some(id => matchingIds.has(id))) : filtered.components;

  // Keep the active development graph in view: the sidebar only renders the first `listLimit` entries, so a
  // graph opened from search / the overview / a cross-repository link would otherwise be absent from the list.
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (mode !== 'scene' || sidebarTab !== 'graphs') return;
    listRef.current?.querySelector<HTMLElement>('.graph-list-item[aria-pressed="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [mode, sidebarTab, graphId, rail, presentation]);

  const repoBranches = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of repoData?.nodes || []) {
      if (n.branch) counts.set(n.branch, (counts.get(n.branch) || 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]);
  }, [repoData]);

  const refresh = async () => {
    setRefreshing(true);
    setError('');
    try {
      const response = await fetch('/api/refresh', { method: 'POST' });
      if (!response.ok) throw new Error('Refresh failed');
      for (;;) {
        await new Promise(resolve => setTimeout(resolve, 700));
        const status = await getJson<{ busy: boolean; error: string | null }>('/api/status', false);
        if (!status.busy) {
          if (status.error) throw new Error(status.error);
          break;
        }
      }
      setIndex(await getCatalog());
    } catch (e) {
      setError(String(e));
    } finally {
      setRefreshing(false);
    }
  };

  const missingRepo = index && !isFullPageView && !repository && !(mode === 'scene' && graphId);
  const missingGraph = error === 'graph-missing' || (mode === 'scene' && !graphId && repoData && !repoData.graphs?.length);
  const issue = missingRepo ? t.missingRepo : missingGraph ? t.missingGraph : error;
  const errorBanner = issue && (
    <div className="error-banner" role="alert">
      <span>{issue}</span>
      {!missingRepo && <button onClick={() => { setError(''); setRetryKey(n => n + 1); }}>{t.retry}</button>}
      {index && (!dataLoading || isFullPageView)
        ? <button aria-label={t.closeError} onClick={() => setError('')}><X size={15} /></button>
        : index && <button onClick={() => openHub('overview')}>{t.nav.overview}</button>}
    </div>
  );

  const toolbar = (
    <div className="atlas-toolbar" role="region" aria-label={t.productAtlas}>
      <button className="repo-switcher" aria-label="Command palette" onClick={() => setCommand(true)}>
        <Search size={13} className="switcher-icon" />
        <span>
          {isFullPageView
            ? t.searchGlobalPlaceholder(format(index?.n_repos || 0), format(index?.n_graphs || 0))
            : `${repo || 'Repository'}${repository ? ` · ${format(repository.n_graphs)} ${t.graphsUnit}` : ''}`}
        </span>
        {!isFullPageView && repository?.cached && <i className="switcher-cache-dot" title={t.cachedTitle} />}
        <kbd>{/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K'}</kbd>
      </button>

      <nav className="view-switch" role="tablist" aria-label={t.productAtlas} onKeyDown={e => {
        const tabs = Array.from(e.currentTarget.querySelectorAll('button'));
        const current = tabs.indexOf(e.target as HTMLButtonElement);
        if (current === -1) return;
        const next = { ArrowRight: current + 1, ArrowLeft: current - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        const tab = tabs[(next + tabs.length) % tabs.length];
        tab.focus();
        tab.click();
      }}>
        {NAV_MODES.map(value => (
          <button
            role="tab"
            aria-selected={mode === value || (value === 'overview' && !isFullPageView)}
            tabIndex={mode === value || (value === 'overview' && !isFullPageView) ? 0 : -1}
            key={value}
            onClick={() => openHub(value)}
          >
            {isHub(value) && <i className="nav-tier-dot" style={{ background: SCOPE_INFO[value].color }} />}
            {t.nav[value]}
          </button>
        ))}
      </nav>
      <button className="icon-button help-toggle" aria-label={t.helpToggle} title={t.helpToggle} onClick={() => setHelp(!help)}>
        <CircleHelp size={15} />
      </button>
      {!staticAtlas && <button className="refresh-button" aria-label={t.refreshLabel} title={t.refreshLabel} disabled={refreshing} onClick={refresh}>
        <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
      </button>}
    </div>
  );

  if (!index) {
    return (
      <main className="initial-loading" role="status">
        <GitBranch size={28} />
        <h1>{error ? t.productAtlas : t.loadingTitle}</h1>
        {error ? errorBanner : <><p>{t.loadingSub}</p><LoaderCircle className="spin" /></>}
      </main>
    );
  }

  const activeSceneScope: ScopeKey | undefined =
    mode === 'scene' ? selectedSummary?.scope || (selectedSummary?.scenario ? scenarioScope(selectedSummary.scenario) : undefined) : undefined;

  const scopePillText = focus
    ? focus.depth === -1 ? t.scopeDepPath : t.scopeDepth(focus.depth)
    : component
      ? t.scopeComponent
      : mode === 'scene'
        ? `${selectedSummary?.scenario || ''} · ${scenarioName(selectedSummary?.scenario || '', lang, index.scenario_names)}`
        : scopeFilter !== 'all'
          ? SCOPE_TEXT[scopeFilter][lang].label
          : t.scopeAllExpanded;

  const clearableScope = !!(focus || component || (mode !== 'scene' && scopeFilter !== 'all'));
  const workspaceControls = (actions: ReactNode) => (
    <div className="workspace-controls">
      <div className="scope-control glass">
        {(!rail || presentation) && (
          <button aria-label={t.expandNav} onClick={() => { setPresentation(false); setRail(true); if (innerWidth <= 960) setInspectorOpen(false); }}>
            <PanelLeftOpen size={14} />
          </button>
        )}
        <span className="breadcrumb" title={repo}>{repo}</span>
        {activeSceneScope && (
          <span className={`scope-chip scope-chip-${activeSceneScope}`}>{SCOPE_TEXT[activeSceneScope][lang].short}</span>
        )}
        {clearableScope ? (
          <button className="scope-pill" title={scopePillText} onClick={() => {
            if (focus || component) { setFocus(null); setComponentId(''); }
            else setScopeFilter('all');
          }}>
            {scopePillText} ×
          </button>
        ) : <span className="scope-pill" title={scopePillText}>{scopePillText}</span>}
      </div>
      <div className="view-controls glass">
        {mode !== 'scene' && (
          <button aria-label={grid ? t.btnBackCanvas : t.btnGrid} title={grid ? t.btnBackCanvas : t.btnGrid} onClick={() => setGrid(!grid)}>
            {grid ? <Network size={14} /> : <LayoutGrid size={14} />}
            <span>{grid ? t.btnBackCanvas : t.btnGrid}</span>
          </button>
        )}
        {/* Graph-to-graph associations are a per-repository view, so they live here rather than in the nav. */}
        {mode !== 'scene' && (
          <button
            aria-label={t.nav.relations}
            title={t.nav.relations}
            aria-pressed={mode === 'relations'}
            onClick={() => { setMode(mode === 'relations' ? 'repository' : 'relations'); resetRange(); }}
          >
            <Network size={14} />
          </button>
        )}
        <select aria-label={lang === 'zh' ? '布局方向' : 'Layout direction'} value={direction} onChange={e => setDirection(e.target.value as 'RIGHT' | 'DOWN')}>
          <option value="RIGHT">{t.dirRight}</option>
          <option value="DOWN">{t.dirDown}</option>
        </select>
        <button aria-label={t.btnFocus} title={t.btnFocus} aria-pressed={presentation} onClick={() => setPresentation(!presentation)}>
          <Maximize2 size={14} />
        </button>
        <span className="toolbar-divider" aria-hidden="true" />
        {actions}
        <span className="toolbar-divider" aria-hidden="true" />
        <button aria-label={t.btnInspector} aria-pressed={inspectorOpen} title={t.btnInspector} onClick={() => { setInspectorOpen(!inspectorOpen); if (innerWidth <= 960) setRail(false); }}>
          <PanelRight size={15} />
        </button>
      </div>
    </div>
  );

  const repoScopeCounts = repository?.scope_counts || { same_branch: 0, cross_branch: 0, cross_repo: 0 };
  const repoNote = repository?.cached ? cachedRepoNote(repository.repo, lang, repository.cached_note) : undefined;
  const visibleGraphs = matches.slice(0, listLimit);
  const pinnedGraph =
    mode === 'scene' && selectedSummary && !visibleGraphs.some(g => g.id === selectedSummary.id) ? selectedSummary : null;

  const renderGraphItem = (g: GraphSummary) => {
    const gScope = g.scope || scenarioScope(g.scenario);
    return (
      <button
        className="graph-list-item"
        aria-pressed={graphId === g.id && mode === 'scene'}
        key={g.id}
        onClick={() => openScene(g.id)}
      >
        <strong>
          <i style={{ background: sceneColor(g.scenario) }} />
          <span className="gli-title">{g.scenario} · {scenarioName(g.scenario, lang, index.scenario_names)}</span>
          <span className="item-count">{g.n_prs}</span>
        </strong>
        <small>
          <em className={`inline-scope inline-scope-${gScope}`}>{SCOPE_TEXT[gScope][lang].short}</em> · {TOPOLOGY_SHORT[g.topology]?.[lang] || g.topology} · {g.id.split('#').pop()}
        </small>
      </button>
    );
  };

  return (
    <div className={`atlas ${presentation ? 'presentation' : ''}`}>
      {!presentation && toolbar}

      <div className="studio-body">
        {!isFullPageView && repository && rail && !presentation && (
          <aside className="sidebar">
            <div className="repo-summary">
              <div className="eyebrow">
                <span>
                  {t.currentRepo}
                  {repository?.cached && <em className="cached-badge inline-cache">{t.cachedTag}</em>}
                </span>
                <button aria-label={t.collapseNav} onClick={() => setRail(false)}><PanelLeftClose size={14} /></button>
              </div>
              <h2>{repo.split('/').pop()}</h2>
              <small>{repo.split('/')[0]}</small>
              <div className="repo-counts">
                <span><b>{format(repository?.n_prs || 0)}</b> {t.statPr}</span>
                <span><b>{format(repository?.n_graphs || 0)}</b> {t.statGraph}</span>
                <span><b>{repository?.n_branches || repoBranches.length || 1}</b> {t.statBranch}</span>
                <span><b>{repository?.n_shared_prs || 0}</b> {t.statShared}</span>
              </div>
              {repository && (
                <div className="sidebar-scope-bar">
                  <div className="scope-stack-bar">
                    {SCOPE_ORDER.map(k => repoScopeCounts[k] > 0 && (
                      <i key={k} style={{ flex: Math.max(repoScopeCounts[k], repository.n_graphs * 0.05), background: SCOPE_INFO[k].color }} />
                    ))}
                  </div>
                  <div className="sidebar-scope-nums">
                    {SCOPE_ORDER.map(k => (
                      <span key={k} className={repoScopeCounts[k] > 0 ? '' : 'is-zero'}>
                        <i style={{ background: SCOPE_INFO[k].color }} />
                        {SCOPE_TEXT[k][lang].short} {format(repoScopeCounts[k])}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {repoNote && <p className="repo-note">{repoNote}</p>}
            </div>

            <div className="rail-filters">
              <span className="filter-label">{t.filterScope}</span>
              <div className="scope-segment" role="group" aria-label={t.filterScope}>
                <button aria-pressed={scopeFilter === 'all'} onClick={() => { setScopeFilter('all'); setScenario('all'); resetRange(); }}>{t.allLabel}</button>
                {SCOPE_ORDER.map(k => (
                  <button
                    key={k}
                    aria-pressed={scopeFilter === k}
                    disabled={!repoScopeCounts[k]}
                    onClick={() => { setScopeFilter(scopeFilter === k ? 'all' : k); setScenario('all'); resetRange(); }}
                  >
                    <i style={{ background: SCOPE_INFO[k].color }} />
                    {SCOPE_TEXT[k][lang].short}
                  </button>
                ))}
              </div>

              <label className="search-field">
                <Search size={13} />
                <input
                  aria-label={t.filterSearchPlaceholder}
                  placeholder={t.filterSearchPlaceholder}
                  value={search}
                  onChange={e => { setSearch(e.target.value); setListLimit(SIDEBAR_PAGE_SIZE); }}
                />
              </label>

              <select aria-label={lang === 'zh' ? '筛选场景' : 'Scenario filter'} value={scenario} onChange={e => { setScenario(e.target.value); resetRange(); }}>
                <option value="all">{t.allScenarios(availableGraphs.length)}</option>
                {SCOPE_ORDER.map(k => {
                  const items = (repository?.scenarios || []).filter(s => scenarioScope(s) === k && (scopeFilter === 'all' || scopeFilter === k));
                  if (!items.length) return null;
                  return (
                    <optgroup key={k} label={SCOPE_TEXT[k][lang].label}>
                      {items.map(s => (
                        <option key={s} value={s}>
                          {s} {scenarioName(s, lang, index.scenario_names)} · {repository?.scenario_counts?.[s]}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>

              {repoBranches.length > 1 && (
                <BranchFilter branches={repoBranches} lang={lang} value={branchFilter}
                  onChange={value => { setBranchFilter(value); resetRange(); }} />
              )}

              <div className="topology-filter" aria-label={t.filterTopology}>
                <span className="filter-label">{t.filterTopology}</span>
                <button aria-pressed={topology === 'all'} onClick={() => { setTopology('all'); resetRange(); }}>{t.allLabel}</button>
                {Object.entries(TOPOLOGY_SHORT)
                  .filter(([k]) => k !== 'invalid')
                  .map(([k, labels]) => (
                    <button key={k} aria-pressed={topology === k} onClick={() => { setTopology(topology === k ? 'all' : k); resetRange(); }}>
                      {labels[lang]}
                    </button>
                  ))}
              </div>
            </div>

            {!!searchNodes.length && (
              <div className="search-results">
                {searchNodes.map(n => (
                  <button key={n.id} onClick={() => locate(n.id)}>
                    <b>#{n.pr}</b>
                    <span>{displayTitle(n.title)}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="sidebar-tabs">
              <button aria-pressed={sidebarTab === 'components'} onClick={() => { setSidebarTab('components'); setListLimit(SIDEBAR_PAGE_SIZE); }}>
                {t.tabComponents} ({filtered.components.length})
              </button>
              <button aria-pressed={sidebarTab === 'graphs'} onClick={() => { setSidebarTab('graphs'); setListLimit(SIDEBAR_PAGE_SIZE); }}>
                {t.tabGraphs} ({matches.length})
              </button>
            </div>

            <div className="sidebar-list" ref={listRef}>
              {sidebarTab === 'graphs' && pinnedGraph && (
                <div className="list-pinned">
                  <span className="list-caption">{t.currentGraph}</span>
                  {renderGraphItem(pinnedGraph)}
                </div>
              )}
              {sidebarTab === 'components'
                ? visibleComponents.slice(0, listLimit).map((c, i) => {
                    const cScopes = c.scopes || [...new Set(c.scenarios.map(scenarioScope))];
                    return (
                      <button
                        className="component-list-item"
                        aria-pressed={componentId === c.id}
                        key={c.id}
                        onClick={() => { setComponentId(c.id); setGrid(false); setFocus(null); clearSelection(); if (innerWidth <= 960) setRail(false); }}
                      >
                        <strong>
                          {t.componentPrefix(String(i + 1).padStart(2, '0'))}
                          <span className="item-scopes">
                            {cScopes.map(s => <em key={s} style={{ background: SCOPE_INFO[s].color }} title={SCOPE_TEXT[s][lang].label} />)}
                          </span>
                          <span className="item-count">{mode === 'relations' ? c.n_nodes : c.n_prs} {mode === 'relations' ? t.graphsUnit : 'PR'}</span>
                        </strong>
                        <small>
                          {c.graph_ids.length} {t.graphsUnit} · {c.scenarios.slice(0, 4).join(' / ')}
                          {(c.branches?.length || 0) > 1 ? ` · ${t.branchCount(c.branches!.length)}` : ''}
                        </small>
                      </button>
                    );
                  })
                : visibleGraphs.map(renderGraphItem)}
              {(sidebarTab === 'components' ? visibleComponents.length : matches.length) > listLimit && (
                <button className="load-more" onClick={() => setListLimit(n => n + SIDEBAR_PAGE_SIZE)}>{t.loadMore}</button>
              )}
            </div>

            <div className="rail-footer">
              <span className="status-dot" />
              {repository?.cached ? t.footerCached : t.footerSnapshot}
            </div>
          </aside>
        )}

        {mode === 'overview' ? (
          <OverviewDashboard
            index={index}
            lang={lang}
            onRepo={chooseRepo}
            onScene={openScene}
            onTierHub={openHub}
          />
        ) : mode === 'cross_repo' ? (
          <CrossRepoHub index={index} lang={lang} onScene={openScene} onRepo={r => chooseRepo(r, 'cross_repo')} />
        ) : isHub(mode) ? (
          <TierHub key={mode} index={index} lang={lang} scope={mode} onScene={openScene} onRepo={chooseRepo} />
        ) : issue && dataLoading ? (
          <main className="load-failure">
            <h1>{t.productAtlas}</h1>
            {errorBanner}
          </main>
        ) : (
          <main className="workspace">
            {!grid && <h1 className="sr-only">{repo} · {scopePillText}</h1>}
            {grid && mode !== 'scene' ? (
              <>
                {workspaceControls(null)}
                <ComponentGrid
                  data={filtered}
                  lang={lang}
                  onOpen={id => { setComponentId(id); setFocus(null); setGrid(false); clearSelection(); }}
                />
              </>
            ) : (
              <GraphCanvas
                controls={workspaceControls}
                dataLoading={dataLoading && !error}
                inspectorOpen={inspectorOpen}
                data={visual}
                repo={repo}
                lang={lang}
                direction={direction}
                theme={theme}
                edgeKinds={edgeKinds}
                selectedNode={selectedNode?.id || null}
                selectedEdge={selectedEdge?.id || null}
                highlighted={highlighted}
                onNode={onNode}
                onEdge={edge => { setSelectedEdge(edge); setSelectedNode(null); setInspectorOpen(true); }}
                onClear={clearSelection}
                onDoubleNode={node => { if (node.kind === 'scene') openScene(node.id); }}
                onToggleKind={kind =>
                  setEdgeKinds(old => {
                    const next = new Set(old);
                    if (next.has(kind)) next.delete(kind);
                    else next.add(kind);
                    return next;
                  })
                }
              />
            )}
            {loading && !dataLoading && !error && (
              <div className="data-progress"><LoaderCircle className="spin" size={14} /> {t.loadingGraph}</div>
            )}
          </main>
        )}

        {inspectorOpen && !isFullPageView && (
          <Inspector
            node={selectedNode}
            edge={selectedEdge}
            index={index}
            lang={lang}
            summaries={summaryMap}
            nodes={nodeMap}
            edges={source.edges}
            activeGraph={activeGraph}
            onScene={openScene}
            onHighlight={id => { setMode('repository'); resetRange(); setActiveGraph(id); }}
            onLocate={locate}
            onFocus={(id, depth) => { setFocus({ id, depth }); setGrid(false); }}
            onPath={id => { setFocus({ id, depth: -1 }); setGrid(false); }}
            onClose={() => setInspectorOpen(false)}
          />
        )}
      </div>

      {(isFullPageView || !dataLoading) && errorBanner}
      {command && (
        <CommandPalette
          index={index}
          lang={lang}
          localNodes={repoData?.nodes || EMPTY.nodes}
          onRepo={r => chooseRepo(r)}
          onScene={openScene}
          onPR={(id, target) => { chooseRepo(target); setPendingPR(id); }}
          onOverview={() => openHub('overview')}
          onCrossRepoHub={() => openHub('cross_repo')}
          onClose={() => setCommand(false)}
          onTheme={toggleTheme}
          onToggleLang={toggleLang}
          onFocus={isFullPageView || grid ? undefined : () => setPresentation(v => !v)}
        />
      )}
      {help && (
        <div className="help-popover">
          <button aria-label="Close" onClick={() => setHelp(false)}><X size={15} /></button>
          <h3>{t.helpTitle}</h3>
          <p>{t.helpP1}</p>
          <p>{t.helpP2}</p>
          <p>{t.helpP3}</p>
          <p><kbd>⌘ / Ctrl K</kbd>　<kbd>F</kbd>　<kbd>Esc</kbd></p>
        </div>
      )}
    </div>
  );
}
