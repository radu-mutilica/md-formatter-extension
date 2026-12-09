// Local fixture server. Mimics the response headers that matter for real
// sources, in particular an S3 presigned GET:
//   content-type: text/markdown; charset=utf-8
//   x-content-type-options: nosniff
//   content-security-policy: sandbox

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const FIXTURES = new URL('../fixtures/', import.meta.url);

/** Routes: path -> { file, headers }. Query strings are ignored for lookup. */
const ROUTES = {
  '/bucket/presigned.md': {
    file: 'basic.md',
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'content-security-policy': 'sandbox',
    },
  },
  '/plain.md': { file: 'basic.md', headers: { 'content-type': 'text/plain; charset=utf-8' } },
  '/html-page.md': {
    body: '<!doctype html><title>x</title><h1>real html</h1><pre>keep me</pre>',
    headers: { 'content-type': 'text/html; charset=utf-8' },
  },
  '/notes.txt': { file: 'basic.md', headers: { 'content-type': 'text/plain; charset=utf-8' } },
  '/gfm.md': { file: 'gfm.md', headers: { 'content-type': 'text/plain; charset=utf-8' } },
  '/bucket/gfm.md': {
    file: 'gfm.md',
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'x-content-type-options': 'nosniff',
      'content-security-policy': 'sandbox',
    },
  },
  '/strict-csp.md': {
    file: 'basic.md',
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-security-policy': "default-src 'none'; sandbox",
    },
  },
  '/bucket/links.md': {
    body: '# Links\n\n[next page](/landing)\n',
    headers: { 'content-type': 'text/markdown; charset=utf-8' },
  },
  '/landing': { body: 'landed', headers: { 'content-type': 'text/plain' } },
  // No CSP here on purpose: if any markup from the corpus became live, its
  // script would run and set window.__pwned.
  '/xss.md': { file: 'xss-corpus.md', headers: { 'content-type': 'text/plain; charset=utf-8' } },
};

/** Adds a route at runtime (tests that need a custom document). */
export function addRoute(path, route) {
  ROUTES[path] = route;
}

export async function startServer() {
  const requests = [];
  const server = createServer(async (req, res) => {
    requests.push({ url: req.url, headers: req.headers });
    const route = ROUTES[new URL(req.url, 'http://x').pathname];
    if (!route) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      return;
    }
    const body = route.body ?? (await readFile(new URL(route.file, FIXTURES)));
    res.writeHead(200, route.headers).end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const close = () =>
    new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
  return { origin, requests, close };
}
