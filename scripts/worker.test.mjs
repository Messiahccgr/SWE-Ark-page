import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.js';
import { corrected, legacy, indexes } from '../atlas-compat.js';

const root = 'https://example.org/atlas/';
const old = 'snapshots/' + legacy + '/';
const current = 'snapshots/' + corrected + '/';
const removed = '52/52b940f329c67c52fbafe0d8.json.gz';
const request = (key, method = 'GET') => new Request(root + key, { method });

test('the withdrawn files are blocked before reading either cache or bucket', async () => {
  for (const kind of ['graphs', 'details']) {
    for (const method of ['GET', 'HEAD']) {
      const res = await worker.fetch(request(old + kind + '/' + removed, method));
      assert.equal(res.status, 410);
      assert.equal(res.headers.get('Cache-Control'), 'no-store');
    }
  }
});

test('legacy tabs can fetch retained scenes and corrected indexes through the public routes', async t => {
  const lookups = [];
  const read = key => ({ body: key, httpEtag: '"etag"' });
  const env = { ATLAS: { get: read, head: read } };
  const cache = { match(req) { lookups.push(req.url); }, put() {} };
  globalThis.caches = { default: cache };
  t.after(() => { delete globalThis.caches; });
  const ctx = { waitUntil() {} };
  const scene = 'graphs/aa/' + 'a'.repeat(24) + '.json.gz';
  const cases = [
    [old + scene, old + scene],
    [current + scene, current + scene],
    [current + 'catalog.json.gz', current + 'catalog.json.gz'],
    ...Array.from(indexes, file => [old + file, 'compat/' + legacy + '/' + corrected + '/' + file]),
    ...['search/prs.json.gz.part2', 'relations/a665ec6407e604efbefd56ba.json.gz',
      'repos/a665ec6407e604efbefd56ba.json.DOWN.gz'].map(file => [old + file, current + file]),
  ];
  for (const [file, expected] of cases) {
    const res = await worker.fetch(request(file), env, ctx);
    assert.equal(res.status, 200);
    assert.equal(await res.text(), expected);
    assert.equal(lookups.pop(), root + expected);
    const head = await worker.fetch(request(file, 'HEAD'), env, ctx);
    assert.equal(head.status, 200);
    assert.equal(head.body, null);
    assert.equal(lookups.length, 0);
  }
  assert.equal((await worker.fetch(request('compat/' + legacy + '/' + corrected + '/catalog.json.gz'))).status, 404);
  assert.equal((await worker.fetch(request(old + scene, 'PUT'))).status, 405);
  const latest = await worker.fetch(request('latest.json'), env, ctx);
  assert.equal(latest.headers.get('Cache-Control'), 'no-store');
  assert.equal(lookups.length, 0);
});
