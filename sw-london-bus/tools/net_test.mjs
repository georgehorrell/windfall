/* node tools/net_test.mjs : runs world/net.js without a browser, checks the lane graph, signals and queries. */
import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'game');
globalThis.fetch = async u => { const f = path.join(root, u); if (!fs.existsSync(f)) return { ok: false, status: 404 }; const b = fs.readFileSync(f); return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };
const { loadBase } = await import(pathToFileURL(path.join(root, 'core/data.js'))), { create } = await import(pathToFileURL(path.join(root, 'world/net.js')));
const data = await loadBase(() => {}), ctx = { data, q: new URLSearchParams(), state: { bus: { x: 400, y: -150, h: 0 } }, warn: (w, e) => console.error('WARN', w, e) };
const t0 = performance.now(), net = await create(ctx); console.log('create', (performance.now() - t0).toFixed(0), 'ms'); let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL', m); } };
const t1 = performance.now(); await net.ensure(400, 500, 700); console.log('tiles', (performance.now() - t1).toFixed(0), 'ms', net.lanes.size, 'lanes');
await net.ensure(1500, 0, 9000); const L = [...net.lanes.values()]; console.log('all lanes', L.length, 'road', L.filter(l => l.kind === 'road').length);
let dead = 0, kink = 0, far = 0; const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
for (const l of L) {
  if (!l.next.length) dead++;
  for (const n of l.next) { const m = net.lanes.get(n), e = l.line.at(l.line.length), s = m.line.at(0); if (Math.hypot(e.x - s.x, e.y - s.y) > .15) far++; if (Math.abs(wrap(l.line.smoothHeading(l.line.length, .6) - m.line.smoothHeading(0, .6))) > .7) kink++; }
}
console.log('lanes that end', dead, 'gaps', far, 'joints over 40 deg', kink); ok(far === 0, 'gaps between lanes');
for (const id of Object.keys(data.routes)) {
  const r = data.routes[id], st = net.stops(id); ok(st.length === r.stops.length, id + ' stop count'); let side = 0, back = 0, un = 0, n = 0, d = 0, run = 0;
  st.forEach((s, i) => { const p = r.drive.nearest(s.x, s.y, s.s, 20); if (p.off < 1.3 || p.off > 2.6) { side++; } if (i && s.s <= st[i - 1].s) back++; d = Math.max(d, p.off); });
  for (let s = 10; s < r.drive.length - 10; s += 5) { n++; const p = r.drive.at(s), h = r.drive.smoothHeading(s, 3), a = net.laneAt(p.x, p.y, h, 5); if (!a || Math.abs(a.off) > 1.5) { un++; run += 5; } }
  console.log(id.padEnd(8), 'stops', st.length, 'odd kerb distance', side, 'max', d.toFixed(2), 'out of order', back, '| drive more than 1.5 m from any lane', (100 * un / n).toFixed(1) + '%', '| signals', net.routeSignals(id).length, 'crossings', net.routeCrossings(id).length); ok(!back, id + ' order');
}
/* no two conflicting stages green together; every group gets a green */
for (const s of net.signals) { const seen = new Set(); let clash = 0; for (let t = 0; t < 400; t += .5) { s.tick(t, .5, t % 100 < 1); const g = []; for (let i = 0; i < s.n; i++) if (s.state(i) !== 'r') { g.push(i); if (s.state(i) === 'g') seen.add(i); } if (g.length > 1 || g.length && s.state('p') !== 'r') clash++; if (s.state('p') === 'g') seen.add('p'); } ok(!clash, 'clash at ' + s.name); ok(seen.size === s.n + (s.ped ? 1 : 0), 'no green at ' + s.name + ' ' + [...seen]); }
console.log('cycles', [...new Set(net.signals.filter(s => s.cycle).map(s => s.cycle))].sort((a, b) => a - b).join(' '));
let F = {}, P = 0; for (let i = -16; i < 32; i++) for (let j = -26; j < 30; j++) { for (const f of await net.furniture(i, j)) F[f.kind] = (F[f.kind] || 0) + 1; P += (await net.parking(i, j)).length; } console.log('furniture', JSON.stringify(F), 'parking', P);
const c0 = performance.now(); let c = 0; for (const l of L.slice(0, 4000)) c += l.conflicts.length; console.log('conflicts', c, (performance.now() - c0).toFixed(0), 'ms for 4000 lanes'); const u0 = performance.now(); for (let i = 0; i < 1000; i++) net.update(1 / 60, i / 60); console.log('update', ((performance.now() - u0)).toFixed(0), 'us each');
console.log(net.nextSignal('R68-in', 6040), net.nextCrossing('R68-in', 6040)?.dist);
/* no car may reach a lane end near a bus line and find no way on: it would stand there, in the bus's path (tools/net_ends.py mends them) */
{ const bad = []; for (const l of L) { if (l.next.length || !l.prev.length) continue; const e = l.line.at(l.line.length); let b = null; for (const id in data.routes) { const D = data.routes[id].drive, p = D.nearest(e.x, e.y), q = D.at(p.s), d = Math.hypot(e.x - q.x, e.y - q.y); if (!b || d < b.d) b = { d, id, s: p.s }; } if (b.d < 60) bad.push(`${l.id} ${l.name || '-'}, ${b.d.toFixed(0)} m from ${b.id} s ${b.s.toFixed(0)}`); }
  for (const x of bad) console.log('  no way on: lane', x); ok(!bad.length, bad.length + ' lanes near a bus line end without a way on'); console.log('lanes without a way on near a bus line', bad.length); }
/* a random journey must never get stuck */
let stuck = 0; for (let k = 0; k < 300; k++) { let l = L[(k * 7919) % L.length]; for (let i = 0; i < 40; i++) { if (!l.next.length) { stuck++; break; } l = net.lanes.get(l.next[(k * 31 + i * 17) % l.next.length]); } } console.log('random journeys that ran out of road', stuck, '/ 300');
/* no wall in the way: the width of a bus with its mirrors along every route against the ground outline of every building (bridges and links over the road left out) */
{ const cells = new Map(), cell = (cx, cy) => { const k = cx + '_' + cy; if (!cells.has(k)) { const f = path.join(root, 'data/buildings', k + '.json.gz'), o = []; if (fs.existsSync(f)) for (const [n, b] of JSON.parse(zlib.gunzipSync(fs.readFileSync(f))).b.entries()) { if (b[9] & 16 && b[6] >= 44) continue; const add = q => { if (q.length > 2) o.push({ n: k + ' #' + n, q: q.map(([x, y]) => [cx * 250 + x / 10, cy * 250 + y / 10]) }); }; if (b[9] & 64) add(b[18] || b[10]); for (const r of b[11]) { const q = []; for (let i = 0; i + 1 < r.length; i += 3) q.push([r[i], r[i + 1]]); add(q); } }
    for (const e of o) { e.x0 = Math.min(...e.q.map(p => p[0])); e.x1 = Math.max(...e.q.map(p => p[0])); e.y0 = Math.min(...e.q.map(p => p[1])); e.y1 = Math.max(...e.q.map(p => p[1])); } cells.set(k, o); } return cells.get(k); };
  const within = (e, x, y) => { if (x < e.x0 || x > e.x1 || y < e.y0 || y > e.y1) return false; let on = false; const q = e.q; for (let a = 0, b = q.length - 1; a < q.length; b = a++) if (q[a][1] > y !== q[b][1] > y && x < (q[b][0] - q[a][0]) * (y - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) on = !on; return on; }, hits = new Map();
  for (const id of Object.keys(data.routes)) { const D = data.routes[id].drive; for (let s = 0; s < D.length; s++) { const p = D.at(s), h = D.smoothHeading(s, 2); for (const l of [-1.55, -.8, 0, .8, 1.55]) { const x = p.x - Math.sin(h) * l, y = p.y + Math.cos(h) * l, cx = Math.floor(x / 250), cy = Math.floor(y / 250); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const e of cell(cx + i, cy + j)) if (within(e, x, y)) { const k = id + ' building ' + e.n, r = hits.get(k) || [s, s, x.toFixed(0) + ',' + y.toFixed(0)]; r[1] = s; hits.set(k, r); } } } }
  for (const [k, r] of hits) console.log('  wall in the way:', k, 's', r[0] + '-' + r[1], 'at', r[2]); ok(!hits.size, hits.size + ' buildings on a bus route'); console.log('buildings on a bus route', hits.size); }
console.log(fail ? fail + ' FAILED' : 'all checks passed'); process.exit(fail ? 1 : 0);
