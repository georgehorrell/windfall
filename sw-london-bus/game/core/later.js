/* What can wait until the bus is out: ctx.later(name, fn) puts work in a line that starts once the loading screen is down and stands still whenever something is being waited for, so it never slows a start.
   One at a time. What fails is tried once more at the end; the game goes on without it. */
import { state } from './fetch.js';
export function createLater(ctx) {
  const line = [], done = []; let up = false, busy = false, calm = 0, waited = 0;
  const FIRST = ['people', 'cars', 'trees'], rank = j => { const i = FIRST.indexOf(j.name); return j.name === 'let go' ? 99 : j.again === false ? 9 : i < 0 ? 5 : i; };      // what stands nearest the cab window first
  ctx.later = (name, fn, again) => { line.push({ name, fn, again }); line.sort((a, b) => rank(a) - rank(b)); }; ctx.later.left = () => line.length + busy; ctx.later.done = done;
  ctx.on('loaded', () => up = true);
  setInterval(async () => {
    if (!up || busy || !line.length || ctx.hold) { calm = waited = 0; return; } waited++; if (state.waiting && waited < 40) { calm = 0; return; } if (++calm < 6) return;      // a second and a half of quiet, or ten seconds of waiting for it
    const j = line.shift(); busy = true; calm = waited = 0; try { await j.fn(); done.push(j.name); } catch (e) { if (j.again !== false) ctx.later(j.name, j.fn, false); else ctx.warn('later ' + j.name, e); } busy = false;
  }, 250);
}
/* Finer shapes that arrive while driving. Each takes the place of a plainer one in the same buffer, one per frame, and only while nothing on screen is showing it; after `most` seconds regardless.
   items: [{ busy(): is it being shown, prep(): work that can be done the frame before, if any, put() }] */
export function swapIn(ctx, items, most = 45) {
  return new Promise(ok => { const left = items.slice(); let t0 = null, n = 0; const off = ctx.on('later:frame', () => { if (ctx.hold) return; t0 ??= ctx.time; if (++n & 1) { if (left.filter(x => x.made).length < 2) { const x = left.find(x => x.prep && !x.made); if (x) { x.made = true; try { x.prep(); } catch (e) { ctx.warn('swap', e); } } } return; } const i = left.findIndex(x => !x.busy()), k = i < 0 && ctx.time - t0 > most ? 0 : i; if (k >= 0) { const x = left.splice(k, 1)[0]; try { x.put(); } catch (e) { ctx.warn('swap', e); } } if (!left.length) { off(); ok(); } }); });
}
/* For work on a new piece of the map that takes more than a moment: const rest = slices(ctx); ... const w = rest(); if (w) await w; Pauses for a frame after every `most` ms, but only while somebody is driving. */
export const slices = (ctx, most = 2) => { let t = performance.now(); return () => ctx.phase !== 'drive' || ctx.hold || ctx.q.has('shot') || performance.now() - t < most ? null : new Promise(ok => setTimeout(() => { t = performance.now(); ok(); }, 14)); };
