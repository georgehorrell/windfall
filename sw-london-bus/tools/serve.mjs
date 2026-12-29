// Static server for game/ (or --dir) with /node_modules mapped. node tools/serve.mjs [--port 8123] [--dir dist]
import http from 'http'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gz': 'application/gzip' };
export function serve(port = 0, dir = 'game') {
  const s = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = p.startsWith('/node_modules/') ? path.join(ROOT, p) : path.join(ROOT, dir, p);
    if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(b); });
  });
  return new Promise(ok => s.listen(port, '127.0.0.1', () => ok({ port: s.address().port, close: () => s.close() })));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const a = process.argv, g = k => { const i = a.indexOf(k); return i < 0 ? null : a[i + 1]; }; const s = await serve(+(g('--port') || 8123), g('--dir') || 'game'); console.log('http://127.0.0.1:' + s.port); }
