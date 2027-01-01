/* Everyone on foot and on board: pedestrians, passengers, the driver's hands, scripted figures and animals.
   API: spawnWaiting(stop, n), board(stop, cb), alight(n, cb), aboard, actor(kind, opts), obstaclesNear(x, y, r), stats. */
import * as THREE from 'three';
import { Rig, HEAD } from './people_rig.js';
import { pose, propMatrix, figureMatrix, setArm, BAGS } from './people_pose.js';
import { gzJson } from '../core/data.js';
import { clamp, damp, rng, wrapAngle } from '../core/geo.js';
import { Crowd } from './people_crowd.js';
import { Riders } from './people_bus.js';
import { Actors } from './people_actors.js';
import { BEASTS } from './people_animals.js';
import { Driver } from './people_driver.js';
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }, C = h => [lin(h >> 16), lin(h >> 8 & 255), lin(h & 255)];
const L = (...a) => a.map(C);
/* Cloth: the grading deepens colours in the shade, so dyes go in a quarter greyer. Black, navy and grey are listed more often, as most coats in the photographs of these streets are. */
const D = (...a) => a.map(h => { const c = C(h), y = c[0] * .2126 + c[1] * .7152 + c[2] * .0722; return c.map(v => y + (v - y) * .74); });
export const PAL = {
  puffer: D(0x17191d, 0x17191d, 0x1b1d20, 0x1d2430, 0x1d2430, 0x2b3038, 0x33352f, 0x2b3a2e, 0x3d2426, 0x6b5a3c, 0x5d6166, 0x23384f), coat: D(0x1b1c1f, 0x23262b, 0x1b2130, 0x1b2130, 0x3d3f42, 0x5b4a38, 0x8a7355), wool: D(0x1f2024, 0x2a2c31, 0x2a2c31, 0x27303e, 0x8c6f4e, 0x6d6a64, 0xa89880, 0x4a2830, 0x4c4d50),
  hoodie: D(0x55595d, 0x20242a, 0x20242a, 0x2a3342, 0x77787a, 0x31445c, 0x4a2c30, 0x3c4a3c), hivis: L(0x23262b), field: D(0x4d4a34, 0x3b3630, 0x5a4a36, 0x34393a), gilet: D(0x232c3b, 0x2f3b2e, 0x3a3230), parka: D(0x3f4433, 0x1f2836, 0x1f2836, 0x26282b, 0x26282b, 0x5c5140, 0x46525a), sport: D(0x1f5a78, 0x8c2f55, 0x2b2e33, 0x4b6b2e),
  rain: D(0xa5842c, 0x27405a, 0x27405a, 0x6a2f2c, 0x30483e), old: D(0x6a5c48, 0x4a5262, 0x74686a, 0x3c4a40, 0x5c3a40, 0x8a8272), school: L(0x23252a), rower: L(0x1c2c4a), fan: L(0x23382c, 0x20242a, 0x1f3a5c), ghost: L(0xb9bcc4), kid: L(0xb5382c, 0x2c6ea0, 0xc79a28, 0x7a4a9a, 0x3a8a5a),
  denim: D(0x3a4a62, 0x2a3446, 0x2a3446, 0x1c2230, 0x1c2230, 0x1b1c20, 0x56657c), suit: L(0x25272c, 0x2c3140, 0x3a3a3c), work: L(0x2a2d33, 0x3c3a34), chino: D(0x7a6a50, 0x4a463c, 0x363c48, 0x5e5a50), tights: L(0x17181b, 0x1f2028, 0x2c2024), dark: L(0x17181b, 0x1d2129, 0x25262a), schoolb: L(0x303338), navy: L(0x141c30),
  accent: D(0x24262a, 0x24262a, 0x55575a, 0x8a8a86, 0x7a2430, 0x2c3a50, 0x8f7a50, 0x3c4a40, 0x5a4650), bag: D(0x1e2126, 0x3a2c22, 0x2d3d52, 0x4c4f38, 0x6a2f2f, 0x70604a), shoe: L(0x2a1d15, 0x17181a, 0x3c2a1c), trainer: L(0xa9a9a4, 0x9b9c9b, 0x7d8286, 0x26272a, 0x26272a, 0x323c4c), shopper: L(0xd9641c, 0xd9641c, 0xb08a5c, 0xc9c7bd, 0x2f6b46, 0x24262a, 0x8b2a34, 0x2c4f86),
  hair: L(0x2a1c12, 0x3b2818, 0x5a3d22, 0x14100d, 0x7a5a34, 0x9a7a4a), dark_hair: L(0x0b0908, 0x120d0b, 0x1a120d), grey: L(0x8a8884, 0xb4b2ae, 0x6c6a66),
};
/* About one in five wears a colour that shows from across the road: a coat, or else the scarf. */
const COLOURED = new Set(['puffer', 'coat', 'wool', 'parka', 'hoodie']), COAT = L(0x1b2f55, 0x1b2f55, 0x1f4c38, 0x1f4c38, 0x641f2e, 0x641f2e, 0x2a5a72), RAIN = L(0xcf9e1c, 0xb23a2a, 0x2a6a9a), SCARF = L(0xb98a26, 0xb98a26, 0x7c2234, 0x2a5688, 0x2c6448);
const TRAINERS = new Set(['puffer_m', 'parka_m', 'puffer_w', 'parka_w', 'rower_m', 'fan_m']), DARK = new Set(['hoodie_m', 'puffer_w', 'parka_m', 'parka_w', 'knit_m', 'field_m', 'office_w', 'hoodie_w', 'pupil_g']);
const ADULT = ['puffer_m', 'suit_m', 'hoodie_m', 'hivis_m', 'field_m', 'gilet_m', 'parka_m', 'knit_m', 'coat_w', 'puffer_w', 'parka_w', 'office_w', 'rain_w', 'hoodie_w'], OLD = ['old_m', 'old_w', 'old_w2'], PUPIL = ['pupil_b', 'pupil_g'];
const GAIT = { m: ['walk_a', 'walk_b', 'walk_c'], f: ['walk_b', 'walk_c', 'walk_d'] }, IDLE = ['idle_a', 'idle_b', 'idle_c', 'idle_d', 'idle_e'];

export async function create(ctx) {
  const rig = await new Rig(ctx, 210).load(), R = rng(ctx.q.has('seed') ? +ctx.q.get('seed') : 20251104), pick = a => a[R() * a.length | 0], ready = a => rig.late.size ? a.filter(n => !rig.late.has(n)) : a, people = new Set(), byId = new Map(); let nid = 1;
  const eye = new THREE.Vector3(), m = new THREE.Matrix4(), pm = new THREE.Matrix4(), fr = new THREE.Frustum(), vp = new THREE.Matrix4(), sph = new THREE.Sphere();
  const W = {
    ctx, rig, R, pick, ready, people, BAGS, SHOPPER: PAL.shopper, ADULT, OLD, PUPIL, IDLE,
    z(x, y, water) { const g = ctx.mods.ground; if (g && g.surface) { const q = g.surface(x, y, W._s ||= {}); if (q && Number.isFinite(q.z)) return q.z; } const h = ctx.data.height(x, y); return Number.isFinite(h) ? h + (water ? 0 : .12) : 0; },
    water(x, y) { const g = ctx.mods.ground; return !!(g && g.surface) && g.surface(x, y, W._s ||= {}).kind === 'water'; },
    foot(x, y) { if (!W.water(x, y)) return W.z(x, y); const h = ctx.data.height(x, y); return Number.isFinite(h) ? h + .12 : 0; },      // for people on foot: the deck of a bridge, never the river under it
    road(x, y) { const g = ctx.mods.ground; if (!g || !g.surface) return false; const q = g.surface(x, y, W._s ||= {}); return q.kind === 'road'; },
    blocked(x, y) { const b = ctx.mods.buildings; return !!(b && b.blockedAt && b.blockedAt(x, y)); },
    hour: () => ((ctx.state.env.hour % 24) + 24) % 24, rain: () => ctx.state.env.rain || 0,
    chooseVariant() { const h = W.hour(), school = h > 15 && h < 16.4 || h > 7.9 && h < 8.8, r = R(); if (school && r < .42) return pick(ready(PUPIL)); if (r > .9 && h > 8.5 && h < 19) return pick(ready(OLD)); return pick(ready(ADULT)); },
    make(name, o = {}) {
      name ||= W.chooseVariant(); let f = rig.add(name); if (!f) { if (!rig.free.length) return null; f = rig.add('puffer_m') || rig.add(rig.names[0]); if (!f) return null; }
      const e = f.v.meta, P = PAL, cols = { hair: pick(e.old ? P.grey : DARK.has(name) ? P.dark_hair : P.hair), top: pick(P[e.pal] || P.coat), bot: pick(P[e.bot === 'school' ? 'schoolb' : e.bot] || P.dark), acc: e.pal === 'gilet' ? pick(L(0x6a7480, 0xa8a090, 0x4a3038)) : e.kid ? P.schoolb[0] : pick(P.accent), bag: pick(P.bag), shoe: e.smart ? P.shoe[1] : pick(TRAINERS.has(name) ? P.trainer : P.shoe) }; if (!e.animal) { const k = .84 + R() * .26, w = (R() - .5) * .07; cols.skin = [k * (1 + w), k, k * (1 - w)]; }   // no two faces quite the same shade
      if (!e.animal && !e.kid) { const u = R(); if (e.pal === 'rain') { if (u < .4) cols.top = pick(RAIN); } else if (COLOURED.has(e.pal)) { if (u < .13) cols.top = pick(COAT); else if (u < .21) cols.acc = pick(SCARF); } } if (o.cols) for (const c in o.cols) cols[c] = C(o.cols[c]); rig.colour(f, cols);
      const p = { id: nid++, f, kind: 'person', name, meta: e, x: 0, y: 0, z: 0, h: 0, sp: 0, v: 0, mv: 0, sit: 0, it: R() * 9, idle: pick(IDLE), gait: e.old ? 'walk_old' : pick(GAIT[e.sex || 'm'] || GAIT.m), seed: R() * 99, arms: [{ name: null, want: null, w: 0 }, { name: null, want: null, w: 0 }], props: [], scale: (o.scale || 1) * (.965 + R() * .07), stickLen: 1, role: 'free', age: 0, fade: 0, acc: 0 };
      if (e.animal) { p.animal = BEASTS[name]; p.idle = null; } const c = rig.clips[p.gait]; p.pace = c ? c.stride * f.v.leg / c.dur * (.93 + R() * .16) * p.scale : 1.3; if (e.old) p.pace = Math.max(.62, p.pace); f.ph = R(); people.add(p); byId.set(p.id, p); return p;
    },
    give(p, kind, side, arm = kind, col) { const n = { oarup: 'oar', umbrella_shut: 'umbrella_shut' }[kind] || kind, f = rig.add('prop_' + n); if (!f) return null; const q = { f, kind, side }; if (col) rig.colour(f, { acc: col }); rig.rigid(f); p.props.push(q); if (arm) setArm(p, side, arm); return q; },
    take(p, kind) { p.props = p.props.filter(q => { if (kind && q.kind !== kind) return true; rig.remove(q.f); return false; }); },
    remove(p) { if (!p || p.gone) return; p.gone = true; W.take(p); rig.remove(p.f); people.delete(p); byId.delete(p.id); if (p.onGone) try { p.onGone(); } catch (e) { ctx.warn('people gone', e); } },
    seen(x, y, z, r = 1.2) { sph.center.set(x, z + .9, -y); sph.radius = r; return fr.intersectsSphere(sph); },
    /* world <-> bus body space */
    body() { const b = ctx.mods.bus; return b && (b.body || b.root && b.root.body || b.root) || null; }, setArm, clamp, damp, wrapAngle,
  };
  ctx.camera.updateMatrixWorld(); fr.setFromProjectionMatrix(vp.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse));
  const riders = new Riders(W), actors = new Actors(W, riders), driver = new Driver(W); let paths = null; try { paths = await gzJson('assets/people/paths.json.gz'); } catch (e) { ctx.warn('people paths', e); } const crowd = new Crowd(W, paths, riders, await gzJson('assets/furniture/works.json.gz').catch(() => null));
  W.crowd = crowd; W.riders = riders; W.actors = actors;
  const inv = new THREE.Matrix4(), v3 = new THREE.Vector3();
  function draw(p, dt, time) {
    const f = p.f, B = p.inside ? W.body() : null; let d, vis; p.age += dt;
    if (p.inside && !B) { rig.hide(f); for (const q of p.props) rig.hide(q.f); return; }
    if (B) { v3.set(p.bx, p.by, p.bz).applyMatrix4(B.matrixWorld); sph.center.copy(v3); sph.center.y += .9; } else { v3.set(p.x, p.z, -p.y); sph.center.copy(v3); sph.center.y += .9; }
    d = v3.distanceTo(eye); sph.radius = 2.2; vis = d < 230 && (fr.intersectsSphere(sph) || p.inside || d < 22);
    if (!vis || p.hidden) { rig.hide(f); for (const q of p.props) rig.hide(q.f); p.acc += dt; p.mv = p.sp ? 1 : 0; return; }
    p.acc += dt; const near = d < 7 ? 0 : d < (ctx.quality.tier > 1 ? 34 : 26) ? 1 : 2, every = near === 2 ? d > 90 ? 4 : 2 : p.inside && ctx.state.bus.cam === 'cab' && !fr.intersectsSphere(sph) ? 3 : 1;
    if (p.gawk) { const G = p.gawk; if ((G.wait -= p.acc) <= 0) { const a = wrapAngle(Math.atan2(G.y - p.y, G.x - p.x) - p.h); p.look = { x: Math.cos(a), z: -Math.sin(a) }; if (!p.seat && (p.role === 'stand' || p.role === 'walk' && G.stop) && Math.abs(a) > .7) p.h = wrapAngle(p.h + clamp(a, -3 * p.acc, 3 * p.acc)); if ((G.t -= p.acc) < 0) { p.gawk = null; p.look = null; } } }
    if (!p.posed || (W.frame + p.id) % every === 0) { if (p.animal) p.animal.pose(rig, p, p.acc, time); else pose(rig, p, Math.min(.15, p.acc), time); p.acc = 0; p.posed = true; }
    /* nobody's face in the passenger's: from the seat, whoever comes closer than an arm fades out; measured to the line from knee to crown */
    let al = p.alpha ?? 1; if (B && ctx.state.bus.cam === 'seat') { const y = clamp(eye.y, v3.y + .4, v3.y + 1.7 * (p.scale || 1)), c = Math.hypot(eye.x - v3.x, eye.y - y, eye.z - v3.z); al *= clamp((c - .62) / .3, 0, 1); if (al < .02) { rig.hide(f); for (const q of p.props) rig.hide(q.f); return; } }
    if (f.fade !== al || f.glow !== (p.glow || 0)) { f.fade = al; f.glow = p.glow || 0; rig.fx(f); rig.dirty = true; }
    const lod = p.inside && p.by > 1.6 ? Math.max(1, near) : near; if (B) figureMatrix(p.bx, p.by, p.bz, p.bh, m); else figureMatrix(p.x, p.z, -p.y, p.h, m); if (p.scale !== 1) m.scale(v3.set(p.scale, p.scale, p.scale)); rig.place(f, m, p.lod ?? lod, !!B); p.dist = d;
    for (const q of p.props) { if (al < .5 && B || d > 60 && q.kind !== 'umbrella' && q.kind !== 'oar') { rig.hide(q.f); continue; } if (q.pose) { if (!q.pose(pm, p, q)) { rig.hide(q.f); continue; } rig.place(q.f, pm, near, !!B); continue; } propMatrix(rig, f, q.side, q.kind, pm); pm.premultiply(m); rig.place(q.f, pm, near, !!B); }
  }
  /* moved aside by the bus; says how much it could not take */
  const shove = (p, dx, dy) => { const d = Math.hypot(dx, dy); if (!(d > 0) || p.inside) return 0; const k = Math.min(1, .5 / d); if (W.blocked(p.x + dx * k, p.y + dy * k)) return d; p.x += dx * k; p.y += dy * k; return d * (1 - k); };
  ctx.on('collision', e => { try { if (!e) return; const o = e.obstacle, b = ctx.state.bus, x = e.x ?? o?.x ?? b.x + Math.cos(b.h) * 5.4, y = e.y ?? o?.y ?? b.y + Math.sin(b.h) * 5.4; let who = null; if (/^person/.test(e.kind || '') && o) { for (const p of people) if ('p' + p.id === o.id) who = p; if (who) crowd.hit(who, e); } crowd.gasp(x, y, who); if (!who) riders.jolt(e); } catch (q) { ctx.warn('people collision', q); } });
  /* the driver has waited for these long enough: off the road, all of them */
  ctx.on('road:clear', e => { try { const s = new Set((e?.people || []).map(o => o.id)), b = ctx.state.bus; for (const p of people) if (s.has('p' + p.id) && !p.flee && !p.fall) { if (p.owner) p.heel = 20; else if (!p.scripted) p.flee = crowd.refuge(p, b) || crowd.aside(p, b); } } catch (q) { ctx.warn('people clear', q); } });
  ctx.on('kerb', e => { try { riders.jolt({ impulse: 1500 * Math.min(3, Math.abs(e?.speed || 1)) }); } catch (q) { ctx.warn('people kerb', q); } });
  const api = {
    name: 'people', rig, W, people, crowd, riders, actors, driver, stats: { ms: 0, n: 0 },
    spawnWaiting: (i, n) => riders.spawnWaiting(i, n), board: (i, cb) => riders.board(i, cb), alight: (n, cb) => riders.alight(n, cb), get aboard() { return riders.aboard; }, actor: (k, o) => actors.make(k, o || {}),
    obstaclesNear(x, y, r) { const o = []; for (const p of people) if (!p.inside && !p.air && !p.ghostly && !p.thru && p.role !== 'queue' && !(p.owner && (p.owner.role === 'queue' || p.owner.inside)) && !W.riders.leaving.has(p) && Math.abs(p.x - x) < r && Math.abs(p.y - y) < r) { const q = p.obs ||= { id: 'p' + p.id, len: p.animal ? p.animal.len || .6 : .45, wid: p.animal ? p.animal.wid || .4 : .5, kind: p.animal ? 'person-' + p.kind : 'person', mass: p.animal ? p.animal.mass || ((p.animal.len || .6) > 1.2 ? 150 : 15) : p.meta.kid ? 35 : 75, x: 0, y: 0, h: 0, v: 0, hit: c => crowd.hit(p, c || {}), push: (dx, dy) => shove(p, dx, dy) }; q.x = p.x; q.y = p.y; q.h = p.sp < 0 ? p.h + Math.PI : p.mh ?? p.h; q.v = p.gt > 1.2 ? 0 : Math.abs(p.v || 0); o.push(q); } return o; },   // one lasting object per person, brought up to date when asked for
    update(dt, time) {
      const t0 = performance.now(); W.frame = (W.frame || 0) + 1; const live = ctx.phase === 'title' || ctx.phase === 'menu' || ctx.phase === 'drive', B = W.body(); if (B) B.updateWorldMatrix(true, false);
      const cam = ctx.camera; cam.updateMatrixWorld(); fr.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); eye.setFromMatrixPosition(cam.matrixWorld); W.eye = eye; W.inv = B ? inv.copy(B.matrixWorld).invert() : null;
      if (live) for (const [n, f] of STEP) try { f(dt, time); } catch (e) { ctx.warn('people ' + n, e); }
      { const e = ctx.state.env; rig.U.uSaloon.value = .62 * Math.max(e.night || 0, e.weather === 'fog' || e.weather === 'rain' ? .35 : 0); }          // as the saloon walls are lit (model.js)
      rig.begin(); try { driver.show(); } catch (e) { ctx.warn('driver', e); } const st = live ? dt : 0; for (const p of people) try { draw(p, st, time); } catch (e) { ctx.warn('people draw', e); }
      try { driver.update(dt, time); } catch (e) { ctx.warn('driver', e); }
      rig.end(); const ms = performance.now() - t0; api.stats.ms += (ms - api.stats.ms) * .05; api.stats.n = people.size;
    },
  };
  const STEP = [['riders', (d, t) => riders.update(d, t)], ['actors', (d, t) => actors.update(d, t)], ['crowd', (d, t) => crowd.update(d, t)]];
  if (ctx.q.has('figs')) (await import('./people_debug.js')).lineup(W, ctx.q);
  return api;
}
