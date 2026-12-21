// Static Assets handles the UI. This read-only route exposes published atlas
// files only. Use a dedicated bucket containing exclusively public releases.
// The superseded snapshot still has indexes referencing a withdrawn graph.
// Reject it before looking in the immutable edge cache.
const retiredPrefix = 'snapshots/e87b8062829ecfc83c26-e28c3cb9909f4d92/';
const versioned = /^snapshots\/[0-9a-f]{20}-[0-9a-f]{16}\/(?:catalog\.json|previews\.json|search\/(?:graphs|prs)\.json|summaries\/(?:[a-f0-9]{2}|other)\.json|(?:graphs|details)\/[a-f0-9]{2}\/[a-f0-9]{24}\.json|(?:repos|relations|listings)\/[a-f0-9]{24}\.json(?:\.(?:RIGHT|DOWN))?)\.gz(?:\.part\d+)?$/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/atlas/')) return new Response(null, { status: 404 });
    const key = url.pathname.slice('/atlas/'.length);
    const latest = key === 'latest.json';
    if (!latest && !versioned.test(key)) return new Response(null, { status: 404 });
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    if (key.startsWith(retiredPrefix)) {
      return new Response(null, { status: 410, headers: { 'Cache-Control': 'no-store' } });
    }
    const head = request.method === 'HEAD';
    const cacheable = !head && !latest;
    url.search = '';
    const cacheKey = new Request(url.toString());
    if (cacheable) {
      const cached = await caches.default.match(cacheKey);
      if (cached) return cached;
    }
    const object = head ? await env.ATLAS.head(key) : await env.ATLAS.get(key);
    if (!object) return new Response(null, { status: 404 });
    // A part is a byte range of one gzip file. The client joins all parts
    // before decompressing, so do not set Content-Encoding on these responses.
    const response = new Response(head ? null : object.body, { headers: {
      'Content-Type': latest ? 'application/json; charset=utf-8' : 'application/octet-stream',
      'Cache-Control': latest ? 'no-store' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      ETag: object.httpEtag
    } });
    if (cacheable) ctx.waitUntil(caches.default.put(cacheKey, response.clone()));
    return response;
  }
};
