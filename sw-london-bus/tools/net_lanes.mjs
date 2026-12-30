/* node tools/net_lanes.mjs out.json : every traffic lane as the game builds it, the curves through junctions too; for tools/net_beside.py */
import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game');
globalThis.fetch = async u => { const f = path.join(root, u); if (!fs.existsSync(f)) return { ok: false, status: 404 }; const b = fs.readFileSync(f); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const { loadBase } = await import(pathToFileURL(path.join(root, 'core/data.js'))), { create } = await import(pathToFileURL(path.join(root, 'world/net.js')));
const data = await loadBase(() => {}), net = await create({ data, q: new URLSearchParams(), state: { bus: { x: 400, y: -150, h: 0 } }, warn: (w, e) => console.error('WARN', w, e) }); await net.ensure(1500, 0, 9000);
const o = []; for (const l of net.lanes.values()) { const n = Math.max(1, Math.ceil(l.line.length)), q = []; for (let i = 0; i <= n; i++) { const p = l.line.at(i / n * l.line.length); q.push(+p.x.toFixed(3), +p.y.toFixed(3)); } o.push([l.id, l.kind, l.line.length, q]); }
fs.writeFileSync(process.argv[2], JSON.stringify(o)); console.log(o.length, 'lanes'); process.exit(0);
