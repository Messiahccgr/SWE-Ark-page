import { SCOPE_ORDER, scenarioScope, type Component, type GraphData, type GraphEdge, type GraphNode, type ScopeKey } from './types.ts';

export function connected(nodes: GraphNode[], edges: GraphEdge[]): Component[] {
  const map = new Map(nodes.map(n => [n.id, n]));
  const adj = new Map(nodes.map(n => [n.id, new Set<string>()]));
  for (const e of edges) {
    if (adj.has(e.source) && adj.has(e.target)) {
      adj.get(e.source)!.add(e.target);
      adj.get(e.target)!.add(e.source);
    }
  }
  const unseen = new Set(adj.keys()), result: Component[] = [];
  while (unseen.size) {
    const first = unseen.values().next().value!;
    const queue = [first], ids: string[] = [];
    unseen.delete(first);
    while (queue.length) {
      const id = queue.pop()!;
      ids.push(id);
      for (const next of adj.get(id)!) if (unseen.delete(next)) queue.push(next);
    }
    ids.sort();
    const members = ids.map(id => map.get(id)!);
    const scopeSet = new Set<ScopeKey>();
    for (const m of members) {
      if (m.scopes?.length) m.scopes.forEach(s => scopeSet.add(s));
      else m.scenarios.forEach(sc => scopeSet.add(scenarioScope(sc)));
    }
    result.push({
      id: ids[0],
      node_ids: ids,
      n_nodes: ids.length,
      n_prs: members.filter(n => n.kind === 'pr').length,
      scenarios: [...new Set(members.flatMap(n => n.scenarios))].sort(),
      scopes: SCOPE_ORDER.filter(s => scopeSet.has(s)),
      repos: [...new Set(members.map(n => n.repo).filter(Boolean))].sort(),
      branches: [...new Set(members.map(n => n.branch || '').filter(Boolean))].sort(),
      graph_ids: [...new Set(members.flatMap(n => n.graph_ids))].sort(),
    });
  }
  return result.sort((a, b) => b.n_nodes - a.n_nodes || a.id.localeCompare(b.id));
}

export function subset(data: GraphData, ids: Set<string>): GraphData {
  const nodes = data.nodes.filter(n => ids.has(n.id));
  const edges = data.edges.filter(e => ids.has(e.source) && ids.has(e.target));
  return { ...data, nodes, edges, components: connected(nodes, edges) };
}

export function neighbors(data: GraphData, center: string, depth = 1): Set<string> {
  const ids = new Set([center]);
  let frontier = new Set([center]);
  for (let i = 0; i < depth; i++) {
    const next = new Set<string>();
    for (const edge of data.edges) {
      if (frontier.has(edge.source) && !ids.has(edge.target)) next.add(edge.target);
      if (frontier.has(edge.target) && !ids.has(edge.source)) next.add(edge.source);
    }
    next.forEach(id => ids.add(id));
    frontier = next;
  }
  return ids;
}

export function devPath(data: GraphData, center: string): Set<string> {
  const result = new Set([center]);
  for (const direction of ['source', 'target'] as const) {
    const other = direction === 'source' ? 'target' : 'source';
    const seen = new Set([center]), queue = [center];
    while (queue.length) {
      const current = queue.pop()!;
      for (const e of data.edges) if (e.kind === 'dev' && e[direction] === current && !seen.has(e[other])) {
        seen.add(e[other]);
        result.add(e[other]);
        queue.push(e[other]);
      }
    }
  }
  return result;
}

export class DataRequestError extends Error {
  readonly status: number;
  constructor(status: number) {
    const zh = typeof document !== 'undefined' && document.documentElement.lang.startsWith('zh');
    super(status === 408
      ? zh ? '请求超时，请重试。' : 'The request timed out. Please try again.'
      : zh ? `无法加载数据（HTTP ${status}）。` : `Could not load the data (HTTP ${status}).`);
    this.status = status;
  }
}

const requests = new Map<string, Promise<unknown>>();
const resolved = new Map<string, unknown>();
export function cachedJson<T>(url: string): T | undefined { return resolved.get(url) as T | undefined; }
export function getJson<T>(url: string, cache = true): Promise<T> {
  if (cache && requests.has(url)) return requests.get(url)! as Promise<T>;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  const promise = fetch(url, { signal: controller.signal }).then(async response => {
    if (!response.ok) throw new DataRequestError(response.status);
    const value = await response.json() as T;
    if (requests.get(url) === promise) resolved.set(url, value);
    return value;
  }).catch(error => {
    if (requests.get(url) === promise) { requests.delete(url); resolved.delete(url); }
    if (controller.signal.aborted || error?.name === 'AbortError') throw new DataRequestError(408);
    throw error;
  }).finally(() => clearTimeout(timeout));
  if (cache) {
    requests.set(url, promise);
    while (requests.size > 48) { const first = requests.keys().next().value!; requests.delete(first); resolved.delete(first); }
  }
  return promise;
}
