// Add the initial project HTML to the portable build, including its source
// links and figures. Reading the paper overview does not require JavaScript.
import { createServer, loadEnv } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import assert from 'node:assert/strict';

const mode = process.argv[2] === 'atlas' ? 'atlas' : 'project';
const output = new URL('../dist-' + mode + '/index.html', import.meta.url);
const server = await createServer({
  mode, cacheDir: 'node_modules/.vite-prerender',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
try {
  const { default: App } = await server.ssrLoadModule('/src/App.tsx');
  const content = renderToString(createElement(App));
  assert(content.includes('id="project"') && !content.includes('class="atlas-toolbar"'));
  const template = await readFile(output, 'utf8');
  let html = template.replace('<div id="root"></div>', () => '<div id="root">' + content + '</div>');
  assert.notEqual(html, template, 'Expected an empty mount point');
  html = html.replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript>
      <style>
        .app-header, .skip-link, .project-primary, .settings-menu,
        .project-footer button, .audit-cta-btn { display: none }
      </style>
    </noscript>`);
  // Only supply an absolute project URL if the publisher has specified it.
  const origin = loadEnv(mode, process.cwd()).VITE_PROJECT_URL;
  if (origin) {
    const base = new URL(origin.endsWith('/') ? origin : origin + '/');
    assert(['https:', 'http:'].includes(base.protocol), 'Expected an HTTP(S) project URL');
    const cover = new URL('swe-ark-preview.png', base);
    const escaped = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;');
    html = html.replace('content="./swe-ark-preview.png"', () => 'content="' + escaped(cover) + '"')
      .replace('</head>', () => '    <link rel="canonical" href="' + escaped(base) + '" />\n    <meta property="og:url" content="' + escaped(base) + '" />\n  </head>');
  }
  await writeFile(output, html);
  console.log('Pre-rendered the static project page');
} finally {
  await server.close();
}
