import { partName, type AtlasRelease } from './atlas-format.ts';
import { DataRequestError } from './graph.ts';

export interface Snapshot extends AtlasRelease { root: string }

export async function readBytes(source: Snapshot, name: string): Promise<Blob> {
  const count = source.parts[name] || 1;
  const parts = await Promise.all(Array.from({ length: count }, async (_, i) => {
    const url = source.root + partName(name, count, i);
    const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new DataRequestError(response.status);
    return response.blob();
  }));
  return new Blob(parts);
}

export async function decodeJson<T>(bytes: Blob): Promise<T> {
  const magic = new Uint8Array(await bytes.slice(0, 2).arrayBuffer());
  // A host may already have decoded a single gzip object at the HTTP layer.
  const stream = magic[0] === 31 && magic[1] === 139
    ? bytes.stream().pipeThrough(new DecompressionStream('gzip')) : bytes.stream();
  return new Response(stream).json();
}
