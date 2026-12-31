/* node tools/nature_check.mjs [--fix] : last step after nature_place.py, furniture_works.py, net_survey.py and any ground bake. Everything nature, furniture and net placed, against the baked ground raster. Fails when something stands in the carriageway;
   --fix moves posts to just behind the nearest kerb, cuts boundaries and drops trees and shrubs that do. */
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url'; import { decode } from '../game/world/ground_cell.js';
const D = path.join(path.dirname(fileURLToPath(import.meta.url)), '../game/data'), gun = f => zlib.gunzipSync(fs.readFileSync(f)), js = f => JSON.parse(gun(f)), ras = new Map();
const R = (cx, cy) => { const k = cx + '_' + cy; if (!ras.has(k)) { const f = `${D}/ground/${k}.bin.gz`; let v = null; if (fs.existsSync(f)) { const b = gun(f); v = decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)).ras.slice(); } ras.set(k, v); } return ras.get(k); };
const kind = (x, y) => { const cx = Math.floor(x / 250), cy = Math.floor(y / 250), r = R(cx, cy); return r ? r[((y - cy * 250) * 2 | 0) * 500 + ((x - cx * 250) * 2 | 0)] : -1; };
/* the raster is 0.5 m: well in only when the points 0.3 m around are road too */
const inRoad = (x, y, m = .3) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => { const k = kind(x + a, y + b); return k === 0 || k === 1; }), foot = (x, y) => { const k = kind(x, y); return k > 1 && k < 6; };
const FIX = process.argv.includes('--fix'), save = (f, o) => fs.writeFileSync(f, zlib.gzipSync(JSON.stringify(o), { level: 9 }));
const deep = (x, y) => [[0, 0], [.6, 0], [-.6, 0], [0, .6], [0, -.6]].every(([a, b]) => foot(x + a, y + b));
/* nearest spot off the road, plus a little */
function kerb(x, y) { for (let r = .25; r < 6; r += .25) { let b = null; for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16, c = Math.cos(a), s = Math.sin(a), q = r + .4; if (kind(x + c * r, y + s * r) > 1 && kind(x + c * q, y + s * q) > 1 && !inRoad(x + c * q, y + s * q, .1)) { b = [x + c * q, y + s * q]; break; } } if (b) return b; } return null; }
const bad = {}, n = {}, list = [], hit = (t, x, y) => { bad[t] = (bad[t] || 0) + 1; list.push([t, +x.toFixed(1), +y.toFixed(1)]); }; let walk = 0;
for (const f of fs.readdirSync(D + '/nature')) { const m = /^(-?\d+)_(-?\d+)\.json/.exec(f); if (!m) continue; const X = m[1] * 250, Y = m[2] * 250, d = js(`${D}/nature/${f}`);
  let ch = false; const pts = (L, t, m) => L.filter(o => { n[t] = (n[t] || 0) + 1; const x = X + o[0] / 10, y = Y + o[1] / 10; if (!inRoad(x, y, m)) return true; hit(t, x, y); ch = true; return false; }); const T = pts(d.t, 'tree', .15), Sh = pts(d.s, 'shrub', .3), F = [];
  for (const a of d.f) { if (a[0] === 18 && a[2] === 2) { F.push(a); continue; }      // park gates that stand open across their drive
    let run = [a[3], a[4]], cut = false; const end = () => { if (run.length > 3) F.push([a[0], a[1], a[2], ...run]); run = []; };
    for (let i = 3; i + 3 < a.length; i += 2) { const p = [a[i], a[i + 1]], q = [a[i + 2], a[i + 3]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) / 10, k = Math.max(1, Math.ceil(l / .5)); n.front = (n.front || 0) + 1; let on = false, prev = p;
      for (let j = 0; j <= k; j++) { const u = [p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k], x = X + u[0] / 10, y = Y + u[1] / 10; if (deep(x, y)) walk += .5; if (inRoad(x, y)) { if (!on) { hit('front', x, y); if (j > 1) run.push(Math.round(prev[0]), Math.round(prev[1])); end(); } on = cut = true; } else { if (on) run = [Math.round(u[0]), Math.round(u[1])]; on = false; prev = u; } }
      if (!on) run.push(q[0], q[1]); }
    if (cut) { end(); ch = true; } else F.push(a); }
  if (FIX && ch) save(`${D}/nature/${f}`, { ...d, t: T, s: Sh, f: F }); }
for (const f of fs.readdirSync(D + '/net')) if (/^t_/.test(f)) { const d = js(`${D}/net/${f}`); let ch = false;
  for (const c of d.furn) c[2] = c[2].filter(r => { const [k, x, y, , o] = r; n[k] = (n[k] || 0) + 1; if (!inRoad(x, y, .1)) return true; hit(k + (o?.sv ? ' (surveyed)' : ''), x, y); ch = true; const q = kerb(x, y); if (!q) return false; r[1] = +q[0].toFixed(2); r[2] = +q[1].toFixed(2); return true; }); if (FIX && ch) save(`${D}/net/${f}`, d); }
console.log('checked', JSON.stringify(n)); console.log('metres of boundary well inside a footway', walk); console.log('in the carriageway', JSON.stringify(bad)); if (FIX) console.log('fixed', list.length); else if (list.length) { console.log(JSON.stringify(list.slice(0, 30))); process.exit(1); }
