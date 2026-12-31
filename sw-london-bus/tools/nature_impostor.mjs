/* Far-tree impostors, rendered from the near models: [SEASON=summer] node tools/nature_impostor.mjs   -> game/assets/nature/{far,far_n}.webp (needs python3 with pillow, scipy) */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
const { chromium } = createRequire('/')('playwright'), sv = await serve(0, '.'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'imp-'));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('console', m => m.type() === 'error' && console.log(m.text())); p.on('pageerror', e => console.log('PAGEERROR', e.message));
await p.goto(`http://127.0.0.1:${sv.port}/tools/nature_impostor.html${process.env.SEASON === 'summer' ? '?summer' : ''}`); await p.waitForFunction(() => document.title === 'BAKE READY', null, { timeout: 120000 });
const inf = await p.evaluate(() => window.info);
for (let i = 0; i < inf.n; i++) for (let v = 0; v < 4; v++) for (const m of [0, 1]) fs.writeFileSync(path.join(tmp, `${i}_${v}_${m}.raw`), Buffer.from(await p.evaluate(([i, v, m]) => window.bake(i, v, m), [i, v, m]), 'base64'));
await b.close(); sv.close(); console.log(execFileSync('python3', ['-I', path.join(path.dirname(process.argv[1]), 'nature_impostor.py'), tmp, String(inf.n)]).toString()); fs.rmSync(tmp, { recursive: true });
