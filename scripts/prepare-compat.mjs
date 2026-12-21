// Regenerate legacy links from the corrected, public indexes only.
// Local check: node scripts/prepare-compat.mjs <atlas-static directory> [output directory]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { corrected, indexes, legacy, resolveAtlasKey } from '../atlas-compat.js';

const input = process.argv[2];
const publish = input === '--publish';
const { WORKERS_CI, WORKERS_CI_BRANCH, WRANGLER_COMMAND } = process.env;
if (publish && !(WORKERS_CI === '1' && WORKERS_CI_BRANCH === 'main' && WRANGLER_COMMAND === 'deploy')) {
  console.log('Skipping compatibility upload outside the production build.');
  process.exit(0);
}
assert(input, 'Pass a local atlas-static directory or --publish in Workers Builds.');
const temp = mkdtempSync(join(tmpdir(), 'atlas-compat-'));
const partSize = 2 * 1024 * 1024;

function remote(action, key, file) {
  const args = ['node_modules/wrangler/bin/wrangler.js', 'r2', 'object', action,
    'swe-ark-data/' + key, '--remote', '--file', file];
  if (action === 'put') args.push('--content-type', 'application/octet-stream', '--force');
  execFileSync(process.execPath, args, { stdio: 'inherit' });
}

function read(file) {
  const key = 'snapshots/' + corrected + '/' + file;
  if (!publish) return readFileSync(join(input, key));
  const path = join(temp, key);
  mkdirSync(dirname(path), { recursive: true });
  remote('get', key, path);
  return readFileSync(path);
}

try {
  const output = new Map();
  const from = corrected.split('-')[0];
  const to = legacy.split('-')[0];
  const groups = Object.groupBy(indexes, name => name.replace(/\.part\d+$/, ''));
  for (const [file, parts] of Object.entries(groups)) {
    const source = gunzipSync(Buffer.concat(parts.map(read))).toString('utf8');
    const data = source.replaceAll('/data/' + from + '/', '/data/' + to + '/')
      .replace('"snapshot":"' + from + '"', '"snapshot":"' + to + '"');
    assert(data.includes('/data/' + to + '/') && !data.includes(from), file);
    assert(!data.includes('E1-2745d5c28b') && !data.includes('52b940f329c67c52fbafe0d8'), file);
    const bytes = gzipSync(data, { level: 3 });
    assert.equal(Math.ceil(bytes.length / partSize), parts.length, file);
    parts.forEach((part, i) => {
      const key = resolveAtlasKey('snapshots/' + legacy + '/' + part);
      assert(key.startsWith('compat/'));
      output.set(key, bytes.subarray(i * partSize, (i + 1) * partSize));
    });
  }
  assert.equal(output.size, indexes.size);
  for (const [key, bytes] of output) {
    if (!publish && !process.argv[3]) continue;
    const path = join(publish ? temp : process.argv[3], key);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, bytes);
    if (publish) remote('put', key, path);
  }
  console.log('Prepared ' + output.size + ' corrected compatibility objects.');
} finally {
  rmSync(temp, { recursive: true, force: true });
}
