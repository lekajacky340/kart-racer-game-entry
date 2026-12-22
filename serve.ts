// EMBERFALL GP — KART EDITION: a tiny static server for play-testing.
// Serves only the files under game/, so what you play locally is exactly
// what the grader receives. No network requests of its own.
//   node serve.ts            (http://localhost:8080)
//   PORT=8123 node serve.ts
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(join(here, 'game'));
const port = Number(process.env.PORT ?? 8080);

function mimeFor(name) {
  switch (extname(name)) {
    case '.html': return 'text/html; charset=utf-8';
    case '.js':
    case '.mjs': return 'text/javascript; charset=utf-8';
    case '.css': return 'text/css; charset=utf-8';
    case '.json': return 'application/json; charset=utf-8';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    default: return 'application/octet-stream';
  }
}

function resolveInside(requestPath) {
  const cleaned = normalize(requestPath).replace(/^(\.\.[/\\])+/, '');
  const target = resolve(join(root, cleaned === '' || cleaned === sep ? 'index.html' : cleaned));
  return target === root || target.startsWith(root + sep) ? target : null;
}

const server = createServer((req, res) => {
  const raw = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  const file = resolveInside(raw);
  if (file === null || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found\n');
    return;
  }
  res.writeHead(200, { 'content-type': mimeFor(file) });
  res.end(readFileSync(file));
});

server.listen(port, () => {
  console.log(`EMBERFALL GP — serving game/ at http://localhost:${port}/`);
});
