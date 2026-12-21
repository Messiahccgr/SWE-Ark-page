// Tabs opened before the MCP chain was removed still request this release.
// Their graph loader validates the snapshot ID embedded in every summary.
export const legacy = 'e87b8062829ecfc83c26-e28c3cb9909f4d92';
export const corrected = '258399639f54a27624f1-ea1359d01a141d8d';
const prefix = 'snapshots/' + legacy + '/';
const mcp = 'a665ec6407e604efbefd56ba.json';
const withdrawn = '52/52b940f329c67c52fbafe0d8.json.gz';

// These indexes changed and carry version-specific /data/... links. They are
// rebuilt from the corrected release by scripts/prepare-compat.mjs.
export const indexes = new Set([
  'catalog.json.gz', 'previews.json.gz', 'summaries/8b.json.gz',
  'listings/' + mcp + '.gz', 'repos/' + mcp + '.gz',
  'search/graphs.json.gz.part0', 'search/graphs.json.gz.part1',
]);

export function resolveAtlasKey(key) {
  if (!key.startsWith(prefix)) return key;
  const file = key.slice(prefix.length);
  if (file.startsWith('graphs/' + withdrawn) || file.startsWith('details/' + withdrawn)) return null;
  if (indexes.has(file)) return 'compat/' + legacy + '/' + corrected + '/' + file;
  // These changed too, but contain no snapshot paths. Use the corrected bytes.
  if (file.startsWith('relations/' + mcp) || file.startsWith('repos/' + mcp + '.') ||
      file.startsWith('search/prs.json.gz')) return 'snapshots/' + corrected + '/' + file;
  return key;
}
