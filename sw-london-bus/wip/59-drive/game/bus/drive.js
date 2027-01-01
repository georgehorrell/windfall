/* Driving: input -> steering, pedals, lane help -> Sim (drive_sim.js) -> state.bus. Also collisions, recovery, route tracking, autopilot.
   API: reset(s, routeId?) recover() setDoors(open) setHelp(0|1|2) setCam(name) occupied(r) info
   auto = {hold(): true keeps the doors open; cut(f): run f, which moves the bus, behind a cut; stopIn(): metres to the next stop} and
   auto = {on, target: s to finish at or null, stops: call at stops, dwell: seconds, cruise: m/s or null}; it also drives in title and menu phases.
   state.bus: z is the road under the wheels, heave the body's height above rest, gpitch/groll the slope under the wheels, pitch/roll the body in the world.
   root takes (x, z, y, h, gpitch, groll), root.body takes heave and the difference; both are written here every frame, after bus.update.
   Reverse: b.reversing (always a boolean), b.gear 'R', event reverse {on}; see gearLever. Impacts: drive_impact.js.
   state.bus extras: rpm, load 0..1, gearNo, air (bar), pump, purge (counter), latG (+ = turning left), lonG, lock (road-wheel angle, rad), help, auto, odo, stuck, onKerb, grade, docking 0..1.
   pitch > 0 nose up, roll > 0 leaning to the offside: root.rotation z and x. Both already include kneeling. */
import { TouchPedals } from './drive_touch.js';
import { RightTurn } from './drive_turn.js';
import { clamp, damp, wrapAngle, lerp } from '../core/geo.js';
import { Sim, isTall, overlap, lockAt, smooth, H, MPH, DMAX, G } from './drive_sim.js';
import { createImpact } from './drive_impact.js';
import { Track, wantSpeed, pedals, isPerson, firm, atRed, atLine, inRow } from './drive_path.js';

export async function create(ctx) {
  const b = ctx.state.bus, model = () => ctx.mods.bus, sim = new Sim({ ...model()?.dims, mirrorX: model()?.anchors?.mirrorL?.[0] }), D = sim.dims, FRONT = D.wheelbase / 2 + D.frontOverhang, DOOR = D.wheelbase / 2 + D.frontOverhang * .55, MID = (D.frontOverhang - D.rearOverhang) / 2;
  if (!model()?.dims?.wheelbase || !model()?.anchors?.mirrorL) ctx.warn?.('drive', 'bus sizes missing from the model; driving on the built-in ones');
  const auto = { on: ctx.q?.has?.('auto') || false, target: null, stops: true, dwell: 5, cruise: null, why: '', served: -1, hold: null, cut: null, stopIn: () => { const p = P.next; return p ? p.s - DOOR - b.s : 1e9; } };
  let mergeS = null, mergeT = 0, mergeV = 99, mergeN = 0, nearT = -9, outT = 0, pressT = 0, touchAt = -9, touchWas = null, route = null, track = null, acc = 0, prev = null, n = 0, help = 1, hd = 0, stick = 0, doorWant = 0, kneelWant = 0, bHold = 0, bDown = false, kerbT = 0, kerbDv = 0, stuckT = 0, offT = 0, overT = 0, hitT = 0, dwellT = 0, block = null, sig = null, list = [], people = [], turned = 0, lastS = 0, noHint = false, hornBtn = false, manualAt = 0, still = new Map(), want = { v: 0, why: '' }, harshT = { brake: 0, accel: 0, corner: 0 }, touched = new Map(), recS = -99, jamT = 0, sceneT = 0, lastRec = { s: -99, t: -99 }, noWay = { s: -99, n: 0, t: -99 }, asked = { s: -99, t: -99, n: 0 }, noRoom = -9, waitT = 0, toot = 0, waved = new Map(), lb = 0, hz = false, near = [], relT = 0, revHold = 0, fwdHold = 0, holdDoors = 0, cams = null, mirrors = null;
  const flat = { z: 0, kind: '' }, scratch = {};      // raw -1 = that cell is not loaded yet
  const surf = (x, y) => { const g = ctx.mods.ground; if (g && g.surface) { const r = g.surface(x, y, scratch); if (r && r.raw !== -1) return r; } flat.z = ctx.data.height(x, y); flat.kind = ''; return flat; };
  const autoOn = () => auto.on || ctx.phase === 'title' || ctx.phase === 'menu';
  const stops = () => { const N = ctx.mods.net, r = N && N.stops && route ? N.stops(route.id) : null; return r && r.length ? r : route ? route.stops : []; };
  const rect = () => { const p = sim.local(MID, 0, {}); return { x: p.x, y: p.y, h: sim.h, len: D.length, wid: D.width }; };

  const impact = createImpact({ sim, emit: (n, e) => ctx.emit(n, e), now: () => clock, person: o => isPerson(o.kind), width: D.width, length: D.length, mid: MID, front: FRONT }); let clock = 0; b.reversing = false;
  /* Reverse: standing still, let go of the brake, then press it again and hold it. Holding the brake after stopping never does it. In reverse the brake
     pedal drives backwards and the accelerator is the brake; once stopped, the accelerator selects drive again. */
  const setRev = on => { on = !!on; relT = revHold = fwdHold = 0; if (b.reversing === on) return; b.reversing = on; if (on) sim.hand = false; ctx.emit('reverse', { on }); };
  function gearLever(T, B) {
    const still = Math.abs(sim.v) < .05, shut = !doorWant && b.doors < .02 && b.kneel < .02; if (!shut) { setRev(false); return; }
    if (b.reversing) { fwdHold = still && T > .1 ? fwdHold + H : 0; if (fwdHold > .2) setRev(false); return; }
    if (!still || T > .1) { relT = revHold = 0; return; } if (B < .1) { relT += H; revHold = 0; } else if (relT > .08 && B > .35) { revHold += H; if (revHold >= (ctx.mods.input?.axes?.touch ? 1 : .4)) setRev(true); } else if (relT <= .08) relT = revHold = 0;
  }

  function placed(e) { if (!ctx.state.keepRiders) asked = { s: -1e9, t: -1e9, n: 0 };
    const r = ctx.data.routes[e.route] || route; if (!route || r !== route || !track) { route = r; track = new Track(r, D); track.surf = surf; track.islands = islands; track.net = () => ctx.mods.net; }
    sim.place(b.x, b.y, b.h, b.z); sim.z = surf(b.x, b.y).z; sim.wt = null; sim.sampled = false;
    Object.assign(track, { dock: null, dockW: 0, user: 0, d1: 0, d2: 0, avoid: [], seen: [], waits: still, over: null, overAt: -99 }); lastS = b.s = e.s; b.off = 0; b.v = 0; b.ind = 0;
    b.holdS = null; turning?.clear(); intoT = -9; if (!putting) { hereS = -999; hereT = hereN = jamT = idleT = 0; jamLim = 25; idleLim = 8; patI = 0; patT = -99; soft = false; graceS = graceI = waitS = -99; } way = null; hd = stick = acc = kerbDv = stuckT = offT = dwellT = pressT = 0; b.pressed = 0; b.queueing = false; touchWas = block = null; sig = null; noHint = false; b.deadEnd = false; endT = endSay = 0; if (b.offroute) { b.offroute = false; ctx.emit('offroute', { on: false }); } still.clear(); touched.clear(); waved.clear(); waitT = 0; doorWant = kneelWant = 0; auto.served = -1; setRev(false); impact.reset(); holdDoors = 0;
    for (const st of stops()) if (st.s < e.s + 1) auto.served = st.i;
    for (let i = 0; i < 90; i++) sim.step({ delta: 0, throttle: 0, brake: 1, lock: true }, surf, false); sim.hand = ctx.phase === 'drive' && !auto.on; sim.air = 9.6; prev = snap(); write(1); cams && cams.cut();
  }
  let islands = []; fetch('data/ground/refuges.json').then(r => r.ok ? r.json() : []).then(l => { islands = l; if (track) track.islands = l; }).catch(() => {});      // x, y, heading, length, width: traffic islands, with lit bollards on them
  ctx.on('bus:placed', placed); for (const e of ['collision', 'jolt']) ctx.on(e, () => { hitT = 1.2; });
  const place = (s, id) => { const r = ctx.data.routes[id] || route; ctx.placeBus(r, clamp(s, 0, r.drive.length)); };
  function clearAt(s, folk, gone = []) { const p = route.drive.at(s), h = route.drive.smoothHeading(s), me = { x: p.x + Math.cos(h) * MID, y: p.y + Math.sin(h) * MID, h, len: D.length + 1, wid: D.width + .3 }; for (const o of query(p.x, p.y, 14)) if (!gone.includes(o) && (folk || !isPerson(o.kind)) && overlap(me, { ...o, len: o.len || 1, wid: o.wid || 1 })) return false; const wall = ctx.mods.buildings?.blockedAt; if (wall) for (let f = -FRONT; f <= FRONT; f += 1.5) for (const l of [-1.2, 0, 1.2]) if (wall(p.x + Math.cos(h) * f - Math.sin(h) * l, p.y + Math.sin(h) * f + Math.cos(h) * l)) return false; return true; }
  /* what stands or walks between here and there: the bus must not be put past a person, an animal or a vehicle as if it went through them. Parked cars are driven round and do not count */
  let recN = 0;      // put back by itself how often, one after the other, at the same place. From the third time cones and barriers of works that are over are no reason to put the bus behind them once more
  function between(s0, s1) {
    const out = new Set(); for (let s = Math.min(s0, s1); s <= Math.max(s0, s1); s += 3) { const p = route.drive.at(s), h = route.drive.smoothHeading(s), me = { x: p.x + Math.cos(h) * MID, y: p.y + Math.sin(h) * MID, h, len: D.length, wid: D.width + .1 }; for (const o of query(p.x, p.y, 10, true)) if (!o.parked && !(recN > 2 && !o.hold && /^(works|skip|barrier|cone)/.test(o.kind || '')) && overlap(me, { ...o, len: o.len || .5, wid: o.wid || .5 })) out.add(o); }
    return [...out];
  }
  const rides = o => !!o.hit && (!o.scripted || autoOn() && !o.hold) && !isPerson(o.kind);      // ordinary traffic
  /* how far on the bus may be put without passing a light that is not green */
  function lights(s) { const N = ctx.mods.net; let f = s + FRONT - 1; for (let i = 0; i < 8 && N?.nextSignal; i++) { const g = N.nextSignal(route.id, f); if (!g || g.s > s + 130) break; if (g.state !== 'g') return g.s - FRONT - 1; f = g.s + .5; } return 1e9; }
  /* only behind the cut: no ordinary car, moving or parked, in the way for the next 15 m and more */
  function roomAhead() { const T = ctx.mods.traffic; if (T) for (const v of query(b.x, b.y, 45, true)) if (rides(v) || v.parked) { const q = route.drive.nearest(v.x, v.y, b.s + 10, 50), a = Math.abs(Math.cos(v.h - route.drive.smoothHeading(q.s))), c = Math.sqrt(1 - a * a), l = (v.len * a + v.wid * c) / 2, w = (v.wid * a + v.len * c) / 2; if (q.s + l > b.s - 5 && q.s - l < b.s + FRONT + 18 && Math.abs(q.off) < w + (v.parked ? .9 : 1.6)) { if (v.parked) T.clearAround(v.x, v.y, .1); else T.takeAway ? T.takeAway(v.id) : T.clearAround(v.x, v.y, .1); } } }
  /* where to: {at, off: [cars to take away]} or null. A free place first. By itself: the second time at the same place it may take away a car that will not move (behind the cut).
     For a person: back in lane where they are, then (or at once, with a car right in front) further on or back, and past a car only the third time, or when there is no free place at all */
  function findSpot(s, again, own, o) {
    if (o?.swept) {      // behind the cut the streets are filled anew: ordinary cars, parked ones too, are not in the way; people, animals and the story's vehicles are
      const all = query(b.x, b.y, 150, true).filter(q => rides(q) || q.parked);
      for (const d of [16, 20, 25, 32, 40, 0, -10, -20, -30, -45, -60]) if (s + d > 1 && s + d < route.drive.length - 1 && !(d > 0 && s + d > Math.min(o.max ?? 1e9, lights(s))) && (!d || between(s, s + d).every(rides)) && clearAt(s + d, true, all)) return { at: s + d, off: [] }; return null;
    }
    const red = own ? lights(s) : 1e9, ok = (d, w) => s + d > 1 && s + d < route.drive.length - 1 && !(own && d > 0 && s + d > Math.min(o?.max ?? 1e9, red)) && clearAt(s + d, true, w), free = l => { for (const d of l) if (!between(s, s + d).length && ok(d)) return { at: s + d, off: [] }; }, past = l => { if (ctx.mods.traffic?.clearAround) for (const d of l) { const w = between(s, s + d); if (w.every(rides) && !(own && w.length > 2) && ok(d, own ? [] : w)) return { at: s + d, off: w }; } };
    const on = [16, 20, 25, 32, 40, 50, 62, 75, 90], back = own ? [-10, -20, -30, -40, -55, -75, -100] : [0, -10, -20], near = [0, 4, 8, -5, 13, -10, 18, 24, -16, 32, 40], n = own ? asked.n : ctx.time - lastRec.t < 150 && Math.abs(s - lastRec.s) < 40 || noWay.n > 0 && Math.abs(s - noWay.s) < 14 ? 2 : 0;      // been here before, or found no place already: then a car that will not move is taken away
    if (o?.last > 1) {      // it has stood here far too long and one new place did not help: past whatever vehicles are there, and those in the way are gone. Never past people, animals or a story that is still on
      const all = query(b.x, b.y, 170, true).filter(q => rides(q) || q.parked);
      for (const d of [16, 20, 25, 32, 40, 50, 62, 75, 90, 110, 130, -10, -20, -30, -45, -60, -80]) if (s + d > 1 && s + d < route.drive.length - 1 && between(s, s + d).every(rides) && clearAt(s + d, true, all)) { const p = route.drive.at(s + d); return { at: s + d, off: [...new Set([...between(s, s + d), ...all.filter(q => Math.hypot(q.x - p.x, q.y - p.y) < 9 + (q.len || 1) / 2 && !clearAt(s + d, true, all.filter(z => z !== q)))])] }; } return null;
    }
    if (o?.last) return free(on) || past(on) || free([-10, -20, -30, -45, -60]) || null;
    if (o?.folk) return free([-10, -16, -25, -35, -50, -70]) || null;      // people in front: only back, never on
    if (!again && n < (own ? 1 : 2)) return free(near) || own && (free(back) || past(on)) || null;
    return n < 2 ? free(on) || free(back) || own && past(on) || null : free(on) || past(on) || own && free(back) || null;
  }
  /* now: at once, without a cut. For a person who asks (o): o.max = no further than this s, o.again = past it; only where there is room. Returns whether the bus was moved */
  function recover(now, o) {
    if (!route) return false; const own = !autoOn(); if (!own && ctx.time < noRoom && !o?.last) return false; const s = lastS, again = stuckT > .5 && block || Math.abs(s - recS) < 14 || !!o?.again, t0 = ctx.time; if (own) recN = 0; if (own) asked = { s, t: t0, n: t0 - asked.t < 150 && Math.abs(s - asked.s) < 60 ? asked.n + 1 : 0 }; if (own && !asked.n && between(s, s + 6).some(rides)) asked.n = 1; const to = findSpot(s, again, own, o); const sc = ctx.mods.script?.scene, story = own && sc && sc.s > s - 8 && sc.s < s + 60; if (story && asked.n >= 2) sc.end();      // a story stands in the road: no cut helps, the third press ends it (the animal walks off, the vehicle drives on)
    const first = own && between(s, s + 14).map(q => ({ q, d: route.drive.nearest(q.x, q.y, s + 8, 30).s - (q.len || .5) / 2 })).filter(q => q.d > s + FRONT - 1).sort((m, n) => m.d - n.d)[0];
    if (own && o?.sweep && !o.swept && !story && !(first && !rides(first.q)) && (!to ? asked.n >= 1 : asked.n >= 2 && to.at <= s)) return 'sweep';      // no way on or back, or the third time and still none on (a whole queue is not jumped in view): play/ does it again behind a cut
    if (o?.swept && !to) { roomAhead(); ctx.emit('recover', { s }); return true; }      // somebody stands in every place: the bus stays, what was in front of it is gone
    if (!own && !to) { noWay = { s, n: Math.abs(s - noWay.s) < 14 && ctx.time - noWay.t < 90 ? noWay.n + 1 : 1, t: ctx.time }; noRoom = ctx.time + 5; recS = s; return false; }   // jammed on something, or back so soon: go past it
    if (auto.on && auto.cut && now !== true) return auto.cut(() => recover(true, o)); if (!own) { recN = Math.abs(s - lastRec.s) < 14 && ctx.time - lastRec.t < 300 ? recN + 1 : 1; recS = s; lastRec = { s, t: ctx.time }; } const at = to ? to.at : s, ok = !!to;
    if (own) { if (!ok) { ctx.emit('toast', { text: story && asked.n >= 2 ? 'The way ahead is clearing. Give it a moment' : 'No room to put the bus back yet. Try again in a moment' }); return false; } recS = s; }
    const sv = auto.served, late = [doorWant, b.doors]; ctx.state.keep = own && !o?.swept; ctx.state.keepRiders = own; putting = true; try { place(at); } finally { putting = false; ctx.state.keep = ctx.state.keepRiders = false; } auto.served = sv; if (to) for (const c of to.off) { const T = ctx.mods.traffic; if (T.takeAway ? !T.takeAway(c.id) && !own : true) T.clearAround?.(c.x, c.y, .1); }      // the bus first: with somebody driving, what it was put past is behind it by now
    if (o?.swept) roomAhead(); if (!auto.on) [doorWant, b.doors] = late; b.recovered = (b.recovered || 0) + 1; ctx.emit('recover', { s: at }); if (!ctx.state.watch) ctx.emit('toast', { text: 'Back in lane' }); return true;
  }
  const posts = (x, y, r) => { const o = []; for (const m of ['furniture', 'nature']) { const l = ctx.mods[m]?.obstaclesNear?.(x, y, r); if (l) for (const e of l) if (!e.soft) { e.post = true; o.push(e); } } return o; };
  function query(x, y, r, moving) { const o = []; for (const m of moving ? ['traffic', 'people', 'script'] : ['traffic', 'people', 'script', 'buildings', 'riverside_ferry', 'riverside_river', 'furniture', 'nature']) { const f = ctx.mods[m]; if (f && f.obstaclesNear) try { const l = f.obstaclesNear(x, y, r); if (l) for (const e of l) o.push(e); } catch (e) { ctx.warn('drive obstacles ' + m, e); } } return o; }

  // ---- controls
  const setDoors = o => { doorWant = o ? 1 : 0; if (!o) kneelWant = 0; };
  const canDoors = () => Math.abs(sim.v) < 1.35;
  const setInd = v => { b.ind = b.ind === v ? 0 : v; turned = 0; };
  ctx.on('button', e => {
    const k = e.name; if (ctx.phase !== 'drive' || e.used) return; if (k === 'B') { bDown = true; bHold = 0; return; }
    if (k === 'left' || k === 'right') return cams && cams.cycle(k === 'right' ? 1 : -1); if (k === 'up') { b.wipers = (b.wipers + 1) % 3; return; } if (k === 'down') { b.headlights = !b.headlights; return; }
    if (auto.on) return;
    if (k === 'A') { if (doorWant) setDoors(false); else if (canDoors()) setDoors(true); else ctx.emit('toast', { text: 'Stop before opening the doors' }); }
    else if (k === 'X') { if (Math.abs(sim.v) < .1) kneelWant = kneelWant ? 0 : 1; } else if (k === 'Y') hornBtn = true;
    else if (k === 'LB' || k === 'RB') { if (ctx.time - lb > .4) hz = b.ind === 2; lb = ctx.time; setInd(k === 'LB' ? 1 : -1); } else if (k === 'hazards') b.ind = hz ? 0 : 2;
  });
  ctx.on('button:up', e => { if (e.name === 'Y') hornBtn = false; if (e.name === 'B') { if (bDown && bHold < 1.2 && ctx.phase === 'drive' && !auto.on) { sim.hand = !sim.hand; manualAt = sim.hand ? ctx.time : 0; } bDown = false; } });
  ctx.on('settings', s => { readHelp(s); });
  const readHelp = s => { const v = s && s.steerHelp; if (v !== undefined) help = { off: 0, gentle: 1, strong: 2 }[v] ?? clamp(+v || 0, 0, 2); }; readHelp(ctx.settings);
  ctx.on('phase', () => { hornBtn = bDown = false; });

  // ---- lane help. w -> 1: the helper steers. It yields to the stick unless the player is turning the same way as the road.
  let intoWho = null, intoT = -9, turning = null, putting = false, hereS = -999, hereT = 0, hereN = 0, graceS = -99, graceI = -99, graceN = 0, jamWho = null, soft = false, jamLim = 25, idleLim = 8, patI = 0, patT = -99, risk = 0, guard = 0, firmT = 0, idleT = 0, heldFor = 0, heldT = -9, faceT = 0, wayS = -99, waitS = -99, folkT = 0, freeT = 0, roundT = -9;
  function steerFor(ax, dt) {
    const lock = lockAt(sim.v, D.wheelbase); stick = damp(stick, ax, 14, dt); const m = Math.abs(stick), ps = Math.sign(stick) * lock * (.6 * m + .4 * m * m);
    if (!help || !track || b.reversing || Math.abs(b.off) > 9) { b.help = 0; return ps; }
    const herr = Math.abs(wrapAngle(sim.h - route.drive.smoothHeading(b.s))); if (herr > 1.2) { b.help = 0; return ps; }
    const bend = track.tightAhead(b.s) ? track.bendAt(b.s) : 0;      // in a sharp corner, a push the right way means 'round the corner', not 'out of the lane'
    const tch = !!(ctx.mods.input?.axes?.touch), ratio = m < .02 ? 1 : Math.max(clamp(hd / (ps || 1e-6), 0, 1), bend * ps > 0 ? .85 : 0, tch ? .35 : 0), base = (help === 2 ? .97 : tch ? .95 : .8) * smooth(9, 6, Math.abs(b.off)), w = base * lerp(1, ratio, smooth(.05, .25, m));
    let h = hd; if (help === 1) { const cap = (.11 + 1.6 * (hd * ps > 0 ? Math.abs(ps) : 0)) * Math.min(1, .5 + lock / .4); h = clamp(hd, -cap, cap); if (tch) h = lerp(hd, h, smooth(.06, .3, m)); }      // by touch the thumb is off the glass half the time: then she keeps to the road, round corners too
    // while the player holds the bus off line, that becomes the line; let go and it drifts home
    const here = b.off - track.shift(b.s), own = m > .12 ? 1 - w : 0; track.user += (here - track.user) * clamp(own * 6 * dt, 0, 1);
    if (m < .12) { const back = (help === 2 || tch ? .9 : .55) * dt * clamp(sim.v / 4, 0, 1); track.user -= clamp(track.user, -back, back); }
    // about to clip a kerb or a post the helper would miss: it takes more of the wheel, unless the player is firmly steering the other way
    if (n % 3 === 0) { const far = Math.round(clamp(5 + sim.v * 1.5, 9, 18)), mine = track.clearFor(sim, lerp(ps, h, w), surf, far), firm = (firmT = m > (tch ? .85 : .6) && hd * ps < 0 ? firmT + (tch ? 1.2 : 3) * dt : 0) > .9; risk = !firm && mine < far && sim.v > .3 && track.clearFor(sim, hd, surf, far) > mine ? 1 : 0; }
    guard += clamp(risk - guard, -1.2 * dt, 6 * dt); if (guard > .01) { const g = guard * (help === 2 ? 1 : .96); track.user *= 1 - Math.min(1, 3 * guard * dt); b.help = lerp(w, 1, g); return lerp(lerp(ps, h, w), hd, g); }
    b.help = w; return lerp(ps, h, w);
  }
  function plan(dt) {                                                // 20 Hz
    if (!track) return; const a = track.own = sim.own = autoOn(); track.vel = sim.v; track.thumb = !a && !!ctx.mods.input?.axes?.touch && !b.reversing; let next = null; for (const st of stops()) if (st.s - DOOR > b.s - 5 && st.i > auto.served) { next = st; break; }
    let docked = false;
    if (next) {
      const d = next.s - DOOR - b.s, slow = sim.v < Math.max(3.2, b.limit * MPH * .62) && (sim.brk > .06 || sim.v < 4) || b.ind === 1, on = a ? auto.stops && d < 60 : d < 50 && d > -9 && slow && (track.dockW > .3 || Math.abs(b.off) < 3.5);
      if (on && (!track.dock || track.dock.i !== next.i)) { if (track.dockW < .05 || !track.dock || b.s > track.dock.b + 20) { const q = { i: next.i, s: next.s, kx: ctx.mods.net?.stops ? next.x : undefined, ky: next.y }; track.setDock(q, surf, DOOR); track.dockW = 0; } }
      docked = on;
    }
    if (track.dock && b.s > track.dock.b - 2 && b.s < track.dock.b + 22) docked = true;
    track.dockW = clamp(track.dockW + (docked ? .7 : -.35) * dt, 0, 1); if (a && docked) track.dockW = Math.max(track.dockW, .99); if (!track.dockW && track.dock && !docked) track.dock = null;
    b.docking = track.dockW;
    if (n % 6 === 0) {
      list = query(sim.x + Math.cos(sim.h) * 18, sim.y + Math.sin(sim.h) * 18, 42, true).concat(posts(sim.x + Math.cos(sim.h) * 11, sim.y + Math.sin(sim.h) * 11, 16)); const keep = new Set();
      for (const o of list) { const k = o.id ?? o; keep.add(k); if (Math.abs(o.v || 0) < .2) still.set(k, (still.get(k) || 0) + .1); else still.delete(k); } for (const k of still.keys()) if (!keep.has(k)) still.delete(k);
      if (sig && sig.state === 'r') for (const [k, t] of still) if (t > 2) still.set(k, 2);
      track.slant = a ? Math.sin(sim.h - route.drive.smoothHeading(b.s)) : 0; track.scan(list, b.s, ctx.time);
      if (a) { const f = b.s + FRONT, g = ctx.mods.net?.nextSignal?.(route.id, f - 1), x = ctx.mods.net?.nextCrossing?.(route.id, f - 1), xs = x ? x.s ?? f - 1 + x.dist : 1e9; track.light = g ? { s: g.s, id: g.id, go: g.state === 'g' } : null; turning ||= ctx.mods.net?.lanesNear ? new RightTurn(ctx.mods.net, FRONT, D.length, D.width) : null; b.holdS = turning ? turning.update(route.id, route.drive, b.s, Math.max(0, sim.v), g && g.s > f - 1 ? g.s : null, g, ctx.mods.traffic?.vehicles?.() || [], track.seen, .1) : null; track.overtake(b.s, Math.max(0, sim.v), b.off, b.limit * MPH * .97, ctx.mods.traffic?.vehicles?.() || [], Math.min((g ? g.s : 1e9) - f, xs - f, (next && auto.stops ? next.s - DOOR : 1e9) - b.s, (auto.target ?? route.drive.length) - b.s) - 12, .1); b.out = !!track.over && !track.over.own || !!b.out && b.off < track.shift(b.s) - .6; mergeS = merging(.1); } else { mergeS = b.mergeS = null; mergeV = 99; b.holdS = null; turning?.clear(); track.over = null; b.out = false; } b.queueing = track.seen.some(e => e.s > b.s && e.s < b.s + 14 && !e.person && !e.post && !e.o.parked && Math.abs(e.v) < 3 && Math.abs(e.off - track.shift(e.s)) < e.ho + D.width / 2);
      const N = ctx.mods.net, f = b.s + FRONT, sg = N && N.nextSignal ? N.nextSignal(route.id, f - 1) : null;
      if (sg) {                                                      // over = what the light showed as the nose crossed the line; dec = the one decision per amber
        const was = sig && Math.abs(sg.s - sig.s) < .5 ? sig : null, d = sg.s - f, v = Math.max(0, sim.v); sg.over = d > 1 ? undefined : was?.over; sg.dec = a ? was?.dec : null; if (d <= .03) sg.over ||= was ? was.state : sg.state;
        if (sg.state === 'g') sg.dec = null; else if (!sg.dec || sg.state !== 'a' && sg.dec.go) { const r = d - v * .6, need = v * v / 2 / Math.max(.1, r - .5), go = sg.state === 'a' && v > .5 && need > 2.2, gap = clamp(r - v * v / 2.6, .7, 2); sg.dec = { go, gap, A: clamp(v * v / 2 / Math.max(.1, r - gap), 1.15, 4.5) }; }      // .6 s until the brakes bite
        if (sg.dec && !sg.dec.go) sg.dec.B = clamp(v * v / 2 / Math.max(.3, d - v * .3 - .3), sg.dec.A, sg.state === 'a' ? 2.4 : 4.5);      // what it takes from here: firmer when falling behind
      }
      if (sig && (!sg || sg.s > sig.s + .5) && f >= sig.s && sig.s > f - 4 && (sig.over || sig.state) === 'r' && sim.v > .4 && !ctx.state.shift) ctx.emit('redlight', { id: sig.id ?? Math.round(sig.s) }); sig = sg;
    }
    if (a || help) hd = track.steer(sim, b.s, surf); if (a && way && way.d < 2 * way.l) hd = track.d1 = way.d < way.l ? way.a : -way.a; if (a && track.user) track.user *= .97;
    return next;
  }
  /* is there a way past whoever stands there? A few turns of the wheel tried from where we stand: out, back, and on along the lane. Body, mirrors and wheels must stay clear all the way, by a hand's breadth or by as much as there is now.
     Returns {id, a, l, d}: lock a for l m, then -a for l m; d = how far along we are. with = a way already being driven: is it still good? */
  let way = null;
  /* boxes for the looks ahead, filled again and again: a new one for every vehicle and every step of the way would be a megabyte of waste a second. Never keep one */
  const B0 = {}, B1 = {}, B2 = {}, B3 = {}, B4 = {}, P0 = {}, P1 = {}, put = (B, x, y, h, len, wid) => { B.x = x; B.y = y; B.h = h; B.len = len; B.wid = wid; return B; }, boxOf = (B, o) => put(B, o.x, o.y, o.h, o.len || 1, o.wid || 1), wider = (B, A, wid) => put(B, A.x, A.y, A.h, A.len, wid), soon = (me, o, T) => overlap(me, put(B3, o.x + Math.cos(o.h) * o.v * T, o.y + Math.sin(o.h) * o.v * T, o.h, o.len || 1, o.wid || 1));
  function wayPast(who, go) {
    const wb = D.wheelbase, Q = wb / 2 + MID, am = wb / 2 + D.mirrorX - .25, L = route.drive, X0 = sim.x - Math.cos(sim.h) * wb / 2, Y0 = sim.y - Math.sin(sim.h) * wb / 2, body = (x, y, h, m) => put(B0, x + Math.cos(h) * Q, y + Math.sin(h) * Q, h, D.length + m / 2, D.width + m), arms = (x, y, h, m) => put(B1, x + Math.cos(h) * am, y + Math.sin(h) * am, h, .8, D.mirrorWidth + m), off = k => k === 'foot' || k === 'grass' || k === 'garden' || k === 'water';
    const objs = track.seen.filter(e => Math.hypot(e.o.x - sim.x, e.o.y - sim.y) < 26).map(e => { const o = { x: e.o.x, y: e.o.y, h: e.o.h, len: e.o.len || .3, wid: e.o.wid || .3, person: e.person || !!e.o.person }, tall = !e.post && isTall(e.o), w = Math.abs(e.o.v || 0) > .2 ? e.o.v : 0; let m = e.person ? go ? .8 : 1.2 : .2; while (m > .05 && (overlap(body(X0, Y0, sim.h, m), o) || tall && overlap(arms(X0, Y0, sim.h, m), o))) m -= .05; return { near: e.s > b.s + FRONT - .5, o, tall, w, m: Math.max(.03, m - .02) }; }), end = who.s + who.hs + 6.5;
    if (objs.some(e => e.o.person && e.near && e.m < (go ? .45 : .9))) return null;      // past people only with a good quarter of a metre and more on either side
    const good = (a, l, d0) => { let h = sim.h, x = X0, y = Y0, lk = sim.delta;
      for (let d = .5; d <= 20; d += .5) { let to; if (d0 + d <= l) to = a; else if (d0 + d <= 2 * l) to = -a; else { const q = L.nearest(x + Math.cos(h) * wb / 2, y + Math.sin(h) * wb / 2, b.s + d, 12); if (q.s > end) return true; to = clamp(wb * track.curv(q.s) - .1 * (q.off - track.shift(q.s)) - .9 * wrapAngle(h - L.smoothHeading(q.s)), -.5, .5); }
        lk += clamp(to - lk, -.17, .17); const dh = .5 * Math.tan(lk) / wb; x += Math.cos(h + dh / 2) * .5; y += Math.sin(h + dh / 2) * .5; h += dh; const T = Math.min(3, d / .6);
        for (const e of objs) { const o = e.w ? put(B2, e.o.x + Math.cos(e.o.h) * e.w * T, e.o.y + Math.sin(e.o.h) * e.w * T, e.o.h, e.o.len, e.o.wid) : e.o; if (Math.hypot(o.x - x, o.y - y) < 13 && (overlap(body(x, y, h, e.m), o) || e.tall && overlap(arms(x, y, h, e.m), o))) return false; }
        if (surf) for (const w of [1.15, -1.15]) if (off(surf(x + Math.cos(h) * wb - Math.sin(h) * w, y + Math.sin(h) * wb + Math.cos(h) * w).kind) || off(surf(x - Math.sin(h) * w, y + Math.cos(h) * w).kind)) return false; }
      return true; };
    if (go) return good(go.a, go.l, go.d) ? go : null;
    for (const { o, tall } of objs) if (overlap(body(X0, Y0, sim.h, 0), o) || tall && overlap(arms(X0, Y0, sim.h, 0), o)) return null;      // it touches us already: no lock gets out of that
    for (const a of [0, .1, -.1, .2, -.2, .32, -.32, .45, -.45, .58, -.58]) for (const l of [1.5, 3, 4.5, 6]) if (good(a, l, 0)) return { id: who.o.id ?? who.o, a, l, d: 0, who, t: ctx.time };
    return null;
  }
  /* Turning right we keep out to the left, for the cars that wait in the middle of the lane coming the other way. Where one that turns into the same road stands or comes to a stop on that very side, we would put the nose in front of it and both would wait: then along the line itself, if that is clear. trim: 0 = as far out as usual, 1 = not at all */
  function lessOut(dt) {
    let to = 0; const s = b.s, L = route.drive, k0 = track.trim || 0; if (track.seen?.length && !track.over && !track.avoid.length) {
      let out = false; for (let d = 0; d <= 18 && !out; d += 3) out = track.curv(s + d) < -.035; if (out) { const l = track.seen.filter(e => !e.person && !e.post && !e.fixed && !e.o.parked && Math.abs(e.o.v || 0) < 3.5 && Math.hypot(e.o.x - sim.x, e.o.y - sim.y) < 22 && Math.cos(e.o.h - sim.h) < .3);
        if (l.length) { const hits = (k, m) => { track.trim = k; for (let d = .5; d <= 16; d += 1.5) { const at = Math.min(s + d, L.length), p = L.at(at), n = L.smoothHeading(at, 2), h = track.bodyAt(at), o = track.shift(at) + (b.off - track.shift(s)) * Math.max(0, 1 - d / 8), me = put(B0, p.x - Math.sin(n) * o + Math.cos(h) * MID, p.y + Math.cos(n) * o + Math.sin(h) * MID, h, D.length, D.width + 2 * m);
            for (const e of l) { const T = Math.min(1.5, d / Math.max(1.5, sim.v)) * (e.o.v || 0), f = put(B1, e.o.x + Math.cos(e.o.h) * T, e.o.y + Math.sin(e.o.h) * T, e.o.h, e.o.len || 1, e.o.wid || 1); if (overlap(me, f)) return true; } } return false; };
          if (hits(0, k0 > 0 ? .7 : .45) && !hits(1, .25)) to = 1; track.trim = k0; } } }
    track.trim = clamp(k0 + clamp(to - k0, -.5 * dt, .9 * dt), 0, 1); }
  function autopilot(next, dt) {
    lessOut(dt);
    const s = b.s, N = ctx.mods.net, end = auto.target ?? route.drive.length - FRONT - 1, to = next && auto.stops && next.s - DOOR < end ? next.s - DOOR : null, at = Math.min((to ?? 1e9) - 1, end), lim = []; for (const [a, m] of route.limits) if (a > s && a < s + 70) lim.push([a - s, m]);
    const cr = N && N.nextCrossing ? N.nextCrossing(route.id, s + FRONT - 1) : null, cd = cr ? cr.dist !== undefined ? cr.dist + FRONT - 1 : cr.s - s : 0;
    want = wantSpeed(track, sim, s, { off: b.off, limit: b.limit, cruise: auto.cruise, limits: lim, stopAt: at, signal: sig && !sig.over && sig.dec && !sig.dec.go ? { dist: sig.s - s, gap: sig.dec.gap, A: sig.dec.A, B: sig.dec.B } : null, crossing: cr && (cr.crossing ?? cr).busy && (cr.crossing ?? cr).kind !== 'signal' && cd > FRONT && cd < 60 ? cd : null, surf, ignore: o => (waved.get(o.id ?? o) || 0) > ctx.time });
    // a vehicle the story has just let go, and it has the right of way for the moment (traffic.js hands it out, and takes it back after 8 s without movement): stand back and don't start to pass, and stay put while it swings by. Once we are beside it ourselves we go on
    const its = track.seen?.find(e => e.o.turnOf === 'it' && e.s < s + 45 && (e.s - e.hs > s + FRONT - .5 || sim.v < 1 && Math.abs(e.o.v || 0) > .3 && e.s + e.hs > s - 1 && Math.abs(e.off - b.off) < 5)); if (its) { const d = its.s - its.hs - s - FRONT - 5, v = d < .3 ? 0 : Math.sqrt(2.2 * d); way = null; if (v < want.v) want = { v, why: 'blocked', who: its, a: Math.min(want.a, -firm(sim.v, 0, Math.max(.5, d))) }; }
    if (mergeS !== null) { const d = mergeS - s - FRONT, v = d < .25 ? 0 : Math.sqrt(2.3 * Math.max(0, d - .2)); if (v < want.v) want = { v, why: 'turn', who: null, a: Math.min(want.a, -firm(sim.v, 0, Math.max(.3, d))) }; }      // changing lanes: a gap first
    if (mergeV < want.v) want = { v: mergeV, why: 'turn', who: null, a: Math.min(want.a, -Math.min(2, .5 + Math.max(0, sim.v - mergeV))) };
    if (b.holdS != null) { const d = b.holdS - s - FRONT, v = d < .25 ? 0 : Math.max(.4, Math.sqrt(2.3 * Math.max(0, d - .2))); if (v < want.v) want = { v, why: 'turn', who: null, a: Math.min(want.a, -firm(sim.v, 0, Math.max(.3, d))) }; }      // turning right: the ones coming the other way first
    // steering back in after a pass, and the mirror would still meet a post: stand
    if (a0Over() && sim.v > .05) { const X = D.mirrorX, w = D.mirrorWidth / 2; for (const e of track.seen) if (e.post && isTall(e.o) && e.off > 0 && e.s > s - 2 && e.s < s + X + 7) { let hitAt = 0; const cv = Math.tan(sim.delta) / D.wheelbase; for (let d = .3; d < 5 && !hitAt; d += .3) { const h = sim.h + cv * d, x = sim.x + Math.cos(sim.h + cv * d / 2) * d + Math.cos(h) * X - Math.sin(h) * w, y = sim.y + Math.sin(sim.h + cv * d / 2) * d + Math.sin(h) * X + Math.cos(h) * w; if (Math.hypot(x - e.o.x, y - e.o.y) < .28 + (e.o.wid || .2) / 2) hitAt = d; } if (hitAt) { const v = Math.sqrt(2.4 * Math.max(0, hitAt - .9)); if (v < want.v) want = { v, why: 'post', who: e, a: Math.min(want.a, -firm(sim.v, 0, Math.max(.2, hitAt - .5))) }; } } }
    // Whatever the rules below decide: three minutes without getting 3 m further than ever before, stops and talks not counted, and the bus is put on; if that does not help, past what stands there. Being put back is not getting on
    { const st = ctx.mods.script?.scene; if (s > hereS + 3 || s < hereS - 120) { hereS = s; hereT = hereN = 0; } else if (!(dwellT > 0) && b.doors < .05 && !(st && st.phase === 'ask') && end - s > 3 && !b.deadEnd) hereT += dt;
      if (hereT > 180) { hereN++; hereT = hereN > 3 ? 60 : 150; const on = st && st.s > s - 8 && st.s < s + 60; if (on) st.end(); else { jamT = idleT = waitT = 0; way = null; recS = s; recover(false, { last: hereN }); return { throttle: 0, brake: .5 }; } } }
    // somebody standing in the road: a toot after 4 s, creep after 7, and go (they step aside) after 12, or 25 if they are walking about
    // One clock for all who stand there, however many: it runs until we have moved on 3 m or the road has been free for 3 s
    if (want.person) { if (Math.abs(s - waitS) > 3) { waitS = s; waitT = folkT = 0; } freeT = 0; } else if ((freeT += dt) > 3 && !way?.folk) waitT = folkT = 0;
    if (want.person && sim.v < .8) { const o = want.person, stands = Math.abs(o.v || 0) < .3, t = waitT; waitT += dt; folkT += dt; const at = q => t < q && waitT >= q; if (at(4) || at(12) || at(25) || at(40)) toot = ctx.time + .35;
      if (at(stands ? 12 : 25) || at(26) || at(41)) { const l = (track.seen || []).filter(e => e.person && e.s > s && e.s < s + FRONT + 14 && Math.abs(e.off - track.shift(e.s)) < D.width / 2 + 1.2); for (const e of l) waved.set(e.o.id ?? e.o, ctx.time + 40); ctx.emit('road:clear', { s, people: l.map(e => e.o) }); }
      if (waitT > 8 && !way && folkT > 2.5) { folkT = 0; const l = track.seen.filter(e => e.person && e.s > s && e.s < s + FRONT + 12 && Math.abs(e.off - track.shift(e.s)) < D.width / 2 + 1), last = l.reduce((m, e) => !m || e.s > m.s ? e : m, null); if (last && !l.some(e => Math.abs(e.o.v || 0) > .3)) { way = wayPast(last); if (way) way.folk = true; } }
      if (waitT > 60) { waitT = 0; recS = s; recover(false, { folk: true }); return { throttle: 0, brake: .5 }; } }      // the last resort: back to a free place. findSpot never puts the bus past or onto a person
    // swept path: would the body touch anything over the next few metres (corners, tight squeezes)?
    if (track.seen?.length) scan: for (let d = 1.5; d < 13; d += 1.5) { const at = Math.min(s + d, route.drive.length), p = route.drive.at(at), h = route.drive.smoothHeading(at), o = track.shift(at), bt = track.bodyAt(at); for (let two = Math.abs(wrapAngle(bt - h)) > .01 ? 1 : 0; two >= 0; two--) { const bh = two ? h : bt, me = put(B0, p.x - Math.sin(h) * o + Math.cos(bh) * MID, p.y + Math.cos(h) * o + Math.sin(bh) * MID, bh, D.length, D.width + .2), wide = wider(B1, me, D.width + 1.1); for (const e of track.seen) if (!e.person && !(e.v > 1) && e.s > s && Math.hypot(e.o.x - me.x, e.o.y - me.y) < 9) { const z = overlap(me, boxOf(B2, e.o)); if (!z && d > 2 && Math.abs(track.curv(at)) > .035 && want.v > 1.8 && overlap(wide, boxOf(B2, e.o))) { const u = Math.max(1.6, Math.sqrt(2.5 + 1.8 * (d - 2))); if (u < want.v) want = { v: u, why: 'squeeze', a: want.a }; } if (z && z.d > (e.post ? .12 : .06)) { const v = Math.sqrt(2 * .9 * Math.max(0, d - 2.2)); const n = e.post ? 0 : firm(sim.v, 0, d - .9); if (v < want.v) want = { v, why: 'blocked', who: e, a: Math.min(want.a, -.9, -n) }; break scan; } } } }
    // a car that stands with its nose in our way: from as far off as it takes to stop, by its true outline. The look at the lock below reaches 6 m, which is enough at walking pace only
    if (sim.v > 3 && track.seen) { const l = track.seen.filter(e => !e.person && !e.post && !e.fixed && !e.o.parked && e.still && e.s > s + 4 && e.s < s + 34); if (l.length) for (const q of track.poses(sim, s, 3, 3 + sim.v * sim.v / 2.6, .5)) { let v = 99; const me = put(B0, q.x + Math.cos(q.h) * MID, q.y + Math.sin(q.h) * MID, q.h, D.length, D.width + .2); let who = null; for (const e of l) { const o = boxOf(B2, e.o); if (overlap(me, o)) { v = Math.sqrt(2.4 * Math.max(0, q.k - 1.5)); who = e; break; } if (overlap(wider(B1, me, D.width + .5), o)) v = Math.sqrt(3.2 + 2 * q.k); }
      if (v < want.v) want = { ...want, v, why: 'squeeze', a: Math.min(want.a, -1.2, who ? -firm(sim.v, 0, q.k - 1.2) : 0) }; if (who) break; } }
    // before a tight turn the same for somebody rolling along beside our line: where will they be when the nose swings out there
    if (sim.v > 2 && track.seen && [4, 8, 12, 16, 20].some(d => Math.abs(track.curv(s + d)) > .045)) { const l = track.seen.filter(e => !e.person && !e.post && !e.fixed && !e.o.parked && e.v > .3 && e.v < sim.v + 1 && e.s > s + 3 && e.s < s + 18 && Math.abs(e.off - track.shift(e.s)) > 1.8 && Math.abs(e.off) < 6); if (l.length) beside: for (const q of track.poses(sim, s, 1, 15, 1)) { const T = q.k / Math.max(1.5, sim.v), me = put(B0, q.x + Math.cos(q.h) * MID, q.y + Math.sin(q.h) * MID, q.h, D.length + .6, D.width + .5); for (const e of l) if (soon(me, e.o, T)) { const v = Math.max(0, e.v - .8); if (v < want.v) want = { ...want, v, why: 'squeeze', who: e, a: Math.min(want.a, -1.4) }; break beside; } } }
    // and where the lock is really taking us (the rear axle follows the nose; at a crawl the wheel is round to where it is being turned within the next metre)
    if (track.seen?.length) turn: { const wb = D.wheelbase, Q = wb / 2 + MID; let h = sim.h, x = sim.x - Math.cos(h) * wb / 2, y = sim.y - Math.sin(h) * wb / 2, near = null, by = false, slim = false, lk = sim.delta; const rt = sim.v < 2 ? .4 / Math.max(1, sim.v) : 0; const bend = q => track.curv(q) + (track.shift(q + 1.5) - 2 * track.shift(q) + track.shift(q - 1.5)) / 2.25, k0 = bend(s); let px = x, py = y, ph = h; const tight = heldFor > 5 || sim.v < 1 && roundT > ctx.time, slip = tight ? .1 : .15, more = !tight && ctx.time - nearT < .6 && sim.v > .5 ? .2 : 0;      // stood a while: then with a hand's breadth less
      for (let d = .15, st = .15; d <= 6; st = d < 1.4 ? .15 : .75, d += st) { lk += clamp(track.d1 - lk, -rt * st / .75, rt * st / .75); const e0 = st * Math.tan(lk) / wb; px += Math.cos(ph + e0 / 2) * st; py += Math.sin(ph + e0 / 2) * st; ph += e0; const pm = put(P0, px + Math.cos(ph) * Q, py + Math.sin(ph) * Q, ph, D.length, D.width + slip), dh = st * (Math.tan(lk) / wb + bend(s + d - .4) - k0);      // pm: with the wheels as they are, for posts; me: with the bend ahead, for cars, which stand further out
        x += Math.cos(h + dh / 2) * st; y += Math.sin(h + dh / 2) * st; h += dh; const me = put(B0, x + Math.cos(h) * Q, y + Math.sin(h) * Q, h, D.length, D.width + slip); const am = Q - MID + D.mirrorX - .25, arm = put(B1, x + Math.cos(h) * am, y + Math.sin(h) * am, h, .8, D.mirrorWidth + slip + more + (tight ? 0 : .1 * (d - .75))), me2 = more ? wider(P1, me, me.wid + more) : me;      // the mirrors, all the way they come: only what is as tall as a van
      for (const e of track.seen) { if (e.person || e.s <= s - (e.post ? 0 : 7.5) || Math.hypot(e.o.x - me.x, e.o.y - me.y) > 11) continue; const w = Math.abs(e.o.v || 0), across = w > .2 && w < 4 && Math.abs(e.v) < .85 * w || w > .2 && w < 1.6 && e.v < 0; const mv = w > .2 && w < 7 && e.v > -.2 * w && e.s > s + 1; if (!across && !mv && Math.abs(e.v) >= 1) continue; const o = boxOf(B2, e.o); const tall = !e.post && isTall(e.o); if (mv) { const T = d / Math.max(1.5, sim.v), f = put(B3, o.x + Math.cos(o.h) * e.o.v * T, o.y + Math.sin(o.h) * e.o.v * T, o.h, o.len, o.wid); if (overlap(wider(B4, me, D.width + .3), f) || tall && overlap(wider(B4, arm, D.mirrorWidth + .3), f)) { near = { e, d }; break; } if (!across) continue; }      // going our way or turning in: where it will be when we are there
        if (overlap(e.post || e.fixed ? pm : me2, o) || track.round.has(e.o.id ?? e.o) && overlap(me2, o) || tall && overlap(arm, o) || across && d <= 3 && (soon(me, e.o, .7) || soon(me, e.o, 1.4))) { near = { e, d }; break; } if (tall && !e.post && d <= 2.25) { const a0 = put(B3, px + Math.cos(ph) * am, py + Math.sin(ph) * am, ph, .8, D.mirrorWidth + .1); if (overlap(a0, o)) { slim = true; if (d <= .75) { near = { e, d }; break; } } }      // with the lock as it is now: the wheel may not be round in time
        if (!e.post && !e.fixed && d <= 2.25 && !slim && e.still && overlap(wider(B3, pm, D.width + .1), o)) { slim = true; if (d <= .8) { near = { e, d }; break; } }
        if (!e.post && want.v > 1.8 && !by) by = d <= 3 && overlap(wider(B3, me, D.width + .45), o) || tall && overlap(wider(B3, arm, D.mirrorWidth + .35 + .1 * d), o); } if (near) break; }      // across: a car rolling through our path counts where it is and where it will be in a moment
      if (slim && !near) want = want.v > .5 ? { v: .5, why: 'squeeze', a: Math.min(want.a, -1.4) } : { ...want, a: Math.min(want.a, -1.4) };      // told to go slower still: then that reason stands, and whom we wait for      // a mirror only just past something tall: so slowly that it can still stop
      if (by && want.v > 1.8) want = { v: 1.8, why: 'squeeze', a: Math.min(want.a, -.9) };      // a hand's breadth past somebody: at walking pace
      if (!near) { if (sim.v > .5) heldFor = 0; break turn; } if (!near.e.post && !near.e.fixed) nearT = ctx.time; const { e, d } = near, car = !e.o.parked && !e.post && !/^(parked|skip|barrier|cone|works)/.test(e.o.kind || ''), stop = tight && e.still ? .75 : 1.5, waits = car && d <= stop; if (sim.v <= .5 && !waits) break turn;      // a car that only waits: stop short of it and stay there, however slowly we were going
      if (waits) { heldT = ctx.time; heldFor += dt; } const v = waits ? 0 : tight && car ? .3 : Math.max(.35, Math.sqrt(2.4 * Math.max(0, d - (car ? stop : 1.2)))), n = e.post || e.fixed ? 0 : firm(sim.v, 0, d - (car ? 1.2 : .5)); if (v < want.v) want = { v, why: 'squeeze', who: e, a: Math.min(want.a, -1.2, -n) }; }
    // leaving a stop: nobody alongside, or about to be, where we are pulling out to. They have ten seconds, then we go anyway and they give way
    if (sim.v > 3 || dwellT > 0) outT = 0; else if (track.dock && track.dockW > 0 && s > track.dock.b - 3 && s < track.dock.b + 14 && outT < 10 && track.seen) {
      let clash = false; for (const e of track.seen) { const w = Math.abs(e.o.v || 0); if (e.person || e.post || e.o.parked || w < .3 || e.s > s + 14) continue; for (let t = .4; t < 3.2 && !clash; t += .4) { const g = Math.min(sim.v * t + .45 * t * t, 9), at = s + g, u = Math.min(1, g / 9), p = route.drive.at(at), h = route.drive.smoothHeading(at), o = b.off * (1 - u) + track.shift(at) * u, C = Math.cos(h), Z = Math.sin(h), bh = track.bodyAt(at);
        clash = soon(put(B0, p.x - Z * o + Math.cos(bh) * MID, p.y + C * o + Math.sin(bh) * MID, bh, D.length + .6, D.width + .5), e.o, t); } if (clash) break; }
      if (clash) { outT += dt; want = { v: 0, why: 'pulling out', a: Math.min(want.a, -1.2) }; } }
    auto.why = want.why; const wh = want.who, inLine = wh && !wh.post && Math.cos(wh.o.h - route.drive.smoothHeading(wh.s)) > .85 && (Math.abs(wh.off - track.shift(wh.s)) < 1.1 || /^cyclist/.test(wh.o.kind || '') && track.queued(wh)) && (atRed(wh.o) || wh.o.why !== 'bus' && wh.o.lead?.id !== 'bus'), waits = !!wh && !wh.post && !wh.person && !wh.o.parked && wh.s > s + FRONT - .5 && Math.cos(wh.o.h - route.drive.smoothHeading(wh.s)) > .85 && atRed(wh.o), atLight = waits && !!sig && !sig.over && sig.state !== 'g' && sig.s - s < 70;      // waits: going our way, and at a red light: nobody to go round, and no time of ours that counts while it is red, whatever keeps us back from them (atLight). inLine: standing in our lane like anybody in a queue. Whoever stands across it or waits for us is not a queue
    const scene = q => q && /^s\d/.test(String(q.o.id ?? '')), letGo = q => !!q.o.lane && !q.o.hold && (q.o.still || 0) >= 10 && !(q.o.rev > 0), told = scene(wh) && !letGo(wh);      // letGo: the story has let it go, it is ordinary traffic again, and it has stood for ten seconds without backing away from us
         // part of a story (a swan, deer, a stuck bus): they take up to a minute and end by themselves, so wait and do not go round
    // both stand and wait for each other: after two and a half seconds we go round, if there is room; if not we stay, and it is for them to move
    if (sim.v < .15 && wh && !wh.person && !wh.post && wh.still && !wh.o.parked && !told && !inLine && !waits && !its && /^(blocked|squeeze|oncoming)$/.test(want.why)) { faceT += dt; if (faceT > 2.5) { faceT = 1.7; if (!way && !bikeBy() && Math.abs(s - wayS) > 2) way = wayPast(wh); } } else if (sim.v > .4) faceT = 0;
    if (way && (bikeBy() || waits)) way = null;      // that path keeps clear of the car, not of the cyclist
    if (way) { way.d += Math.abs(sim.v) * dt; way.still = sim.v < .1 ? (way.still || 0) + dt : 0; if (way.still > 4) wayS = s; if (way.still > 4 || way.d > 2 * way.l + 6 || ctx.time - way.t > 40 || dwellT > 0 || !wayPast(way.who, way)) way = null; }
    if (way && (!want.who || (way.folk || !want.who.person) && Math.abs(want.who.o.v || 0) < .5) && (way.folk && want.why === 'person' || /^(blocked|squeeze|oncoming|follow|limit|bend)$/.test(want.why))) { if (sim.v > .1) jamT = idleT = 0; else jamT += dt; want = { v: .6, why: 'squeeze', who: way.who, a: -1.2 }; auto.why = 'squeeze'; }
    if (sim.v > .4) jamT = 0; else if ((want.why === 'blocked' || want.why === 'oncoming') && !(sig && !sig.over && sig.state !== 'g' && sig.s - s < 70 && (inLine || !wh || waits))) jamT += dt;   // a red light ahead stops the clock for a queue, it does not reset it
    /* a story stands in the road: it ends by itself, so nobody gives up on it. After 90 s of standing it is ended: the animal walks off, the vehicle drives on */
    if (its && sim.v < .4) jamT = idleT = 0;      // its turn: none of our time
    const story = ctx.mods.script?.scene, held = story && story.s > s - 8 && story.s < s + 60; if (!held) sceneT = 0; else if (sim.v < .4) { jamT = idleT = 0; if (!(sig && !sig.over && sig.state !== 'g' && sig.s < story.s)) sceneT += dt; if (sceneT > 90) { sceneT = 0; story.end(); } }
    const ahead = track.seen?.find(e => e.s > s && e.s < s + 14 && Math.abs(e.off - track.shift(e.s)) < e.ho + D.width / 2), queue = ahead && !ahead.fixed && !ahead.o.parked && !ahead.post && ahead.o.hit && ahead.s - ahead.hs - s > FRONT + .5 && (inLine || !wh);      // right against our nose is no queue
    const wr = !(wh && !wh.post) && ctx.time - intoT < .3 ? intoWho : wh, along = wr && !wr.post && wr.o.hit && wr.s - wr.hs > s + FRONT && Math.cos(wr.o.h - route.drive.smoothHeading(wr.s)) > .85 && Math.abs(wr.off - track.shift(wr.s)) < 1.9 + wr.ho, red = (along || wr && !wr.post && !wr.person && wr.o.hit && wr.o.lane && wr.s > s) && (atRed(wr.o) || wr.o.reason === 'exit'), line = along && !red && atLine(wr.o);      // in front of us, going our way, waiting at a light, for room beyond the junction or for a gap: that takes as long as it takes, up to a point
    if (queue && inLine && ahead.v > .3) jamT = 0;      // the one in front sets off
    const row = !red && along && inRow(wr.o), calm = red ? 150 : queue || row ? 100 : 0; if (calm && calm >= patI) { patI = calm; patT = ctx.time; } else if (ctx.time - patT > 10) patI = 0;      // someone who only drives past between us does not end the patience with the queue
    const most = Math.max(patI, calm || (line || scene(wh) && !told ? 60 : 25)); if (most < jamLim && Math.abs(s - graceS) > 3) { if (jamT > most - 8) { jamT = most - 8; graceS = s; } } jamLim = most; soft = red || line; jamWho = wh?.o;      // the queue has just dissolved: give it a moment, once in each place, do not count its time against what comes after
    if (track.holds && sim.v < .4 && (track.heldT || 0) < 150) jamT = idleT = 0;      // waiting for a gap to get round somebody on a bicycle
    if (jamT > most) { jamT = 0; recS = s; recover(); return { throttle: 0, brake: .5 }; }
    // meaning to go and not going, with nothing to wait for: against a wall, or wedged. Past it, then
    if (sim.v > .5 || dwellT > 0) idleT = 0; else if (sim.v < .2 && !(to !== null && to - s < 1) && /^(limit|bend|stop|squeeze)$/.test(want.why)) idleT += dt; const idle = red || waits ? 150 : Math.max(row ? 100 : 0, ctx.time - patT < 10 && (red || row || wr && !wr.post) ? patI : 0, ctx.time - heldT < 1 ? line ? 60 : 30 : 8); if (atLight) idleT = 0; const grace = idleLim === 150 ? 28 : 5; if (Math.abs(s - graceI) > 3) graceN = 0; if (idle < idleLim && idleT > idle - grace && graceN < 3) { idleT = Math.max(0, idle - grace); graceI = s; graceN++; } if (idle >= 30 && wr && !wr.post && Math.abs(wr.o.v || 0) > .3) idleT = Math.min(idleT, idle - 6);      // it moves: see where it goes
    idleLim = idle; if (idleT > idle) {      // a car that only waits will move on by itself
      idleT = 0; stuckT = Math.max(stuckT, 1); block ||= { kind: 'wall' }; recS = s; recover(); return { throttle: 0, brake: .5 }; }
    if (dwellT > 0) { const R = ctx.mods.people?.riders; if (dwellT < 2.2 && dwellT > 1.9 && (holdDoors < 20 && R && (R.job && (R.job.now || R.job.list.length) || R.off?.length) || holdDoors < 75 && auto.hold && auto.hold())) { holdDoors += dt; return { throttle: 0, brake: .5 }; } dwellT -= dt; if (dwellT < 1.9) setDoors(false); if (dwellT < 1.2) b.ind = -1; return { throttle: 0, brake: .5 }; }
    if (to !== null && to - s < 1 && sim.v < .08) { auto.served = next.i; dwellT = auto.dwell + 2; holdDoors = 0; setDoors(true); ctx.emit('auto:stop', { stop: next.i, s: b.s, gap: gapNow() }); return { throttle: 0, brake: .5 }; }
    if (to !== null && to - s < 45) b.ind = 1; else if (b.ind === 1 && !turnSoon()) b.ind = 0; else if (b.ind === -1 && sim.v > 5 && !turnSoon()) b.ind = 0; const ts = turnSoon(); const mv = !ts && route.moves && route.moves.find(m => s > m[0] - 30 && s < m[1]); if (ts && !(to !== null && to - s < 45)) b.ind = ts; else if (mv && !(to !== null && to - s < 45)) b.ind = mv[2]; else if (track.holds && !track.holds.light && sim.v < .4 && !(to !== null && to - s < 45)) b.ind = -1;      // waiting to get round somebody: show it, somebody may let us out
    // last metres: creep up to the mark; from walking pace she still rolls most of a metre before the brakes hold her
    const w = to !== null && to - s < 3 && to - s > .95 ? Math.max(want.why === 'stop' ? .45 : 0, want.v) : want.v; if (sim.v < 1.2 && w > 0 && into()) return pedals(sim, 0, dt, true, -3); return pedals(sim, w, dt, true, want.a);
  }
  /* last look before moving, whatever the reason to go: would the next half metre, with the wheels as they turn, touch a vehicle we are not touching yet? */
  const into = () => { const wb = D.wheelbase, Q = wb / 2 + MID, L = (track.seen || []).filter(e => !e.person && !e.post && !e.fixed && Math.hypot(e.o.x - sim.x, e.o.y - sim.y) < 12), at = (x, y, h) => put(B0, x + Math.cos(h) * Q, y + Math.sin(h) * Q, h, D.length + .1, D.width + .06); if (!L.length) return false;
    let h = sim.h, x = sim.x - Math.cos(h) * wb / 2, y = sim.y - Math.sin(h) * wb / 2, lk = sim.delta; const box = e => ({ id: e.o.id, x: e.o.x, y: e.o.y, h: e.o.h, len: e.o.len || 1, wid: e.o.wid || 1 }), free = L.map(box).filter(o => !overlap(at(x, y, h), o)), far = .3 + sim.v * sim.v / 3;
    for (let d = .1; d <= far; d += .1) { lk += clamp(track.d1 - lk, -.05, .05); const e = .1 * Math.tan(lk) / wb; x += Math.cos(h + e / 2) * .1; y += Math.sin(h + e / 2) * .1; h += e; const me = at(x, y, h); const o = free.find(o => overlap(me, o)); if (o) { intoWho = L.find(e => e.o.id === o.id) || null; intoT = ctx.time; if (intoWho && !intoWho.o.parked) heldT = ctx.time; return true; } } return false; };
  const bikeBy = () => !!track.holds || track.avoid.some(a => a.bike && a.a > b.s + FRONT - .5 && a.a < b.s + 20);      // about to go round somebody with a bicycle, or waiting to; once level with them it is no longer in question
  /* A lane change ahead: where the nose has to wait, or null when the lane beside us has room. Anyone in it must be able to stay behind without more than easing off; who lets us in (mg, traffic_sim.js) counts as behind already; and we settle in behind the one in front (mergeV) instead of drawing level with them. After a while in a slow queue a smaller gap will do */
  const merging = dt => {
    mergeV = 99; const mv = route.moves && route.moves.find(m => b.s < m[1] - 6 && b.s + FRONT > m[0] - 75), m = mv && b.s + FRONT < mv[0] + 4 ? mv : null; b.mergeS = mv && b.doors < .05 && b.ind === mv[2] ? mv[0] : null; if (!mv) { mergeT = mergeN = 0; return null; }
    const L = route.drive, D0 = Math.max(0, mv[0] + 11 - b.s - FRONT), v = Math.max(0, sim.v), u = Math.min(b.limit * MPH, Math.sqrt(v * v + D0)), T = D0 / Math.max(.5, (v + u) / 2), kind = mergeT > 12; let free = true; mergeT = v < 1 ? mergeT + dt : Math.max(0, mergeT - dt);
    for (const c of ctx.mods.traffic?.vehicles?.() || []) {
      if (c.mg || Math.abs(c.x - b.x) + Math.abs(c.y - b.y) > 190) continue; const n = L.nearest(c.x, c.y, b.s, 120); if (n.s > mv[1] + 5 || Math.cos((c.h || 0) - L.smoothHeading(n.s)) < .7) continue;
      const q = clamp((n.s - mv[0]) / (mv[1] - mv[0]), 0, 1), side = n.off * mv[2] + 3.7 * q * q * (3 - 2 * q); if (side < 1.4 || side > 5.6) continue;      // how far beside the lane we are in
      const w = Math.max(0, c.v || 0), h = (c.len || 4.4) / 2, now = n.s - b.s - h - FRONT, dv = w - u, back = -(n.s - b.s + w * T - D0) - h - (D.length - FRONT);
      if (now + h > -3 || now + h + (w - v) * T > 0 && w > v) { if (D0 < 32) mergeV = Math.min(mergeV, Math.max(0, now < 3 ? w - Math.min(2, .5 * (3 - now)) : w + .35 * (now - 3))); if (now < 1 && w < 1.5) free = false; }      // in front of us, or about to be
      else if (back < (kind ? 2.5 : 5) + Math.max(0, dv) * .8 + Math.max(0, dv) ** 2 / (kind ? 5 : 3)) free = false;
    }
    mergeN = free ? Math.max(0, mergeN - dt) : .8; return mergeN <= 0 || !m ? null : m[0] - 9;      // room only once there has been room for a moment
  };
  const turnSoon = () => { const L = route.drive, a = wrapAngle(L.smoothHeading(b.s + 32) - L.smoothHeading(b.s + 4)); return Math.abs(a) > .75 && Math.abs(track.curv(b.s + 14)) + Math.abs(track.curv(b.s + 22)) > .06 ? Math.sign(a) : 0; };
  /* gap between the front door and the kerb, m (null = no kerb found). The ground is known in squares of half a metre, so one point alone may read a whole step too much: the mean over the width of the door counts, or the old single point by the front wheel where that is nearer, so that no stop is ever marked down for it */
  function gapAt(f) { const c = {}; for (let o = -.35; o < 4; o += .05) { sim.local(f, D.width / 2 + o, c); const k = surf(c.x, c.y).kind; if (!k) return null; if (k !== 'road' && k !== 'deck') return Math.max(-.3, o); } return null; }
  function gapNow() { const one = gapAt(D.wheelbase / 2 + .6); let sum = 0, n = 0; for (let i = -3; i <= 3; i++) { const g = gapAt(DOOR + i * .175); if (g !== null) { sum += g; n++; } } return n < 4 ? one : one === null ? sum / n : Math.min(one, sum / n); }

  // ---- contact
  const TESTS = [[FRONT, .5], [FRONT, 0], [FRONT, -.5], [FRONT - D.length, .5], [FRONT - D.length, -.5], [0, .5], [0, -.5], [D.length * .25, .5], [D.length * .25, -.5]];
  const W0 = [], wp = {}, wq = {};
  function contacts() {
    hitT -= H; W0.length = 0;
    if (Math.abs(b.off) > 4.2 || ctx.mods.buildings?.blockedAt) {
      const solid = (x, y) => { const f = ctx.mods.buildings?.blockedAt; if (f && f(x, y)) return true; if (Math.abs(b.off) < 4.2) return false; const k = surf(x, y).kind; return k === 'garden' || k === 'water' || k === 'building'; };
      for (let i = 0; i < TESTS.length; i++) {
        const [f, l] = TESTS[i], p = sim.local(f, l * D.width, wp); if (!solid(p.x, p.y)) continue; let nx = 0, ny = 0; for (let a = 0; a < 6.28; a += .785) if (!solid(p.x + Math.cos(a) * .7, p.y + Math.sin(a) * .7)) { nx += Math.cos(a); ny += Math.sin(a); } let q = Math.hypot(nx, ny); if (q < .1) { sim.local(MID, 0, wq); nx = wq.x - p.x; ny = wq.y - p.y; q = Math.hypot(nx, ny); }
        nx /= q; ny /= q; let d = .06; while (d < 1.2 && solid(p.x + nx * d, p.y + ny * d)) d += .06; W0.push({ i, x: p.x, y: p.y, nx: -nx, ny: -ny, d });
      }
    }
    block = impact.step(near, W0);
  }

  function follow(dt) {                                              // where are we on the route
    const L = route.drive; let r = L.nearest(sim.x, sim.y, noHint ? null : b.s, noHint ? undefined : 22);
    if (Math.abs(r.off) > 14 && n % 30 === 0) { const g = L.nearest(sim.x, sim.y, b.s, 260); if (Math.abs(g.off) < Math.abs(r.off) - 4) r = g; }
    b.s = r.s; b.off = r.off; b.limit = route.limitAt(r.s); if (Math.abs(r.off) < 6) lastS = r.s;
    const herr = Math.abs(wrapAngle(sim.h - L.smoothHeading(r.s))), bad = Math.abs(r.off) > 9 || herr > 2.2 && sim.v > 1; offT = bad && !b.reversing ? offT + dt : 0; if (autoOn() && (offT > 3 || Math.abs(r.off) > 30)) return recover();
    const tell = (n, d) => { if (!ctx.state.shift) ctx.emit(n, d); };    // during a shift play/game.js announces and scores these itself
    if (!b.offroute && offT > 1.6) { b.offroute = true; tell('offroute', { on: true }); } else if (b.offroute && Math.abs(r.off) < 5 && herr < 1) { b.offroute = false; tell('offroute', { on: false }); }
  }
  /* down a side road that ends: standing there with no way on for 12 m on any lock, say so and offer the way back (the 'view' button, which the off-route prompt already shows) */
  const FREE = [0, -.5, .5, -1, 1]; let endT = 0, endSay = 0, endX = 0, endY = 0;
  function wayOn() {
    const lock = lockAt(0, D.wheelbase), solid = ctx.mods.buildings?.blockedAt, q = {};
    for (const k of FREE) { let x = sim.x, y = sim.y, h = sim.h, ok = true; const t = Math.tan(k * lock) / D.wheelbase; for (let d = 1; d <= 12 && ok; d++) { h += t; x += Math.cos(h); y += Math.sin(h); for (const l of [-.42, .42]) { const X = x + Math.cos(h) * FRONT - Math.sin(h) * l * D.width, Y = y + Math.sin(h) * FRONT + Math.cos(h) * l * D.width, z = surf(X, Y, q).kind; if (z && z !== 'road' && z !== 'deck' || solid && solid(X, Y)) { ok = false; break; } } } if (ok) return true; }
    return false;
  }
  function deadEnd(dt) {
    if (b.deadEnd && (!b.offroute || Math.hypot(sim.x - endX, sim.y - endY) > 25)) { b.deadEnd = false; ctx.emit('deadend', { on: false }); }
    endSay -= dt; if (autoOn() || ctx.phase !== 'drive' || !b.offroute || b.reversing || Math.abs(sim.v) > .4) { endT = 0; return; }
    const was = endT; endT += dt; if (Math.floor(endT * 2) === Math.floor(was * 2)) return; if (endT < 1 || b.deadEnd && endSay > 0) return; if (wayOn()) { endT = 0; return; }
    if (!b.deadEnd) { b.deadEnd = true; endX = sim.x; endY = sim.y; ctx.emit('deadend', { on: true }); } endSay = 14;
    ctx.emit('toast', { text: ctx.state.shift ? 'The road ends here, too tight to turn a bus. Press the button shown to go back to the route, or reverse out' : 'The road ends here, too tight to turn a bus. Hold B to go back to the route, or reverse out', time: 7 });
  }
  function watch(dt) {                                               // events for scoring and sound
    const sg = sim.v < 0 ? -1 : 1, g = { brake: -sim.ax * sg, accel: sim.ax * sg, corner: Math.abs(sim.ay) }, T = { brake: .27, accel: .23, corner: .24 };
    for (const k in g) { const h = harshT[k]; if (h > 0 && g[k] < T[k] * .7) harshT[k] = Math.max(0, h - dt); else if (!(h > 0) && g[k] > T[k] && !b.reversing && Math.abs(sim.v) + (k === 'brake' ? 1 : 0) > .7 && hitT <= 0) { harshT[k] = 1.5; ctx.emit('harsh', { type: k, g: g[k] }); } }
    const by = sim.v / MPH - b.limit; overT = by > 2.5 ? overT + dt : 0; if (overT > 1.2) { overT = -.8; if (!ctx.state.shift) ctx.emit('overspeed', { by }); }
    if (Math.abs(b.ind) === 1 && !autoOn() && !b.reversing) { const y = sim.yaw * b.ind; if (y > .09) turned = 1; else if (turned && y < .025) { b.ind = 0; turned = 0; } }
    const st = b.throttle > .3 && Math.abs(sim.v) < .25 && !b.doors && !sim.hand && (block || !b.docking); stuckT = st && block ? stuckT + dt : Math.max(0, stuckT - dt * 2); b.stuck = stuckT > 1.5;
    // the accelerator held against something without getting anywhere: play/ offers the way back after a while. The contact may come and go as she leans on it
    if (block) { touchAt = clock; touchWas = block; } const lean = !autoOn() && b.throttle > .3 && Math.abs(sim.v) < .25 && !b.doors && !sim.hand && clock - touchAt < .6; pressT = lean ? pressT + dt : Math.max(0, pressT - dt * 2); b.pressed = pressT; b.pressedCar = !!touchWas && touchWas.v !== undefined && !touchWas.parked && !touchWas.post && !/^(wall|parked|skip|barrier|cone|works)/.test(touchWas.kind || '');
    const patience = block && block.v !== undefined && /car|van|bus|lorry|truck|taxi|moving/.test(block.kind || '') && !block.parked ? 12 : b.deadEnd ? 9 : 4; if (autoOn() && stuckT > patience) recover();      // never by itself while somebody is driving: they have the button
    if (bDown) { bHold += dt; if (bHold > 1.3) { bDown = false; if (Math.abs(b.off) > 1.6 || stuckT > .5 || b.offroute || Math.abs(wrapAngle(sim.h - route.drive.smoothHeading(b.s))) > .35) recover(); } }
  }
  const a0Over = () => !!track.over || ctx.time - (track.overAt ?? -99) < 8;
  // the pedals by touch: drive_touch.js. `left` = the stop we have been at; the next touch of Go is to get away from it
  const thumb = new TouchPedals(), TC = { limitAt: d => route.limitAt(Math.min(route.drive.length, b.s + d)) * MPH, curv: d => track.curv(b.s + d) }; let left = -1, leftOn = null;
  function byThumb(T, B, next) {
    if (leftOn !== route) { leftOn = route; left = -1; } const d = next ? next.s - DOOR - b.s : 1e9; if (next && b.doors > .3 && Math.abs(d) < 13) left = next.i;
    const on = Math.abs(b.off) < 6 && !b.offroute; TC.v = sim.v; TC.s = b.s; TC.off = b.off; TC.front = FRONT; TC.limit = b.limit * MPH; TC.grade = sim.grade; TC.seen = track.seen;
    TC.stop = on && next && next.i !== left && d < 60 ? d : null; TC.line = on && sig && (sig.state === 'r' || sig.state === 'a') && !sig.over && sig.s - b.s - FRONT < 60 ? sig.s - b.s - FRONT - .8 : null;
    const o = thumb.step(T, B, TC, H); b.throttle = o.throttle; b.brake = o.brake;
  }
  function fixed() {
    n++; const a = autoOn(), ax = ctx.mods.input?.axes || AX0; let u; const next = n % 3 === 0 ? (P.next = plan(3 * H)) : P.next;
    clock += H; if (a && b.reversing) setRev(false);
    if (a) { u = n % 3 === 0 || !P.u ? (P.u = autopilot(next, 3 * H)) : P.u; b.throttle = u.throttle; b.brake = u.brake; sim.hand = dwellT > 1.2 || auto.target !== null && b.s > auto.target - .8 && sim.v < .1; u = { delta: hd, ...u }; }
    else { const T = clamp(ax.throttle || 0, 0, 1), B = clamp(ax.brake || 0, 0, 1); if (ctx.phase === 'drive') gearLever(T, B); else relT = revHold = 0; b.throttle = b.reversing ? B : T; b.brake = b.reversing ? T : B; if (ax.touch && !b.reversing) byThumb(T, B, next); else if (thumb.a || thumb.go) thumb.clear(); u = { rev: b.reversing, delta: steerFor(clamp(ax.steer || 0, -1, 1), H), own: 1 - (b.help || 0), throttle: b.throttle, brake: b.brake, keepHand: ctx.time - manualAt < .8 }; }
    if (ctx.phase === 'report') u = { rev: b.reversing, delta: sim.delta, throttle: 0, brake: .45 };
    // doors, kneeling
    const o = b.doors; if (doorWant && Math.abs(sim.v) < .25) b.doors = Math.min(1, o + H / 1.5); else if (!doorWant) b.doors = Math.max(0, o - H / 1.8);
    if (b.doors === 1 && o < 1) { sim.air -= .25; ctx.emit('doors:open'); } if (b.doors === 0 && o > 0) { sim.air -= .2; ctx.emit('doors:closed'); }
    if (!b.doors && !doorWant && b.throttle > .1) kneelWant = 0; sim.kneel = b.kneel = clamp(b.kneel + (kneelWant ? H / 1.6 : -H / 1.3), 0, 1); u.lock = doorWant > 0 || b.doors > .02 || b.kneel > .35;
    if (u.lock && b.throttle > .3 && !a && n % 240 === 0) ctx.emit('toast', { text: b.doors > .02 ? 'Doors are open: press A to close them' : 'Kneeling: press X to raise' });
    sim.load = ctx.state.shift?.aboard ?? ctx.mods.people?.aboard?.length ?? 12;
    const kerb = sim.step(u, surf, n % 2 === 0); kerbT -= H;
    const up = sim.kinds.reduce((q, k) => q + (k === 'foot' || k === 'grass' || k === 'garden' || k === 'water' ? 1 : 0), 0); b.onKerb = up; sim.drag = up * .28;
    if (kerb && Math.abs(sim.v) > .25) { sim.vz += .12 * kerb; sim.vp += .03 * (kerb === 1 ? 1 : -1); kerbDv += .14 * Math.abs(sim.v); if (kerbT <= 0) { kerbT = .7; ctx.emit('kerb', { speed: Math.abs(sim.v), rear: kerb < 1 }); } }
    if (kerbDv > 0) { const q = Math.min(kerbDv, Math.max(.6, kerbDv * 14) * H); kerbDv = kerbDv < .002 ? 0 : kerbDv - q; sim.v -= Math.sign(sim.v) * Math.min(Math.abs(sim.v), q); }      // the step up takes some speed, over a tenth of a second
    contacts(); follow(H); watch(H); deadEnd(H);
  }
  const P = { next: null, u: null }, AX0 = { steer: 0, throttle: 0, brake: 0, lookX: 0, lookY: 0 };
  const KEY = ['x', 'y', 'z', 'pitch', 'roll', 'v', 'delta'], snap = () => { const o = { h: sim.h, zg: sim.zg ?? sim.z, pg: sim.pg || 0, rg: sim.rg || 0 }; for (const k of KEY) o[k] = sim[k]; return o; };
  function write(t) {
    const p = prev || snap(); b.x = lerp(p.x, sim.x, t); b.y = lerp(p.y, sim.y, t); const zg = sim.zg ?? sim.z; b.z = lerp(p.zg, zg, t); b.heave = lerp(p.z, sim.z, t) - b.z; b.gpitch = lerp(p.pg, sim.pg || 0, t); b.groll = lerp(p.rg, sim.rg || 0, t); b.h = wrapAngle(p.h + wrapAngle(sim.h - p.h) * t); b.pitch = lerp(p.pitch, sim.pitch, t); b.roll = lerp(p.roll, sim.roll, t); b.v = lerp(p.v, sim.v, t);
    b.lock = lerp(p.delta, sim.delta, t); b.steer = b.lock / DMAX; b.a = sim.a; b.handbrake = sim.hand; b.gear = b.reversing ? 'R' : sim.hand ? 'N' : 'D'; b.gearNo = sim.gear; b.rpm = sim.rpm; b.load = sim.loadE; b.air = sim.air; b.pump = sim.pump; b.purge = sim.purged || 0; b.latG = sim.ay; b.lonG = sim.ax; b.odo = sim.odo; b.grade = sim.grade || 0; b.hold = sim.hold; b.auto = autoOn(); b.horn = hornBtn || toot > ctx.time; b.braking = sim.brk > .04;
  }
  function update(dt) {
    if (!route) { if (ctx.phase === 'title' && !ctx.q?.has?.('shot')) place((ctx.data.routes['R68-in'].stops[19]?.s || 200) + 60, 'R68-in'); else { cams && cams.update(dt); return; } }
    if (ctx.phase !== 'paused' && ctx.phase !== 'boot' && !ctx.hold) {
      near = query(sim.x, sim.y, 14); acc += Math.min(dt, .1); let g = 0; while (acc >= H && g++ < 8) { prev = snap(); const q = route; fixed(); acc -= H; if (route !== q) break; } write(clamp(acc / H, 0, 1));
    }
    const M = model(), r = M?.root; if (r) { r.position.set(b.x, b.z, -b.y); if (M.body) { r.rotation.set(b.groll, b.h, b.gpitch, 'YXZ'); M.body.position.y = b.heave; M.body.rotation.set(b.roll - b.groll, 0, b.pitch - b.gpitch); } else r.rotation.set(b.roll, b.h, b.pitch, 'YXZ'); r.updateMatrixWorld(true); }
    if (cams) cams.update(dt); if (mirrors) mirrors.update(dt);
  }
  const api = { update, impact, reverse: on => { if (Math.abs(sim.v) < .05 || !on) setRev(on); }, get auto() { return auto; }, set auto(v) { if (v && typeof v === 'object') Object.assign(auto, v); else { auto.on = !!v; auto.target = null; } }, sim, dims: D, front: FRONT, doorOffset: DOOR, reset: place, recover, setDoors, setHelp: v => { help = v; }, get help() { return help; }, setCam: c => cams && cams.set(c), cycleCam: d => cams && cams.cycle(d), obstacles: () => list, occupied: (r = 20) => query(sim.x, sim.y, r), gap: gapNow, get want() { return want; }, get signal() { return sig; }, get track() { return track; }, get route() { return route; }, get cams() { return cams; }, get mirrors() { return mirrors; } };
  if (ctx.THREE) {
    try { cams = (await import('./cams.js')).createCams(ctx, api); } catch (e) { ctx.warn('cams', e); }
    try { mirrors = (await import('./mirrors.js')).createMirrors(ctx, api); } catch (e) { ctx.warn('mirrors', e); }
  }
  return api;
}

