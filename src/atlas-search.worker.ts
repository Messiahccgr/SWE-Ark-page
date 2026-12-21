import { decodeJson, readBytes, type Snapshot } from './atlas-read';
import type { GraphSummary } from './types';

type PR = [repo: string, pr: number, title: string, graphs: string[]];

// Only the two search indexes persist. Keep one version per key and tolerate
// unavailable storage, e.g. in private browsing or after a quota eviction.
async function readIndex<T>(source: Snapshot, file: string): Promise<T> {
  let db: IDBDatabase | undefined;
  try {
    db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('swe-ark-search', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('indexes');
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Blocked search cache'));
      req.onsuccess = () => resolve(req.result);
    });
    const cache = await new Promise<{ root: string; bytes: Blob } | undefined>((resolve, reject) => {
      const req = db!.transaction('indexes').objectStore('indexes').get(file);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => resolve(req.result);
    });
    if (cache?.root === source.root) {
      const result = await decodeJson<T>(cache.bytes);
      db.close();
      return result;
    }
  } catch { /* cache miss */ }
  try {
    const bytes = await readBytes(source, file);
    const result = await decodeJson<T>(bytes);
    try {
      db?.transaction('indexes', 'readwrite').objectStore('indexes').put({ root: source.root, bytes }, file);
    } catch { /* optional */ }
    return result;
  } finally { db?.close(); }
}

async function load(source: Snapshot) {
  const [graphs, prs] = await Promise.all([
    readIndex<GraphSummary[]>(source, 'search/graphs.json'),
    readIndex<PR[]>(source, 'search/prs.json'),
  ]);
  return {
    graphs: graphs.map(g => ({ g, text: [g.id, g.scenario, ...g.repos].join(' ').toLowerCase() })),
    prs: prs.map(p => ({ p, text: (p[0] + ' ' + p[2]).toLowerCase() })),
  };
}
let indexes: ReturnType<typeof load> | undefined;
self.onmessage = async ({ data }: MessageEvent<{ id: number; source: Snapshot; query: string }>) => {
  const { id, source, query } = data;
  try {
    const index = await (indexes ??= load(source));
    const q = query.trim().toLowerCase();
    const number = /^#?\d+$/.test(q) ? Number(q.replace('#', '')) : null;
    const prs = [], graphs = [];
    for (const { p: [repo, pr, title, graph_ids], text } of index.prs) {
      if (number === null ? text.includes(q) : pr === number) {
        prs.push({ node_id: 'pr:' + repo + '#' + pr, repo, pr, title, graph_ids });
        if (prs.length === 15) break;
      }
    }
    for (const { g, text } of index.graphs) {
      if (text.includes(q)) graphs.push(g);
      if (graphs.length === 15) break;
    }
    // The command palette already resolves repository names from the catalog.
    self.postMessage({ id, result: { prs, graphs, repos: [] } });
  } catch (e) {
    indexes = undefined;
    self.postMessage({ id, error: String(e) });
  }
};
