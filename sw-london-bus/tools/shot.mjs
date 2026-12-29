/* Screenshot the game at a fixed place. Software GL, so keep the size modest.
   node tools/shot.mjs out.png "s=5150&cam=chase&hour=15" [--size 1280x590] [--eval "js run before the capture, may be async; its return value is printed"] [--dir dist] [--page index.html] [--steps n] [--timeout s]
   Several shots in one browser: node tools/shot.mjs a.png "q1" b.png "q2" ...   Page errors are printed. At most 3 run at once (they queue). */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path';
const { chromium } = createRequire('/')('playwright');
const a = process.argv.slice(2), o = {}, pos = []; for (let i = 0; i < a.length; i++) a[i].startsWith('--') ? o[a[i].slice(2)] = a[++i] : pos.push(a[i]);
const [W, H] = (o.size || '1280x590').split('x').map(Number), T = +(o.timeout || 150) * 1000;
let lock; const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } };
for (let t = 0; !lock; t++) { for (let i = 0; i < 3 && !lock; i++) { const f = path.join(os.tmpdir(), 'bus-shot-' + i); try { fs.writeFileSync(f, '' + process.pid, { flag: 'wx' }); lock = f; } catch { try { if (!alive(+fs.readFileSync(f, 'utf8'))) fs.unlinkSync(f); } catch {} } } if (!lock) await new Promise(r => setTimeout(r, 500)); }
const un = () => { try { fs.unlinkSync(lock); } catch {} }; process.on('exit', un); process.on('SIGTERM', () => process.exit(1)); process.on('SIGINT', () => process.exit(1));
const sv = await serve(0, o.dir || 'game'), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (let i = 0; i < pos.length; i += 2) {
    const p = await b.newPage({ viewport: { width: W, height: H } }), seen = new Set(), t0 = Date.now();
    const log = m => { if (!seen.has(m)) { seen.add(m); console.log(m.slice(0, 700)); } };
    p.on('console', m => { if (m.type() === 'error' || o.verbose) log(m.text()); }); p.on('pageerror', e => log('PAGEERROR ' + e.message));
    p.on('requestfailed', r => log('FAILED ' + r.url())); p.on('response', r => { if (r.status() >= 400) log(r.status() + ' ' + r.url()); });
    await p.goto(`http://127.0.0.1:${sv.port}/${o.page || 'index.html'}?${o.page ? '' : 'shot&'}${pos[i + 1] || ''}`);
    try { await p.waitForFunction(() => document.title === 'SHOT READY', null, { timeout: T, polling: 200 }); } catch { console.log('timed out waiting for SHOT READY; capturing anyway'); }
    if (o.eval) console.log('eval:', JSON.stringify(await p.evaluate(o.eval)));
    if (o.steps) await p.evaluate(n => { for (let i = 0; i < n; i++) window.__bus.step(1 / 30); }, +o.steps);
    await p.screenshot({ path: pos[i], timeout: 90000 });
    const inf = await p.evaluate(() => { const r = window.__bus && window.__bus.renderer; return r ? { ...r.info.render, ...r.info.memory } : null; });
    console.log(pos[i], ((Date.now() - t0) / 1000).toFixed(1) + 's', JSON.stringify(inf)); await p.close();
  }
} finally { await b.close(); sv.close(); }
process.exit(0);
