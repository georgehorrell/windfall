/* Pictures of Ferry Road and the riverside pubs from any point, several per page load, with both riverside modules registered and the replaced buildings hidden on the fly where that is not done yet.
   node tools/riverside_ferry_shot.mjs outdir view[,view] [--q "hour=15&weather=clear"] [--off] [--skip a,b] [--cam "x,y,up,headingDeg,pitch,fov"]
   A view called bus_6085_40 is the driver's eye with the bus at 6085 m along the route, looking 40 degrees left.
   Views are in V below: x, y (world m), eye height above ground, heading (degrees anticlockwise from east), pitch, vertical fov; a seventh number means the height is above datum, not above ground. */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; import fs from 'fs'; import zlib from 'zlib';
const { chromium } = createRequire('/')('playwright');
export const V = {
  p_road: [488.6, -75.2, 1.7, 33, 5, 44], p_pub: [500.4, -68.3, 1.7, -22, 8, 58], p_front: [502, -61.5, 1.7, -52, 6, 50], p_side: [521, -114.5, 1.7, 141, 5, 40], p_pike: [535.5, -106.5, 1.6, 62, 13, 56], p_boat: [519.5, -47.5, 1.7, 122, 8, 50], p_river: [545, 32, 3.5, 233, 4, 34],
  cross: [424, -134, 2.6, 45, 1, 50], cross2: [438, -121, 2.6, 45, 2, 50], half: [467, -92, 1.7, 40, 3, 55], bridge: [491.5, -71.5, 1.7, 40, 5, 48], pub: [498.6, -60.5, 1.7, -46, 7, 52], pubside: [500.2, -70.6, 1.6, 2, 9, 60],
  broom: [517.2, -110.6, 1.6, 122, 5, 50], lane: [534.5, -104, 1.6, 50, 12, 58], lane2: [521, -122, 1.6, 54, 5, 42], garden: [552, -36.5, 1.6, -86, 6, 58], boat: [514.8, -50.2, 1.7, 88, 10, 60], river: [574, 8, 5, 207, 2, 34], end: [531, -31, 1.7, 222, 4, 60], back: [516, -48, 1.7, 215, 3, 55], left: [468, -90, 1.7, 110, 6, 65], left2: [490, -68, 1.7, 150, 6, 65], flats: [502, -58, 1.7, 115, 4, 60], corner: [437, -120, 2, 85, 5, 60], cornerE: [440, -112, 2, -40, 3, 60], top: [455, -135, 45, 45, -32, 60], top2: [560, -150, 45, 115, -30, 60], topr: [560, 30, 40, 235, -32, 60], slip: [548, -40, 1.7, 52, 3, 60], shore: [571, -33, 1.7, 108, 7, 62], deck: [576.3, -8, 9.4, 70.3, -1, 50, 1], tower: [552, -15, 5.2, 50, 5, 46, 1], bank: [549.5, -30, 6.9, 48, 3, 56, 1], stays: [563, -39, 7, 95, 14, 58, 1], girder: [611, 36, 6, 100, 9, 50, 1], office: [482, 156, 7, 176, 1, 32, 1], island: [604, 62, 6.5, 250, -4, 60], weir: [690, 30.5, 8.3, -24, 0, 44, 1], lock: [500, 150, 2.6, 155, -4, 60], far: [600, 112, 2.2, -78, 4, 60], topw: [700, -160, 70, 130, -28, 60], town: [556, 45, 4, 245, 2, 60],
  seat: [549, -52, 1.7, 265, 4, 60], corner2: [446, -114, 1.7, 250, 4, 65],
};
const a = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < a.length; i++) a[i] === '--off' ? o.off = 1 : a[i].startsWith('--') ? o[a[i].slice(2)] = a[++i] : pos.push(a[i]);
const sv = await serve(0, 'game'), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const kill = setTimeout(() => { console.log('timeout'); process.exit(1); }, 280000);
try {
  const c = await b.newContext({ viewport: { width: 960, height: 442 } }), p = await c.newPage(), hide = o.off || !fs.existsSync('tools/survey/riverside_hide.json') ? [] : JSON.parse(fs.readFileSync('tools/survey/riverside_hide.json'));
  const inside = (q, x, y) => { let on = false; for (let a = 0, b = q.length - 1; a < q.length; b = a++) if (q[a][1] > y !== q[b][1] > y && x < (q[b][0] - q[a][0]) * (y - q[a][1]) / (q[b][1] - q[a][1]) + q[a][0]) on = !on; return on; };
  p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 900))); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  if (!o.off) await c.route('**/main.js', r => { let t = fs.readFileSync('game/main.js', 'utf8'); for (const m of ['world/riverside_ferry.js', 'world/riverside_river.js']) { const n = m.split('/').pop().replace('.js', ''); if (!t.includes(`['${n}'`)) t = t.replace("  ['bus',", `  ['${n}', () => import('./${m}')],\n  ['bus',`); } r.fulfill({ body: t, contentType: 'text/javascript' }); });
  await c.route('**/data/buildings/*.json.gz', r => { const k = r.request().url().match(/([^/]+)\.json\.gz/)[1], f = `game/data/buildings/${k}.json.gz`; if (!fs.existsSync(f)) return r.continue(); const [X, Y] = k.split('_').map(v => v * 250), H = hide.filter(([x, y]) => x > X - 60 && x < X + 310 && y > Y - 60 && y < Y + 310); if (!H.length) return r.continue(); const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(f))); d.b = d.b.filter(b => { const q = b[10].map(w => [X + w[0] / 10, Y + w[1] / 10]); return !H.some(([x, y]) => inside(q, x, y)); }); r.fulfill({ body: zlib.gzipSync(JSON.stringify(d)), contentType: 'application/gzip' }); });
  await p.goto(`http://127.0.0.1:${sv.port}/index.html?shot&s=${o.s || 6095}&nearonly&eye=0,0,3,0,0&skip=${o.skip || 'traffic,people,sound,script,game,input,bus,drive'}&${o.q || 'hour=14&weather=clear'}`);
  await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: 200000, polling: 300 });
  await p.evaluate(() => { for (const e of document.body.children) if (!e.contains(document.getElementById('gl')) && e.id !== 'gl') e.style.display = 'none'; });
  const views = o.cam ? [['cam', o.cam.split(',').map(Number)]] : pos[1].split(',').map(n => [n, V[n]]);
  const bus = (s, turn, f = 58) => p.evaluate(([s, t, f]) => { const c = window.__bus, r = c.data.routes['R68-in'].drive, q = r.at(s), h = r.smoothHeading(s); return [q.x + Math.cos(h) * 4.9 - Math.sin(h) * -.75, q.y + Math.sin(h) * 4.9 + Math.cos(h) * -.75, 2.35, h * 180 / Math.PI + t, -1, f]; }, [s, turn, f]); for (const w of views) if (!w[1]) { const [, s, t] = w[0].split('_'); w[1] = await bus(+s, +(t || 0)); }
  const near = v => p.evaluate(([x, y]) => window.__bus.stream.settle(x, y, 0, () => {}, true), v);
  for (const [n, v] of views) {
    await near(v);
    const inf = await p.evaluate(([x, y, u, h, t, f, abs]) => { const c = window.__bus, k = Math.PI / 180, z = abs ? u : c.data.height(x, y) + u, C = c.camera; const set = () => { C.fov = f; C.position.set(x, z, -y); C.lookAt(x + Math.cos(h * k) * Math.cos(t * k), z + Math.sin(t * k), -(y + Math.sin(h * k) * Math.cos(t * k))); C.updateProjectionMatrix(); }; for (let i = 0; i < 4; i++) { set(); c.step(1 / 60); } const m = c.mods.riverside_ferry; return { all: c.renderer.info.render, mine: m && (() => { let d = 0, t = 0; c.scene.traverseVisible(o => { if (o.isMesh && /^ferry [ogp]/.test(o.name)) { d++; t += o.geometry.index.count / 3; } }); return { draws: d, tris: t }; })() }; }, v);
    await p.screenshot({ path: `${pos[0]}/${n}${o.tag || ''}.png`, timeout: 90000 }); console.log(n, JSON.stringify(inf));
  }
  if (o.eval) console.log('eval', JSON.stringify(await p.evaluate(o.eval)));
} finally { clearTimeout(kill); await b.close(); sv.close(); } process.exit(0);
