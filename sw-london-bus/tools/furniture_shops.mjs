// Lists every shopfront the game draws: node tools/furniture_shops.mjs > data/shops.json   (rerun after tools/buildings_data.py)
// Runs the building mesher itself with one line added, so trade, door and glass are where the player sees them.
// {s: [[x, y, h, width, door from the middle, trade, sign number, closed, street]]}: middle of the front in metres, h = outwards, door along the left of h
import { registerHooks } from 'node:module'; import { readFileSync, readdirSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
const G = new URL('../game/', import.meta.url), W = 'buildings.worker.js', MARK = 'if (kind === 4) { rec = .3; }', out = [];
globalThis.self = globalThis; globalThis.location = { href: 'file:///', origin: '-' };      /* core/fetch.js asks for it; another origin: files are read here, never retried */ let C = [0, 0], now = null;
self.shopSeen = (F, a, b, d, kind, idx, closed, code) => { const p = F.at((a + b) / 2, 0, 0); out.push([p[0] + C[0] * 250 + 125, C[1] * 250 + 125 - p[2], Math.atan2(-F.nz, F.nx), b - a, (a + b) / 2 - d, kind, idx, closed ? 1 : 0, code].map(v => +v.toFixed(2))); };
registerHooks({ load(url, ctx, next) { const r = next(url, ctx); if (!url.endsWith(W)) return r; const s = String(r.source); if (s.split(MARK).length !== 2) throw new Error('furniture_shops: the shopfront code in ' + W + ' has changed, look for the door position again'); return { ...r, source: s.replace(MARK, MARK + ' self.shopSeen(F, a, b, d0 + dw / 2, kind, idx, closed, w[4]);') }; } });
globalThis.fetch = async u => { const b = readFileSync(new URL(String(u).replace(/^\//, ''), G)); return { ok: true, status: 200, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
self.postMessage = m => { if (m.err) throw new Error(m.err); now(); };
await import(new URL('world/' + W, G)); self.onmessage({ data: { base: '' } });
for (const f of readdirSync(new URL('data/buildings/', G))) { const m = f.match(/^(-?\d+)_(-?\d+)\.json\.gz$/); if (!m) continue; C = [+m[1], +m[2]]; await new Promise(r => { now = r; self.onmessage({ data: { id: 1, cx: C[0], cy: C[1], lod: 0 } }); }); }
process.stdout.write(JSON.stringify({ s: out }));
