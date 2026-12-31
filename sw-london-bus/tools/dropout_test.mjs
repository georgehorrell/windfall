// A line that drops: the first download of every building, nature, ground and net cell breaks off half way; then a dead spot, where the first four do, more than one round of retries. The streets must still be complete. node tools/dropout_test.mjs [--dir game]
import { createRequire } from 'module'; import http from 'http'; import { serve } from './serve.mjs';
const { chromium } = createRequire('/')('playwright'), a = process.argv, dir = a.includes('--dir') ? a[a.indexOf('--dir') + 1] : 'game';
const sv = await serve(0, dir), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function run(drop) {
  const seen = new Map(); let broken = 0;
  const px = http.createServer((q, r) => http.get({ port: sv.port, host: '127.0.0.1', path: q.url }, u => { const p = [];
    u.on('data', d => p.push(d)).on('end', () => { const all = Buffer.concat(p), key = q.url.split('?')[0], hit = drop && /data\/(buildings|nature|ground|net)\/.*-?\d+_-?\d+\.json\.gz$|data\/ground\/.*\.gz$/.test(key) && (seen.get(key) || 0) < drop;
      r.writeHead(u.statusCode, { 'content-type': u.headers['content-type'] || '', 'content-length': all.length }); if (!hit) return r.end(all); seen.set(key, (seen.get(key) || 0) + 1); broken++; r.write(all.subarray(0, all.length >> 1), () => setTimeout(() => r.destroy(), 20)); }); }));
  await new Promise(ok => px.listen(0, '127.0.0.1', ok));
  const p = await b.newPage({ viewport: { width: 480, height: 220 } }), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 160)));
  await p.goto(`http://127.0.0.1:${px.address().port}/index.html?shot&skip=script,sound,traffic,people&nearonly&route=R68-in&s=5000&hour=13`); await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: 400000 });
  const count = () => p.evaluate(() => { const o = {}; __bus.scene.traverse(m => { if (m.isMesh) { const g = m.geometry, k = (m.name || m.parent?.name || '?').replace(/[-\d_., ]+/g, '#'); o[k] = (o[k] || 0) + (g.index ? g.index.count : g.attributes.position?.count || 0); } }); return o; });
  let n = await count(), same = 0; for (let i = 0; i < 60 && same < 7; i++) { for (let j = 0; j < 6; j++) { await p.evaluate(() => { const b = __bus.state.bus; for (let q = 0; q < 31; q++) __bus.stream.update(b.x, b.y, b.h); }); await p.waitForTimeout(500); } const m = await count(); same = JSON.stringify(m) === JSON.stringify(n) ? same + 1 : 0; n = m; }   // until nothing more arrives; the picture mode stands still, so the streets are asked for here as a running game does
  await p.close(); px.close(); return { n, broken, errs };
}
const good = await run(0), sum = o => Object.values(o).reduce((x, y) => x + y, 0);
let ok = true;
for (const drop of [1, 4]) {
  const bad = await run(drop), less = Object.keys(good.n).filter(k => (bad.n[k] || 0) < good.n[k] * .98).map(k => `${k}: ${bad.n[k] || 0} of ${good.n[k]}`), fine = bad.broken > 5 && !less.length; ok &&= fine;
  console.log(`${drop} broken each: ${bad.broken} downloads broken, ${sum(bad.n)} corners of ${sum(good.n)} ${fine ? 'ok' : 'FAILED'}`); for (const l of less) console.log('  MISSING', l); for (const e of new Set(bad.errs)) console.log('  !', e.split('\n')[0].slice(0, 140));
}
console.log(ok ? 'all checks passed' : 'FAILED'); await b.close(); sv.close(); process.exit(ok ? 0 : 1);
