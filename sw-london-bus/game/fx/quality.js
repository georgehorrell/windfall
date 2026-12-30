/* Which machine is this, and how much picture can it afford? Holds 60 frames a second (30 as a steady floor) by giving things up in the order they are missed least.
   Settings: quality = auto | smooth | balanced | best (low and high from older saves still work), fps = show the frame rate.
   ctx.quality: tier 0 weak, 1 phone, 2 desktop; scale = share of the screen's own resolution; step = rungs of PIXELS + WORK; mirrorEvery = frames per mirror picture; reach = how far modelled trees go, 1 = all the way; shadow = the same for shadows; half = running at a steady 30. */
const PHONE = /iPhone|iPod|iPad|Android/i.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1, MAC = /Macintosh/.test(navigator.userAgent) && !PHONE, KEY = 'riverside-bus:rung4';
export const kind = PHONE ? 'phone' : MAC ? 'mac' : 'other';
/* pixels drawn before upscaling, in millions: more than this is wasted at arm's length or on a television */
const BUDGET = { 0: .75, 1: 1.45, 2: 3.4 };
/* two ladders, because a frame is late for one of two reasons. Too many pixels: share of the pixels, contact shading, reflections. Too much script: frames per mirror picture, how far out trees are modelled, how far away things cast shadows. */
export const PIXELS = [[1, 1, 1], [.84, 1, 1], [.7, 1, 1], [.7, 0, 1], [.56, 0, 1], [.45, 0, 0], [.36, 0, 0]], WORK = [[1, 1, 1], [2, 1, 1], [2, .75, .8], [3, .6, .65], [4, .45, .5]];
export const tierFor = q => { q = { low: 'smooth', high: 'best' }[q] || q; if (q === 'best') return 2; if (q === 'smooth' || q === 'balanced') return 1; if (kind === 'other' && ((navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 3) || /Android/i.test(navigator.userAgent) && (navigator.deviceMemory || 8) <= 3) return 0; return 1; };
export function createQuality(ctx, post, light, perf) {
  const Q = ctx.quality, q = ctx.q, still = q.has('shot') || q.has('noscale'), S = () => ctx.settings || {}, r = ctx.renderer, ao0 = post.P.ao, TOP = [PIXELS.length - 1, WORK.length - 1]; let mode = 'auto', at = [0, 0], good = 0, bad = 0, last = 0, begun = 0, acc = [], work = 0, tried = null, triedT = 0, bench = 0, log = [], held = 0, wait = 3; const ban = {};
  Q.step = 0; Q.mirrorEvery = 1; Q.half = false; Q.reach = Q.shadow = 1;
  const target = () => Q.half ? 33.4 : 16.7, key = (k, n) => 'pw'[k] + n;
  function apply() { const [px] = PIXELS[at[0]], [m, reach, shadow] = WORK[at[1]], d = r.domElement, have = d.width * d.height / 1e6; Q.step = at.join('+'); Q.reach = reach; Q.shadow = shadow; Q.scale = q.has('scale') ? +q.get('scale') : still ? 1 : Math.min(1, Math.sqrt(Math.min(1, BUDGET[Q.tier] / have) * (mode === 'smooth' ? .7 : 1) * px)); Q.mirrorEvery = mode === 'smooth' ? Math.max(2, m) : m; }
  const save = () => { if (!still) try { localStorage.setItem(KEY + mode + Q.tier, JSON.stringify([...at, Q.half])); } catch {} };
  const move = (k, by, why) => { const to = Math.max(0, Math.min(TOP[k], at[k] + by)); if (to === at[k]) return false; log.push(`${ctx.time.toFixed(0)}s ${k ? 'work' : 'pixels'} ${at[k]}>${to} ${why}`); if (log.length > 14) log.shift(); at[k] = to; apply(); good = bad = 0; wait = 1.2; save(); return true; };
  function choose() {                                                                                                    // called when a setting changes and once at the start
    mode = { low: 'smooth', high: 'best' }[S().quality] || S().quality || 'auto'; if (!q.has('tier')) { const t = mode === 'auto' && bench ? auto() : tierFor(mode); if (light()) light().setTier(t); else Q.tier = t; } for (const k in ban) delete ban[k]; at = [0, 0]; Q.half = false;
    if (!still) try { const v = JSON.parse(localStorage.getItem(KEY + mode + Q.tier)); if (v) at = [0, 1].map(k => Math.max(0, Math.min(TOP[k], v[k] - 1))); } catch {} apply(); if (at[0] + at[1]) log.push('start at ' + Q.step); good = bad = 0; wait = 2;
  }
  /* one picture of everything that is loaded, on screen or not, still behind the loading screen: every shader is built and every mesh and texture is on the graphics card before the wheels turn */
  function warm() { const off = [], L = light(), pools = []; ctx.scene.traverse(o => { if (o.isInstancedMesh && !o.count) { const m = o.instanceMatrix.array, first = m.slice(0, 16); m.fill(0, 0, 16); o.instanceMatrix.needsUpdate = true; pools.push([o, o.visible, first]); o.count = 1; o.visible = true; } if (o.frustumCulled && (o.isMesh || o.isLine || o.isPoints)) { o.frustumCulled = false; off.push(o); } }); try { L.renderOnly(true); } catch (e) { ctx.warn('warm-up', e); } ctx.rehearsed?.(); for (const o of off) o.frustumCulled = true; for (const [o, v, m] of pools) { o.count = 0; o.visible = v; o.instanceMatrix.array.set(m); o.instanceMatrix.needsUpdate = true; } L.renderOnly(true); }   // empty pools (other buses, signals further on) show one invisible copy, or their shaders would be built in traffic
  const auto = () => { const t = tierFor('auto'); return kind === 'mac' && bench < 5.5 ? 2 : kind === 'other' && bench > 40 ? 0 : t; };
  /* a few whole frames timed to the last pixel, behind the loading screen; decides between balanced and best on a computer and where a phone starts */
  function measure() {
    if (q.has('shot') || bench) return; warm(); if (still) return; const gl = r.getContext(), px = new Uint8Array(4), L = light(), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); try { L.renderOnly(); L.renderOnly(); done(); const a = performance.now(); for (let i = 0; i < 3; i++) L.renderOnly(); done(); bench = Math.max(.1, (performance.now() - a) / 3); } catch (e) { ctx.warn('benchmark', e); bench = 12; }
    log.push(`benchmark ${bench.toFixed(1)} ms`); choose(); if (!at[0] && bench > 17) { at[0] = bench > 30 ? 3 : bench > 22 ? 2 : 1; apply(); }
  }
  ctx.on('loaded', measure); ctx.on('resize', apply); choose();
  const ease = (o, k, want) => { if (o[k] !== want) o[k] += Math.max(-.02, Math.min(.02, want - o[k])); };               // fades, never pops
  /* end of every frame: t now; spent = script ms of the whole frame, counted from skip() */
  function frame(t, spent = begun ? t - begun : 0) {
    const dt = last ? t - last : 0; last = t; const [, shade, refl] = PIXELS[at[0]]; if (!q.has('noao')) ease(post.P, 'ao', shade && mode !== 'smooth' ? ao0 : 0); ease(post.P, 'refl', refl);
    if (still || dt <= 0 || dt > 250 || document.visibilityState === 'hidden' || ctx.phase !== 'drive' && !ctx.watch) { acc.length = 0; work = 0; return; }
    if (wait > 0) { wait -= dt / 1000; return; } acc.push(dt); work += spent; let sum = 0; for (const x of acc) sum += x; if (sum < 1500) return;
    const mean = sum / acc.length, busy = work / acc.length, T = target(); acc.length = work = 0; if (tried && (triedT -= 1.5) <= 0) tried = null;
    if (mean > T * 1.13) {                                                                                               // a single hitch hardly moves the mean of 90 frames
      good = 0; bad++; if (mean < T * 1.6 && bad < 2) return; if (tried) { ban[tried] = (ban[tried] || 0) + 1; tried = null; }
      const k = busy > mean * .6 ? 1 : 0, why = `${mean.toFixed(1)} ms, script ${busy.toFixed(1)}`, by = mean > T * 2 ? 2 : 1; if (move(k, by, why) || move(1 - k, by, why)) return;
      if (!Q.half && mean > 19 && ++held > 2) { Q.half = true; held = 0; log.push('steady 30'); at = [Math.max(0, at[0] - 3), Math.max(0, at[1] - 2)]; apply(); save(); wait = 2; }   // better an even 30 than anything between
    } else {
      bad = held = 0; if (mean < T * 1.04) good++; const first = at[1] && busy < T * .5 ? 1 : 0;
      for (const k of [first, 1 - first]) { const up = at[k] - 1, n = ban[key(k, up)] || 0; if (up < 0 || n > 2 || k && busy > T * .62 || good <= 14 * (1 + 4 * n)) continue; tried = key(k, up); triedT = 9; move(k, -1, 'room'); break; }
    }
  }
  let skipT = 0;
  return { frame, measure, settings(s) { perf.showRate(!!(s && s.fps)); if (!s || s.changed === undefined || s.changed === 'quality') choose(); }, get mode() { return mode; }, get bench() { return bench; }, get at() { return at; }, set(p, w = 0) { at = [p, w]; apply(); }, apply,
    /* main.js asks before each frame: true = leave this one out. Keeps fast screens at 60 and a struggling machine at an even 30. */
    skip(now) { if (now - skipT < (Q.half ? 29 : 9.5)) return true; skipT = now; begun = performance.now(); return false; },
    text: () => `${kind}, ${mode}, tier ${Q.tier}, step ${at.join('+')}${Q.half ? ', steady 30' : ''}, scale ${Q.scale.toFixed(2)}, benchmark ${bench.toFixed(1)} ms; ${log.join('; ')}` };
}
