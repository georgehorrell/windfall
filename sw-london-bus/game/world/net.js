/* The road network: stops, signals, crossings, traffic lanes, street furniture and parking slots. Baked by tools/net_*.py; data and API described in data/net/README.md. */
import { once, gzJson } from '../core/data.js';
import { slices } from '../core/later.js';
import { Line, CELL, hash2 } from '../core/geo.js';
const TURN = ['s', 'l', 'r', 'u'], YIELD = ['none', 'give', 'oncoming', 'signal', 'ring'];
const AMBER = 3, ALLRED = 2, REDAMBER = 2, PEDGO = 7, PEDCLEAR = 6;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/* A fixed-time junction: stages 0..n-1, then an all-round pedestrian stage. */
class Signal {
  constructor(d, id) {
    [this.name, this.x, this.y, this.kind, this.n, this.ped, this.green, this.offset] = d; this.id = id; this.ped = !!this.ped;
    this.heads = d[8].map(([x, y, h, group, f]) => ({ x, y, h, group, ped: !!(f & 1), far: !!(f & 2) }));
    this.stopLines = d[9].map(([x, y, h, group, width]) => ({ x, y, h, group, width }));
    if (this.kind === 'crossing') { this.t = 12 + this.offset; this.phase = 'g'; this.call = false; this.quiet = 40 + this.offset % 45; this.next = this.quiet; return; }
    this.start = []; let t = 0;
    for (const g of this.green) { this.start.push(t); t += REDAMBER + g + AMBER + ALLRED; }
    this.pedAt = t; if (this.ped) t += PEDGO + PEDCLEAR + 1;
    this.stretch = Math.max(0, 88 - t); this.green[0] += this.stretch; for (let i = 1; i < this.start.length; i++) this.start[i] += this.stretch; this.pedAt += this.stretch; this.cycle = t + this.stretch;
    this.now = 0;
  }
  tick(time, dt, busy) {
    if (this.kind !== 'crossing') { this.now = (time + this.cycle * 4 - this.offset % this.cycle) % this.cycle; return; }
    // on demand: green to traffic until someone presses the button
    this.t += dt; const go = (p) => { this.phase = p; this.t = 0; };
    if (this.phase === 'g') { if (busy) this.call = true; if (this.t > (this.call ? 14 : this.next)) { this.call = false; this.next = 45 + hash2(this.id, time | 0) % 60; go('a'); } }
    else if (this.phase === 'a') { if (this.t > AMBER) go('r'); }
    else if (this.phase === 'r') { if (this.t > 1 + PEDGO + PEDCLEAR) go('ra'); }
    else if (this.t > REDAMBER) go('g');
  }
  state(group) {
    if (this.kind === 'crossing') {
      if (group !== 'p') return this.phase;
      return this.phase === 'r' && this.t > 1 ? this.t < 1 + PEDGO ? 'g' : 'f' : 'r';
    }
    if (group === 'p') { const u = this.now - this.pedAt; return !this.ped || u < 1 ? 'r' : u < 1 + PEDGO ? 'g' : u < 1 + PEDGO + PEDCLEAR ? 'f' : 'r'; }
    if (group === 'x') { const u = (this.now - this.pedAt + this.cycle) % this.cycle, r = 1 + PEDGO + PEDCLEAR; return u < r ? 'r' : u < r + REDAMBER ? 'ra' : u >= this.cycle - AMBER ? 'a' : 'g'; }      // a way out of a signalled roundabout: red while people cross
    const u = this.now - this.start[group]; if (!(u >= 0)) return 'r';
    return u < REDAMBER ? 'ra' : u < REDAMBER + this.green[group] ? 'g' : u < REDAMBER + this.green[group] + AMBER ? 'a' : 'r';
  }
  /* seconds until the group next turns green (0 when green now) */
  wait(group) {
    if (this.state(group) === 'g') return 0;
    if (this.kind === 'crossing') return this.phase === 'ra' ? REDAMBER - this.t : this.phase === 'r' ? 1 + PEDGO + PEDCLEAR + REDAMBER - this.t : AMBER - this.t + 1 + PEDGO + PEDCLEAR + REDAMBER;
    if (group === 'x') return (this.pedAt + 1 + PEDGO + PEDCLEAR + REDAMBER - this.now + this.cycle) % this.cycle;
    return (this.start[group] + REDAMBER - this.now + this.cycle) % this.cycle;
  }
}

/* path between two lane ends: leaves and arrives along the lanes */
function curve(a, b) {
  const ax = a.p[a.p.length - 2], ay = a.p[a.p.length - 1], bx = b.p[0], by = b.p[1], h0 = a.smoothHeading(a.length, 1.5), h1 = b.smoothHeading(0, 1.5), d = Math.hypot(bx - ax, by - ay), t = Math.abs(wrap(h1 - h0));
  const k = t > 2.8 ? Math.max(4, d) : d * (.34 + .07 * Math.min(1.6, t)), n = Math.max(1, Math.min(12, Math.round(t * 5 + d / 12))), q = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = 1 - u, A = v * v * v, B = 3 * v * v * u, C = 3 * v * u * u, D = u * u * u;
    q.push(A * ax + B * (ax + Math.cos(h0) * k) + C * (bx - Math.cos(h1) * k) + D * bx, A * ay + B * (ay + Math.sin(h0) * k) + C * (by - Math.sin(h1) * k) + D * by);
  }
  return new Line(q);
}
const crosses = (P, Q, r) => {                                       // do two short paths come within r of each other?
  for (let i = 0; i < P.length; i += 2) for (let j = 0; j < Q.length - 2; j += 2) {
    const dx = Q[j + 2] - Q[j], dy = Q[j + 3] - Q[j + 1], l = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((P[i] - Q[j]) * dx + (P[i + 1] - Q[j + 1]) * dy) / l));
    if (Math.hypot(P[i] - Q[j] - dx * t, P[i + 1] - Q[j + 1] - dy * t) < r) return true;
  }
  for (let i = 0; i < P.length - 2; i += 2) for (let j = 0; j < Q.length - 2; j += 2) {
    const s = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (s(P[i], P[i + 1], P[i + 2], P[i + 3], Q[j], Q[j + 1]) * s(P[i], P[i + 1], P[i + 2], P[i + 3], Q[j + 2], Q[j + 3]) < 0 && s(Q[j], Q[j + 1], Q[j + 2], Q[j + 3], P[i], P[i + 1]) * s(Q[j], Q[j + 1], Q[j + 2], Q[j + 3], P[i + 2], P[i + 3]) < 0) return true;
  }
  return false;
};

export async function create(ctx) {
  const ix = await once('data/net/index.json.gz'), T = ix.tile, have = new Set(ix.tiles), tiles = new Map();
  const places = once('assets/furniture/places.json.gz').catch(() => ({})), placed = new Map();                // what photographs show at single spots stands in for the guesses, by cell: { clear: [[x, y, r]], keep: [kinds that stay], items: [[kind, x, y, h, {}]] }
  const signals = ix.signals.map((d, i) => new Signal(d, i));
  const shut = new Map(ix.closed || []);      // lane -> the routes it is closed for while the player drives them
  const crossings = ix.crossings.map(([x, y, h, width, len, sg, signal], id) => {
    const c = { id, x, y, h, width, len, kind: sg ? 'signal' : 'zebra', signal: signal < 0 ? null : signal, busy: false };
    c.state = () => c.signal === null ? 'g' : signals[c.signal].state('p'); return c;
  });
  const bySignal = new Map(); for (const c of crossings) if (c.signal !== null) (bySignal.get(c.signal) || bySignal.set(c.signal, []).get(c.signal)).push(c);
  const poles = new Map(), poleCells = new Map();
  for (const [key, name, letter, x, y, h, fx, fy, wx, wy, len, depth, shelter, cage] of ix.poles) {
    const p = { key, name, letter, x, y, h, flag: { x: fx, y: fy, h }, shelter: !!shelter, waitArea: { x: wx, y: wy, h, len, depth }, cage, routes: [] };
    poles.set(key, p); const c = Math.floor(x / CELL) + '_' + Math.floor(y / CELL); (poleCells.get(c) || poleCells.set(c, []).get(c)).push(p);
  }
  const R = {};
  for (const [id, r] of Object.entries(ix.routes)) R[id] = {
    stops: r.stops.map(([s, k], i) => { const p = poles.get(k); if (!p.routes.includes(id)) p.routes.push(id); return { ...p, i, s: s / 10, stopS: s / 10 - 4.3 }; }),
    sig: r.sig.map(([s, id, group]) => ({ s: s / 10, id, group })), cross: r.cross.map(([s, i]) => ({ s: s / 10, crossing: crossings[i] })),
  };
  const after = (a, s) => { let i = 0, j = a.length; while (i < j) { const m = i + j >> 1; if (a[m].s <= s) i = m + 1; else j = m; } return a[i]; };

  // ---- lanes, tile by tile
  const lanes = new Map(), grid = new Map(), G = 100, waiting = new Map();
  const squares = L => { const out = []; for (let s = 0; ; s = Math.min(L.length, s + 40)) { const a = L.at(s), k = Math.floor(a.x / G) + '_' + Math.floor(a.y / G); if (!out.includes(k)) out.push(k); if (s >= L.length) return out; } };      // the squares of the grid a line runs through
  const put = (l, ks = squares(l.line)) => { for (const k of ks) { const g = grid.get(k) || grid.set(k, []).get(k); let i = g.length; while (i && g[i - 1].id > l.id) i--; g.splice(i, 0, l); } };
  const TID = 65536;
  const path = p => { const o = []; let x = 0, y = 0; for (let i = 0; i < p.length; i += 2) o.push((x += p[i]) / 100, (y += p[i + 1]) / 100); return o; };                // drawn turns: centimetres, first point then steps
  function join(a, [b, t, y, prio, pts], made) {                                // a turn lane, once both ends are in
    const B = lanes.get(b); if (!B) { (waiting.get(b) || waiting.set(b, []).get(b)).push([a, [b, t, y, prio, pts]]); return; }
    const id = (a.id + 1) * TID + b, l = { id, line: made ? made.L : turn(a.line, B.line, pts), next: [b], limit: Math.min(a.limit, B.limit), width: Math.min(a.width, B.width), kind: 'turn', name: B.name, cls: a.cls, turn: TURN[t], yield: YIELD[y], prio, signal: null, crossings: [], stops: [], left: null, right: null, oneway: true, route: a.route && B.route, from: a.id, to: b, _c: null };
    if (y === 3 || y === 2) l.signal = a.signal;
    Object.defineProperty(l, 'conflicts', { get: () => l._c || (l._c = conflicts(l)) });
    lanes.set(id, l); a.next.push(id); a.next.sort((p, q) => a.rank.indexOf(p) - a.rank.indexOf(q)); B.prev.push(id); B.prev.sort((p, q) => p - q); put(l, made && made.ks);      // the order of the data, whichever tile came first
    const m = l.line.at(l.line.length / 2); each(m.x, m.y, l.line.length / 2 + 40, forget);      // pairs found before this turn was here (_cf: the list of traffic_sim.js)
  }
  const turn = (A, B, pts) => pts ? new Line(path(pts)) : curve(A, B), forget = o => { if (o.kind === 'turn') o._c = o._cf = null; };
  const each = (x, y, r, f) => { const a = Math.floor((x - r) / G), b = Math.floor((x + r) / G), c = Math.floor((y - r) / G), d = Math.floor((y + r) / G); for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const l of grid.get(i + '_' + j) || []) f(l); };
  function conflicts(l) {
    const out = [], x = l.line.at(l.line.length / 2), seen = new Set();
    for (const o of near(x.x, x.y, l.line.length / 2 + 12)) if (o.kind === 'turn' && o !== l && !seen.has(o.id) && o.from !== l.from) { seen.add(o.id); if (o.to === l.to || crosses(l.line.p, o.line.p, .9)) out.push(o.id); }
    return out.sort((p, q) => p - q);
  }
  function near(x, y, r) {
    const out = new Set(), a = Math.floor((x - r) / G), b = Math.floor((x + r) / G), c = Math.floor((y - r) / G), d = Math.floor((y + r) / G);
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) for (const l of grid.get(i + '_' + j) || []) out.add(l);
    return [...out];
  }
  function tile(tx, ty) {
    const k = tx + '_' + ty; if (!have.has(k)) return Promise.resolve(null);
    if (!tiles.has(k)) tiles.set(k, gzJson(`data/net/t_${k}.json.gz`).then(async d => {
      const rest = slices(ctx, 1.5); let gap; const furn = new Map(), park = new Map();
      for (const [cx, cy, items] of d.furn) furn.set(cx + '_' + cy, items.map(([kind, x, y, h, o]) => ({ kind, x, y, h, ...o })));
      for (const [cx, cy, items] of d.park) park.set(cx + '_' + cy, items.map(([x, y, h, kd, L]) => ({ x: x / 10, y: y / 10, h, kind: ['kerb', 'bay', 'drive'][kd], len: L / 10 })));
      if (gap = rest()) await gap; /* the lines first, a few at a time while driving; the lanes then go in all together, so nobody meets a road without its turnings */
      const add = [], mine = new Map(), turns = new Map();
      for (const [id, ni, cls, limit, w, fl, left, right, q, next, sig, cr, st] of d.lanes) {
        if (gap = rest()) await gap; const p = new Array(q.length); for (let i = 0; i < q.length; i++) p[i] = i < 2 ? q[i] : p[i - 2] + q[i]; for (let i = 0; i < p.length; i++) p[i] /= 10;
        const l = { id, line: new Line(p), next: [], rank: next.map(n => (id + 1) * TID + n[0]), prev: [], limit, width: w / 10, kind: 'road', name: d.names[ni], cls, turn: null, yield: 'none', prio: 3, oneway: !!(fl & 1), route: !!(fl & 2), ring: !!(fl & 4), left: left < 0 ? null : left, right: right < 0 ? null : right,
          signal: null, signals: [], closed: shut.get(id) || null, crossings: (cr || []).map(([i, s]) => ({ id: i, s: s / 10 })), stops: (st || []).map(([key, s]) => ({ key, s: s / 10 })), conflicts: [] };
        if (sig) { l.signals = sig.map(([id, group, s]) => ({ id, group, s: s / 10 })); l.signal = l.signals[0]; }
        add.push([l, next, squares(l.line)]); mine.set(id, l);
      }
      for (const [l, next] of add) { if (gap = rest()) await gap; for (const n of next) { const B = mine.get(n[0]); if (B) { const L = turn(l.line, B.line, n[4]); turns.set(n, { L, ks: squares(L) }); } } }
      if (gap = rest()) await gap; for (const [l, , ks] of add) { lanes.set(l.id, l); put(l, ks); }
      for (const [l, next] of add) for (const n of next) join(l, n, turns.get(n));
      for (const [l] of add) if (waiting.has(l.id)) { for (const [a, n] of waiting.get(l.id)) join(a, n); waiting.delete(l.id); }
      return { furn, park, k };
    }).catch(e => { tiles.delete(k); throw e; }));
    return tiles.get(k);
  }
  const cellTile = (cx, cy) => tile(Math.floor(cx * CELL / T), Math.floor(cy * CELL / T));
  const ensure = (x, y, r = 350) => { const a = []; for (let i = Math.floor((x - r) / T); i <= Math.floor((x + r) / T); i++) for (let j = Math.floor((y - r) / T); j <= Math.floor((y + r) / T); j++) a.push(tile(i, j)); return Promise.all(a); };

  const net = {
    minis: ix.minis || [],                                               // mini-roundabouts: x, y, radius of the dome, post = radius of a bollard on it
    signals, crossings, lanes, ensure, lanesNear: near, lane: id => lanes.get(id),
    stops: id => R[id] ? R[id].stops : [],
    poles: (cx, cy) => poleCells.get(cx + '_' + cy) || [], allPoles: poles,
    nextSignal(id, s) { const r = R[id], a = r && after(r.sig, s); return a && a.s - s < 400 ? { s: a.s, dist: a.s - s, id: a.id, group: a.group, state: signals[a.id].state(a.group), wait: signals[a.id].wait(a.group) } : null; },
    nextCrossing(id, s) { const r = R[id], a = r && after(r.cross, s); return a && a.s - s < 400 ? { s: a.s, dist: a.s - s, crossing: a.crossing } : null; },
    routeSignals: id => R[id].sig, routeCrossings: id => R[id].cross,
    laneAt(x, y, h, r = 4) { let b = null, bd = r; for (const l of near(x, y, r)) { const n = l.line.nearest(x, y), d = Math.abs(n.off) + (h === undefined ? 0 : Math.abs(wrap(l.line.smoothHeading(n.s, 2) - h)) * 4); if (d < bd) { bd = d; b = { lane: l, s: n.s, off: n.off }; } } return b; },
    placed: true,                                                        // furniture() already holds places.json.gz: do not add it again
    async furniture(cx, cy) {
      const k = cx + '_' + cy, own = (await places)[k], t = await cellTile(cx, cy), net = t && t.furn.get(k) || []; if (!own) return net;
      if (!placed.has(k)) placed.set(k, net.filter(o => (own.keep || []).includes(o.kind) || !(own.clear || []).some(c => (c[0] - o.x) ** 2 + (c[1] - o.y) ** 2 < c[2] ** 2)).concat((own.items || []).map(([kind, x, y, h, e]) => ({ kind, x, y, h, ...e }))));
      return placed.get(k);
    },
    async parking(cx, cy) { const t = await cellTile(cx, cy); return t && t.park.get(cx + '_' + cy) || []; },
    update(dt, time) {
      for (const s of signals) { let busy = false; if (s.kind === 'crossing') for (const c of bySignal.get(s.id) || []) busy ||= c.busy; s.tick(time, dt, busy); }
      const b = ctx.state.bus; tick -= dt; if (tick < 0) { tick = 1; ensure(b.x + Math.cos(b.h) * 200, b.y + Math.sin(b.h) * 200, 450).catch(e => ctx.warn('net tile', e)); }
      if (dbg) dbg.update(dt);
    },
  };
  let tick = 0, dbg = null;
  for (const s of signals) s.tick(0, 0, false);
  const s0 = ctx.data.routes['R68-in'].stops[19], a0 = ctx.data.routes['R68-in'].drive.at(s0.s); ensure(a0.x, a0.y, 300).catch(e => ctx.warn('net tile', e));
  if (ctx.q.has('netdebug')) import('./net_debug.js').then(m => { dbg = m.overlay(ctx, net); });
  return net;
}
