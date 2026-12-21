import { CARD, type LayoutResult } from './diagram';

export interface LayoutInput {
  nodes: { id: string }[];
  edges: { id: string; source: string; target: string; kind: string; weight?: number }[];
  components: { id: string; node_ids: string[] }[];
  direction: 'RIGHT' | 'DOWN'; relationMode: boolean; aspectRatio: number;
}
export interface LayoutResponse { layout: LayoutResult; source: 'memory' | 'disk' | 'computed' }
const VERSION = 'layout-5.1';
const LIMIT = 32;
const memory = new Map<string, LayoutResult>();
let dbPromise: Promise<IDBDatabase | null> | undefined;
function database(): Promise<IDBDatabase | null> {
  return dbPromise ??= new Promise(resolve => {
    try {
      const request = indexedDB.open('dev-atlas-layouts', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('layouts', { keyPath: 'key' }).createIndex('savedAt', 'savedAt');
      request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
      request.onerror = request.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
}
async function readDisk(key: string): Promise<LayoutResult | undefined> {
  return new Promise(resolve => {
    // A slow or blocked browser store must never delay the actual computation.
    const timeout = setTimeout(() => resolve(undefined), 100);
    void database().then(db => {
      if (!db) { clearTimeout(timeout); resolve(undefined); return; }
      try {
        const store = db.transaction('layouts', 'readwrite').objectStore('layouts');
        const request = store.get(key);
        request.onsuccess = () => { clearTimeout(timeout); if (request.result) store.put({ ...request.result, savedAt: Date.now() }); resolve(request.result?.layout); };
        request.onerror = () => { clearTimeout(timeout); resolve(undefined); };
      } catch { clearTimeout(timeout); resolve(undefined); }
    });
  });
}
async function writeDisk(key: string, layout: LayoutResult) {
  const db = await database(); if (!db) return;
  try {
    const transaction = db.transaction('layouts', 'readwrite');
    const store = transaction.objectStore('layouts');
    store.put({ key, layout, savedAt: Date.now() });
    const count = store.count();
    count.onsuccess = () => {
      let remove = count.result - LIMIT;
      if (remove <= 0) return;
      const cursor = store.index('savedAt').openCursor();
      cursor.onsuccess = () => { if (cursor.result && remove-- > 0) { cursor.result.delete(); cursor.result.continue(); } };
    };
  } catch { /* Persistence is optional, including when browser storage is full. */ }
}
function remember(key: string, value: LayoutResult) {
  memory.delete(key); memory.set(key, value);
  while (memory.size > LIMIT) memory.delete(memory.keys().next().value!);
}

interface Job {
  id: number; input: LayoutInput; cancelled: boolean; timer?: ReturnType<typeof setTimeout>;
  resolve: (value: LayoutResult) => void; reject: (error: unknown) => void; cleanup: () => void;
}
let worker: Worker | null = null, active: Job | null = null, serial = 0;
const queue: Job[] = [];
function resetWorker(error: unknown) {
  const job = active; active = null; worker?.terminate(); worker = null;
  if (job) { job.cleanup(); if (!job.cancelled) job.reject(error); }
  pump();
}
function pump() {
  if (active || !queue.length) return;
  const job = active = queue.shift()!;
  job.timer = setTimeout(() => {
    if (active === job) resetWorker(new Error('布局超时，请重试'));
  }, 25000);
  try {
    if (!worker) {
      const current = worker = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' });
      current.onmessage = event => {
        if (worker !== current || !active || event.data.id !== active.id) return;
        const completed = active; active = null; completed.cleanup();
        if (!completed.cancelled) {
          if (event.data.error) completed.reject(new Error(event.data.error));
          else completed.resolve(event.data);
        }
        pump();
      };
      current.onerror = current.onmessageerror = () => {
        if (worker === current) resetWorker(new Error('布局进程失败，请重试'));
      };
    }
    worker.postMessage({ id: job.id, ...job.input });
  } catch (error) { resetWorker(error); }
}
function compute(input: LayoutInput, signal: AbortSignal): Promise<LayoutResult> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return; }
    const job: Job = { id: ++serial, input, cancelled: false, resolve, reject, cleanup: () => {
      signal.removeEventListener('abort', abort); clearTimeout(job.timer);
    } };
    const abort = () => {
      job.cancelled = true; job.cleanup(); reject(signal.reason);
      if (active === job) {
        // Let worker/ELK downloads finish and enter the browser cache during navigation.
        job.timer = setTimeout(() => {
          if (active === job) resetWorker(signal.reason);
        }, 8000);
      } else { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); }
      pump();
    };
    signal.addEventListener('abort', abort, { once: true });
    queue.push(job); pump();
  });
}

async function layoutHash(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  if (globalThis.crypto?.subtle) {
    const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  }
  // FNV-1a 128-bit cache key for plain HTTP contexts without Web Crypto.
  let hash = 0x6c62272e07bb014262b821756295c58dn;
  for (const byte of bytes) hash = BigInt.asUintN(128, (hash ^ BigInt(byte)) * 0x1000000000000000000013bn);
  return 'fnv1a128:' + hash.toString(16).padStart(32, '0');
}

export async function getLayout(input: LayoutInput, signal: AbortSignal, force = false): Promise<LayoutResponse> {
  // Geometry only: content changes do not invalidate positions, while any node,
  // edge, partition, direction or layout-version change produces a new key.
  const normalized = { ...input, aspectRatio: Math.max(0.5, Math.round(input.aspectRatio * 2) / 2) };
  const serialized = JSON.stringify([VERSION, CARD, normalized]);
  const key = await layoutHash(serialized);
  signal.throwIfAborted();
  if (!force) {
    const cached = memory.get(key);
    if (cached) { remember(key, cached); return { layout: cached, source: 'memory' }; }
    const saved = await readDisk(key);
    signal.throwIfAborted();
    if (saved) { remember(key, saved); return { layout: saved, source: 'disk' }; }
  }
  const layout = await compute(normalized, signal);
  signal.throwIfAborted();
  remember(key, layout); void writeDisk(key, layout);
  return { layout, source: 'computed' };
}
