// Tiny static server, reachable from this computer only. Usage: node server.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist'), port = +(process.argv[2] || 5180);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.mjs': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.png': 'image/png' };
http.createServer((q, s) => {
  let p; try { p = path.normalize(path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname))); } catch { s.writeHead(400).end(); return; }
  if (q.method === 'POST' && /^\/dev\/save\/[\w.-]+$/.test(q.url)) { const dir = path.join(root, '../../renders/page'), L = []; fs.mkdirSync(dir, { recursive: true }); q.on('data', b => L.push(b)); q.on('end', () => { fs.writeFileSync(path.join(dir, path.basename(q.url)), Buffer.concat(L)); s.writeHead(200).end('ok'); }); return; }      // pictures taken by dev/check.js
  const dev = path.join(path.dirname(root), 'dev'); if (decodeURIComponent(q.url).startsWith('/dev/')) { p = path.join(dev, path.basename(new URL(q.url, 'http://x').pathname)); fs.readFile(p, (e, b) => s.writeHead(e ? 404 : 200, { 'content-type': 'text/javascript', 'cache-control': 'no-cache' }).end(b || '')); return; }
  if (p !== root && !p.startsWith(root + path.sep)) { s.writeHead(403).end(); return; }
  if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404).end('not found'); return; } s.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }).end(b); });
}).listen(port, '127.0.0.1', () => console.log(`Стриж: http://localhost:${port}`));
