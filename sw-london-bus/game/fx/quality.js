/* Which machine is this, and how much picture can it afford? Holds 60 frames a second (30 as a steady floor) by giving things up in the order they are missed least.
   Settings: quality = auto | smooth | balanced | best (low and high from older saves still work), fps = show the frame rate.
   ctx.quality: tier 0 weak, 1 phone, 2 desktop; scale = share of the screen's own resolution; step = rung of LADDER; mirrorEvery = frames per mirror picture; half = running at a steady 30. */
const PHONE = /iPhone|iPod|iPad|Android/i.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1, MAC = /Macintosh/.test(navigator.userAgent) && !PHONE, KEY = 'riverside-bus:rung3';
export const kind = PHONE ? 'phone' : MAC ? 'mac' : 'other';
/* pixels drawn before upscaling, in millions: more than this is wasted at arm's length or on a television */
const BUDGET = { 0: .75, 1: 1.45, 2: 3.4 };
/* each rung: share of the pixels, mirror interval in frames, contact shading */
export const LADDER = [[1, 1, 1], [.84, 1, 1], [.84, 2, 1], [.7, 2, 1], [.7, 2, 0], [.56, 2, 0], [.45, 3, 0], [.36, 3, 0]];
export const tierFor = q => { q = { low: 'smooth', high: 'best' }[q] || q; if (q === 'best') return 2; if (q === 'smooth' || q === 'balanced') return 1; if (kind === 'other' && ((navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 3) || /Android/i.test(navigator.userAgent) && (navigator.deviceMemory || 8) <= 3) return 0; return 1; };
export function createQuality(ctx, post, light, perf) {
  const Q = ctx.quality, q = ctx.q, still = q.has('shot') || q.has('noscale'), S = () => ctx.settings || {}, r = ctx.renderer, ao0 = post.P.ao; let mode = 'auto', rung = 0, top = 0, t0 = 0, n = 0, slow = 0, good = 0, bad = 0, last = 0, acc = [], tried = -1, triedT = 0, bench = 0, log = [], held = 0, wait = 3; const ban = {};
  Q.step = 0; Q.mirrorEvery = 1; Q.half = false;
  const target = () => Q.half ? 33.4 : 16.7;
  function apply() { const [px, m] = LADDER[rung], d = r.domElement, have = d.width * d.height / 1e6; Q.step = rung; Q.scale = q.has('scale') ? +q.get('scale') : still ? 1 : Math.min(1, Math.sqrt(Math.min(1, BUDGET[Q.tier] / have) * (mode === 'smooth' ? .7 : 1) * px)); Q.mirrorEvery = mode === 'smooth' ? Math.max(2, m) : m; }
  const move = (to, why) => { to = Math.max(top, Math.min(LADDER.length - 1, to)); if (to === rung) return; log.push(`${ctx.time.toFixed(0)}s ${rung}>${to} ${why}`); if (log.length > 14) log.shift(); rung = to; apply(); good = bad = 0; wait = 1.2; if (!still) try { localStorage.setItem(KEY + mode + Q.tier, JSON.stringify([rung, Q.half])); } catch {} };
  function choose() {                                                                                                    // called when a setting changes and once at the start
    mode = { low: 'smooth', high: 'best' }[S().quality] || S().quality || 'auto'; if (!q.has('tier')) { const t = mode === 'auto' && bench ? auto() : tierFor(mode); if (light()) light().setTier(t); else Q.tier = t; } for (const k in ban) delete ban[k]; rung = 0; Q.half = false;
    if (!still) try { const v = JSON.parse(localStorage.getItem(KEY + mode + Q.tier)); if (v) { rung = Math.max(0, Math.min(LADDER.length - 1, v[0] - 1)); } } catch {} apply(); if (rung) log.push('start at ' + rung); good = bad = 0; wait = 2;
  }
  /* one picture of everything that is loaded, on screen or not, still behind the loading screen: every shader is built and every mesh and texture is on the graphics card before the wheels turn */
  function warm() { const off = [], L = light(); ctx.scene.traverse(o => { if (o.frustumCulled && (o.isMesh || o.isLine || o.isPoints)) { o.frustumCulled = false; off.push(o); } }); try { L.renderOnly(true); } catch (e) { ctx.warn('warm-up', e); } for (const o of off) o.frustumCulled = true; L.renderOnly(true); }
  const auto = () => { const t = tierFor('auto'); return kind === 'mac' && bench < 5.5 ? 2 : kind === 'other' && bench > 40 ? 0 : t; };
  /* a few whole frames timed to the last pixel, behind the loading screen; decides between balanced and best on a computer and where a phone starts */
  function measure() {
    if (q.has('shot') || bench) return; warm(); if (still) return; const gl = r.getContext(), px = new Uint8Array(4), L = light(), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); try { L.renderOnly(); L.renderOnly(); done(); const a = performance.now(); for (let i = 0; i < 3; i++) L.renderOnly(); done(); bench = Math.max(.1, (performance.now() - a) / 3); } catch (e) { ctx.warn('benchmark', e); bench = 12; }
    log.push(`benchmark ${bench.toFixed(1)} ms`); const had = rung; choose(); if (!had && !rung && bench > 17) { rung = bench > 30 ? 3 : bench > 22 ? 2 : 1; apply(); }
  }
  ctx.on('loaded', measure); ctx.on('resize', apply); choose();
  /* every frame: t now, ms spent building it */
  function frame(t) {
    const dt = last ? t - last : 0; last = t; const want = LADDER[rung][2] && mode !== 'smooth' ? ao0 : 0; if (post.P.ao !== want && !q.has('noao')) post.P.ao += Math.max(-.02, Math.min(.02, want - post.P.ao));   // contact shading fades, never pops
    if (still || dt <= 0 || dt > 250 || document.visibilityState === 'hidden' || ctx.phase !== 'drive') { acc.length = 0; return; }
    if (wait > 0) { wait -= dt / 1000; return; } acc.push(dt); let sum = 0; for (const x of acc) sum += x; if (sum < 1500) return;
    const a = acc.slice().sort((x, y) => x - y), mean = sum / a.length, mid = a[a.length >> 1], T = target(); acc.length = 0; if (tried >= 0 && (triedT -= 1.5) <= 0) tried = -1;
    if (mean > T * 1.13) {                                                                                               // a single hitch hardly moves the mean of 90 frames
      good = 0; bad++; if (mean < T * 1.6 && bad < 2) return; if (tried >= 0) { ban[tried] = (ban[tried] || 0) + 1; tried = -1; }
      if (rung < LADDER.length - 1) move(rung + (mean > T * 2 ? 2 : 1), mean.toFixed(1) + ' ms'); else if (!Q.half && mean > 19 && ++held > 2) { Q.half = true; held = 0; log.push('steady 30'); rung = Math.max(top, rung - 4); apply(); wait = 2; }   // better an even 30 than anything between
    } else { bad = held = 0; if (mean < T * 1.04) good++; const up = rung - 1, need = 14 * (1 + 4 * (ban[up] || 0)); if (rung > top && good > need && (ban[up] || 0) < 3) { tried = up; triedT = 9; move(up, 'room'); } }
  }
  let skipT = 0;
  return { frame, measure, settings(s) { perf.showRate(!!(s && s.fps)); if (!s || s.changed === undefined || s.changed === 'quality') choose(); }, get mode() { return mode; }, get bench() { return bench; }, get rung() { return rung; }, set(n) { rung = n; apply(); }, apply,
    /* main.js asks before each frame: true = leave this one out. Keeps fast screens at 60 and a struggling machine at an even 30. */
    skip(now) { if (now - skipT < (Q.half ? 29 : 9.5)) return true; skipT = now; return false; },
    text: () => `${kind}, ${mode}, tier ${Q.tier}, rung ${rung}${Q.half ? ', steady 30' : ''}, scale ${Q.scale.toFixed(2)}, benchmark ${bench.toFixed(1)} ms; ${log.join('; ')}` };
}
