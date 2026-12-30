/* Moving and parked vehicles. The driving is in traffic_sim.js, the models and materials in cars.js; this file spawns, streams, lights and draws them. */
import * as THREE from 'three';
import { gltf } from '../core/assets.js';
import { CELL, clamp, damp, hash2, hyp, rng, wrapAngle } from '../core/geo.js';
import { createFleet, pickPaint, PLATES, INST } from './cars.js';
import { Bodies } from './traffic_phys.js';
import { Sim, Hash, overlap, KINDS, clearOfLanes } from './traffic_sim.js';

const HOURS = [.10, .07, .06, .06, .09, .22, .5, .85, 1, .85, .75, .75, .8, .8, .85, 1, 1, 1, .95, .75, .55, .42, .32, .2];     // demand by hour
const TOWN = /^(Broad Street|High Street|King Street|York Street|London Road|Hill Street|George Street|The Quadrant|Church Street|High Street Hampton( Hill)?|Kew Road)$/;   // shopping streets: queues both ways by day
const PARK = [['hatch', 21], ['supermini', 19], ['suvs', 16], ['suvl', 11], ['estate', 8], ['saloon', 7], ['evx', 10], ['van', 5], ['taxi', 1.2], ['tipper', .9]];
const WHITE = { van: .72, delivery: 1, tipper: .7, lorry: 1 };
const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), P0 = new THREE.Vector3(), Q0 = new THREE.Quaternion(), S0 = new THREE.Vector3(1, 1, 1), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), FR = new THREE.Frustum(), SP = new THREE.Sphere();

export async function create(ctx) {
  const fleet = await createFleet(ctx, 460), kindOf = {}, dims = {}; ctx.scene.add(fleet.group);
  fleet.models.forEach((m, i) => { kindOf[m.name] = i; dims[m.name] = { len: m.len, wid: m.wid, ht: m.ht, wb: m.axles[0] - m.axles[1], R: m.R, mid: (m.axles[0] + m.axles[1]) / 2, lamps: m.lamps }; });
  dims.bus = { len: 10.9, wid: 2.55, ht: 4.3, wb: 5.6, R: .48, mid: 0, lamps: { head: [5.32, .78, .92], tail: [-5.4, 1.25, 1.05], ampLF: [5.25, .95, 1.1], ampRF: [5.25, .95, -1.1], ampLB: [-5.4, 1.5, 1.05], ampRB: [-5.4, 1.5, -1.05] } };
  const height = ctx.data.height, B = ctx.state.bus, net = () => ctx.mods.net, tier = () => clamp(ctx.quality.tier | 0, 0, 2);
  const ground = (x, y) => { const g = ctx.mods.ground; if (g && g.surface) { const s = g.surface(x, y); if (s && s.kind === 'deck') return s.z; } return height(x, y); };
  const blocks = new Set(), statics = new Hash(), scripted = new Set(), cells = new Map(); let sim = null, route = null, busOb = null, busT = 0, idleX = 1e9, idleY = 1e9, parkedNear = [], seed = 1;

  // ---- the player's bus as others see it
  const busBox = { id: 'bus', kind: 'bus', x: 0, y: 0, h: 0, len: 10.9, wid: 2.55, v: 0, parked: false };
  function busState(dt) {
    const d = ctx.mods.bus && ctx.mods.bus.dims, L = busBox.len = d && d.length || 10.9, fo = L / 2 - (d ? (d.wheelbase || 5.8) / 2 + (d.frontOverhang || 2.6) : 5.4) ; busBox.wid = d && d.width || 2.55;
    const off = -fo; busBox.mid = off; busBox.rx = B.x; busBox.ry = B.y; busBox.s = B.s; busBox.lock = B.lock || 0; busBox.idle = busT; busBox.h = B.h; busBox.x = B.x + Math.cos(B.h) * off; busBox.y = B.y + Math.sin(B.h) * off; busBox.v = B.v;
    if ((B.x - idleX) ** 2 + (B.y - idleY) ** 2 > 2.25) { idleX = B.x; idleY = B.y; busT = 0; } else if (Math.abs(B.v) < .3) busT += dt;      // creeping does not count as getting anywhere
    const nearStop = !route || !ctx.data.routes[route] || ctx.data.routes[route].stops.some(q => Math.abs(q.s - B.s) < 25); busBox.atStop = B.doors > .05 || (B.ind === 1 || B.handbrake) && nearStop;
    // held up in the road is not at a stop: then the traffic must sort itself out
    busBox.pullOut = B.ind === -1 && B.v < 2.5 && B.doors < .5; busOb = busBox;
  }
  const ahead = []; function busAhead() {                              // where the bus will be, for people judging gaps
    ahead.length = 0; const c = Math.cos(B.h), s = Math.sin(B.h); for (let u = -5; u <= 5.4; u += 2.4) ahead.push({ x: B.x + c * u, y: B.y + s * u, t: 0 }); const r = route && ctx.data.routes[route]; if (B.v < .6) return ahead;
    if (r && Math.abs(B.off || 0) < 4) for (let t = .4; t <= 4.4; t += .4) { const p = r.drive.at(B.s + 5.4 + B.v * t); ahead.push({ x: p.x, y: p.y, t }); } else for (let t = .4; t < 3; t += .4) ahead.push({ x: B.x + c * (5.4 + B.v * t), y: B.y + s * (5.4 + B.v * t), t }); return ahead;
  }
  ctx.on('bus:placed', e => { route = e.route || route; settleAround(); });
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
      if (!v.shunted || v.phys) continue; v.restT += dt; if (v.restT < v.waitFor) continue; const at = net().laneAt(v.x, v.y, v.h, 3), out = hyp(v.x - B.x, v.y - B.y) > 45 && hidden(v);
      if (at && at.lane.kind === 'road' && Math.abs(at.off) < 2 && Math.abs(wrapAngle(at.lane.line.smoothHeading(at.s) - v.h)) < (v.two ? .6 : .3) && at.lane.line.length - at.s > 6 && !(busOb && busOb.v > .5 && hyp(v.x - B.x, v.y - B.y) < 30)) { Object.assign(v, { lane: at.lane, s: at.s, path: [], hist: [], lat: at.off, latR: at.off, latT: v.bias, claim: null, hold: false, shunted: 0, hz: false, ind: 0, still: 0, stuck: 0, turnIn: wrapAngle(v.h - at.lane.line.smoothHeading(at.s)), sev: 0 }); if (!v.two) v.lean = 0; at.lane._cap || 0; sim.extend(v); }
      else if (out) { dropMesh(v); sim.remove(v); } else v.waitFor = v.restT + 3;
    }
  }
  const alarmSet = new Set(), alarmed = () => { return alarmSet; };

  // ---- looks
  const lookOf = (kind, r) => { if (WHITE[kind] && r() < WHITE[kind]) return [0, 0xe4e5e2, 0]; if (kind === 'taxi') return r() < .82 ? [0, 0x0d0e10, 0] : pickPaint(r()); if (kind === 'moped') return [[0, 0xb8171b, 0], [0, 0x16181a, 0], [0, 0xe4e5e2, 0]][r() * 3 | 0]; return pickPaint(r()); };
  function dress(o, r) { const c = lookOf(o.kind, r); o.paint = c[1]; o.metal = c[2]; o.plate = r() * PLATES | 0; o.dirt = .12 + r() * r() * .75; o.gpu = -1; o.lod = -1; o.phase = r() * 3; o.late = r(); }
  const show = o => { if (o.gpu < 0 && kindOf[o.kind] !== undefined) o.gpu = fleet.alloc(kindOf[o.kind], o.paint, o.metal, o.plate, o.dirt); return o.gpu >= 0; };
  const hide = o => { if (o.gpu >= 0) { fleet.release(o.gpu); o.gpu = -1; o.lod = -1; } };

  // ---- parked cars, by cell; tools/cars_bays.py adds the surveyed bays that the net data leaves empty
  let bayP = null; const bays = () => bayP ||= fetch('assets/cars/bays.json').then(r => r.ok ? r.json() : []).catch(() => []).then(a => { const m = new Map(); for (const [x, y, h, len] of a) { const k = Math.floor(x / 250) + '_' + Math.floor(y / 250); if (!m.has(k)) m.set(k, []); m.get(k).push({ x, y, h, len, kind: 'bay' }); } return m; });
  const obj = { name: 'traffic',
    async loadCell(cx, cy, lod) {
      const N = net(); const g = new THREE.Object3D(); g.name = 'parked'; if (!N || !N.parking) return g; const slots = (await N.parking(cx, cy)).concat((await bays()).get(cx + '_' + cy) || []), list = []; slots.forEach((p, i) => {
        const r = rng(hash2(Math.round(p.x * 10), Math.round(p.y * 10)) + 11); const fill = p.kind === 'drive' ? .62 : p.kind === 'bay' ? .94 : .88; if (r() > fill) return;
        let t = r() * 99.1, kind = 'hatch'; for (const [k, w] of PARK) if ((t -= w) <= 0) { kind = k; break; } const room = (p.len || 5) - .35; if (dims[kind].len > room) kind = dims.hatch.len <= room ? 'hatch' : dims.supermini.len <= room ? 'supermini' : null; if (!kind) return;
        const D = dims[kind], flip = r() < (p.kind === 'drive' ? .3 : .26) ? Math.PI : 0, h = p.h + flip + (r() - .5) * .045, o = { id: 'p' + cx + '_' + cy + '_' + i, kind, x: p.x - Math.sin(p.h) * (r() - .5) * .14 + Math.cos(p.h) * (r() - .5) * Math.min(.5, room - D.len), y: p.y + Math.cos(p.h) * (r() - .5) * .14, h, len: D.len, wid: D.wid, v: 0, parked: true, steer: (r() - .5) * .5 * (r() < .3 ? 1 : .15) };
        dress(o, r); body.adopt(o); if (list.some(q => overlap(q, o, .1))) return; if (busOb && overlap(busOb, o, 1) || p.kind !== 'drive' && !clearOfLanes(N, o)) return; list.push(o);
      });
      g.userData.list = list; g.visible = false; const old = cells.get(cx + '_' + cy); if (old) drop(old); cells.set(cx + '_' + cy, list); for (const o of list) { const k = moved.get(o.id); if (k) Object.assign(o, k); statics.add(o); o.cell = cellKey(o); poseParked(o); } return g;
    },
    unloadCell(cx, cy, g) { const l = g.userData.list, k = cx + '_' + cy; if (l && cells.get(k) === l) { drop(l); cells.delete(k); } },
  };
  const moved = new Map(), drop = l => { for (const o of l) { if (o.dirty) moved.set(o.id, { x: o.x, y: o.y, h: o.h, dent: o.dent, dirty: true }); o.dead = true; if (o.alarm) { alarmSet.delete(o); ctx.emit('alarm', { x: o.x, y: o.y, on: false, id: o.id }); } hide(o); statics.del(o, o.cell); } l.length = 0; };
  const _m = new Float64Array(7), matrixAt = () => { const x = _m[0], y = _m[1], h = _m[2], z0 = _m[6], p = Math.atan2(_m[3] - _m[4], _m[5]), c = Math.cos(p), s = Math.sin(p); X.set(Math.cos(h) * c, s, -Math.sin(h) * c); Z.set(Math.sin(h), 0, Math.cos(h)); Y.crossVectors(Z, X).normalize(); M4.makeBasis(X, Y, Z); M4.setPosition(x, z0, -y); return M4; };
  function poseParked(o) { const c = Math.cos(o.h) * 1.3, s = Math.sin(o.h) * 1.3, a = ground(o.x + c, o.y + s), b = ground(o.x - c, o.y - s); o.z = (a + b) / 2; _m[0] = o.x; _m[1] = o.y; _m[2] = o.h; _m[3] = a; _m[4] = b; _m[5] = 2.6; _m[6] = o.z; o.m = matrixAt().clone(); o.set = 0; }

  // ---- moving vehicles: the simulation and its surroundings
  const cam = new THREE.Vector3(), hidden = v => { const dx = v.x - cam.x, dy = v.y + cam.z, d = hyp(dx, dy); if (d > 260) return true; if (hyp(v.x - B.x, v.y - B.y) < 40) return false; SP.center.set(v.x, (v.z || 0) + 1, -v.y); SP.radius = 4; const c = Math.cos(B.h), s = Math.sin(B.h), f = (v.x - B.x) * c + (v.y - B.y) * s, l = Math.abs(-(v.x - B.x) * s + (v.y - B.y) * c); if (f < 0 && f > -130 && l < 8 - f * .3) return false; return d > 60 && !FR.intersectsSphere(SP); };      // (the mirrors look back)
  const people = (x, y, r) => { const p = ctx.mods.people; if (!p || !p.obstaclesNear) return []; const a = p.obstaclesNear(x, y, r) || []; for (const o of a) { o.person = true; o.len ||= .5; o.wid ||= .5; } return a; };
  function start() { sim = new Sim({ net: net(), bus: () => busOb, busAhead, people, blocks, busBox, busStop: s => { const g = route && net().nextSignal && net().nextSignal(route, s + 3); return g && g.state !== 'g' && !(g.state === 'a' && B.v > 5) ? g.s - s - 6 : 1e9; }, parked: (x, y, r) => statics.near(x, y, r, _pk), emit: (n, d) => { ctx.emit(n, d); if (n === 'honk') ctx.emit('sfx', { name: 'honk', ...d }); }, take: v => { dropMesh(v); sim.remove(v); }, hidden, get route() { return route && ctx.data.routes[route].drive; } }, dims, +(ctx.q && ctx.q.get && ctx.q.get('tseed')) || 7); sim.onRemove = hide; obj.sim = sim; }
  const _pk = [], target = () => { const h = ctx.state.env.hour, i = Math.floor(h) % 24, f = h - Math.floor(h); return Math.round([36, 46, 56][tier()] * (1 + .7 * town) * (HOURS[i] * (1 - f) + HOURS[(i + 1) % 24] * f)); }; let town = 0;
  const townNow = () => { const D = route && ctx.data.routes[route].drive, N = net(); let n = 0; for (const u of [0, 120, 240]) { const p = D ? D.at(Math.min(D.length - 1, B.s + u)) : B; if (N.lanesNear(p.x, p.y, 12).some(l => TOWN.test(l.name))) n++; } return n / 3; };
  function tryspawn(rMin, rMax, initial) {
    const N = net(), a = sim.R() * 7, r = rMin + sim.R() * (rMax - rMin), D = route && ctx.data.routes[route].drive, q0 = town && D && sim.R() < .85 * town && D.at(clamp(B.s + (sim.R() < .8 ? 1 : -1) * (initial ? rMin + (r - rMin) * .7 : r), 0, D.length - 1)), x = q0 ? q0.x : B.x + Math.cos(a) * r, y = q0 ? q0.y : B.y + Math.sin(a) * r, L = N.lanesNear(x, y, 30).filter(l => l.kind === 'road' && l.line.length > 14 && l.next.length); if (!L.length) return false;
    let sum = 0; const w = L.map(l => { const q = (l.route ? 6 : 1) * (l.cls <= 2 ? 3 : l.cls <= 4 ? 1.6 : .35) * (l.route && TOWN.test(l.name) ? Math.cos(l.line.smoothHeading(l.line.length / 2) - B.h) < 0 ? 3 : 1.3 : 1); sum += q; return q; }); let t = sim.R() * sum, l = L[0]; for (let i = 0; i < L.length; i++) if ((t -= w[i]) <= 0) { l = L[i]; break; }
    const kind = l.route && TOWN.test(l.name) && sim.R() < .07 && !sim.v.some(o => o.kind === 'bus' && hyp(o.x - x, o.y - y) < 70) ? 'bus' : sim.pick(ctx.state.env.hour, l.cls), s = sim.R() * (l.line.length - (initial && l.line.length > 40 ? 24 : 8)) + 4, p = l.line.at(s); if ((kind === 'lorry' || kind === 'bus') && !l.route) return false; const d = hyp(p.x - B.x, p.y - B.y); if (d < (initial ? 24 : 70) || d > 420) return false;
    if (!initial && !(d > 235 || hidden({ x: p.x, y: p.y, z: B.z }) && d > 95)) return false; for (const o of sim.v) if ((o.x - p.x) ** 2 + (o.y - p.y) ** 2 < (o.len / 2 + dims[kind].len / 2 + 9) ** 2) return false; for (const o of statics.near(p.x, p.y, dims[kind].len / 2 + 1)) if (Math.abs(l.line.nearest(o.x, o.y, s, 15).off) < 1.6) return false;
    const v = sim.spawn(kind, l, s); if (!v) return false; dress(v, sim.R); body.adopt(v); if (kind === 'bus') v.paint = 0; v.z = ground(v.x, v.y); return true;
  }
  /* Signals favour a bus that is close: the other arms' greens end early (7 s at least), its own is held a little. Ambers, all-red and the walking stage are never cut. */
  let held = 0, heldId = -1; function busPriority(dt) {
    const N = net(), g = route && N.nextSignal && N.nextSignal(route, B.s + 1); if (!g || B.doors || g.s - B.s > 90) return; const q = N.signals[g.id]; if (!q || q.kind === 'crossing' || !q.start) return;
    if (heldId !== g.id) { heldId = g.id; held = 0; }
    if (g.state === 'g') { const left = q.start[g.group] + 2 + q.green[g.group] - q.now; if (left < 2 && held < 10 && B.v > 1.5) { held += dt; q.offset += dt; } return; }
    for (let i = 0; i < q.start.length; i++) { if (i === g.group) continue; const u = q.now - q.start[i] - 2, rest = q.green[i] - u; if (u > 7 && rest > .1) { q.offset -= rest; q.now += rest; break; } }
  }
  function settleAround() { if (!sim) { pendingFill = true; return; } for (const v of [...sim.v]) if (!v.scripted) sim.remove(v); fill(); } let pendingFill = true;
  function fill() { town = townNow(); const n = target(); let ok = 0; for (let t = 0; t < 700 && ok < n; t++) if (tryspawn(24, 400, true)) ok++; pendingFill = ok < n * .4; }

  // ---- scripted blockers
  const conesGeo = { g: null }; function cone() { if (conesGeo.g) return conesGeo.g; const pts = [[.19, 0], [.19, .03], [.13, .035], [.10, .25], [.085, .36], [.06, .52], [.03, .72], [0, .73]].map(p => new THREE.Vector2(...p)), g = new THREE.LatheGeometry(pts, 14), c = new Float32Array(g.attributes.position.count * 3), k = new THREE.Color(); for (let i = 0; i < c.length / 3; i++) { const y = g.attributes.position.getY(i); k.setHex(y < .034 ? 0x151515 : y > .3 && y < .5 ? 0xe9e9e4 : 0xe2470c); k.toArray(c, 3 * i); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return conesGeo.g = g; }
  function works(x, y, h) {
    const g = new THREE.Group(), z = ground(x, y), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), n = 11, m = new THREE.InstancedMesh(cone(), mat, n); for (let i = 0; i < n; i++) { const u = i / (n - 1), a = -5 + 10 * u, b = -1.2 + (u < .3 ? u / .3 : 1) * 1.9; m.setMatrixAt(i, M5.makeTranslation(a, 0, i % 11 ? b * -1 + .6 : 1)); } m.castShadow = true; g.add(m);
    const red = new THREE.MeshStandardMaterial({ color: 0xc4231a, roughness: .5 }), wht = new THREE.MeshStandardMaterial({ color: 0xe8e8e2, roughness: .5 }), blk = new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .6 }), add = (G, M, p, r) => { const q = new THREE.Mesh(G, M); q.position.set(...p); if (r) q.rotation.y = r; q.castShadow = true; g.add(q); return q; };
    for (const a of [-3.4, -.9, 1.6]) for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.38, .16, .03), i % 2 ? wht : red, [a + i * .38 - .95, .92, -.95]); for (const a of [-4.4, -2.4, .1, 2.6]) add(new THREE.BoxGeometry(.04, 1, .5), blk, [a, .5, -.95]);
    add(new THREE.CylinderGeometry(.045, .045, 1.9, 8), blk, [-6.2, .95, -1.5]); add(new THREE.BoxGeometry(.24, .78, .28), blk, [-6.2, 2.2, -1.5]); add(new THREE.BoxGeometry(.5, .45, .4), new THREE.MeshStandardMaterial({ color: 0xe0a418, roughness: .6 }), [-6.2, .3, -1.5]); const L = ['r', 'a', 'g'].map((k, i) => add(new THREE.CylinderGeometry(.095, .095, .03, 16).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: [0x3a0705, 0x3a2505, 0x053a18][i], emissive: [0xff2010, 0xff9010, 0x10ff70][i], emissiveIntensity: 0 }), [-6.33, 2.46 - i * .25, -1.5]));
    g.position.set(x, z, -y); g.rotation.y = h; ctx.scene.add(g); return { g, light: k => L.forEach((m, i) => m.material.emissiveIntensity = 'rag'[i] === k ? 5 : 0) };
  }
  obj.spawnScripted = (kind, a, b, c, d) => {
    let x, y, h, o = d || {}, line = null; if (a && typeof a === 'object') { o = a; const r = ctx.data.routes[a.route || route], s = a.s; line = r.drive; const p = line.at(s); h = line.smoothHeading(s); x = p.x; y = p.y; } else { x = a; y = b; h = c || 0; }
    const model = { lorry: 'lorry', parked: o.model || 'suvl', bus: 'bus', satnav: 'lorry', school: 'suvl' }[kind] || (dims[kind] ? kind : null), D = dims[model] || { stag: { len: 2.1, wid: .8 }, deer: { len: 1.7, wid: .6 }, swan: { len: 1, wid: .7 }, works: { len: 11, wid: 2.4 } }[kind] || { len: o.len || 2, wid: o.wid || 1 };
    let side = kind === 'parked' ? .5 : 0; x += -Math.sin(h) * side; y += Math.cos(h) * side; if (kind === 'bus' && o.route) h += Math.PI;
    obj.clearAround(x, y, D.len / 2 + 7);
    const v = { id: 's' + ++seed, kind: model || kind, x, y, h, z: ground(x, y), len: D.len, wid: D.wid, v: 0, a: 0, parked: false, block: true, hold: true, scripted: true, noPass: kind !== 'parked' && !o.passable, hz: kind === 'parked' || kind === 'lorry' || !!o.hazards, steer: 0, roll: 0, still: 0, driverless: o.driver === false }; let prop = null;
    if (model) { dress(v, rng(hash2(x * 10, y * 10))); v.ind = v.hz ? 2 : 0; if (o.paint) v.paint = o.paint; body.adopt(v); } if (kind === 'works') { prop = works(x, y, h); prop.light('r'); }
    blocks.add(v); scripted.add(v);
    const H = { v, get x() { return v.x; }, get y() { return v.y; }, get h() { return v.h; }, set(p) { Object.assign(v, p); },
      release() {
        if (v.gone || !v.hold) return; v.hold = false; v.hz = false; v.ind = 0; v.noPass = false;
        if (kind === 'works') { prop.light('a'); setTimeout(() => prop && prop.light('g'), 1600); v.wid = .9; const q = 1.35; v.x += -Math.sin(h) * q; v.y += Math.cos(h) * q; prop.g.position.set(v.x, v.z, -v.y); v.off = true; return; }
        if (!model) { blocks.delete(v); v.gone = true; return; }
        const N = net(), at = N && N.laneAt && N.laneAt(v.x, v.y, v.h, 7); if (at && sim && at.lane.kind === 'road') { blocks.delete(v); const n = sim.spawn(model, at.lane, at.s, { v: 0, scripted: true }); body.adopt(n); Object.assign(n, { dent: v.dent, id: v.id, paint: v.paint, metal: v.metal, plate: v.plate, dirt: v.dirt, gpu: v.gpu, lod: v.lod, phase: v.phase, late: v.late, z: v.z, mesh: v.mesh, h: v.h, x: v.x, y: v.y }); sim.release(n, at.off); v.gpu = -1; v.mesh = null; v.gone = true; scripted.delete(v); H.v = n; } else H.remove();
      },
      remove() { const w = H.v; if (w !== v && sim && sim.v.includes(w)) sim.remove(w); blocks.delete(v); scripted.delete(v); hide(v); dropMesh(v); v.gone = true; if (prop) { ctx.scene.remove(prop.g); prop = null; } } };
    v.letGo = () => H.release(); return H;
  };
  obj.clearAround = (x, y, r = 20) => { if (sim) for (const v of [...sim.v]) if (hyp(v.x - x, v.y - y) < r + v.len / 2) sim.remove(v); for (const l of cells.values()) for (let i = l.length - 1; i >= 0; i--) { const o = l[i]; if (hyp(o.x - x, o.y - y) < 1.2 + o.len / 2) { hide(o); o.dead = true; statics.del(o, o.cell); l.splice(i, 1); } } };
  obj.obstaclesNear = (x, y, r, out = []) => { statics.near(x, y, r, _a); for (const o of _a) out.push(o); if (sim) for (const o of sim.v) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (r + o.len / 2) ** 2) out.push(o); for (const o of blocks) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (r + o.len / 2) ** 2) out.push(o); return out; }; const _a = [];
  obj.leadVehicle = (id, s, look = 60) => {
    const L = ctx.data.routes[id].drive; let best = null; const p = L.at(s + look / 2);
    for (const o of obj.obstaclesNear(p.x, p.y, look / 2 + 6)) { const q = L.nearest(o.x, o.y, s + look / 2, look / 2 + 8), a = Math.abs(Math.cos(o.h - L.smoothHeading(q.s))), half = o.wid / 2 * a + o.len / 2 * Math.sqrt(1 - a * a); if (Math.abs(q.off) > half + (o.parked ? 1.18 : 1.4) || q.s < s) continue; const rear = q.s - (o.len / 2 * a + o.wid / 2 * Math.sqrt(1 - a * a)); if (rear - s < look && (!best || rear < best.s)) best = { s: rear, dist: rear - s, v: o.v * Math.cos(o.h - L.smoothHeading(q.s)), obstacle: o }; }
    return best;
  };
  obj.overlaps = () => { const r = []; if (sim) for (const v of sim.v) { if (v.gone) continue; for (const o of sim.hash.near(v.x, v.y, v.len / 2 + 1, [])) if (o !== v && String(o.id) > String(v.id) && overlap(v, o, -.12)) r.push([v, o]); for (const o of statics.near(v.x, v.y, v.len / 2 + 1, [])) if (overlap(v, o, -.12)) r.push([v, o]); } return r; };   // for the checks
  obj.bodies = body; obj.vehicles = () => sim ? sim.v : []; obj.fleet = fleet; obj.dims = dims; obj.blocks = blocks; obj.parkedCount = () => [...cells.values()].reduce((a, l) => a + l.length, 0);

  // ---- other buses of the fleet
  /* other buses: one instanced mesh for all, with lit route blinds as a second */
  const BLIND = [['33', 'Hammersmith'], ['33', 'Fulwell'], ['281', 'Hounslow'], ['R70', 'Nurserylands'], ['H22', 'West Middlesex Hosp'], ['110', 'Hammersmith']]; let fb = null, busTried = false, busN = 0;
  const wantBus = () => { if (!busTried) { busTried = true; gltf('assets/bus/bus_lod.glb').then(g => { let src; g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (m.isMesh) src = m; }); const m = new THREE.InstancedMesh(src.geometry, src.material, 8); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.name = 'fleet-buses';
    const c = document.createElement('canvas'); c.width = 512; c.height = 64 * BLIND.length; const q = c.getContext('2d'); q.fillStyle = '#080808'; q.fillRect(0, 0, 512, c.height); q.fillStyle = '#ffb52e'; q.textBaseline = 'middle'; BLIND.forEach(([n, d], i) => { q.font = '700 54px "Instrument Sans", Arial, sans-serif'; q.fillText(n, 14, 34 + i * 64); q.font = '600 38px "Instrument Sans", Arial, sans-serif'; q.fillText(d, 140, 35 + i * 64, 360); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const p = src.geometry.attributes.position, V = new THREE.Vector3(); let front = -9; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(src.matrixWorld); if (Math.abs(V.z) < .9 && V.y > 2.2 && V.y < 3) front = Math.max(front, V.x); }
    const bg = new THREE.PlaneGeometry(1.75, .24); bg.rotateY(Math.PI / 2); bg.translate(front + .015, 2.52, 0); const row = new THREE.InstancedBufferAttribute(new Float32Array(8), 1); bg.setAttribute('aRow', row);
    const s = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ uniforms: { t: { value: t } }, vertexShader: `attribute float aRow; varying vec2 v; void main(){ v = vec2(uv.x, 1. - (aRow + 1. - uv.y) / ${BLIND.length}.); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`, fragmentShader: `uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor = vec4(texture2D(t, v).rgb * 1.5, 1.); }` }), 8); s.frustumCulled = false; s.count = 0;
    ctx.scene.add(m, s); fb = { m, s, row, base: src.matrixWorld.clone() }; }).catch(e => ctx.warn('fleet bus', e)); } return fb; };
  const dropMesh = v => { v.mesh = null; };

  // ---- drawing
  const inst = fleet.inst, lights = { n: 0, g: 0 }; let frameNo = 0; const LOD = [[18, 36], [25, 45], [30, 60]], FULL = [2, 4, 6], nearD = []; let nearMax = 25; const nearCap = () => { const n = FULL[tier()]; nearD.sort((a, b) => a - b); nearMax = nearD.length > n ? (nearD[n - 1] + nearD[n]) / 2 : 1e3; nearD.length = 0; };   // the nearest few on screen get the full model
  const M4b = new THREE.Matrix4(); function draw(o, dt, moving) {
    const dx = o.x - cam.x, dy = o.y + cam.z, d = Math.sqrt(dx * dx + dy * dy), L = LOD[tier()];
    if (o.kind === 'bus') { if (!wantBus()) return; SP.center.set(o.x, (o.z || 0) + 2, -o.y); SP.radius = 7; if (busN < 8 && d < 330 && (d < 40 || FR.intersectsSphere(SP))) { _m[0] = o.x; _m[1] = o.y; _m[2] = o.h; _m[3] = o.zf || o.z; _m[4] = o.zr || o.z; _m[5] = dims.bus.wb; _m[6] = o.z; matrixAt(); fb.s.setMatrixAt(busN, M4); fb.row.setX(busN, (o.plate || 0) % BLIND.length); fb.m.setMatrixAt(busN++, M4.multiply(fb.base)); } lamps(o, d, 1.02, 5.3); blinkers(o, d); return; }
    const far = o.parked ? 230 : 420; if (d > far) { hide(o); return; } if (!show(o)) return;
    const k = o.lod < 0 ? 1 : 1.12; let seen = d < 6; if (d < L[0] && !seen) { SP.center.set(o.x, (o.z || 0) + .8, -o.y); SP.radius = o.len / 2; seen = FR.intersectsSphere(SP); } if (d < L[0] && seen) nearD.push(d); let lod = seen && d < Math.min(L[0], nearMax) * (o.lod === 0 ? k : 1) ? 0 : d < L[1] * (o.lod === 1 ? k : 1) ? 1 : 2; o.lod = lod; fleet.setLod(o.gpu, lod);
    const i = o.gpu * INST * 4; const dn = o.dent; if (dn) { inst[i + 16] = dn.x; inst[i + 17] = dn.z; inst[i + 18] = -dn.y; inst[i + 19] = dn.depth; } if (moving) { const D = dims[o.kind], c = Math.cos(o.h), s = Math.sin(o.h); _m[0] = o.x - c * D.mid; _m[1] = o.y - s * D.mid; _m[2] = o.h; _m[3] = o.zf; _m[4] = o.zr; _m[5] = D.wb || 2.6; _m[6] = o.z; matrixAt(); fleet.setMatrix(o.gpu, M4); M4b.copy(M4); } else if (!o.set || o.set !== o.gpu + 1) { fleet.setMatrix(o.gpu, o.m); o.set = o.gpu + 1; }
    inst[i] = o.roll || 0; inst[i + 1] = o.steer || 0; inst[i + 2] = o.pitch || 0; inst[i + 3] = o.lean || 0; inst[i + 11] = o.parked || o.driverless ? 0 : 1; inst[i + 12] = o.dirt * (ctx.state.env.wet > .3 ? .8 : 1); inst[i + 14] = o.scripted && o.hz && o.kind === 'tipper' ? 2 : o.kind === 'taxi' && night > .2 ? 1.4 : 0;
    if (!o.parked) { const n = night > .15 + (o.late || 0) * .25 || ctx.state.env.rain > .3; o.lit = n; inst[i + 4] = n ? 2.6 : 3.4; inst[i + 5] = n ? 16 : 0; inst[i + 6] = n ? 1.5 : 0; inst[i + 7] = o.brake ? 6 : 0; const on = o.ind && ((time * 1.45 + o.phase) % 1) < .5 ? 9 : 0; inst[i + 8] = o.ind === 1 || o.ind === 2 ? on : 0; inst[i + 9] = o.ind === -1 || o.ind === 2 ? on : 0; lamps(o, d, o.wid * .37, o.len / 2); } else if (o.alarm) { o.lit = true; const on = (time * 1.45 + o.phase) % 1 < .5 ? 9 : 0; inst[i + 8] = inst[i + 9] = on; } else if (o.lit !== false) { for (let q = 4; q < 10; q++) inst[i + q] = 0; o.lit = false; }
    blinkers(o, d);
    fleet.setCast(o.gpu, d < 46, moving ? M5.copy(M4b) : o.m);
    if (d < 90) { _m[0] = o.x; _m[1] = o.y; _m[2] = o.h; _m[3] = o.parked ? 0 : o.zf; _m[4] = o.parked ? 0 : o.zr; _m[5] = dims[o.kind].wb || 2.6; _m[6] = o.z; matrixAt(); if (o.parked) { M4.copy(o.m); } M4.scale(S0.set(o.len + (o.two ? .1 : .5), 1, o.wid + (o.two ? -.05 : .55))); fleet.blob.setMatrixAt(blobN++, M4); }
  }
  let blobN = 0, poolN = 0, glareN = 0, night = 0, time = 0;
  function lamps(o, d, y, x) {                                         // pools on the road and glare in the lens
    const bright = Math.max(night, ctx.state.env.rain * .5); if (!o.lit && o.kind !== 'bus' || bright < .12) return; const c = Math.cos(o.h), s = Math.sin(o.h), one = o.two === 1;
    if (d < 150 && poolN < 158 && !one) { const l = 15, w = 7.5; _m[0] = o.x + c * (x + l / 2 - .3); _m[1] = o.y + s * (x + l / 2 - .3); _m[2] = o.h; _m[3] = 0; _m[4] = 0; _m[5] = 1; _m[6] = (o.zf || o.z) + .03; matrixAt(); M4.scale(S0.set(l, 1, w)); const p = Math.atan2((o.zf || o.z) - (o.zr || o.z), 2.6); fleet.pool.setMatrixAt(poolN, M4); fleet.poolCol.setXYZW(poolN++, .15 * night, .137 * night, .112 * night, 1);
      if (d < 70) { _m[0] = o.x - c * (x + 1.4); _m[1] = o.y - s * (x + 1.4); _m[2] = o.h + Math.PI; _m[3] = 0; _m[4] = 0; _m[5] = 1; _m[6] = (o.zr || o.z) + .03; matrixAt(); M4.scale(S0.set(3.2, 1, 3.4)); fleet.pool.setMatrixAt(poolN, M4); const k = (o.brake ? .16 : .035) * night; fleet.poolCol.setXYZW(poolN++, k, k * .06, k * .04, 0); } }
    if (d > 260 || glareN > 474) return; const { f, put } = eye(o, d), L = dims[o.kind].lamps || {}, pair = (q, r, ...k) => { if (!q) return; if (one || Math.abs(q[2]) < .12) put(q[0], 0, q[1], r, ...k); else { put(q[0], q[2], q[1], r, ...k); put(q[0], -q[2], q[1], r, ...k); } };
    if (f > .15) { const k = Math.pow(f, 1.5) * bright * 1.3; pair(L.head, one ? .35 : .95, k, k * .95, k * .82); } else if (f < -.1) { const k = -f * bright * (o.brake ? .9 : .28); pair(L.tail, .5, k, k * .05, k * .03); }
  }
  function eye(o, d) {
    const c = Math.cos(o.h), s = Math.sin(o.h), f = ((cam.x - o.x) * c + (-cam.z - o.y) * s) / (d + .1), m = o.kind === 'bus' ? 0 : dims[o.kind].mid, g = fleet.gP, G = fleet.gC; if (!o.parked) c0 = m; else c0 = 0;
    return { f, put(a, b, z, r, R, Gg, Bb) { if (glareN > 478) return; a -= c0; g.setXYZW(glareN, o.x + c * a - s * b, o.z + z, -(o.y + s * a + c * b), r); G.setXYZ(glareN++, R, Gg, Bb); } };
  } let c0 = 0;
  function blinkers(o, d) {                                            // the amber flash carries further than the lamp itself
    if (!(o.ind || o.alarm) || d > 120 || (time * 1.45 + (o.phase || 0)) % 1 >= .5) return; const { f, put } = eye(o, d), L = dims[o.kind].lamps || {}, w = f > 0 ? 'F' : 'B', k = (.32 + .5 * night) * Math.min(1, Math.abs(f) + .25); for (const [q, on] of [['ampL', o.ind === 1 || o.ind === 2 || o.alarm], ['ampR', o.ind === -1 || o.ind === 2 || o.alarm]]) { const p = L[q + w]; if (on && p) put(p[0], p[2], p[1], .55, k, k * .42, k * .04); }
  }
  obj.update = (dt, t) => { wantBus();                                  // loaded before the drive, so its shaders are built behind the loading screen
    time = t; night = clamp(ctx.state.env.night || 0, 0, 1); if (!sim && net() && net().lanesNear) start(); busState(dt); ctx.camera.updateMatrixWorld(); cam.setFromMatrixPosition(ctx.camera.matrixWorld); FR.setFromProjectionMatrix(M5.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse)); frameNo++;
    if (sim) {
      if (pendingFill && (frameNo % 20 === 1)) fill(); if (dt > 0 && ctx.phase !== 'paused') { const n = dt > .034 ? 2 : 1; for (let i = 0; i < n; i++) sim.update(dt / n, B, ctx.state.env.hour); afterHits(dt); }
      busPriority(dt); if (frameNo % 60 === 0) town = townNow(); const want = target(); if (sim.v.length < want && frameNo % 6 === 0) tryspawn(90, 400, false);
      for (let i = sim.v.length - 1; i >= 0; i--) { const v = sim.v[i], d2 = (v.x - B.x) ** 2 + (v.y - B.y) ** 2; if (v.gone && hidden(v) || d2 > 450 * 450 || v.gone && v.lane && !v.lane.next.length || d2 > 280 * 280 && sim.v.length > want + 3 && !v.scripted) { dropMesh(v); sim.remove(v); } }
    }
    blobN = poolN = glareN = busN = 0; fleet.U.uWet.value = ctx.state.env.wet; fleet.blob.material.uniforms.uK.value = .8 - .25 * night;
    if (sim) for (const v of sim.v) { const c = Math.cos(v.h) * v.wb / 2, s = Math.sin(v.h) * v.wb / 2; v.zf = ground(v.x + c, v.y + s); v.zr = ground(v.x - c, v.y - s); v.z = (v.zf + v.zr) / 2; if (v.phys || v.shunted) { draw(v, dt, true); continue; } v.pitch = damp(v.pitch || 0, v.two ? 0 : clamp(v.a * .0065, -.03, .016), 5, dt); const w = (v.steer || 0) * v.v * v.v / (v.wb || 1.1); v.lean = damp(v.lean || 0, v.two ? clamp(-w * .1, -.3, .3) + (v.two === 1 ? Math.sin(v.roll * .42) * .02 : 0) : clamp(w * .008, -.03, .03), 5, dt); draw(v, dt, true); }
    // cars caught between the bus and an oncoming one that is held: we cannot get to it, so it gives way by itself
    for (const v of scripted) if (v.hold && v.kind === 'bus' && v.letGo && busOb && busOb.idle > 12 && !busOb.atStop) { const f = (v.x - busOb.x) * Math.cos(busOb.h) + (v.y - busOb.y) * Math.sin(busOb.h); if (f > 0 && f < 160 && sim && sim.v.some(o => Math.cos(o.h - v.h) < -.5 && hyp(o.x - v.x, o.y - v.y) < 16)) { v.letGo(); break; } }
    for (const v of scripted) if (dims[v.kind]) { if (v.phys) v.z = ground(v.x, v.y); v.zf = v.zr = v.z; draw(v, dt, true); }
    for (const l of cells.values()) for (const o of l) { if (o.phys) { poseParked(o); } else if (o.farT > 0 && !o.alarm) { o.farT--; continue; } draw(o, dt, false); o.farT = o.lod === 2 && !o.phys && Math.abs(o.x - cam.x) + Math.abs(o.y + cam.z) > 90 ? 6 + (o.plate & 3) : 0; }
    if (fb) { fb.m.count = fb.s.count = busN; fb.m.visible = fb.s.visible = busN > 0; if (busN) { fb.m.instanceMatrix.needsUpdate = fb.s.instanceMatrix.needsUpdate = fb.row.needsUpdate = true; } } nearCap(); fleet.blob.count = blobN; fleet.blob.instanceMatrix.needsUpdate = true; fleet.pool.count = poolN; fleet.pool.visible = poolN > 0; if (poolN) { fleet.pool.instanceMatrix.needsUpdate = true; fleet.poolCol.needsUpdate = true; } fleet.glare.geometry.instanceCount = glareN; fleet.glare.visible = glareN > 0; if (glareN) { fleet.gP.needsUpdate = true; fleet.gC.needsUpdate = true; } fleet.flush();
  };
  return obj;
}
