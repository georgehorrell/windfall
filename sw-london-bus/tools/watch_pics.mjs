/* Watch mode by hand, as a player meets it: node tools/watch_pics.mjs --size phone|mac|tv --by touch|key|pad --out DIR [--dir game] */
import { serve } from './serve.mjs'; import { createRequire } from 'module'; import fs from 'fs';
const { chromium } = createRequire('/')('playwright'); const a = process.argv, g = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const size = g('size', 'phone'), by = g('by', 'touch'), out = g('out', '.'), V = { phone: [844, 390], mac: [1280, 800], tv: [1600, 900] }[size]; fs.mkdirSync(out, { recursive: true });
const sv = await serve(0, g('dir', 'game')), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: V[0], height: V[1] }, hasTouch: by === 'touch' }); p.on('pageerror', e => console.log('PAGEERROR', e.message)); p.on('console', m => m.type() === 'error' && console.log('!', m.text().slice(0, 300)));
await p.addInitScript(() => { window.__pad = { index: 0, id: 'pad', mapping: 'standard', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; const old = navigator.getGamepads; navigator.getGamepads = () => window.__usePad ? [window.__pad] : []; });
const PAD = { A: 0, B: 1, menu: 9, right: 15, left: 14, up: 12, down: 13 }, KEY = { A: 'Enter', B: 'Escape', menu: 'Escape', right: 'KeyC', left: 'KeyV', down: 'ArrowDown', mright: 'ArrowRight' };
const steps = n => p.evaluate(async n => { const c = window.__bus; for (let i = 0; i < n; i++) { c.step(1 / 30); if (i % 10 === 9 || c.hold) await new Promise(r => setTimeout(r, c.hold ? 25 : 0)); } }, n);
async function press(n) { if (by === 'pad') { const k = PAD[n === 'mright' ? 'right' : n]; await p.evaluate(k => { window.__usePad = true; window.__pad.buttons[k] = { pressed: true, value: 1 }; }, k); await steps(2); await p.evaluate(k => { window.__pad.buttons[k] = { pressed: false, value: 0 }; }, k); await steps(2); } else { await p.keyboard.press(KEY[n]); await steps(2); } }
const tap = async sel => { const e = p.locator(sel).last(), q = await e.boundingBox(); if (!q) throw new Error('not on screen: ' + sel); await p.touchscreen.tap(q.x + q.width / 2, q.y + q.height / 2); await steps(2); };
const draw = on => p.evaluate(on => { const c = window.__bus, L = c.mods.light; window.__R ||= L.render; L.render = on ? window.__R : () => {}; }, on);
async function pic(n) { await draw(true); await steps(2); await p.waitForTimeout(500); await p.screenshot({ timeout: 200000, path: `${out}/${size}_${by}_${n}.png` }); await draw(false); console.log('pic', n, await p.evaluate(() => { const c = window.__bus, b = c.state.bus, w = c.state.watch; return JSON.stringify({ phase: c.phase, watch: w, cam: b.cam, shot: c.mods.drive.cams.shots.shot?.k, s: Math.round(b.s), auto: c.mods.drive.auto.on, line: document.getElementById('watch').className }); })); }
const until = async (f, max = 4000) => { for (let i = 0; i < max; i += 60) { if (await p.evaluate(f)) return true; await steps(60); } console.log('never came:', f); return false; };
await p.goto(`http://127.0.0.1:${sv.port}/index.html?nosw${g('q', '')}`); await p.waitForFunction(() => document.querySelector('#loading.ready'), null, { timeout: 500000, polling: 500 });
await p.evaluate(() => window.__bus.renderer.setAnimationLoop(null)); await draw(false);
if (by === 'touch') { await p.touchscreen.tap(200, 200); await steps(3); } else await press('A'); await p.waitForTimeout(1200); await steps(20); await pic('1title');
const lists = g('do', 'all');
if (by === 'touch') { await tap('[data-f=wpick]'); await p.waitForTimeout(400); await pic('2choose'); await tap('.backb'); await p.waitForTimeout(400); await tap('[data-f=watch]'); }
else { await press('down'); await press('down'); await press('A'); }
await until(() => window.__bus.phase === 'drive' && !window.__bus.hold); await p.waitForTimeout(500); await steps(10); await pic('3start');
await steps(260); await pic('4faded');
if (by === 'touch') await tap('[data-btn=right]'); else await press('right'); await steps(20); await pic('5cab');
for (const n of ['chase', 'road', 'seat']) { if (by === 'touch') await tap('[data-btn=right]'); else await press('right'); await steps(20); if (n !== 'chase' || size === 'phone') await pic('6' + n); }
if (by === 'touch') await tap('[data-btn=right]'); else await press('right'); await steps(5);
if (a.includes('--ask')) { await p.evaluate(() => window.__bus.mods.script.force('schoolrun')); await until(() => !!document.querySelector('.h-dialog.on'), 12000); await steps(60); await pic('7ask'); await until(() => !!document.querySelector('.d-choice.chosen'), 900); await pic('8chosen'); await until(() => !document.querySelector('.h-dialog.on'), 900); }
if (by === 'touch') await tap('[data-btn=menu]'); else await press('menu'); await p.waitForTimeout(400); await pic('9pause');
if (a.includes('--here')) { if (by === 'touch') await tap('[data-f=here]'); else { await press('down'); await press('A'); } await until(() => window.__bus.phase === 'drive' && !window.__bus.hold && !window.__bus.state.watch); await p.waitForTimeout(500); await steps(30); await pic('10drive'); }
else { if (by === 'touch') await tap('[data-f=end]'); else { await press('down'); await press('down'); await press('mright'); await press('A'); } await p.waitForTimeout(400); await steps(20); await pic('10title'); }
await b.close(); sv.close(); process.exit(0);
