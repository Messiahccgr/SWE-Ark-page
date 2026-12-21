import { atlasFormat, sceneFile, summaryBucket, type AtlasRelease } from './atlas-format';
import { readBytes, decodeJson, type Snapshot } from './atlas-read';
import { getJson, DataRequestError } from './graph';
import type { GraphSummary, Repository, Index, ScopeKey } from './types';

export const staticAtlas = import.meta.env?.MODE === 'atlas';

// Pin one immutable release per page, even if latest.json changes mid-session.
let current: Promise<Snapshot> | undefined;
function snapshot() {
  return current ??= (async () => {
    const prefix = (import.meta.env.VITE_ATLAS_URL || './atlas').replace(/\/+$/, '') + '/';
    const base = new URL(prefix, document.baseURI);
    const response = await fetch(new URL('latest.json', base), { cache: 'no-cache', signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new DataRequestError(response.status);
    const info: AtlasRelease = await response.json();
    if (info.format !== atlasFormat || !/^[a-f0-9]{20}-[a-f0-9]{16}$/.test(info.release)) {
      throw new Error('Unsupported atlas release');
    }
    return { ...info, root: new URL('snapshots/' + info.release + '/', base).href };
  })().catch(error => { current = undefined; throw error; });
}

// Bound the number of retained large graphs separately from small summaries.
const small = new Map<string, Promise<unknown>>();
const large = new Map<string, Promise<unknown>>();
export function atlasFile<T>(name: string): Promise<T> {
  const cache = /^(repos|relations|listings)\//.test(name) ? large : small;
  const hit = cache.get(name);
  if (hit) return hit as Promise<T>;
  const request = snapshot().then(s => readBytes(s, name)).then(decodeJson<T>).catch(error => {
    if (cache.get(name) === request) cache.delete(name);
    throw error;
  });
  cache.set(name, request);
  if (cache.size > (cache === large ? 4 : 48)) cache.delete(cache.keys().next().value!);
  return request;
}

export function getCatalog() {
  return staticAtlas ? atlasFile<Index>('catalog.json') : getJson<Index>('/api/catalog', false);
}

export async function getGraphSummary(id: string) {
  if (!staticAtlas) return getJson<GraphSummary>('/api/graph-summary?' + new URLSearchParams({ id }));
  const summaries = await atlasFile<Record<string, GraphSummary>>('summaries/' + summaryBucket(id) + '.json');
  if (!Object.hasOwn(summaries, id)) throw new DataRequestError(404);
  return summaries[id];
}

export async function getGraphFile<T>(url: string) {
  if (!staticAtlas) return getJson<T>(url);
  const { snapshot: version } = await snapshot();
  const prefix = '/data/' + version + '/';
  const relative = url.slice(prefix.length);
  const match = /^(graphs|details|listings|repos|relations)\/([a-f0-9]{24})\.json$/.exec(relative);
  if (!url.startsWith(prefix) || !match) throw new DataRequestError(404);
  const [, kind, key] = match;
  return atlasFile<T>(kind === 'graphs' || kind === 'details' ? sceneFile(kind, key) : relative);
}

export async function getPreviews(repo: string, scope: ScopeKey, scenario: string, limit: number) {
  if (!staticAtlas) {
    const params = new URLSearchParams({ repo, scope, scenario, limit: String(limit) });
    return (await getJson<{ graphs: GraphSummary[] }>('/api/search?' + params, false)).graphs;
  }
  const previews = await atlasFile<Record<string, Record<string, GraphSummary[]>>>('previews.json');
  return (previews[repo]?.[scenario] || []).slice(0, limit);
}

export interface Results {
  repos: Repository[];
  prs: { node_id: string; repo: string; pr: number; title: string; graph_ids: string[] }[];
  graphs: GraphSummary[];
}
let searchWorker: Worker | undefined;
let serial = 0;
const pending = new Map<number, { resolve: (data: Results) => void; reject: (error: Error) => void }>();

export async function searchAtlas(query: string) {
  if (!staticAtlas) return getJson<Results>('/api/search?' + new URLSearchParams({ q: query, limit: '15' }), false);
  const source = await snapshot();
  if (!searchWorker) {
    searchWorker = new Worker(new URL('./atlas-search.worker.ts', import.meta.url), { type: 'module' });
    searchWorker.onmessage = ({ data }) => {
      const action = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) action?.reject(new Error(data.error));
      else action?.resolve(data.result);
    };
    searchWorker.onerror = event => {
      for (const { reject } of pending.values()) reject(new Error(event.message));
      pending.clear();
      searchWorker?.terminate();
      searchWorker = undefined;
    };
  }
  return new Promise<Results>((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve, reject });
    searchWorker!.postMessage({ id, source, query });
  });
}
