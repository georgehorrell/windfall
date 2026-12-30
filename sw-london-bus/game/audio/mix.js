// The mixing desk: everything you hear, as a graph on any BaseAudioContext, driven by update(dt) from ctx.state. No DOM, so tools/sound_test.mjs can render it offline.
import { clamp, lerp, damp, rng, wrapAngle } from '../core/geo.js';
import { places } from './places.js';
const RPM = [650, 900, 1200, 1600, 2150], db = d => 10 ** (d / 20), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const BIG = /van|lorry|truck|bus|coach|tractor/i, BIKE = /bi(ke|cycle)|cycl/i, ALIVE = /person|stag|deer|swan|works|cone|animal/i;
export function createMix(ctx, ac, bank) {
  const B = ctx.state.bus, E = ctx.state.env, R = rng(0xB05), where = places(ctx), V = { volume: 1, engine: .85, ambience: .85, voices: 1, music: .8 };
  const T = () => ac.currentTime, G = (to, v = 1) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const F = (type, f, Q, to, gain) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; if (Q !== undefined) b.Q.value = Q; if (gain) b.gain.value = gain; if (to) b.connect(to); return b; };
  const Pan = to => { if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.connect(to); return p; } const g = G(to); g.pan = null; return g; };
  const last = new WeakMap(), set = (p, v, tc = .06) => { if (!p || !isFinite(v)) return; const o = last.get(p); if (o !== undefined && Math.abs(v - o) <= Math.abs(o) * .004 + 1e-5) return; last.set(p, v); p.setTargetAtTime(v, T(), tc); };
  const room = (dur, dec, lo, seed, early) => {                         // small synthetic rooms: a bus saloon, a street
    const n = ac.sampleRate * dur | 0, b = ac.createBuffer(2, n, ac.sampleRate), q = rng(seed); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let z = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / ac.sampleRate; z += (q() * 2 - 1 - z) * lo; d[i] = z * Math.exp(-t / dec) * Math.min(1, t / .004); } for (const [t, g] of early) d[(t * (1 + c * .13)) * ac.sampleRate | 0] += g * (q() < .5 ? -1 : 1); for (let i = 0; i < n; i++) e += d[i] * d[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= e; }
    const v = ac.createConvolver(); v.normalize = false; v.buffer = b; return v;
  };
  // ---- desk
  const guard = ac.createDynamicsCompressor(); guard.threshold.value = -9; guard.knee.value = 8; guard.ratio.value = 7; guard.attack.value = .004; guard.release.value = .22; const last1 = G(ac.destination, .72); guard.connect(last1);
  const clip = ac.createWaveShaper ? ac.createWaveShaper() : null; if (clip) { const c = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i - 512) / 512; c[i] = Math.abs(x) < .7 ? x : Math.sign(x) * (.7 + .28 * Math.tanh((Math.abs(x) - .7) / .28)); } clip.curve = c; guard.disconnect(); guard.connect(last1); last1.disconnect(); last1.connect(clip); clip.connect(ac.destination); }
  const master = G(guard, 0), duck = G(master), world = G(duck, 0), engBus = G(world), fxBus = G(world), ambBus = G(world), uiBus = G(master), musicBus = G(duck, 0);
  const saloon = room(.42, .085, .42, 5, [[.009, .5], [.017, .4], [.026, .3], [.038, .22]]), saloonG = G(fxBus, .30), street = room(.95, .2, .25, 9, [[.03, .3], [.055, .25], [.09, .2], [.14, .12]]), streetG = G(fxBus, .2); saloon.connect(saloonG); street.connect(streetG);
  // engine and running gear: heard through the floor from the cab, or in the open through distance
  const eng = G(null), road = G(null), body = G(null);
  const inLP = F('lowpass', 900, .6), inBump = F('peaking', 150, 1.1, null, 4), inG = G(engBus); eng.connect(inLP); inLP.connect(inBump); inBump.connect(inG); const inS = G(saloon, .10); inBump.connect(inS);
  const outPan = Pan(engBus), outG = G(outPan), outLP = F('lowpass', 7000, .5, outG); eng.connect(outLP); const outS = G(street, .10); outLP.connect(outS);
  const rInLP = F('lowpass', 1100, .5), rInG = G(engBus); road.connect(rInLP); rInLP.connect(rInG); const rOutG = G(outPan), rOutLP = F('lowpass', 9000, .4, rOutG); road.connect(rOutLP);
  const bInG = G(fxBus), bInLP = F('lowpass', 7000, .4, bInG); body.connect(bInLP); bInLP.connect(saloon); const bPan = Pan(fxBus), bOutG = G(bPan), bOutLP = F('lowpass', 9000, .4, bOutG); body.connect(bOutLP); bOutG.connect(street);
  const cab = G(fxBus), cabS = G(saloon, .35); cab.connect(cabS);                       // things inside the bus: dash, relays, wipers, people
  const townG = G(ambBus), townLP = F('lowpass', 9000, .4, townG);                       // the town, through glass when you are inside
  const callS = G(street, .8); callS.gain.value = .8; const calls = G(townLP); calls.connect(callS);
  // ---- loops
  const loops = [];
  function loop(name, to, o = {}) { const L = { name, g: G(to, 0), src: null, lvl: 0, idle: 0, rate: 1, big: !!o.big, at: o.at || 0 }; loops.push(L); return L; }
  function start(L, when = T()) {
    const b = bank.get(L.name); if (!b) return false; const e = bank.info[L.name], s = ac.createBufferSource(); s.buffer = b; s.loop = true; if (e.pad) { s.loopStart = e.pad; s.loopEnd = e.pad + e.n / e.sr; } s.playbackRate.value = L.rate; s.connect(L.g); s.start(when, (e.pad || 0) + (L.at % (e.n / e.sr || 1))); L.src = s; return true;
  }
  const stop = L => { if (L.src) { try { L.src.stop(); L.src.disconnect(); } catch {} L.src = null; } };
  const lev = (L, v, tc = .12) => { L.lvl = v; if (v > .0015 && !L.src && !start(L)) return; set(L.g.gain, L.src ? v : 0, tc); };
  const rate = (L, r, tc = .05) => { r = clamp(r, .05, 4); L.rate = r; if (L.src) set(L.src.playbackRate, r, tc); };
  const cyl = RPM.flatMap((r, i) => ['c', 'p'].map((k, j) => ({ ...loop('eng' + r + k, eng), i, j }))); cyl.forEach((c, i) => { loops[i] = c; }); let engOn = false;
  const whine = loop('whine', eng), hum = loop('hum', cab), blower = loop('blower', cab), comp = loop('comp', eng), tyre = loop('tyre', road), wet = loop('wet', road), rumble = loop('rumble', cab), buzz = loop('buzz', cab), wind = loop('wind', cab);
  const horn = loop('horn', body), murmur = loop('murmur', cab, { big: 1 }), rainIn = loop('rainGlass', cab, { big: 1 });
  const town = loop('traffic', townLP, { big: 1, at: 7 }), birds = loop('birds', townLP, { big: 1, at: 3 }), park = loop('park', townLP, { big: 1 }), weirPan = Pan(townLP), weir = loop('weir', weirPan, { big: 1 }), school = loop('school', townLP, { big: 1 }), rainOut = loop('rain', townLP, { big: 1 }), gust = loop('gust', townLP, { big: 1, at: 5 });
  const tune = { title: loop('title', musicBus, { big: 1 }), report: loop('report', musicBus, { big: 1 }) };
  const rub = loop('rub', body), revWhine = loop('revWhine', eng), alarms = [0, 1].map(() => { const pan = Pan(townLP), lp = F('lowpass', 2600, .4, pan), l = loop('alarm', lp); return { pan, lp, l, on: false, x: 0, y: 0, t: 0 }; }), Z = { on: false, speed: 0, x: 0, y: 0, t: 0 };
  /* where a world point sits for the listener: pan -1..1 */
  const side = (x, y) => { if (!isFinite(x) || !isFinite(y)) return 0; const dx = x - L.x, dy = y - L.y; return clamp((dx * L.rx + dy * L.ry) / Math.max(2.5, Math.hypot(dx, dy)) * .8, -.85, .85); };
  function scrape(d) { Z.on = d.on !== false; Z.speed = Math.abs(d.speed ?? B.v ?? 1); Z.v0 = Math.max(.3, Math.abs(B.v)); Z.x = d.x; Z.y = d.y; Z.t = 0; }
  function alarm(d) {
    let a = null, m = 1e9; for (const q of alarms) if (q.on) { const e = Math.hypot(q.x - d.x, q.y - d.y); if (e < m) { m = e; a = q; } }
    if (d.on === false) { if (a && m < 12) a.on = false; return; } if (!a || m > 4) { a = alarms.find(q => !q.on) || alarms.reduce((u, w) => u.t > w.t ? u : w); a.l.at = R(); } a.on = true; a.x = d.x; a.y = d.y; a.t = 0;
  }
  function contact(dt, live) {
    Z.t += dt; const v = Math.abs(B.v), sp = Z.on ? Math.max(0, Z.speed * Math.min(1.5, v / Z.v0)) : 0; if (Z.t > 15 || v < .04 && Z.t > .4) Z.on = false; rate(rub, .72 + .055 * Math.min(12, sp), .08); lev(rub, Z.on && live ? (.10 + .5 * smooth(0, 7, sp)) * smooth(.02, .4, sp) : 0, Z.on ? .03 : .06);
    for (const a of alarms) { a.t += dt; if (a.t > 60) a.on = false; const d = Math.hypot(a.x - L.x, a.y - L.y); set(a.pan.pan, side(a.x, a.y), .1); set(a.lp.frequency, clamp(5200 / (1 + d / 25), 700, 3500), .2); lev(a.l, a.on && d < 220 ? .20 / (1 + (d / 14) ** 1.3) : 0, .1); }
    rate(revWhine, .25 + v / 2.6, .06); lev(revWhine, back() && live ? .26 * smooth(.08, 1.6, v) : 0, .08);
  }
  const back = () => B.reversing !== undefined ? !!B.reversing : B.gear === 'R' || B.v < -.12;
  const turbo = ac.createOscillator(), turboG = G(eng, 0); turbo.type = 'sine'; turbo.frequency.value = 1800; turbo.connect(turboG); turbo.start();
  // ---- one-shots
  const OUT = { cab, body, town: calls, ui: uiBus }; let shots = 0;
  function play(name, o = {}) {
    const b = bank.get(name); if (!b || ac.state !== 'running' && !ac.startRendering || shots > 18 && !o.must) return null;   // nothing may pile up while the audio is asleep
    const s = ac.createBufferSource(), g = G(null, o.g ?? 1), to = OUT[o.to || 'body']; s.buffer = b; s.playbackRate.value = (o.rate || 1) * (o.vary ? 1 + (R() - .5) * 2 * o.vary : 1); s.connect(g);
    let p = null; if (o.pan !== undefined) { p = Pan(to); if (p.pan) p.pan.value = clamp(o.pan, -1, 1); g.connect(p); } else g.connect(to);
    shots++; s.onended = () => { shots--; g.disconnect(); p && p.disconnect(); }; const e = bank.info[name]; s.start(T() + (o.in || 0), e && e.pad || 0); played.push(name); if (played.length > 400) played.splice(0, 200); return s;
  }
  const played = [];
  // ---- passing traffic: four voices handed to the nearest things that move
  const cars = Array.from({ length: ctx.quality?.tier === 0 ? 2 : 4 }, () => { const pan = Pan(townLP), g = G(pan, 0), lp = F('lowpass', 6000, .4, g); return { pan, g, lp, id: null, src: null, rate: 1, buf: '', free: 0 }; }); let carT = 0, seen = [];
  const L = { x: 0, y: 0, z: 0, rx: 1, ry: 0, vx: 0, vy: 0, d: 0, vr: 0, init: false };       // listener
  function traffic(dt) {
    carT -= dt; if (carT <= 0) {
      carT = .15; const f = ctx.mods.traffic?.obstaclesNear; let l = []; try { l = f ? f.call(ctx.mods.traffic, L.x, L.y, 70) || [] : []; } catch {}
      seen = []; for (const o of l) if (!o.parked && !ALIVE.test(o.kind || '') && o.v !== undefined) { const d = Math.hypot(o.x - L.x, o.y - L.y); if (d < 70) seen.push([d - Math.abs(o.v) * 1.5, o]); } seen.sort((a, b) => a[0] - b[0]); seen.length = Math.min(seen.length, cars.length); seen = seen.map(e => e[1]);
      for (const c of cars) if (c.id !== null) { c.o = seen.find(o => (o.id ?? o) === c.id); if (!c.o) { c.id = null; c.free = .5; } }
      for (const o of seen) { const k = o.id ?? o; if (cars.some(c => c.id === k)) continue; const c = cars.find(c => c.id === null && c.free <= 0); if (!c) break; c.id = k; c.o = o; c.lvl = 0; c.fresh = true; const h = typeof k === 'number' ? k : (o.len || 4) * 100 | 0, kind = o.kind || ''; c.buf = BIKE.test(kind) ? 'bike' : BIG.test(kind) ? 'van' : h % 4 === 0 ? 'ev' : 'car'; c.tone = (BIG.test(kind) && !/van/i.test(kind) ? .72 : 1) * (.92 + (h * 37 % 17) / 100);
        const b = bank.get(c.buf); if (c.src) { try { c.src.stop(); } catch {} c.src.disconnect(); c.src = null; } if (b) { c.src = ac.createBufferSource(); c.src.buffer = b; c.src.loop = true; c.src.connect(c.lp); c.src.start(T(), R() * b.duration); } }
    }
    for (const c of cars) {
      if (c.id === null || !c.o) { c.free -= dt; set(c.g.gain, 0, .15); if (c.free < -1 && c.src) { try { c.src.stop(); } catch {} c.src = null; } continue; }
      const o = c.o, dx = o.x - L.x, dy = o.y - L.y, d = Math.max(1.5, Math.hypot(dx, dy)), v = Math.abs(o.v || 0), h = o.h || 0, vr = ((Math.cos(h) * (o.v || 0) - L.vx) * dx + (Math.sin(h) * (o.v || 0) - L.vy) * dy) / d, bike = c.buf === 'bike';
      const a = 1 / (1 + (d / 6.5) ** 1.5), run = bike ? smooth(1, 5, v) * .12 : c.buf === 'ev' ? smooth(.5, 12, v) * .9 : c.buf === 'van' ? .30 + .75 * smooth(0, 13, v) : .10 + .85 * smooth(0, 14, v);
      set(c.g.gain, a * run * 1.5, c.fresh ? .3 : .08); set(c.pan.pan, clamp((dx * L.rx + dy * L.ry) / d * .85, -.9, .9), .08); set(c.lp.frequency, clamp(11000 / (1 + d / 14), 700, 9000), .1);
      const r = (bike ? .5 + v / 8 : .62 + .5 * smooth(0, 15, v)) * c.tone * clamp(340 / (340 + vr), .85, 1.18); if (c.src) set(c.src.playbackRate, r, .07); c.fresh = false;
    }
  }
  // ---- state carried between frames
  const S = { run: true, rpm: 650, load: 0, still: 0, ins: 1, off: 0, blink: 0, tick: 0, doors: 0, doorDir: 0, kneel: 0, kneelDir: 0, brake: 0, hb: B.handbrake, purge: B.purge || 0, wipe: 0, wipeDir: 0, lat: 0, joint: 30, odo: 0, squeak: 0, rev: 0, v: 0, jerk: 0, hour: 0, gust: 0, gustT: 0, bell: 0, murmur: 0, place: null, placeT: 0, horn: false, motor: 0, ph: '', next: { parakeet: 6, crow: 25, pigeon: 14, duck: 9, dog: 45, siren: 150, train: 40, plane: 55, bikebell: 1e9 } };
  const P3 = ctx.THREE ? new ctx.THREE.Vector3() : null; let cut = 0; const inside = () => B.cam === 'cab' || B.cam === 'upper' || !B.cam;
  function listen(dt) {
    let x = B.x, y = B.y, z = B.z + 2; if (ctx.camera && P3) { const e = ctx.camera.matrixWorld.elements; x = e[12]; y = -e[14]; z = e[13]; const n = Math.hypot(e[0], e[2]) || 1; L.rx = e[0] / n; L.ry = -e[2] / n; }
    const ox = L.x, oy = L.y; L.x = x; L.y = y; L.z = z; const vx = (x - ox) / dt, vy = (y - oy) / dt; if (!L.init || Math.hypot(vx, vy) > 45) { cut = .25; L.vx = L.vy = 0; L.init = true; } else { L.vx = damp(L.vx, vx, 8, dt); L.vy = damp(L.vy, vy, 8, dt); }
    const c = Math.cos(B.h), s = Math.sin(B.h), ex = B.x - c * 3.6, ey = B.y - s * 3.6, dx = ex - x, dy = ey - y, d = Math.hypot(dx, dy, B.z + 1 - z); cut -= dt; const vr = ((c * B.v - L.vx) * dx + (s * B.v - L.vy) * dy) / Math.max(1, d); L.vr = damp(L.vr, cut > 0 || inside() ? 0 : clamp(vr, -25, 25), 10, dt); L.d = d; L.pan = clamp((dx * L.rx + dy * L.ry) / Math.max(4, d) * .75, -.8, .8);
    const fx = B.x + c * 3 - x, fy = B.y + s * 3 - y; L.bpan = clamp((fx * L.rx + fy * L.ry) / Math.max(4, Math.hypot(fx, fy)) * .7, -.8, .8);
  }
  function engine(dt, live) {
    // a modern hybrid: the diesel stops at a stand and the motor does the first few metres
    const v = Math.abs(B.v), thr = clamp(B.throttle || 0, 0, 1), have = B.rpm > 100; S.still = v < .15 ? S.still + dt : 0;
    const gear = v < 4 ? 210 : v < 7.5 ? 130 : v < 11 ? 92 : 74, rq = have ? B.rpm : Math.max(650 + thr * 380 * (1 - Math.min(1, v / 3)), v * gear), lq = B.load !== undefined ? clamp(B.load, 0, 1) : clamp(thr * .8 + Math.max(0, B.a || 0) * .25, 0, 1);
    if (S.run && S.still > 5 && thr < .05 && api.stopStart) S.run = false; else if (!S.run && (v > 2.1 || thr > .75 && S.still === 0 && v > 1.2 || !api.stopStart)) { S.run = true; S.kick = .5; }
    S.kick = Math.max(0, (S.kick || 0) - dt); const want = S.run ? rq + (S.kick > 0 ? 160 : 0) : 260; S.rpm = damp(S.rpm, want, S.run ? 9 : 3.6, dt); S.load = damp(S.load, S.run ? Math.max(lq, S.kick > 0 ? .5 : 0) : 0, 10, dt); const on = S.run ? smooth(280, 620, S.rpm) : smooth(330, 600, S.rpm);
    if (!engOn && bank.buf.eng650c && bank.buf.eng2150p) { const t0 = T() + .02; for (const c of cyl) { c.rate = clamp(S.rpm, 400, 2700) / bank.info[c.name].rpm; start(c, t0); } engOn = true; }
    const dop = 340 / (340 + L.vr), r = clamp(S.rpm, 400, 2700); let i = 0; while (i < 3 && r > RPM[i + 1]) i++; const w = clamp((r - RPM[i]) / (RPM[i + 1] - RPM[i]), 0, 1), ld = S.load, lv = db(-9 + 7.5 * smooth(650, 2100, r)) * (.62 + .5 * ld) * on;
    if (engOn) for (const c of cyl) { const a = c.i === i ? Math.cos(w * 1.5708) : c.i === i + 1 ? Math.sin(w * 1.5708) : 0, q = c.j ? Math.sin(ld * 1.5708) : Math.cos(ld * 1.5708); set(c.g.gain, a * q * lv, .04); set(c.src.playbackRate, r * dop / bank.info[c.name].rpm, .035); c.rate = r / bank.info[c.name].rpm; }
    S.boost = damp(S.boost || 0, ld * smooth(900, 1900, r), ld > (S.boost || 0) ? 2.2 : 3.5, dt); set(turbo.frequency, (1500 + 2300 * S.boost + r * .35) * dop, .06); set(turboG.gain, .010 * S.boost * S.boost * on, .08);
    // traction motor: pulling away, and harvesting on the brake
    const regen = !back() && (B.brake || 0) > .03 && v > .8 ? clamp(.35 + B.brake, 0, 1) * smooth(.8, 3, v) : (thr < .02 && v > 3 ? .16 : 0), drive = thr > .03 ? (.35 + .65 * thr) * (1 - .62 * smooth(5, 12, v)) * smooth(.05, .5, v + thr * .4) : 0; S.motor = damp(S.motor, Math.max(regen * .85, drive), 7, dt);
    rate(whine, Math.max(.06, v / 5) * dop, .05); lev(whine, S.motor * .48 * smooth(.1, 1.5, v) * (1 - .5 * smooth(9, 16, v)), .06);
    const pump = B.pump !== undefined ? B.pump : (S.used = Math.max(0, (S.used || 0) - dt * .1)) > .5; lev(comp, pump && live ? .16 : 0, .12);
  }
  function running(dt, live) {
    const v = Math.abs(B.v), wetK = clamp(E.wet || 0, 0, 1), dop = 340 / (340 + L.vr), k = smooth(.4, 14, v);
    rate(tyre, .72 + .042 * v * dop, .1); lev(tyre, (.05 * smooth(.3, 2, v) + .62 * k ** 1.25) * (1 - .35 * wetK)); rate(wet, .8 + .03 * v, .1); lev(wet, wetK * (.05 * smooth(.3, 2, v) + .62 * k ** 1.2));
    rate(rumble, .7 + .035 * v, .1); lev(rumble, S.ins * (.05 * smooth(.3, 3, v) + .55 * k * (B.onKerb ? 1.6 : 1))); lev(wind, S.ins * .22 * smooth(6, 18, v));
    const res = S.run ? Math.exp(-(((S.rpm - 690) / 70) ** 2)) + .6 * Math.exp(-(((S.rpm - 1180) / 90) ** 2)) * S.load : 0; lev(buzz, S.ins * (.05 * res + .10 * k), .08); lev(hum, S.ins * (live ? .10 : .05)); lev(blower, S.ins * .16);
    // the odd manhole, joint or patch, and what it shakes loose
    S.odo += v * dt; const lat = B.latG ?? 0, rp = (B.roll || 0), dr = (rp - (S.roll || 0)) / dt; S.roll = rp;
    if (S.odo > S.joint) { S.joint = S.odo + 9 + 55 * R() ** 1.4; if (v > 1.5) { const g = smooth(1, 11, v) * (.35 + .65 * R()); play('joint', { g: g * .55, vary: .15 }); if (R() < .7) play('thump' + (R() * 2 | 0), { g: g * .3, vary: .12, in: .06 }); if (R() < .75) play('rattle' + (R() * 4 | 0), { g: g * .28, to: 'cab', vary: .15, pan: R() * 1.2 - .6, in: .05 + R() * .1 }); } }
    S.creak = (S.creak || 0) - dt; const twist = Math.abs(dr) * 30 + Math.abs(lat - S.lat) / dt * .5; S.lat = damp(S.lat, lat, 6, dt); if (S.creak <= 0 && twist > .55 && R() < dt * 3) { S.creak = 1.8; play('creak' + (R() * 3 | 0), { g: .10 + .10 * R(), to: 'cab', vary: .12, pan: R() * 1.4 - .7 }); }
  }
  function controls(dt, live) {
    const v = Math.abs(B.v), d = B.doors || 0, k = B.kneel || 0;
    // doors, on the first movement either way
    const dd = d - S.doors; if (dd > .001 && S.doorDir !== 1) { S.doorDir = 1; play('doorOpen', { g: .75, rate: .82, must: 1 }); S.used = (S.used || 0) + .3; } else if (dd < -.001 && S.doorDir !== -1) { S.doorDir = -1; for (let i = 0; i < 5; i++) play('doorBeep', { g: .20, in: i * .19, must: 1 }); play('doorClose', { g: .75, in: .62, must: 1 }); } else if (d <= 0 || d >= 1) S.doorDir = 0; S.doors = d;
    const dk = k - S.kneel; if (dk > .001 && S.kneelDir !== 1) { S.kneelDir = 1; play('kneel', { g: .7, rate: 1.25, must: 1 }); } else if (dk < -.001 && S.kneelDir !== -1) { S.kneelDir = -1; play('raise', { g: .6, rate: 1.2, must: 1 }); } else if (k <= 0 || k >= 1) S.kneelDir = 0; S.kneel = k;
    // air: parking brake, footbrake release, dryer
    if (B.handbrake !== S.hb) { S.hb = B.handbrake; if (live) play(S.hb ? 'parkOn' : 'parkOff', { g: S.hb ? .55 : .5 }); }
    const br = back() ? 0 : B.brake || 0; S.held = br > .12 ? Math.max(S.held || 0, br) : S.held || 0; if (br < .04 && S.held > .12) { if (live) play(S.held > .55 || v < .3 ? 'airRelease' : 'airTap', { g: .16 + .34 * S.held, vary: .06 }); S.held = 0; }
    if ((B.purge || 0) !== S.purge) { if ((B.purge || 0) > S.purge && live) play('purge', { g: .6 }); S.purge = B.purge || 0; }
    S.squeak -= dt; if (br > .1 && v < 1.5 && v > .25 && (B.a || 0) < -.25 && S.squeak <= 0) { S.squeak = 5; if (R() < .55) play('squeakBrake', { g: .10 + .12 * R(), vary: .08 }); }
    // indicators: same rhythm as the lamps on the model
    S.blink = B.ind ? S.blink + dt : 0; const lit = B.ind ? S.blink * 1.45 % 1 < .52 : false; if (B.ind || S.tick) if (lit !== !!S.tick) { S.tick = lit ? 1 : 0; play(lit ? 'tick' : 'tock', { g: .42, to: 'cab', pan: .1 }); }
    // wipers follow the blades
    const w = typeof B.wipe === 'number' ? B.wipe : B.wipers ? (1 - Math.cos((S.wt = (S.wt || 0) + dt) * Math.PI * 2 * (B.wipers === 2 ? 1.5 : .6))) / 2 : 0, dw = Math.sign(Math.round((w - S.wipe) * 1e4)); if (dw && dw !== S.wipeDir) { const dry = 1 - clamp((E.rain || 0) * 2 + (E.wet || 0), 0, 1); play('slap', { g: .22, to: 'cab', vary: .05 }); play('wipe', { g: .16 + .08 * dry, to: 'cab', rate: B.wipers === 2 ? 1.5 : .9 }); if (R() < .12 + .6 * dry) play('squeak', { g: .06 + .14 * dry, to: 'cab', rate: dw > 0 ? 1 : .86, vary: .06, in: .12 }); } if (dw) S.wipeDir = dw; else if (w <= 0) S.wipeDir = 0; S.wipe = w;
    const hn = !!B.horn && live; if (hn !== S.horn) { S.horn = hn; } lev(horn, S.horn ? .62 : 0, S.horn ? .012 : .035);
    S.rev -= dt; if (back() && live) { if (S.rev <= 0) { S.rev = 1.05; play('reverse', { g: lerp(.24, .07, S.ins), rate: .88 }); } } else S.rev = Math.min(S.rev, .35);
  }
  const curve = (h, pts) => { h = (h % 24 + 24) % 24; for (let i = 1; i < pts.length; i++) if (h <= pts[i][0]) { const [a, u] = pts[i - 1], [b, w] = pts[i]; return lerp(u, w, (h - a) / (b - a || 1)); } return pts[pts.length - 1][1]; };
  const BUSY = [[0, .18], [4, .08], [6, .4], [8, 1], [10, .75], [15, .85], [17.5, 1], [19.5, .7], [22, .4], [24, .18]], SING = [[0, .02], [5.5, .1], [6.8, 1], [9, .75], [13, .5], [15.8, .65], [17, .15], [18, .02], [24, .02]], KIDS = [[0, 0], [8.1, 0], [8.4, 1], [8.9, 1], [9.1, .1], [10.4, .1], [10.6, .7], [10.9, .1], [12, .1], [12.2, .7], [13.1, .5], [13.3, .1], [14.9, .1], [15.2, 1], [15.8, .9], [16.4, .1], [17, 0], [24, 0]];
  function ambience(dt, live) {
    S.placeT -= dt; if (S.placeT <= 0 || !S.place) { S.placeT = .5; S.place = where(L.x, L.y); } const p = S.place, h = E.hour || 12, rain = clamp(E.rain || 0, 0, 1), fog = E.weather === 'fog' ? 1 : 0, dayB = curve(h, SING) * (1 - .8 * rain) * (1 - .4 * fog), busy = curve(h, BUSY);
    lev(town, busy * (.20 + .42 * p.centre) * (1 - .35 * Math.max(p.park, 0)) * (1 - .3 * fog), .5); lev(birds, dayB * (.07 + .22 * p.park + .06 * (1 - p.centre)), .5); lev(park, dayB * (.10 + .45 * p.park), .5); lev(weir, p.weir > 0 ? .75 * p.weir ** 1.6 : 0, .4); if (p.weir > 0 && weirPan.pan) { const dx = p.weirAt[0] - L.x, dy = p.weirAt[1] - L.y, d = Math.hypot(dx, dy) || 1; set(weirPan.pan, (dx * L.rx + dy * L.ry) / d * .7, .2); }
    lev(school, curve(h, KIDS) * (1 - .9 * rain) * smooth(0, .7, p.school) * .42, .5); lev(rainOut, rain ** .8 * .62, .5); lev(rainIn, S.ins * rain ** .8 * .50, .5);
    S.gustT -= dt; if (S.gustT <= 0) { S.gustT = 2 + 5 * R(); S.gust = (.25 + .75 * R() ** 2) * (E.weather === 'rain' ? 1 : E.weather === 'overcast' || E.weather === 'drizzle' ? .6 : fog ? .1 : .4); } lev(gust, S.gust * .40, 1.4);
    const ab = ctx.state.shift?.aboard ?? ctx.mods.people?.aboard?.length ?? 10; S.murmur = damp(S.murmur, clamp((typeof ab === 'number' ? ab : 10) / 55, 0, 1) ** .7 * (.7 + .3 * Math.sin(ctx.time * .21) * Math.sin(ctx.time * .083 + 1)), 1, dt); S.gasp = damp(S.gasp || 0, 0, 1.2, dt); lev(murmur, S.ins * (S.murmur * .34 + S.gasp * .35), .15);
    // things that happen now and then
    const N = S.next, ev = (k, f) => { N[k] -= dt; if (N[k] <= 0) N[k] = f(); }, far = (g0) => ({ to: 'town', pan: R() * 1.6 - .8, vary: .08, g: g0 * (.45 + .55 * R()) }), day = curve(h, SING), dry = rain < .3;
    ev('parakeet', () => { if (day > .1 && dry) { const n = 1 + (R() * 3.4 | 0), pn = R() * 1.6 - .8; for (let i = 0; i < n; i++) play('parakeet' + (R() * 3 | 0), { ...far(.22 + .2 * p.park), pan: clamp(pn + (i / n) * .7, -1, 1), in: i * .55 + R() * .4 }); } return 14 + R() * 45 * (1.2 - p.park); });
    ev('crow', () => { if (day > .1) play('crow', far(.20)); return 30 + R() * 70; }); ev('pigeon', () => { if (day > .2 && dry) play('pigeon', far(.20)); return 22 + R() * 50; }); ev('duck', () => { if (p.river < 120 && day > .05) play('duck', far(.26 * (1 - p.river / 140))); return 12 + R() * 25; });
    ev('dog', () => { if (dry && h > 6.5 && h < 22) play('dog', far(.13)); return 50 + R() * 100; }); ev('siren', () => { play('siren', { ...far(.14), vary: .02 }); return 200 + R() * 260; });
    ev('train', () => { if (p.station > 0 && h > 5.2) { play('train', { ...far(.2 + .5 * p.station), g: .15 + .5 * p.station, vary: .06 }); return 90 + R() * 120; } return 20; }); ev('plane', () => { if (h > 4.8 && h < 23.3) { play('plane', { to: 'town', g: .20 + .14 * R(), pan: R() * .8 - .4, vary: .1 }); return 95 + R() * 90; } return 60; });
  }
  let t20 = 0, slow = 0;
  function update(dt) {
    if (ac.state === 'closed') return; const ph = ctx.phase, live = ph === 'drive' || ph === 'title' && !!ctx.watch, on = ph === 'drive' || ph === 'title' || ph === 'menu' || ph === 'report'; dt = Math.min(dt, .1);
    listen(dt); S.ins = damp(S.ins, inside() ? 1 : 0, 9, dt); t20 += dt; if (t20 < .03) return; dt = t20; t20 = 0;
    // levels by place in the game
    set(master.gain, V.volume, .08); set(world.gain, !on ? 0 : live ? 1 : ph === 'report' ? .22 : .30, ph === 'paused' ? .06 : .35); set(engBus.gain, V.engine * 1.15, .1); set(fxBus.gain, .5 + .5 * Math.max(V.engine, V.ambience), .1); set(ambBus.gain, V.ambience * 1.15, .1); set(musicBus.gain, V.music * (live ? 0 : ph === 'paused' ? .22 : ph === 'report' ? .75 : .7), live ? .7 : .4);
    set(duck.gain, S.duckTo ?? 1, (S.duckTo ?? 1) < 1 ? .09 : .35);
    const music = live || ph === 'boot' ? null : ph === 'report' ? 'report' : 'title'; for (const k in tune) lev(tune[k], k === music ? 1 : 0, .6);
    // perspective
    const i = S.ins, o = 1 - i, near = 1 / (1 + (L.d / 13) ** 1.35), door = Math.max(B.doors || 0, 0); set(inG.gain, i * .95); set(inS.gain, i * .13); set(outG.gain, o * near * 2.5); set(outS.gain, o * .16 * Math.sqrt(near)); set(outLP.frequency, clamp(14000 / (1 + L.d / 16), 900, 11000)); set(outPan.pan, o * (L.pan || 0), .08);
    set(rInG.gain, i * .55); set(rOutG.gain, o * near * 1.9); set(bInG.gain, i * .8); set(bOutG.gain, o * near * 2.2); set(bPan.pan, o * (L.bpan || 0), .08); set(bInLP.frequency, 4200 + 4000 * door); set(cab.gain, i + o * .07 * near); set(cabS.gain, .28 * i); set(townG.gain, lerp(1, .42 + .40 * door, i)); set(townLP.frequency, lerp(12000, 1700 + 7000 * door, i), .15); set(inLP.frequency, 1000 + 700 * S.load + 900 * door, .1);
    if (ph === 'boot') return;
    if (ph !== 'paused') { engine(dt, live); running(dt, live); controls(dt, live); contact(dt, live); traffic(dt); ambience(dt, live); } else { lev(horn, 0, .03); lev(rub, 0, .03); }
    slow += dt; if (slow > 1) { slow = 0; for (const L of loops) if (L.big) { if (L.lvl < .0015 && L.src) { if (++L.idle > 5) { stop(L); L.idle = 0; bank.drop(L.name); } } else L.idle = 0; } }
  }
  const api = { update, play, played, side, scrape, alarm, clear() { Z.on = false; for (const a of alarms) a.on = false; }, S, V, L, loops, nodes: { master, duck, world }, stopStart: true, duck(v) { S.duckTo = v; }, gasp(x = 1) { S.gasp = Math.max(S.gasp || 0, x); }, setVolumes(o) { Object.assign(V, o); } };
  return api;
}
