/* Moving and parked vehicles. The driving is in traffic_sim.js, the models and materials in cars.js; this file spawns, streams, lights and draws them. */
import * as THREE from 'three';
import { gltf } from '../core/assets.js';
import { CELL, clamp, damp, hash2, rng, wrapAngle } from '../core/geo.js';
import { createFleet, pickPaint, PLATES, INST } from './cars.js';
import { Bodies } from './traffic_phys.js';
import { Sim, Hash, overlap, KINDS, clearOfLanes } from './traffic_sim.js';

const HOURS = [.10, .07, .06, .06, .09, .22, .5, .85, 1, .85, .75, .75, .8, .8, .85, 1, 1, 1, .95, .75, .55, .42, .32, .2];     // demand by hour
const PARK = [['hatch', 21], ['supermini', 19], ['suvs', 16], ['suvl', 11], ['estate', 8], ['saloon', 7], ['evx', 10], ['van', 5], ['taxi', 1.2], ['tipper', .9]];
const WHITE = { van: .72, delivery: 1, tipper: .7, lorry: 1 };
const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), S0 = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), FR = new THREE.Frustum(), SP = new THREE.Sphere();

export async function create(ctx) {
  const fleet = await createFleet(ctx, 460), kindOf = {}, dims = {}; ctx.scene.add(fleet.group);
  fleet.models.forEach((m, i) => { kindOf[m.name] = i; dims[m.name] = { len: m.len, wid: m.wid, ht: m.ht, wb: m.axles[0] - m.axles[1], R: m.R, mid: (m.axles[0] + m.axles[1]) / 2, ax: m.axles, ty: m.tracky ? m.tracky[0] : m.wid / 2 - .17 }; });
  dims.bus = { len: 10.9, wid: 2.55, ht: 4.3, wb: 5.6, R: .48, mid: 0 };
  const height = ctx.data.height, B = ctx.state.bus, net = () => ctx.mods.net, tier = () => clamp(ctx.quality.tier | 0, 0, 2);
  const ground = (x, y) => { const g = ctx.mods.ground; if (g && g.surface) { const s = g.surface(x, y); if (s && s.kind === 'deck') return s.z; } return height(x, y); };
  const blocks = new Set(), statics = new Hash(), scripted = new Set(), cells = new Map(); let sim = null, route = null, busOb = null, busT = 0, stopX = 1e9, stopY = 0, parkedNear = [], seed = 1;

  // ---- the player's bus as others see it
  const busBox = { id: 'bus', kind: 'bus', x: 0, y: 0, h: 0, len: 10.9, wid: 2.55, v: 0, parked: false };
  function busState(dt) {
    const d = ctx.mods.bus && ctx.mods.bus.dims, L = busBox.len = d && d.length || 10.9, fo = L / 2 - (d ? (d.wheelbase || 5.8) / 2 + (d.frontOverhang || 2.6) : 5.4) ; busBox.wid = d && d.width || 2.55;
    const off = -fo; busBox.mid = off; busBox.rx = B.x; busBox.ry = B.y; busBox.s = B.s; busBox.lock = B.lock || 0; busBox.idle = Math.abs(B.v) < .3 ? busT : 0; busBox.h = B.h; busBox.x = B.x + Math.cos(B.h) * off; busBox.y = B.y + Math.sin(B.h) * off; busBox.v = B.v;
    busT = Math.abs(B.v) < .3 ? busT + dt : 0; busBox.out = !!B.out; busBox.ind = B.ind || 0; busBox.holdS = B.holdS ?? null; busBox.mergeS = B.mergeS ?? null; { const w = ctx.mods.drive?.want; busBox.waitsFor = w && w.who && w.who.o && /^(blocked|oncoming|squeeze)$/.test(w.why) ? w.who.o.id : null; } busBox.serving = B.doors > .05 || !!B.handbrake || B.ind === 1 && !!(ctx.data.routes[B.route || ctx.state.shift?.route?.id]?.stops || []).some(q => Math.abs(q.s - B.s) < 7); busBox.atStop = B.doors > .05 || B.ind === 1 || B.handbrake || busT > 9; if (Math.abs(B.v) < .3 && (B.doors > .05 || B.ind === 1)) { stopX = B.x; stopY = B.y; } busBox.pullOut = B.ind === -1 && B.v < 2.5 && B.doors < .5 && (B.x - stopX) ** 2 + (B.y - stopY) ** 2 < 225; busOb = busBox;      // pulling out only where it has just stood: indicating right to turn is no pulling out, and made everybody wait for good
  }
  const ahead = []; function busAhead() {                              // where the bus will be, for people judging gaps
    ahead.length = 0; const c = Math.cos(B.h), s = Math.sin(B.h); for (let u = -5; u <= 5.4; u += 2.4) ahead.push({ x: B.x + c * u, y: B.y + s * u, t: 0 }); const r = route && ctx.data.routes[route]; if (B.v < .6) return ahead;
    if (r && Math.abs(B.off || 0) < 4) for (let t = .4; t <= 4.4; t += .4) { const p = r.drive.at(B.s + 5.4 + B.v * t); ahead.push({ x: p.x, y: p.y, t }); } else for (let t = .4; t < 3; t += .4) ahead.push({ x: B.x + c * (5.4 + B.v * t), y: B.y + s * (5.4 + B.v * t), t }); return ahead;
  }
  ctx.on('bus:placed', e => { const same = !e.route || e.route === route; route = e.route || route; busT = 0; if (!(ctx.state.keep && same)) settleAround(); });      // keep: a player put back in lane on the same route: the street stays as it is
  ctx.on('shift:start', e => { route = e.shift && e.shift.route || route; });

  // ---- being hit (traffic_phys.js moves them, this keeps the books)
  const solid = (x, y) => { const b = ctx.mods.buildings; return !!(b && b.blockedAt && b.blockedAt(x, y)); }, _q = [];
  const body = new Bodies({ solid, wet: () => ctx.state.env.wet || 0,
    near: (x, y, r) => { const o = statics.near(x, y, r, []); if (sim) for (const v of sim.v) if ((v.x - x) ** 2 + (v.y - y) ** 2 < (r + v.len / 2) ** 2) o.push(v); for (const v of blocks) if ((v.x - x) ** 2 + (v.y - y) ** 2 < (r + v.len / 2) ** 2) o.push(v); return o; },
    start: o => { o.shunted = 0; if (o.parked) o.dirty = true; else if (!o.block && sim) { sim.drop(o); o.tk = o.shift = o.sq = o.ghost = null; o.rev = 0; o.ind = 0; } o.brake = true; o.lit = o.lit || false; },
    moved: o => { if (o.parked) { if (o.cell !== cellKey(o)) { statics.del(o, o.cell); statics.add(o); o.cell = cellKey(o); } o.dirty = true; } },
    struck: (o, sev) => { o.sev = Math.max(o.sev || 0, sev); if (o.parked) { if (sev > .5 && !o.alarm && hash2(o.id.length * 97 + (o.x * 10 | 0), o.y * 10 | 0) % 100 < 30) { o.alarm = 1; o.alarmT = 18; alarmSet.add(o); ctx.emit('alarm', { x: o.x, y: o.y, on: true, id: o.id }); } } else if (!o.two && !(o.honkT > time)) { o.honkT = time + 4; o.honkAt = time + .5 + Math.min(1, sev * .2); } },
    rest: (o, sev) => { if (o.parked || o.block) { if (o.parked) poseParked(o); return; } o.hold = true; o.v = 0; o.still = 0; o.shunted = 1; o.restT = 0; o.waitFor = o.two ? 7 : sev < .7 ? 5 : 20 + sev * 2; if (!o.two) { o.hz = true; o.ind = 2; } } });
  const cellKey = o => Math.floor(o.x / 24) * 4096 + Math.floor(o.y / 24);
  function afterHits(dt) {                                             // alarms run down; the shunted go on their way once nobody is looking, or if they are still straight in their lane
    body.step(dt); for (const o of alarmed()) { o.alarmT -= dt; if (o.alarmT <= 0) { o.alarm = 0; alarmSet.delete(o); ctx.emit('alarm', { x: o.x, y: o.y, on: false, id: o.id }); } }
    if (!sim) return; for (const v of [...sim.v]) {
      if (v.honkAt && time > v.honkAt) { v.honkAt = 0; ctx.emit('honk', { x: v.x, y: v.y, id: v.id, angry: true }); ctx.emit('sfx', { name: 'honk', x: v.x, y: v.y }); }
      if (!v.shunted || v.phys) continue; v.restT += dt; if (v.restT < v.waitFor) continue; const at = net().laneAt(v.x, v.y, v.h, 3), out = Math.hypot(v.x - B.x, v.y - B.y) > 45 && hidden(v);
      if (at && at.lane.kind === 'road' && Math.abs(at.off) < 2 && Math.abs(wrapAngle(at.lane.line.smoothHeading(at.s) - v.h)) < (v.two ? .6 : .3) && at.lane.line.length - at.s > 6 && !(busOb && busOb.v > .5 && Math.hypot(v.x - B.x, v.y - B.y) < 30)) { Object.assign(v, { lane: at.lane, s: at.s, path: [], hist: [], lat: at.off, latR: at.off, latT: v.bias, claim: null, hold: false, shunted: 0, hz: false, ind: 0, still: 0, stuck: 0, turnIn: wrapAngle(v.h - at.lane.line.smoothHeading(at.s)), sev: 0 }); if (!v.two) v.lean = 0; at.lane._cap || 0; sim.extend(v); }
      else if (out) { dropMesh(v); sim.remove(v); } else v.waitFor = v.restT + 3;
    }
  }
  const alarmSet = new Set(), alarmed = () => { return alarmSet; };

  // ---- looks
  const lookOf = (kind, r) => { if (WHITE[kind] && r() < WHITE[kind]) return [0, 0xe4e5e2, 0]; if (kind === 'taxi') return r() < .82 ? [0, 0x0d0e10, 0] : pickPaint(r()); if (kind === 'moped') return [[0, 0xb8171b, 0], [0, 0x16181a, 0], [0, 0xe4e5e2, 0]][r() * 3 | 0]; return pickPaint(r()); };
  function dress(o, r) { const c = lookOf(o.kind, r); o.paint = c[1]; o.metal = c[2]; o.plate = r() * PLATES | 0; o.dirt = .12 + r() * r() * .75; o.gpu = -1; o.lod = -1; o.phase = r() * 3; o.late = r(); }
  const show = o => { if (o.gpu < 0 && kindOf[o.kind] !== undefined) o.gpu = fleet.alloc(kindOf[o.kind], o.paint, o.metal, o.plate, o.dirt); return o.gpu >= 0; };
  const hide = o => { if (o.gpu >= 0) { fleet.release(o.gpu); o.gpu = -1; o.lod = -1; } };

  // ---- parked cars, by cell
  const letby = []; fetch('assets/cars/letby.json').then(r => r.ok ? r.json() : []).catch(() => []).then(a => letby.push(...a));      // where a cyclist can wait at the kerb: tools/cars_letby.py
  let bayP = null; const bays = () => bayP ||= fetch('assets/cars/bays.json').then(r => r.ok ? r.json() : []).catch(() => []).then(a => { const m = new Map(); for (const [x, y, h, len, , fixed, paint] of a) { const k = Math.floor(x / 250) + '_' + Math.floor(y / 250); if (!m.has(k)) m.set(k, []); m.get(k).push({ x, y, h, len, fixed, paint, kind: 'bay' }); } return m; });
  let drvP = null; const drives = () => drvP ||= fetch('assets/cars/drives.json').then(r => r.ok ? r.json() : []).catch(() => []).then(a => new Map(a.map(([x, y, m]) => [x + '_' + y, m])));      // driveway cars the net puts on the footway: tools/cars_drives.py
  const over = new Set();      // road works that are over: they go when nobody is looking, in the mirrors either
  const obj = { name: 'traffic',
    async loadCell(cx, cy, lod) {
      const N = net(); const g = new THREE.Object3D(); g.name = 'parked'; if (!N || !N.parking) return g; const DR = await drives(), slots = (await N.parking(cx, cy)).concat((await bays()).get(cx + '_' + cy) || []), list = []; slots.forEach((p, i) => {
        const mv = DR.get(Math.round(p.x * 10) + '_' + Math.round(p.y * 10)) || 0; if (mv === 99) return; const r = rng(hash2(Math.round(p.x * 10), Math.round(p.y * 10)) + 11); const fill = p.kind === 'drive' ? .62 : p.kind === 'bay' ? .8 : .78; if (r() > fill && !p.fixed) return;
        let t = r() * 99.1, kind = 'hatch'; for (const [k, w] of PARK) if ((t -= w) <= 0) { kind = k; break; } if (p.fixed && dims[p.fixed]) kind = p.fixed; const room = (p.len || 5) - .35; if (dims[kind].len > room) kind = dims.hatch.len <= room ? 'hatch' : dims.supermini.len <= room ? 'supermini' : null; if (!kind) return;
        const D = dims[kind], flip = r() < (p.kind === 'drive' ? .3 : .26) && !p.fixed ? Math.PI : 0, h = p.h + flip + (r() - .5) * .045, o = { id: 'p' + cx + '_' + cy + '_' + i, kind, x: p.x - Math.sin(p.h) * (r() - .5) * .14 + Math.cos(p.h) * (r() - .5) * Math.min(.5, room - D.len), y: p.y + Math.cos(p.h) * (r() - .5) * .14, h, len: D.len, wid: D.wid, v: 0, parked: true, off: p.kind === 'drive', steer: (r() - .5) * .5 * (r() < .3 ? 1 : .15) };
        o.x += Math.cos(p.h) * mv / 10; o.y += Math.sin(p.h) * mv / 10; dress(o, r); if (p.paint) { o.paint = p.paint; o.metal = 1; } body.adopt(o); if (list.some(q => overlap(q, o, .1))) return; if (busOb && overlap(busOb, o, 1) || p.kind !== 'drive' && !clearOfLanes(N, o)) return; list.push(o);
      });
      g.userData.list = list; g.visible = false; const old = cells.get(cx + '_' + cy); if (old) drop(old); cells.set(cx + '_' + cy, list); for (const o of list) { const k = moved.get(o.id); if (k) Object.assign(o, k); statics.add(o); o.cell = cellKey(o); poseParked(o); } return g;
    },
    unloadCell(cx, cy, g) { const l = g.userData.list, k = cx + '_' + cy; if (l && cells.get(k) === l) { drop(l); cells.delete(k); } },
  };
  const moved = new Map(), drop = l => { for (const o of l) { if (o.dirty) moved.set(o.id, { x: o.x, y: o.y, h: o.h, dent: o.dent, dirty: true }); o.dead = true; if (o.alarm) { alarmSet.delete(o); ctx.emit('alarm', { x: o.x, y: o.y, on: false, id: o.id }); } hide(o); statics.del(o, o.cell); } l.length = 0; };
  const matrixAt = (x, y, h, zf, zr, wb, z0) => { const p = Math.atan2(zf - zr, wb), c = Math.cos(p), s = Math.sin(p); X.set(Math.cos(h) * c, s, -Math.sin(h) * c); Z.set(Math.sin(h), 0, Math.cos(h)); Y.crossVectors(Z, X).normalize(); M4.makeBasis(X, Y, Z); M4.setPosition(x, z0, -y); return M4; };
  // on all four wheels: the ground under each, paving and gardens a kerb higher than the road. A wheel hard at the kerb counts as in the road. Until the ground is there, by the kind of place; set again as soon as it is.
  let seatN = 0; const seatS = {}, seatH = [0, 0, 0, 0];
  function poseParked(o) {
    const D = dims[o.kind], c = Math.cos(o.h), s = Math.sin(o.h), G = ctx.mods.ground, A = D.ax, w = D.ty; let sure = true;
    for (let i = 0; i < 4; i++) { const a = i < 2 ? A[0] : A[1], b = i & 1 ? -w : w, x = o.x + c * a - s * b, y = o.y + s * a + c * b, g = G && G.surface && G.surface(x, y, seatS); if (g && g.kind === 'deck') { seatH[i] = g.z; continue; } let up = o.off ? .12 : 0; if (!g || g.raw === undefined || g.raw < 0) sure = false; else { up = g.raw < 2 ? 0 : .12; if (up && !o.off) { const q = b * (1 - .4 / w); if (G.surface(o.x + c * a - s * q, o.y + s * a + c * q, seatS).raw < 2) up = 0; } } seatH[i] = height(x, y) + up; }
    const [fl, fr, rl, rr] = seatH, wb = A[0] - A[1], p = Math.atan2(fl + fr - rl - rr, 2 * wb), q = (fr + rr - fl - rl) / (4 * w), cp = Math.cos(p), sp = Math.sin(p); o.z = (fl + fr + rl + rr) / 4 - Math.tan(p) * (A[0] + A[1]) / 2; o.sure = sure;
    X.set(c * cp, sp, -s * cp); Z.set(s, q, c).normalize(); Y.crossVectors(Z, X).normalize(); Z.crossVectors(X, Y); M4.makeBasis(X, Y, Z); M4.setPosition(o.x, o.z, -o.y); o.m = M4.clone(); o.set = 0;
  }

  // ---- moving vehicles: the simulation and its surroundings
  const cam = new THREE.Vector3(), hidden = (v, r = 4) => { const dx = v.x - cam.x, dy = v.y + cam.z, d = Math.hypot(dx, dy); if (d > 260) return true; if (Math.hypot(v.x - B.x, v.y - B.y) < 40) return false; SP.center.set(v.x, (v.z || 0) + 1, -v.y); SP.radius = r; return d > 60 && !FR.intersectsSphere(SP) && !inMirror(v); };
  function inMirror(v) {                                              // the cones of the two door mirrors (bus/mirrors.js: left 60 m, right 75 m, 7.5 degrees outward), a little generous
    const C = Math.cos(B.h), S = Math.sin(B.h), dx = v.x - B.x, dy = v.y - B.y, back = 5.4 - (dx * C + dy * S), out = -dx * S + dy * C; if (back < 0 || back > 82) return false;
    return back < 66 && Math.abs(Math.atan2(out - 1.5, back) - .13) < .42 || Math.abs(Math.atan2(-out - 1.5, back) - .13) < .42;
  }
  const people = (x, y, r) => { const p = ctx.mods.people; if (!p || !p.obstaclesNear) return []; const a = p.obstaclesNear(x, y, r) || []; for (const o of a) { o.person = true; o.len ||= .5; o.wid ||= .5; } return a; };
  function start() { sim = new Sim({ letby, get routeId() { return route; }, net: net(), bus: () => busOb, busAhead, people, blocks, busBox, busStop: s => { const g = route && net().nextSignal && net().nextSignal(route, s + 3); return g && g.state !== 'g' && !(g.state === 'a' && B.v > 5) ? g.s - s - 6 : 1e9; }, parked: (x, y, r) => statics.near(x, y, r, _pk), emit: (n, d) => { ctx.emit(n, d); if (n === 'honk') ctx.emit('sfx', { name: 'honk', ...d }); }, hidden, get route() { return route && ctx.data.routes[route].drive; } }, dims); sim.onRemove = v => { hide(v); dropMesh(v); }; obj.sim = sim; }
  const _pk = [], target = () => { const h = ctx.state.env.hour, i = Math.floor(h) % 24, f = h - Math.floor(h); return Math.round([24, 34, 44][tier()] * (HOURS[i] * (1 - f) + HOURS[(i + 1) % 24] * f)); };
  const BUS_ONLY = new Set([8190, 8191]);      // the bus road at Hampton Court station: only buses start there
  function tryspawn(rMin, rMax, initial) {
    const N = net(), a = sim.R() * 7, r = rMin + sim.R() * (rMax - rMin), x = B.x + Math.cos(a) * r, y = B.y + Math.sin(a) * r, L = N.lanesNear(x, y, 30).filter(l => l.kind === 'road' && l.line.length > 14 && l.next.length); if (!L.length) return false;
    let sum = 0; const w = L.map(l => { const q = (l.route ? 6 : 1) * (l.cls <= 2 ? 3 : l.cls <= 4 ? 1.6 : .35); sum += q; return q; }); let t = sim.R() * sum, l = L[0]; for (let i = 0; i < L.length; i++) if ((t -= w[i]) <= 0) { l = L[i]; break; }
    const kind = sim.pick(ctx.state.env.hour, l.cls), s = sim.R() * (l.line.length - 8) + 4, p = l.line.at(s); if ((kind === 'lorry' || kind === 'bus') && !l.route || kind !== 'bus' && BUS_ONLY.has(l.id) && l.name === 'Station Approach') return false; const d = Math.hypot(p.x - B.x, p.y - B.y); if (d < (initial ? 24 : 70) || d > 420) return false;
    if (!initial && !(d > 235 || hidden({ x: p.x, y: p.y, z: B.z }) && d > 95)) return false; for (const o of sim.v) if ((o.x - p.x) ** 2 + (o.y - p.y) ** 2 < (o.len / 2 + dims[kind].len / 2 + 9) ** 2) return false; for (const o of statics.near(p.x, p.y, dims[kind].len / 2 + 1)) if (Math.abs(l.line.nearest(o.x, o.y, s, 15).off) < 1.6) return false;
    const v = sim.spawn(kind, l, s); if (!v) return false; dress(v, sim.R); body.adopt(v); if (kind === 'bus') v.paint = 0; v.z = ground(v.x, v.y); return true;
  }
  function settleAround() { if (!sim) { pendingFill = true; return; } for (const v of [...sim.v]) if (!v.scripted) sim.remove(v); fill(); } let pendingFill = true;
  function fill() { const n = target(); let ok = 0; for (let t = 0; t < 700 && ok < n; t++) if (tryspawn(24, 400, true)) ok++; pendingFill = ok < n * .4; }

  // ---- scripted blockers
  const conesGeo = { g: null }; function cone() { if (conesGeo.g) return conesGeo.g; const pts = [[.19, 0], [.19, .03], [.13, .035], [.10, .25], [.085, .36], [.06, .52], [.03, .72], [0, .73]].map(p => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(pts, 14), c = new Float32Array(g.attributes.position.count * 3), k = new THREE.Color(); for (let i = 0; i < c.length / 3; i++) { const y = g.attributes.position.getY(i); k.setHex(y < .034 ? 0x151515 : y > .3 && y < .5 ? 0xe9e9e4 : 0xe2470c); k.toArray(c, 3 * i); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return conesGeo.g = g; }
  function works(x, y, h) {
    const g = new THREE.Group(), z = ground(x, y), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), n = 11, m = new THREE.InstancedMesh(cone(), mat, n); for (let i = 0; i < n; i++) { const u = i / (n - 1), a = -5 + 10 * u, b = -1.2 + (u < .3 ? u / .3 : 1) * 1.9; m.setMatrixAt(i, M5.makeTranslation(a, 0, i % 11 ? b * -1 + .6 : 1)); } m.castShadow = true; g.add(m);
    const red = new THREE.MeshStandardMaterial({ color: 0xc4231a, roughness: .5 }), wht = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: .5 }), blk = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .6 }), add = (G, M, p, r) => { const q = new THREE.Mesh(G, M); q.position.set(...p); if (r) q.rotation.y = r; q.castShadow = true; g.add(q); return q; };
    for (const a of [-3.4, -.9, 1.6]) for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.38, .16, .03), i % 2 ? wht : red, [a + i * .38 - .95, .92, -.95]); for (const a of [-4.4, -2.4, .1, 2.6]) add(new THREE.BoxGeometry(.04, 1, .5), blk, [a, .5, -.95]);
    add(new THREE.CylinderGeometry(.045, .045, 1.9, 8), blk, [-6.2, .95, -1.5]); add(new THREE.BoxGeometry(.24, .78, .28), blk, [-6.2, 2.2, -1.5]); add(new THREE.BoxGeometry(.5, .45, .4), new THREE.MeshStandardMaterial({ color: 0xe0a418, roughness: .6 }), [-6.2, .3, -1.5]); const L = ['r', 'a', 'g'].map((k, i) => add(new THREE.CylinderGeometry(.095, .095, .03, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: [0x3a0705, 0x3a2505, 0x053a18][i], emissive: [0xff2010, 0xff9010, 0x10ff70][i], emissiveIntensity: 0 }), [-6.33, 2.46 - i * .25, -1.5]));
    g.position.set(x, z, -y); g.rotation.y = h; ctx.scene.add(g); return { g, open: () => { [-5.5, -5.1, -4.7, -2.15, .35, 2.9, 3.4, 3.9, 4.4, 4.9, 5.4].forEach((q, i) => m.setMatrixAt(i, M5.makeTranslation(q, 0, -.15))); for (const q of g.children) if (q !== m) q.position.z = -.15; m.instanceMatrix.needsUpdate = true; }, light: k => L.forEach((m, i) => m.material.emissiveIntensity = 'rag'[i] === k ? 5 : 0) };
  }
  /* would a closed half of the road here stand where others turn in or out? They swing through just that piece and get wedged on the cones, open or not */
  const atMouth = (x, y, h, half) => { const N = net(); if (!N || !N.lanesNear) return false; const c = Math.cos(h), s = Math.sin(h), o = {}; for (const l of N.lanesNear(x, y, half + 8)) { if (l.kind !== 'turn' || l.turn === 's' && Math.cos(l.line.smoothHeading(l.line.length / 2) - h) > .9) continue; for (let q = 0; q <= l.line.length; q += .8) { const p = l.line.at(q, o), f = (p.x - x) * c + (p.y - y) * s, g = -(p.x - x) * s + (p.y - y) * c; if (Math.abs(f) < half + 7 && Math.abs(g) < 2.4) return true; } } return false; };
  obj.roomForWorks = (r, s) => { const L = ctx.data.routes[r].drive, p = L.at(s); return !atMouth(p.x, p.y, L.smoothHeading(s), 5.5); };
  /* somebody stands wedged against works that are over, in a queue that may reach back to a bus far behind */
  const wedged = h => { if (sim) for (const v of sim.v) if (v.still > 10 && v.reason !== 'red' && (v.x - h.x) ** 2 + (v.y - h.y) ** 2 < 225 && (v.lead === h.v || overlap(v, h.v, .5))) return true; return false; };
  obj.spawnScripted = (kind, a, b, c, d) => {
    let x, y, h, o = d || {}, line = null; if (a && typeof a === 'object') { o = a; const r = ctx.data.routes[a.route || route], s = a.s; line = r.drive; const p = line.at(s); h = line.smoothHeading(s); x = p.x; y = p.y; } else { x = a; y = b; h = c || 0; }
    if (kind === 'works' && !o.anywhere && atMouth(x, y, h, 5.5)) return null;
    const model = { lorry: 'lorry', parked: o.model || 'suvl', bus: 'bus', satnav: 'lorry', school: 'suvl' }[kind] || (dims[kind] ? kind : null), D = dims[model] || { stag: { len: 2.1, wid: .8 }, deer: { len: 1.7, wid: .6 }, swan: { len: 1, wid: .7 }, works: { len: 11, wid: 2.4 } }[kind] || { len: o.len || 2, wid: o.wid || 1 };
    let side = kind === 'parked' ? .5 : 0; x += -Math.sin(h) * side; y += Math.cos(h) * side; if (kind === 'bus' && o.route) h += Math.PI;
    const meets = kind === 'bus' && Math.abs(h - (line ? line.smoothHeading(o.s) : h)) > 2; if (meets) obj.clearAround(x - Math.cos(h) * 9, y - Math.sin(h) * 9, D.len / 2 + 15); else obj.clearAround(x, y, D.len / 2 + 7);   // the bus that comes the other way needs room to back up
    const v = { id: 's' + ++seed, kind: model || kind, x, y, h, z: ground(x, y), len: D.len, wid: D.wid, v: 0, a: 0, parked: false, block: true, hold: true, scripted: true, noPass: kind !== 'parked' && !o.passable, hz: kind === 'parked' || kind === 'lorry' || !!o.hazards, steer: 0, roll: 0, still: 0, driverless: o.driver === false, keep: meets ? 18 : 0 }; let prop = null;
    if (model) { dress(v, rng(hash2(x * 10, y * 10))); v.ind = v.hz ? 2 : 0; if (o.paint) v.paint = o.paint; body.adopt(v); } if (kind === 'works') { prop = works(x, y, h); prop.g.userData.fleet = 'works'; v.mesh2 = prop.g; prop.light('r'); }
    blocks.add(v); scripted.add(v);
    const H = { v, get x() { return v.x; }, get y() { return v.y; }, get h() { return v.h; }, set(p) { Object.assign(v, p); },
      release() {
        if (v.gone || !v.hold) return; v.hold = false; v.hz = false; v.ind = 0; v.noPass = false;
        if (kind === 'works') { prop.light('a'); setTimeout(() => prop && prop.light('g'), 1600); prop.open(); v.wid = .9; const at = q => [x - Math.sin(h) * q, y + Math.cos(h) * q], p = at(1.35); prop.g.position.set(p[0], v.z, -p[1]); [v.x, v.y] = at(1.71); v.off = true; return; }      // the cones stand in line 1.45 m left of the lane's middle now, from 1.26 on it is closed: room for a car
        if (!model) { blocks.delete(v); v.gone = true; return; }
        const N = net(), at = N && N.laneAt && N.laneAt(v.x, v.y, v.h, 7); if (at && sim) { blocks.delete(v); const n = sim.spawn(model, at.lane, at.s, { v: 0, scripted: true, force: true });      // also on the way through a junction, and where another is in the narrow already: it stands there, so it drives off from there
          body.adopt(n); Object.assign(n, { dent: v.dent, id: v.id, paint: v.paint, metal: v.metal, plate: v.plate, dirt: v.dirt, gpu: v.gpu, lod: v.lod, phase: v.phase, late: v.late, z: v.z, mesh: v.mesh, h: v.h, x: v.x, y: v.y }); n.lat = at.off; n.latT = n.bias; n.rel = true; if (v.keep) { n.keep = v.keep; sim.release(n, at.off); } v.gpu = -1; v.mesh = null; v.gone = true; scripted.delete(v); H.v = n; } else H.remove();
      },
      remove(now) { if (kind === 'works' && v.off && !now && !hidden(v, 8)) { over.add(H); return; } over.delete(H); const w = H.v; if (w !== v && sim && sim.v.includes(w)) w.scripted = false;   /* it has driven off: from here on ordinary traffic, which goes when nobody is looking */  blocks.delete(v); scripted.delete(v); hide(v); dropMesh(v); v.gone = true; if (prop) { ctx.scene.remove(prop.g); prop = null; } } };
    return H;
  };
  obj.takeAway = id => { const v = sim && sim.v.find(v => v.id === id); if (!v || v.scripted) return false; sim.remove(v); return true; };      // one ordinary vehicle, and nothing else
  obj.clearAround = (x, y, r = 20) => { if (sim) for (const v of [...sim.v]) if (Math.hypot(v.x - x, v.y - y) < r + v.len / 2) sim.remove(v); for (const l of cells.values()) for (let i = l.length - 1; i >= 0; i--) { const o = l[i]; if (Math.hypot(o.x - x, o.y - y) < 1.2 + o.len / 2) { hide(o); o.dead = true; statics.del(o, o.cell); l.splice(i, 1); } } };
  obj.obstaclesNear = (x, y, r, out = []) => { statics.near(x, y, r, _a); for (const o of _a) out.push(o); if (sim) for (const o of sim.v) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (r + o.len / 2) ** 2) out.push(o); for (const o of blocks) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (r + o.len / 2) ** 2) out.push(o); return out; }; const _a = [];
  obj.leadVehicle = (id, s, look = 60) => {
    const L = ctx.data.routes[id].drive; let best = null; const p = L.at(s + look / 2);
    for (const o of obj.obstaclesNear(p.x, p.y, look / 2 + 6)) { const q = L.nearest(o.x, o.y, s + look / 2, look / 2 + 8), a = Math.abs(Math.cos(o.h - L.smoothHeading(q.s))), half = o.wid / 2 * a + o.len / 2 * Math.sqrt(1 - a * a); if (Math.abs(q.off) > half + (o.parked ? 1.18 : 1.4) || q.s < s) continue; const rear = q.s - (o.len / 2 * a + o.wid / 2 * Math.sqrt(1 - a * a)); if (rear - s < look && (!best || rear < best.s)) best = { s: rear, dist: rear - s, v: o.v * Math.cos(o.h - L.smoothHeading(q.s)), obstacle: o }; }
    return best;
  };
  obj.overlaps = () => { const r = []; if (sim) for (const v of sim.v) { if (v.gone) continue; for (const o of sim.hash.near(v.x, v.y, v.len / 2 + 1, [])) if (o !== v && String(o.id) > String(v.id) && overlap(v, o, -.12)) r.push([v, o]); for (const o of statics.near(v.x, v.y, v.len / 2 + 1, [])) if (overlap(v, o, -.12)) r.push([v, o]); } return r; };   // for the checks
  /* for the checks: what is drawn must belong to a vehicle that exists. Returns nothing when all is well, else what is wrong */
  obj.strays = () => { const own = new Set(), slot = new Map(), bad = []; const see = o => { if (o.mesh) own.add(o.mesh); if (o.mesh2) own.add(o.mesh2); if (o.gpu >= 0) { if (slot.has(o.gpu)) bad.push(`${o.id} and ${slot.get(o.gpu)} share a model`); slot.set(o.gpu, o.id); } }; if (sim) sim.v.forEach(see); scripted.forEach(see); for (const l of cells.values()) l.forEach(see);
    for (const m of ctx.scene.children) if (m.userData.fleet && !own.has(m)) bad.push(`${m.userData.fleet} without a vehicle at ${m.position.x.toFixed(0)}, ${(-m.position.z).toFixed(0)}`); fleet.items.forEach((q, i) => { if (q && !slot.has(i)) bad.push(`car model ${i} without a vehicle`); }); return bad; };
  obj.bodies = body; obj.vehicles = () => sim ? sim.v : []; obj.fleet = fleet; obj.dims = dims; obj.blocks = blocks; obj.parkedCount = () => [...cells.values()].reduce((a, l) => a + l.length, 0);

  // ---- other buses of the fleet
  let busSrc = null, busTried = false; const wantBus = () => { if (!busTried) { busTried = true; gltf('assets/bus/bus_lod_double.glb').then(g => { busSrc = g.scene; busSrc.traverse(m => { if (m.isMesh) { m.castShadow = true; m.geometry.userData.shared = true; } }); }).catch(e => ctx.warn('fleet bus', e)); } return busSrc; };
  const dropMesh = v => { if (v.mesh) { ctx.scene.remove(v.mesh); v.mesh = null; } };

  // ---- drawing
  const inst = fleet.inst, lights = { n: 0, g: 0 }; let frameNo = 0; const LOD = [[10, 38], [15, 62], [20, 85]];
  function draw(o, dt, moving) {
    const dx = o.x - cam.x, dy = o.y + cam.z, d = Math.sqrt(dx * dx + dy * dy), L = LOD[tier()];
    if (o.kind === 'bus') { if (!wantBus()) return; if (!o.mesh) { o.mesh = busSrc.clone(); o.mesh.userData.fleet = 'bus'; ctx.scene.add(o.mesh); } o.mesh.visible = d < 420; o.mesh.position.set(o.x, o.z, -o.y); o.mesh.rotation.set(0, o.h, Math.atan2((o.zf || o.z) - (o.zr || o.z), dims.bus.wb), 'YXZ'); lamps(o, d, 1.02, 5.3); return; }
    const far = o.parked ? 230 : 420; if (d > far) { hide(o); return; } if (!show(o)) return;
    const k = o.lod < 0 ? 1 : 1.12; let lod = d < L[0] * (o.lod === 0 ? k : 1) ? 0 : d < L[1] * (o.lod === 1 ? k : 1) ? 1 : 2; o.lod = lod; fleet.setLod(o.gpu, lod);
    const i = o.gpu * INST * 4; const dn = o.dent; if (dn) { inst[i + 16] = dn.x; inst[i + 17] = dn.z; inst[i + 18] = -dn.y; inst[i + 19] = dn.depth; } if (moving) { const D = dims[o.kind], c = Math.cos(o.h), s = Math.sin(o.h); matrixAt(o.x - c * D.mid, o.y - s * D.mid, o.h, o.zf, o.zr, D.wb || 2.6, o.z); fleet.setMatrix(o.gpu, M4); } else if (!o.set || o.set !== o.gpu + 1) { fleet.setMatrix(o.gpu, o.m); o.set = o.gpu + 1; }
    inst[i] = o.roll || 0; inst[i + 1] = o.steer || 0; inst[i + 2] = o.pitch || 0; inst[i + 3] = o.lean || 0; inst[i + 11] = o.parked || o.driverless ? 0 : 1; inst[i + 12] = o.dirt * (ctx.state.env.wet > .3 ? .8 : 1); inst[i + 14] = o.scripted && o.hz && o.kind === 'tipper' ? 2 : o.kind === 'taxi' && night > .2 ? 1.4 : 0;
    if (!o.parked) { const n = night > .15 + (o.late || 0) * .25 || ctx.state.env.rain > .3; o.lit = n; inst[i + 4] = n ? 2.6 : 3.4; inst[i + 5] = n ? 16 : 0; inst[i + 6] = n ? 1.5 : 0; inst[i + 7] = o.brake ? 6 : 0; const on = o.ind && ((time * 1.45 + o.phase) % 1) < .5 ? 5.5 : 0; inst[i + 8] = o.ind === 1 || o.ind === 2 ? on : 0; inst[i + 9] = o.ind === -1 || o.ind === 2 ? on : 0; lamps(o, d, o.wid * .37, o.len / 2); } else if (o.alarm) { o.lit = true; const on = (time * 2.1) % 1 < .5 ? 5.5 : 0; inst[i + 8] = inst[i + 9] = on; } else if (o.lit !== false) { for (let q = 4; q < 10; q++) inst[i + q] = 0; o.lit = false; }
    if (d < 90) { matrixAt(o.x, o.y, o.h, o.parked ? 0 : o.zf, o.parked ? 0 : o.zr, dims[o.kind].wb || 2.6, o.z); if (o.parked) { M4.copy(o.m); } M4.scale(S0.set(o.len + (o.two ? .1 : .5), 1, o.wid + (o.two ? -.05 : .55))); fleet.blob.setMatrixAt(blobN++, M4); }
  }
  let blobN = 0, poolN = 0, glareN = 0, night = 0, time = 0;
  function lamps(o, d, y, x) {                                         // pools on the road and glare in the lens
    const bright = Math.max(night, ctx.state.env.rain * .5); if (!o.lit && o.kind !== 'bus' || bright < .12) return; const c = Math.cos(o.h), s = Math.sin(o.h), one = o.two === 1;
    if (d < 150 && poolN < 158 && !one) { const l = 15, w = 7.5; matrixAt(o.x + c * (x + l / 2 - .3), o.y + s * (x + l / 2 - .3), o.h, 0, 0, 1, (o.zf || o.z) + .03); M4.scale(S0.set(l, 1, w)); const p = Math.atan2((o.zf || o.z) - (o.zr || o.z), 2.6); fleet.pool.setMatrixAt(poolN, M4); fleet.poolCol.setXYZW(poolN++, .30 * night, .275 * night, .225 * night, 1);
      if (d < 70) { matrixAt(o.x - c * (x + 1.4), o.y - s * (x + 1.4), o.h + Math.PI, 0, 0, 1, (o.zr || o.z) + .03); M4.scale(S0.set(3.2, 1, 3.4)); fleet.pool.setMatrixAt(poolN, M4); const k = (o.brake ? .16 : .035) * night; fleet.poolCol.setXYZW(poolN++, k, k * .06, k * .04, 0); } }
    if (d > 260 || glareN > 474) return; const fx = cam.x - o.x, fy = -cam.z - o.y, f = (fx * c + fy * s) / (d + .1), g = fleet.gP, G = fleet.gC, zz = o.z + (o.big ? .85 : one ? .92 : .68), put = (a, b, z, r, R, Gg, Bb) => { g.setXYZW(glareN, o.x + c * a - s * b, z, -(o.y + s * a + c * b), r); G.setXYZ(glareN++, R, Gg, Bb); };
    if (f > .15) { const k = Math.pow(f, 1.5) * bright * 1.3; for (const q of one ? [0] : [-1, 1]) put(x * .97, q * y, zz, one ? .35 : 1.0, k, k * .95, k * .82); } else if (f < -.1) { const k = -f * bright * (o.brake ? .9 : .28); for (const q of one ? [0] : [-1, 1]) put(-x, q * y, zz + .15, .5, k, k * .05, k * .03); }
  }
  wantBus(); ctx.rehearse?.(() => busSrc && busSrc.clone());                 // drawn once before the drive, so the first oncoming bus costs nothing
  obj.update = (dt, t) => { wantBus();
    time = t; night = clamp(ctx.state.env.night || 0, 0, 1); if (!sim && net() && net().lanesNear) start(); busState(dt); ctx.camera.updateMatrixWorld(); cam.setFromMatrixPosition(ctx.camera.matrixWorld); FR.setFromProjectionMatrix(M5.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse)); frameNo++;
    if (sim) {
      if (pendingFill && (frameNo % 20 === 1)) fill(); if (dt > 0 && ctx.phase !== 'paused') { const n = dt > .034 ? 2 : 1; for (let i = 0; i < n; i++) sim.update(dt / n, B, ctx.state.env.hour); afterHits(dt); }
      const want = target(); if (sim.v.length < want && frameNo % 6 === 0) tryspawn(90, 400, false);
      for (let i = sim.v.length - 1; i >= 0; i--) { const v = sim.v[i], d2 = (v.x - B.x) ** 2 + (v.y - B.y) ** 2; if (v.gone && !v.phys) v.v = 0;   // at the end of its road it waits there until nobody is looking
        if (v.gone && hidden(v) || d2 > 450 * 450 || d2 > 280 * 280 && sim.v.length > want + 3 && !v.scripted) { dropMesh(v); sim.remove(v); } }
    }
    blobN = poolN = glareN = 0; fleet.U.uWet.value = ctx.state.env.wet; fleet.blob.material.uniforms.uK.value = .8 - .25 * night;
    if (sim) for (const v of sim.v) { const c = Math.cos(v.h) * v.wb / 2, s = Math.sin(v.h) * v.wb / 2; v.zf = ground(v.x + c, v.y + s); v.zr = ground(v.x - c, v.y - s); v.z = (v.zf + v.zr) / 2; if (v.phys || v.shunted) { draw(v, dt, true); continue; } v.pitch = damp(v.pitch || 0, v.two ? 0 : clamp(v.a * .0065, -.03, .016), 5, dt); const w = (v.steer || 0) * v.v * v.v / (v.wb || 1.1); v.lean = damp(v.lean || 0, v.two ? clamp(-w * .1, -.3, .3) + (v.two === 1 ? Math.sin(v.roll * .42) * .02 : 0) : clamp(w * .008, -.03, .03), 5, dt); draw(v, dt, true); }
    if (over.size && frameNo % 20 === 3) for (const h of [...over]) if (hidden(h.v, 8) || busT > 15 && (h.x - B.x) ** 2 + (h.y - B.y) ** 2 < 1600 || wedged(h)) h.remove(true);      // or when the bus stands beside them: cones are never what holds it up
    for (const v of scripted) if (dims[v.kind]) { if (v.phys) v.z = ground(v.x, v.y); v.zf = v.zr = v.z; draw(v, dt, true); }
    seatN = (seatN + 1) % 20; for (const l of cells.values()) for (let i = 0; i < l.length; i++) { const o = l[i]; if (o.phys || !o.sure && i % 20 === seatN) poseParked(o); draw(o, dt, false); }
    fleet.blob.count = blobN; fleet.blob.instanceMatrix.needsUpdate = true; fleet.pool.count = poolN; fleet.pool.visible = poolN > 0; if (poolN) { fleet.pool.instanceMatrix.needsUpdate = true; fleet.poolCol.needsUpdate = true; } fleet.glare.geometry.instanceCount = glareN; fleet.glare.visible = glareN > 0; if (glareN) { fleet.gP.needsUpdate = true; fleet.gC.needsUpdate = true; } fleet.flush();
  };
  return obj;
}
