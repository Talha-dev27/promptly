import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import api from '../api/generate.js';

const publicRoot = new URL('../public/', import.meta.url);
const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/icon.svg', ['icon.svg', 'image/svg+xml']],
]);
const port = Number(process.env.PORT || 4173);
const host = '127.0.0.1';

const server = http.createServer(async (incoming, outgoing) => {
  const controller = new AbortController();
  outgoing.on('close', () => { if (!outgoing.writableEnded) controller.abort(); });
  try {
    const url = new URL(incoming.url, `http://${incoming.headers.host || `${host}:${port}`}`);
    if (url.pathname === '/api/generate') {
      const request = new Request(url, {
        method: incoming.method,
        headers: incoming.headers,
        ...(incoming.method !== 'GET' && incoming.method !== 'HEAD' ? { body: Readable.toWeb(incoming), duplex: 'half' } : {}),
        signal: controller.signal,
      });
      const response = await api.fetch(request);
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
      return;
    }
    const asset = assets.get(url.pathname);
    if (!asset || !['GET', 'HEAD'].includes(incoming.method)) {
      outgoing.writeHead(404, { 'Content-Type': 'text/plain' });
      outgoing.end('Not found');
      return;
    }
    const body = await readFile(fileURLToPath(new URL(asset[0], publicRoot)));
    outgoing.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-store' });
    outgoing.end(incoming.method === 'HEAD' ? undefined : body);
  } catch {
    if (!outgoing.headersSent) outgoing.writeHead(500, { 'Content-Type': 'application/json' });
    if (!outgoing.destroyed) outgoing.end(JSON.stringify({ error: { message: 'The local server could not handle the request.' } }));
  }
});
server.listen(port, host, () => {
  console.log(`Promptly: http://${host}:${port}`);
  console.log(`Groq credentials: ${process.env.GROQ_API_KEY ? 'configured' : 'not configured — add GROQ_API_KEY to .env.local'}`);
});
