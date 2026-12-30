// One shift: timetable, stops, passengers, courtesy, faults. Talks to the rest through events and feature tests; every wait has a way out.
import { clamp, rng, hash2 } from '../core/geo.js';
import { Score, kerbMark, alignMark, lateMark } from './game-score.js';
import { mph, cleanStop, hhmm } from './ui-kit.js';

const DWELL = 22, FIRST = 28, MATCH = /York Street|Poulett|Lebanon|Popes Grotto|Richmond Station|George Street/;   // where the crowd gets on after a match at Twickenham
/* Arrival and departure times in seconds from sign-on. Pace allows for lights, traffic and a careful driver. */
export function timetable(route, from, to) {
  const T = []; let t = 0;
  for (let i = from; i <= to; i++) {
    if (i > from) { let leg = 9; for (let s = route.stops[i - 1].s; s < route.stops[i].s; s += 10) leg += 10 / (route.limitAt(s) * .44704 * .6); t += leg; }
    const arr = t; t += i === from ? FIRST : DWELL; T[i] = { arr, dep: t };
  }
  return T;
}

/* What control says when something goes wrong. A run goes through each list from a random place, so nothing is heard twice until all of it has been. */
const CONTROL = {
  missed: [k => `You've missed ${k}. Let them off at the next one, please.`, k => `You didn't stop at ${k}. Somebody wanted that one.`, k => `Driver, that was ${k}. You've got people who needed to get off.`, k => `${k}, driver. You've gone past it. Next stop will have to do.`, k => `I've had a call about ${k}. Did you not hear the bell?`],
  passed: [k => `You've gone past people waiting at ${k}.`, k => `There were people at ${k}, driver.`, k => `Did you see them at ${k}? They'll have to wait for the next one now.`, k => `You didn't pick up at ${k}. Please stop if they've got their hand out.`],
  off: [() => "You're off route. Turn round when it's safe, or I can put you back on it.", () => "You've come off the route again. Turn round when you can, or ask me to put you back.", () => 'Driver, that\'s not the way. Find somewhere to turn, or I can put you back on it.', () => "You've gone wrong somewhere. I can put you back on the route if you're stuck."],
  back: [() => "OK, you're back on route.", () => "That's it. You're back on it now.", () => 'Right, I can see you on the route again. Thanks.', () => "Good. Carry on from there."],
};

export class Shift {
  constructor(ctx, o) {
    const r = this.route = ctx.data.routes[o.route]; Object.assign(this, { ctx, from: o.from, to: o.to, t: 0, phase: 'atstop', stopT: 0, still: 0, prog: 0, over: 0, overStep: 0, done: false, signalSeen: {}, moved: 0, farS: 0, runner: null, off: 0, offOn: false, dist: 0, resets: 0 });
    this.watch = !!o.watch;                                       // nobody is driving: no points, no faults, no telling off, no lateness
    this.stops = r.stops.map(s => ({ ...s })); const net = ctx.mods.net; this.netStops = null; try { this.netStops = net && net.stops && net.stops(o.route); } catch (e) { ctx.warn('net.stops', e); }
    if (this.netStops) for (const n of this.netStops) if (this.stops[n.i] && Math.abs(n.s - this.stops[n.i].s) < 90) this.stops[n.i].s = n.s;
    this.time = timetable(r, o.from, o.to); this.startHour = o.hour; const n = o.to - o.from + 1; this.score = new Score(n - 1); this.R = rng(hash2(o.from * 97 + o.to, (o.seed ?? Date.now()) | 0));
    const dims = ctx.mods.bus && ctx.mods.bus.dims || {}, anc = ctx.mods.bus && ctx.mods.bus.anchors, d = v => typeof v === 'number' ? v : null;
    this.front = (d(dims.wheelbase) || 5.35) / 2 + (d(dims.frontOverhang) || 2.65); this.half = (d(dims.width) || 2.52) / 2;
    const df = anc && anc.doorFront; this.door = d(ctx.mods.drive && ctx.mods.drive.doorOffset) || d(df && (df.position ? df.position.x : df.x)) || this.front - 1.35;
    // riders: a busy, uneven little world. Everyone waiting has somewhere to be.
    const h = o.hour, peak = Math.exp(-((h - 8.3) ** 2) / 1.5) + Math.exp(-((h - 16.6) ** 2) / 5) + .35, big = /Lock|Broad|Richmond|York|Station|Kingston|Kew|Hammersmith/;
    this.waiting = []; for (let i = o.from; i < o.to; i++) { let k = Math.round((big.test(r.stops[i].name) ? 4.2 : 1.7) * (peak + .25) * (.45 + this.R() * 1.1) * (o.match && MATCH.test(r.stops[i].name) ? 2 : 1)); if (n <= 9 || i === o.from) k = Math.max(1, k); this.waiting[i] = clamp(k, 0, 10); }
    this.aboard = []; const start = Math.round(3 + this.R() * 6 * peak); for (let i = 0; i < start; i++) this.aboard.push({ ...this.rider(o.from), t: 60 });
    this.pub = ctx.state.shift = { route: o.route, from: o.from, to: o.to, next: o.from, served: [], late: 0, score: 0, mood: this.score.mood, aboard: this.aboard.length, standing: 0, bell: false, seed: o.seed, clock: o.hour, atStop: false, match: !!o.match, watch: this.watch };
    this.ex = null; this.spawned = new Set(); this.unsub = []; this.pull = null; this.appr = null; this.served = 0; this.boardedTotal = 0;
    const on = (e, f) => this.unsub.push(ctx.on(e, d => { if (!this.done && ctx.state.shift === this.pub) f(d || {}); }));
    on('score', e => { this.score.add(e.delta || 0); }); on('mood', e => this.score.feel(e.delta || 0));
    on('time', e => { this.t += e.delta || 0; });   // time lost or won in a conversation moves the shift clock, so lateness follows
    on('harsh', e => this.harsh(e)); on('kerb', e => this.fault('kerb', 7, -30, 'Clipped the kerb', 6, -3)); on('collision', e => this.hit(e));
    on('redlight', e => this.red(e.id)); on('runner', e => { this.runner = { p: e.person, t: 0 }; });
    on('passenger:board', e => { if (this.runner && e.person && e.person === this.runner.p) { this.runner = null; this.give(40, 'Waited for the runner', 4); this.score.note('courtesy'); } });
    on('courtesy', e => { this.give(e.points || 30, e.reason || 'Courteous driving', 2); this.score.note('courtesy'); });
    on('bus:placed', () => { this.farS = 0; this.lastA = 0; this.quiet = 1.2; });
  }
  control(key, k) { const l = CONTROL[key], c = this.ctl ||= {}; c[key] = c[key] === undefined ? this.R() * l.length | 0 : c[key] + 1; return l[c[key] % l.length](k); }
  end() { this.done = true; for (const f of this.unsub.splice(0)) f(); }     // once only: letting go twice would drop somebody else's handler
  rider(at) { const left = this.to - at; const k = left <= 1 ? 1 : 1 + Math.floor(Math.pow(this.R(), .8) * Math.min(left, 14)); return { dest: Math.min(this.to, at + k), t: 0, stands: this.R() < .12 }; }
  give(n, why, mood = 0) { if (this.watch) return; this.ctx.emit('score', { delta: n, reason: why, tone: 'good' }); if (mood) this.ctx.emit('mood', { delta: mood, reason: why }); }
  take(n, why, mood = 0) { if (this.watch) return; this.ctx.emit('score', { delta: n, reason: why, tone: 'bad' }); if (mood) this.ctx.emit('mood', { delta: mood, reason: why }); }
  fault(key, pen, pts, why, cool, mood, cat = 'road') { if (this.watch) return false; const k = this.cool ||= {}; if (k[key] > this.t || this.quiet > 0) return false; k[key] = this.t + cool; this.score.fault(cat, pen); this.score.note(key); this.take(pts, why, mood); return true; }
  get standing() { let n = 0; for (const p of this.aboard) if (p.stands || p.t < 9) n++; return Math.max(n, this.aboard.length - 66); }
  harsh(e) {
    const mild = e.type === 'corner' && (e.g || 0) < .29, st = this.standing > 0 && e.type !== 'accel' && !mild, w = { brake: 'Braked hard', accel: 'Pulled away sharply', corner: 'Took that corner fast' }[e.type] || 'Rough handling';
    if (this.phaseHarsh) this.phaseHarsh++; else this.phaseHarsh = 1;
    this.fault('harsh', st ? 7 : mild ? 2.5 : 4, st ? -35 : mild ? -10 : -20, w + (st ? ' with people standing' : ''), 3.5, st ? -7 : mild ? -2 : -4, 'smooth');
  }
  hit(e) { const v = e.speed || 0, k = e.kind || ''; if (/person|ped|people|cycl/.test(k) && v > 1) this.fault('person', 45, -300, /cycl/.test(k) ? 'Struck a cyclist' : /moped/.test(k) ? 'Struck a moped rider' : 'Struck a pedestrian', 8, -30); else if (/mirror/.test(k)) this.fault('mirror', 8, -40, 'Clipped a mirror', 5, -4); else this.fault('bump', v > 3 ? 18 : 9, v > 3 ? -120 : -50, v > 3 ? 'Collision' : 'Touched something', 5, v > 3 ? -15 : -6); }
  red(id) { if (this.redSeen === id && this.redT > this.t - 20) return; this.redSeen = id; this.redT = this.t; this.quiet > 0 || (this.fault('red', 20, -150, 'Passed a red light', 4, -8)); }

  /* where the front door is against stop i: along > 0 is past the flag; gap is door edge to kerb in metres, or null when unknown */
  measure(i) {
    const c = this.ctx, b = c.state.bus, n = this.netStops && this.netStops[i], co = Math.cos(b.h), si = Math.sin(b.h), dx = b.x + co * this.door - si * this.half, dy = b.y + si * this.door + co * this.half;
    let along = b.s + this.door - this.stops[i].s, gap = null;
    if (n && n.x !== undefined && Math.abs(along) < 60) { const fx = n.flag ? n.flag.x : n.x, fy = n.flag ? n.flag.y : n.y; along = (dx - fx) * Math.cos(n.h) + (dy - fy) * Math.sin(n.h); }
    const dr = c.mods.drive; if (dr && dr.gap) try { const q = dr.gap(); if (typeof q === 'number') gap = Math.max(0, q); } catch (e) { c.warn('drive.gap', e); }
    const g = c.mods.ground; if (gap === null && g && g.surface) { try { for (let k = 0; k <= 5; k += .05) { const q = g.surface(dx - si * k, dy + co * k); if (q && q.kind !== 'road' && q.kind !== 'deck') { gap = k; break; } } if (gap === 0) gap = .02; } catch (e) { c.warn('surface', e); } }
    if (gap === null && n && n.x !== undefined) gap = Math.max(0, (n.x - dx) * -Math.sin(n.h) + (n.y - dy) * Math.cos(n.h));
    if (gap === null) gap = Math.max(0, 1.05 - b.off);
    return { along, gap };
  }
  startAtStop() { this.phase = 'atstop'; this.stopT = 0; this.here = this.from; this.first = true; this.serveBegin(this.from, true); }
  spawn(i) { const p = this.ctx.mods.people; if (i > this.to || this.spawned.has(i)) return; this.spawned.add(i); if (p && p.spawnWaiting && this.waiting[i]) try { p.spawnWaiting(i, this.waiting[i]); } catch (e) { this.ctx.warn('spawnWaiting', e); } }
  serveBegin(i, first) {
    const m = this.measure(i); this.here = i; this.at = m; this.stopT = 0; this.ready = false; this.wantOff = this.aboard.filter(p => p.dest <= i).length; this.ex = null; this.pub.atStop = true; this.doorsWere = false; this.leftOver = 0;
    this.ctx.emit('stop:arrive', { stop: i, gap: m.gap, along: m.along, first: !!first });
    if (first) return;
    const late = this.t - this.time[i].arr; this.lateHere = late; this.score.mark('time', lateMark(late));
    this.score.mark('stops', kerbMark(m.gap) * .6 + alignMark(m.along) * .4);
    const ok = !this.phaseHarsh, peak = this.appr ? this.appr.peak : 1.5; this.score.mark('smooth', clamp(1.12 - Math.max(0, peak - 1.5) * .28, .3, 1) * (ok ? 1 : .6)); if (ok && peak < 2.1) this.give(peak < 1.6 ? 50 : 30, 'Smooth stop', 2);
    if (m.gap !== null && m.gap <= .7) this.give(m.gap <= .35 ? 80 : 50, m.gap <= .35 ? 'Right by the kerb' : 'Close to the kerb', 1); else if (m.gap > 1.8) this.score.note('wide'), this.watch || this.ctx.emit('mood', { delta: -2, reason: 'A long step down' });
    if (Math.abs(m.along) <= 1.2) this.give(60, 'Level with the flag'); else if (Math.abs(m.along) <= 3) this.give(30, 'Near the flag');
    if (late <= 75 && late >= -75) { this.give(40, 'On time', 1); } this.phaseHarsh = 0; this.score.note('stopsServed');
  }
  exchange() {
    const c = this.ctx, i = this.here, p = c.mods.people, off = this.aboard.filter(x => x.dest <= i), on = i < this.to ? this.waiting[i] || 0 : 0, X = this.ex = { off: off.length, on, quiet: 0, fake: !(p && p.board), n: 0 };
    this.offList = off; const stale = () => this.ex !== X;
    if (!X.fake) try { if (X.off && p.alight) p.alight(X.off, () => stale() || this.oneOff()); if (on) p.board(i, q => stale() || this.oneOn(q)); } catch (e) { c.warn('people', e); X.fake = true; }
    if (!X.fake && X.off && !p.alight) X.fakeOff = true;
  }
  oneOff(fake) { const X = this.ex; if (!X || X.off <= 0) return; X.off--; X.quiet = 0; X.n++; const p = this.offList.pop(); this.aboard.splice(this.aboard.indexOf(p), 1); this.served++; if (fake) this.ctx.emit('passenger:alight', { person: p }); }
  oneOn(q, fake) { const X = this.ex; if (!X || X.on <= 0) return; X.on--; X.quiet = 0; X.n++; this.waiting[this.here]--; this.boardedTotal++; const p = this.rider(this.here); this.aboard.push(p); if (fake) this.ctx.emit('passenger:board', { person: p }); }
  stepExchange(dt) {
    const X = this.ex; X.quiet += dt; const real = !X.fake && X.quiet < 7;       // the walking figures get seven seconds each to make progress, then the count carries on without them
    if (X.off > 0 || X.on > 0) { if (!real && X.quiet > (X.fake || X.late ? 1.15 : 0)) { X.late = true; if (X.off > 0) this.oneOff(true); else this.oneOn(null, true); if (!X.fake) X.quiet = 5.9; } }
    else if (!this.ready) { this.ready = true; const n = X.n; if (n) { this.give(10 * n, n === 1 ? 'Passenger served' : 'Passengers served', Math.min(3, n * .5)); } if (this.runner && this.runner.t > 14) this.runner = null; }
  }
  depart() {
    const i = this.here; this.pub.atStop = false; this.ctx.emit('stop:depart', { stop: i }); this.pub.served.push(i); this.ex = null;
    if (!this.ready && !this.first || this.first && !this.ready && this.doorsWere) { const n = (this.waiting[i] || 0), over = this.aboard.filter(p => p.dest <= i); if (n) { this.score.fault('care', 6); this.take(-15 * Math.min(n, 4), n === 1 ? 'Left someone behind' : 'Left people behind', -4); } if (over.length) this.overCarry(over, i); }
    if (this.runner && this.runner.t < 14) { this.take(-10, 'Left the runner behind', -3); } this.runner = null;
    if (!this.first && this.t < this.time[i].dep - 75) { this.score.note('early'); this.take(-15, 'Left ahead of time', 0); this.score.mark('time', .6); }
    this.first = false; this.pub.next = i + 1; this.pub.bell = false; this.phase = 'run'; this.pull = { t: 0, peak: 0 }; this.appr = null; this.phaseHarsh = 0; this.bellT = null; this.spawn(i + 1); this.spawn(i + 2);
  }
  overCarry(list, i) { for (const p of list) p.dest = Math.min(this.to, i + 1); this.score.fault('care', 10); this.score.note('bellIgnored'); this.take(-60, this.pub.bell ? 'Bell ignored' : 'Missed their stop', -10); }
  miss() {
    const i = this.pub.next, want = this.aboard.filter(p => p.dest <= i), wait = this.waiting[i] || 0, k = cleanStop(this.stops[i].name);
    if ((want.length || wait) && !this.watch) { this.ctx.emit('stop:missed', { stop: i }); this.score.mark('stops', 0); this.score.note('missed'); if (want.length) this.overCarry(want, i); else this.take(-50, 'Passed people waiting', -6); this.ctx.emit('say', { who: 'Control', kind: 'control', text: this.control(want.length ? 'missed' : 'passed', k) }); }
    else { if (this.watch) for (const p of want) p.dest = Math.min(this.to, i + 1); this.give(10, 'Nobody waiting, straight on'); }
    // after a wander off route several stops may have gone by at once: one telling-off is enough
    const b = this.ctx.state.bus; let j = i + 1; while (j < this.to && this.stops[j].s - b.s - this.door < -24) { this.score.mark('stops', 0); this.score.note('missed'); for (const p of this.aboard) if (p.dest <= j) p.dest = j + 1; j++; }
    this.pub.next = j; this.pub.bell = false; this.bellT = null; this.appr = null; this.spawn(j); this.spawn(j + 1);
  }
  /* seconds late (+) at this moment, judged against where the bus is */
  lateness() {
    const b = this.ctx.state.bus, T = this.time, n = this.pub.next; if (this.phase === 'atstop') { const i = this.here; return this.t > T[i].dep ? this.t - T[i].dep : this.t < T[i].arr ? this.t - T[i].arr : 0; }
    const a = this.stops[n - 1], c = this.stops[n]; if (!a || !T[n - 1]) return this.t - T[n].arr; const f = clamp((b.s + this.door - a.s) / Math.max(1, c.s - a.s), 0, 1); return this.t - (T[n - 1].dep + (T[n].arr - T[n - 1].dep) * f);
  }
  update(dt) {
    if (this.done) return; const c = this.ctx, b = c.state.bus, P = this.pub, S = this.score, v = Math.abs(b.v), m = mph(v); this.t += dt; if (this.quiet > 0) this.quiet -= dt; this.dist += v * dt; S.tick(dt);
    for (const p of this.aboard) p.t += dt; if (this.runner) this.runner.t += dt; this.still = v < .25 ? this.still + dt : 0;
    const limit = this.limit = (c.mods.drive ? b.limit : 0) || this.route.limitAt(b.s);
    /* comfort */
    const a = b.a || 0; if (this.pull) { this.pull.t += dt; this.pull.peak = Math.max(this.pull.peak, a); if (this.pull.t > 7) { const ok = !this.phaseHarsh, k = this.pull.peak; S.mark('smooth', clamp(1.1 - Math.max(0, k - 1.25) * .4, .3, 1) * (ok ? 1 : .6)); if (ok && k < 1.7 && v > 2) this.give(30, 'Smooth pull-away', 1); this.pull = null; this.phaseHarsh = 0; } }
    if (this.appr) this.appr.peak = Math.max(this.appr.peak, v > .4 && !b.reversing ? -a : 0);
    /* speed: a little over is forgiven, staying over costs more each time */
    if (m > limit + 3) { this.over += dt; const step = 1.4 + this.overStep * 3.2; if (this.over > step && !this.watch) { this.overStep++; const by = Math.round(m - limit); c.emit('overspeed', { by }); S.fault('road', 2 + this.overStep * 1.5 + by * .2); S.note('speeding'); this.take(-Math.min(80, 10 * this.overStep + 2 * by), `${by} mph over the limit`, -Math.min(4, this.overStep)); } } else if (m < limit + 1) { this.over = Math.max(0, this.over - dt); if (this.over === 0) this.overStep = 0; }
    /* doors on the move */
    if (b.doors > .15 && v > .5) this.fault('doors', 10, -50, 'Moving with the doors open', 6, -6, 'care');
    /* signals: only if nobody else reports them */
    this.signal(b, v);
    /* on route */
    const off = Math.abs(b.off || 0); this.off = off > 11 ? this.off + dt : Math.max(0, this.off - dt * 3); const away = c.mods.drive ? !!b.offroute : this.offOn ? off > 7 : this.off > 1.6; if (this.watch) this.offOn = false; else if (!this.offOn && away) { this.offOn = true; c.emit('offroute', { on: true }); this.fault('offroute', 8, -40, 'Off route', 20, -5); c.emit('say', { who: 'Control', kind: 'control', text: this.control('off') }); } else if (this.offOn && !away) { this.offOn = false; this.off = 0; c.emit('offroute', { on: false }); c.emit('say', { who: 'Control', kind: 'control', text: this.control('back') }); }
    /* stuck: no ground made for a while with nothing to wait for */
    const go = !!c.mods.input && c.mods.input.axes.throttle > .25, red = this.sig === 'r' || this.sig === 'ra';
    if (Math.abs(b.s - this.farS) > 6) { this.farS = b.s; this.prog = 0; } else if (!red && (this.phase === 'run' && (go || !b.queueing) || this.ready && b.doors < .05 && go)) this.prog += dt * (go && v < .3 && !(b.pressed > 0 && b.pressedCar) ? 4 : 1);
    /* the accelerator held against something: sooner. Once shown it stays, so there is time to press it, until the bus moves */
    const lean = (b.pressed || 0) > (b.pressedCar ? 12 : 5) && !(red && b.pressedCar);
    if (!this.stuck) { if (lean || this.prog > 45) { this.stuck = lean ? 2 : 1; this.stuckX = b.x; this.stuckY = b.y; } }
    else if (v > 1.2 || Math.hypot(b.x - this.stuckX, b.y - this.stuckY) > 1.5 || b.doors > .05 || red && (this.stuck === 1 || b.pressedCar)) { this.stuck = 0; this.prog = 0; this.farS = b.s; }
    if (this.phase === 'atstop') this.stepStop(dt, b, v); else this.stepRun(dt, b, v);
    if (this.done) return;
    /* mood settles towards a level set by punctuality */
    const L = P.late = this.watch ? 0 : this.lateness(), aim = 72 - clamp((L - 90) / 12, 0, 30); S.mood += (aim - S.mood) * dt * (S.mood > aim ? .004 : .010);
    P.mood = S.mood; P.score = Math.round(S.points); P.aboard = this.aboard.length; P.standing = this.standing; P.clock = this.startHour + this.t / 3600;
  }
  signal(b, v) {
    const net = this.ctx.mods.net; if (!net || !net.nextSignal) { this.sig = null; return; } let g = null; try { g = net.nextSignal(P0(this), b.s + this.front); } catch (e) { this.ctx.warn('nextSignal', e); }
    const o = this.sigWas; if (o && (!g || g.s > o.s + 2) && b.s + this.front > o.s && b.s + this.front < o.s + 8) { if (o.state === 'r' && v > .5 && !(this.quiet > 0) && !this.watch) this.ctx.emit('redlight', { id: o.id }); else if (this.waitedRed && o.state !== 'r') { this.give(20, 'Waited for green'); this.score.note('greens'); } this.waitedRed = false; }
    if (g) { const d = g.s - b.s - this.front; if (d < 14 && v < .3 && g.state === 'r') this.waitedRed = true; this.sig = d < 130 && d > -1 ? g.state : null; this.sigD = d; this.sigWas = { s: g.s, state: g.state, id: g.id ?? 's' + Math.round(g.s) }; } else { this.sig = null; this.sigWas = null; }
  }
  stepStop(dt, b, v) {
    this.stopT += dt; const open = b.doors > .85; if (this.stopT < 1) { const m = this.measure(this.here); this.at = m; }
    if (open && !this.doorsWere) { this.doorsWere = true; } if (open && !this.ex) this.exchange();
    if (this.ex && b.doors > .5) this.stepExchange(dt); else if (this.ex && b.doors < .2 && !this.ready) { this.waiting[this.here] = this.ex.on; this.ex = null; }
    if (this.here === this.to) { const gone = Math.abs(this.measure(this.here).along - this.at.along) > 6 && v > .5; if (gone && this.stopT > 2) return this.finish(); if (this.ready || this.stopT > 60) { this.finT = (this.finT || 0) + dt; if (this.finT > 3) this.finish(); } return; }
    if (b.doors < .1 && !this.ready && this.doorsWere === false && !(this.wantOff || this.waiting[this.here])) this.ready = true;
    const past = this.measure(this.here).along - this.at.along; if (v > .8 && past > 4 || past > 9) this.depart();
  }
  stepRun(dt, b, v) {
    if (this.offOn && Math.abs(b.off) > 9) { this.aid = null; return; }
    const i = this.pub.next, d = this.d = this.stops[i].s - b.s - this.door, last = i === this.to;
    if (this.here !== undefined) this.spawn(i);
    if (this.bellT === null || this.bellT === undefined) this.bellT = 170 + this.R() * 90; const wants = this.aboard.some(p => p.dest <= i);
    if (!this.pub.bell && wants && d < Math.min(this.bellT, (this.stops[i].s - (this.stops[i - 1] ? this.stops[i - 1].s : 0)) * .6)) { this.pub.bell = true; this.ctx.emit('bell', { stop: i }); }
    if (d < 75 && !this.appr) { this.appr = { peak: 0 }; this.phaseHarsh = 0; }
    if (d < 45 && d > -30) { const m = this.aid = this.measure(i); if (this.still > .35 && m.along > -13 && m.along < 9 && m.gap < 5) { this.phase = 'atstop'; this.aid = null; this.serveBegin(i); return; } } else this.aid = null;
    if (last) { if (d < -45 || d < -9 && this.still > 2.5) { this.score.mark('stops', .2); this.score.note('missed'); if (!this.watch) this.ctx.emit('say', { who: 'Control', kind: 'control', text: "You're a bit past the stand. That's fine, let them off there." }); this.served += this.aboard.length; this.aboard.length = 0; this.finish(); } } else if (d < -24) this.miss();
  }
  finish() { if (this.done) return; const r = this.report(); this.end(); this.ctx.emit('shift:end', { report: r }); }
  report(early) {
    const r = this.score.result(), P = this.pub, planned = this.to - this.from, got = P.served.filter(i => i !== this.from).length + (this.phase === 'atstop' && this.here !== this.from && !P.served.includes(this.here) ? 1 : 0);
    if (this.score.log.person) { r.total = Math.min(r.total, 40); r.grade = 'D'; r.verdict = 'Somebody was hurt'; }   // nothing else about the run makes up for that
    if (early && got < planned) { r.total = Math.round(r.total * (.4 + .6 * got / planned)); r.grade = 'Incomplete'; r.verdict = 'Shift ended early'; }
    return { ...r, early: !!early, score: Math.round(this.score.points), route: P.route, from: this.from, to: this.to, fromName: this.stops[this.from].name, toName: this.stops[this.to].name, planned, stopsServed: got, passengers: this.boardedTotal, carried: this.served, late: Math.round(this.lateness()), seconds: Math.round(this.t), metres: Math.round(this.dist), mood: Math.round(this.score.mood), pct: r.total, match: P.match, log: { ...this.score.log }, clock: hhmm(this.startHour + this.t / 3600) };
  }
}
const P0 = s => s.pub.route;
