// Logical paths inside a versioned atlas. Keep the source snapshot's URL scheme
// in graph summaries, but distribute the individual scene files across prefixes.
export const atlasFormat = 1;
export const previewCount = 6;
export interface AtlasRelease {
  format: number;
  release: string;
  snapshot: string;
  parts: Record<string, number>;
}

export function sceneFile(kind: 'graphs' | 'details', key: string) {
  return `${kind}/${key.slice(0, 2)}/${key}.json`;
}

export function summaryBucket(id: string) {
  const suffix = id.slice(-2);
  return /^[0-9a-f]{2}$/.test(suffix) ? suffix : 'other';
}

export function partName(file: string, count: number, i: number) {
  return count === 1 ? file + '.gz' : file + '.gz.part' + i;
}
