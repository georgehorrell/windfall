// The run of the game: loading, title, shift, pause, report. Sets ctx.phase; owns ctx.state.shift.
import { loading, createMenu } from './menu.js';
import { createHud } from './hud.js';
import { Shift, timetable } from './game-shift.js';
import { initSettings, settingsOut, store } from './ui-kit.js';
import { pending } from '../core/assets.js';
import { state as line } from '../core/fetch.js';
import { clamp } from '../core/geo.js';
import { createWatch } from './watch.js';

/* "All shifts" on the title screen: R68 and 33, both ways, any length. ?full adds the other routes, which have not been driven from end to end yet. */
export const FULL_ROUTES = true;
const FIRST = [{ route: 'R68-in', from: 19, to: 26, name: 'Teddington Lock to Twickenham' }, { route: 'R68-in', from: 16, to: 26, name: 'Broad Street to Twickenham' }];
/* where the title screen stands: [route, metres along it]. main.js brings in the streets around it ahead of time */
export const opening = ({ data: { routes: R } }) => { const p = FIRST.find(p => R[p.route]?.stops[p.to]) || { route: Object.keys(R)[0], from: 0 }, r = R[p.route]; return [r, r.stops[p.from].s + 14]; };

const bus = window.__bus, SHOT = bus && bus.q.has('shot');
if (bus && !SHOT) { const L = loading(); L.set(.12); let n = 0; bus.on('load', d => { if (d.what === 'map') L.set(.12 * d.p, 'map'); else { n++; L.set(.12 + .33 * clamp(d.p, 0, 1), d.what); } }); let seen = -1, since = 0; const watch = setInterval(() => { const k = n + pending.done * 100; if (window.__started || L.e.classList.contains('ready') || L.e.classList.contains('fail')) return clearInterval(watch); if (k !== seen) { seen = k; since = 0; } else if (++since >= 10) L.slow(`Slow connection, ${(line.bytes / 1e6).toFixed(0)} MB so far`); }, 1000); bus.on('fatal', () => L.fail('Something would not load. Check the connection.')); }

export async function create(ctx) {
  initSettings(ctx); const input = ctx.mods.input, sound = () => ctx.mods.sound, drive = () => ctx.mods.drive, S = ctx.settings;
  const setPhase = p => { if (ctx.phase === p) return; ctx.phase = p; document.body.dataset.phase = p; ctx.emit('phase', { phase: p }); };
  const valid = p => ctx.data.routes[p.route] && ctx.data.routes[p.route].stops[p.to];
  let shift = null, last = null, busy = false, coach = null, reportT = 0, lull = 0;
  const act = {
    full: FULL_ROUTES || ctx.q.has('full'), presets: () => FIRST.filter(valid), timetable: p => timetable(ctx.data.routes[p.route], p.from, p.to), key: p => p.route + ':' + p.from + '-' + p.to,
    length: p => ctx.data.routes[p.route].stops[p.to].s - ctx.data.routes[p.route].stops[p.from].s, minutes: p => Math.max(1, Math.round(act.timetable(p)[p.to].arr / 60)),
    kept: () => kept(), preview(p, d) { if (d) setEnv(d); else setEnv({ hour: 15.25, weather: 'clear' }); }, start: o => begin(o), resume, rescue() { resume(); rescue(); }, restart() { begin(last); }, endEarly() { finish(shift.report(true)); shift.end(); }, quit() { leave(); },
    watching: () => watch.on, watch: o => begin({ ...o, watch: true }), watchNext() { begin({ route: watch.after(shift.pub.route), watch: true, hour: last.hour, weather: last.weather }); }, driveHere() { const p = shift.pub, at = shift.phase === 'atstop' && shift.here < shift.to; begin({ here: true, route: p.route, from: at ? shift.here : Math.max(0, p.next - 1), to: shift.to, s: at ? undefined : ctx.state.bus.s, hour: ctx.state.env.hour, weather: ctx.state.env.weather }); }, retip() { store.set('coached', false); },
  };
  const hud = createHud(ctx), menu = createMenu(ctx, act), watch = createWatch(ctx, { hud, get shift() { return shift; }, veil: (on, t) => menu.veil(on, t), pause: () => pause(), resume: () => resume(), wake: () => wake(), next: id => { const e = last || {}; begin({ route: id, watch: true, hour: e.hour, weather: e.weather }); } });

  /* ---------- scenes ---------- */
  function setEnv(d) { const e = ctx.state.env, h = d.hour ?? e.hour, w = d.weather ?? e.weather; if (e.hour === h && e.weather === w) return; e.hour = h; e.weather = w; ctx.emit('env', { hour: h, weather: w }); }
  function scene() { const [r, s] = opening(ctx); setEnv({ hour: 15.25, weather: 'clear' }); ctx.placeBus(r, s); }
  const within = (p, s) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => setTimeout(r, s * 1000))]);

  /* ask for every shader the loaded scene needs, together, and give the graphics driver a moment to finish them in the background; asked for one by one while drawing, each would be waited for */
  const shaders = async () => { try { if (ctx.ready) await within(ctx.ready(), 6); } catch (e) { ctx.warn('shaders', e); } };

  /* ---------- a shift ---------- */
  async function startShift(o) {
    const r = ctx.data.routes[o.route] || Object.values(ctx.data.routes)[0], n = r.stops.length - 1, from = clamp(o.from | 0, 0, n - 1), to = clamp(o.to ?? (o.watch ? n : from + 7), from + 1, n); if (o.watch) watch.enter(); else watch.leave();
    if (shift) shift.end(); hud.reset(); if (o.hour !== undefined || o.weather) setEnv(o); const e = ctx.state.env;
    last = { route: r.id, from, to, name: o.name, hour: e.hour, weather: e.weather, match: o.match, watch: !!o.watch }; shift = new Shift(ctx, { ...last, seed: o.seed });
    const s = o.s ?? shift.stops[from].s - shift.door; ctx.placeBus(r, Math.max(0, s)); const b = ctx.state.bus; b.doors = 0; b.ind = 0; const view = () => { if (!ctx.q.has('cam') && !o.watch) { const d = drive(); if (d && d.setCam) d.setCam(S.cam); else b.cam = S.cam; } }; view();
    const bm = ctx.mods.bus; if (bm && bm.setBlind) try { bm.setBlind(r.route, r.to); } catch (x) { ctx.warn('blind', x); }
    let next = from; while (next < to && r.stops[next].s < s - 30) next++;
    if (o.s !== undefined && Math.abs(shift.stops[next].s - shift.door - s) > 1.5) { shift.phase = 'run'; shift.here = Math.max(from, next - 1); shift.pub.next = next; shift.t = Math.max(0, shift.time[next].arr - 40); } else shift.next0 = true;
    ctx.emit('shift:start', { shift: shift.pub }); ctx.emit('cam', { cam: b.cam });
    shift.spawn(shift.pub.next); shift.spawn(shift.pub.next + 1); if (shift.next0) shift.startAtStop(); keep();
    if (!o.instant) { menu.veil(true, o.watch ? `${r.route} to ${r.to}` : 'Bringing the bus round'); ctx.hold = true; await within(ctx.stream.settle(b.x, b.y, b.h, () => {}, true), 90); await shaders(); ctx.hold = false; }
    if (ctx.missing.length) { ctx.emit('toast', { text: 'Some things did not load. Open the game again on a better connection' }); ctx.missing.length = 0; }
    coach = S.tips && !o.watch && !store.get('coached', false) && !SHOT ? new Coach() : null; lull = 0;
    menu.hide(); setPhase('drive'); view();      // again: while the streets were loading the title's shots had the camera
    if (!o.instant) { await new Promise(r => setTimeout(r, 120)); menu.veil(false); if (o.watch) wake(); else say(o.here ? `${r.route}, you have control.` : `${e.hour < 12 ? 'Morning' : e.hour < 17 ? 'Afternoon' : 'Evening'}, ${r.route}. Control here. Leave when you're ready.`); }
    return shift;
  }
  /* where the shift stands, for a page that is closed or thrown away in the background: kept a day, until the shift is over or left on purpose. At a stop: that stop; on the road: the very metre */
  const kept = () => { const o = store.get('carry', null), r = o && ctx.data.routes[o.route]; return r && Math.abs(Date.now() - o.t) < 864e5 && r.stops[o.to] && o.from >= 0 && o.from < o.to && (o.s === undefined || o.s >= 0 && o.s < r.drive.length) ? o : null; }, unkeep = () => store.set('carry', null);
  function keep() {
    if (SHOT || !shift || shift.done || reportT || !last) return false; const p = shift.pub, e = ctx.state.env, at = shift.phase === 'atstop'; if (at && shift.here >= shift.to) { unkeep(); return false; }
    store.set('carry', { here: true, route: p.route, from: at ? shift.here : Math.max(last.from, p.next - 1), to: shift.to, s: at ? undefined : ctx.state.bus.s, hour: e.hour, weather: e.weather, name: last.name, match: last.match, watch: last.watch, t: Date.now() }); return true;
  }
  const say = (text, who = 'Control', kind = 'control') => ctx.emit('say', { who, text, kind });
  async function begin(o) { if (busy || !o) return; busy = true; try { await startShift(o); } catch (e) { ctx.warn('startShift', e); menu.veil(false); toTitle(); } busy = false; }
  function pause() { if (ctx.phase !== 'drive' || reportT) return; setPhase('paused'); input.closeExtra(); menu.pause(); }
  function resume() { if (ctx.phase !== 'paused') return; menu.hide(); setPhase('drive'); }
  let resAt = -999, resN = 0;
  function rescue() {
    if (!shift) return; const b = ctx.state.bus, r = shift.route; resN = Math.abs(b.s - resAt) < 45 ? resN + 1 : 0; resAt = b.s;
    let s = clamp(b.s + (resN ? 24 * resN : 0), 0, r.drive.length - 1); if (shift.phase === 'atstop') s = Math.max(s, b.s); else s = Math.min(s, shift.stops[shift.pub.next].s - shift.door - 2);
    const free = !!ctx.state.bus.deadEnd; const d = drive(), st = shift.stops.find(q => q.s - shift.door > b.s + 3); if (d && d.recover) { const o = { again: resN > 0, max: st ? st.s - shift.door - 2 : undefined, sweep: true }, got = d.recover(false, o); if (got === false) return; if (got === 'sweep') { sweep(o, free); return; } } else if (d && d.reset) d.reset(s); else ctx.placeBus(r, s); putBack(free);
  }
  function putBack(free) {
    const d = drive(); shift.quiet = 1.5; shift.prog = 0; shift.stuck = false; shift.off = 0; if (shift.offOn && !d) { shift.offOn = false; ctx.emit('offroute', { on: false }); } if (!free) ctx.emit('score', { delta: -20, reason: 'Put back on the road', tone: 'bad' });
  }
  /* no way on or back with the traffic as it is: a short cut, and the streets are filled anew. Nothing vanishes while it is on the picture */
  async function sweep(o, free) {
    if (busy) return; busy = true; const b = ctx.state.bus, wait = s => new Promise(r => setTimeout(r, s * 1000)); let ok = false; menu.veil(true, ''); ctx.hold = true;
    try { await wait(.4); if (shift) ok = drive().recover(false, { ...o, swept: true }) === true; if (ok) await within(ctx.stream.settle(b.x, b.y, b.h, () => {}, true), 20); } catch (e) { ctx.warn('rescue', e); }
    ctx.hold = false; await wait(.12); menu.veil(false); busy = false; if (ok && shift) putBack(free); else if (shift) hud.toast('No room to put the bus back yet. Try again in a moment');
  }
  ctx.on('button', ({ name }) => { if (ctx.phase !== 'drive') return; if (name === 'menu') pause(); else if (name === 'view' && shift && (shift.stuck || shift.offOn)) rescue(); });
  ctx.on('hidden', () => { if (!SHOT && !watch.on) pause(); }); ctx.on('pad:lost', () => { if (ctx.phase === 'drive' && !watch.on) { pause(); hud.toast('Controller disconnected'); } });
  ctx.on('score', d => { if (d && d.delta && ctx.phase === 'drive' && !watch.on) hud.pop(Math.round(d.delta), d.reason || '', d.tone); });
  ctx.on('shift:end', d => { unkeep(); if (watch.on) { const id = shift.pub.route; setTimeout(() => { if (watch.on && shift && shift.done) begin({ route: watch.after(id), watch: true, hour: last.hour, weather: last.weather }); }, 0); return; } reportT = 1.4; act.final = d.report; });
  function finish(r) {
    reportT = 0; unkeep(); let rem = null; const s = ctx.mods.script; if (s && s.report) try { rem = s.report({ ...r, grade: undefined, harsh: r.log.harsh, red: r.log.red, kerb: r.log.kerb, missed: r.log.missed, speed: r.log.speeding, offroute: r.log.offroute, collision: (r.log.bump || 0) + (r.log.person || 0) + (r.log.mirror || 0) || undefined }); } catch (e) { ctx.warn('script.report', e); }
    const rp = rem && !Array.isArray(rem) && typeof rem === 'object' ? rem : null; if (rp) { rem = rp.remarks; r.headline = rp.headline; if (rp.grade && !r.early) { r.grade = rp.grade; r.verdict = rp.title || r.verdict; } r.quote = rp.quote; }
    rem = Array.isArray(rem) ? rem.map(x => typeof x === 'string' ? x : x && x.text).filter(Boolean) : typeof rem === 'string' ? [rem] : []; if (!rem.length) rem = remarks(r);
    const all = store.get('best', {}), k = act.key(r), me = { grade: r.grade, total: r.total, score: r.score, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), t: Date.now() }, list = [...(all[k] || []), me].sort((a, b) => b.total - a.total || b.score - a.score).slice(0, 5); if (!r.early) { all[k] = list; store.set('best', all); }
    setPhase('report'); hud.setPrompt(null); menu.report(r, rem, r.early ? all[k] || [] : list, r.early ? -1 : list.indexOf(me));
  }
  function leave() { unkeep(); watch.leave(); if (shift) shift.end(); shift = null; ctx.state.shift = null; toTitle(); cover(); }
  /* back to the title is another place on the map: wait for the ground there behind the cover */
  async function cover() { if (busy) return; busy = true; const b = ctx.state.bus; menu.veil(true, ''); ctx.hold = true; await within(ctx.stream.settle(b.x, b.y, b.h, () => {}, true), 20); ctx.hold = false; await new Promise(r => setTimeout(r, 120)); menu.veil(false); busy = false; }
  function toTitle() { scene(); setPhase('title'); menu.title(); }

  /* ---------- what the display needs this frame ---------- */
  const V = {};
  function view() {
    const b = ctx.state.bus, P = shift.pub, at = shift.phase === 'atstop', i = at ? shift.here : P.next, d = shift.stops[i].s - b.s - shift.door, L = P.late, mn = Math.abs(L) / 60;
    V.route = shift.route.route; V.from = shift.from; V.to = shift.to; V.stopName = shift.stops[i].name; V.limit = shift.limit || 20; V.signal = shift.sig; V.aid = at ? null : shift.aid;
    V.sub = at ? (i === shift.to ? 'Last stop' : 'At the stop') : i === shift.to ? 'to the last stop' : 'to next stop'; V.distText = at ? '' : d > 995 ? (d / 1000).toFixed(1) + ' km' : Math.max(0, d > 100 ? Math.round(d / 10) * 10 : Math.round(d)) + ' m';
    V.lateText = Math.abs(L) < 60 ? 'On time' : Math.max(1, Math.round(mn)) + ' min ' + (L > 0 ? 'late' : 'early'); V.lateTone = L > 270 ? 'bad' : L > 90 || L < -90 ? 'mid' : 'good'; return V;
  }

  /* ---------- prompts: teaching first, then only what matters now ---------- */
  /* once ever: nose against something for three seconds, and the way out is backwards. Silent until the driving model offers reverse. */
  let revT = 0, revShow = 0, bumped = 99, revSeen = store.get('reversed', false); ctx.on('collision', () => { bumped = 0; }); ctx.on('shift:start', () => { revT = revShow = 0; bumped = 99; });
  function reverseHint(dt, b, at, v) {
    bumped += dt; if (b.reversing === undefined || revSeen && !revShow) return null;
    if (b.reversing) { revShow = 0; if (!revSeen) { revSeen = true; store.set('reversed', true); } return null; }
    if (revShow > 0) { revShow = Math.max(0, revShow - dt); return revShow ? ['rev', [{ g: 'LT' }, 'Release the brake, then hold it to reverse'], 'tip'] : null; }
    const held = v < .25 && !at && b.doors < .05 && shift.sig !== 'r' && shift.sig !== 'ra' && (b.stuck || bumped < 6 || input.axes.throttle > .25); revT = held ? revT + dt : 0;
    if (revT >= 3) { revShow = 9; revSeen = true; store.set('reversed', true); } return null;
  }
  /* By touch the indicators look after themselves: left coming up to a stop, right to pull away. */
  let doorsOn = null; const touchDoors = document.querySelector('.t-doors');
  function byTouch() {
    const b = ctx.state.bus, at = shift.phase === 'atstop', touch = input.device === 'touch'; if (!touch) return;
    const near = Math.abs(b.v) < 1.35 && (at || b.doors > .02 || Math.abs(shift.d) < 25), cue = at && (!shift.doorsWere && b.doors < .1 || b.doors > .5 && shift.ready); const k = (near ? 1 : 0) + (cue ? 2 : 0); if (k !== doorsOn) { doorsOn = k; touchDoors?.classList.toggle('here', near); touchDoors?.classList.toggle('cue', cue); }
    if (b.ind === 2 || !drive()) return; if (at) b.ind = b.doors < .1 && shift.doorsWere && shift.ready ? -1 : b.ind; else if (shift.d < 50 && shift.d > -2 && b.v < 10) b.ind = 1; else if (b.ind === 1 || b.ind === -1 && b.v > 5) b.ind = 0;
  }
  function promptFor(dt) {
    const b = ctx.state.bus, at = shift.phase === 'atstop', open = b.doors > .5, v = Math.abs(b.v);
    if (shift.stuck) return ['stuck', ['Stuck?', { view: 1 }, 'to get back on the road'], 'warn']; if (shift.offOn) return ['off', ['Off route.', { view: 1 }, 'to get back on it'], 'warn'];
    const rh = reverseHint(dt, b, at, v); if (rh) return rh;
    if (coach) { const c = coach.step(dt, b, shift, at, open, v); if (c) return c; if (coach.over) { coach = null; store.set('coached', true); } }
    if (at) {
      const t = input.device === 'touch';      // by touch the Doors button lights up instead of a box saying so
      if (shift.here === shift.to) return shift.doorsWere ? ['end', ['End of the shift. Everyone off']] : ['endo', [{ g: 'A' }, 'Open the doors, last stop']];
      if (!shift.doorsWere && !open && (shift.wantOff || shift.waiting[shift.here])) return t ? null : ['open', [{ g: 'A' }, 'Open the doors']];
      if (open && shift.ready) { lull += dt; const early = shift.time[shift.here].dep - shift.t; if (early > 75 && shift.here !== shift.from) return ['early', [`${Math.round(early / 60) || 1} min early. Wait, or`, { g: 'A' }, 'go']]; return shift.runner ? ['run', ['Somebody is running for it. Wait, or go?']] : t ? null : ['shut', [{ g: 'A' }, 'Close the doors']]; } lull = 0; if (open) return shift.ex ? ['load', [shift.ex.off > 0 ? 'Passengers getting off' : 'Passengers getting on']] : null;
      if (shift.ready && b.doors < .1) return shift.pub.served.length < 3 && !t ? ['go', [{ g: 'RB' }, 'Signal, then', { g: 'RT' }, 'pull away']] : null; return null;
    }
    return null;
  }
  function Coach() { this.k = 'steer'; this.t = 0; this.hold = 0; }
  Coach.prototype.step = function (dt, b, sh, at, open, v) {
    this.t += dt;
    if (this.k === 'steer') { if (at || v < 1.5) { this.t = 0; return null; } if (this.t < 1.2) return null; if (this.t > 8) { this.k = 'speed'; this.t = 0; } return ['c-st', S.steerHelp === 'off' ? [{ g: 'LS' }, 'Steer'] : [{ g: 'LS' }, 'Small movements are enough'], 'tip']; }
    if (this.k === 'speed') { if (this.t > 7) { this.k = 'stop'; this.t = 0; } return at ? null : ['c-sp', [{ g: 'RT' }, `Keep it under ${sh.limit}, no rush`], 'tip']; }
    if (this.k === 'stop') { if (at) { this.k = 'look'; this.t = 0; return null; } if (sh.pub.next === sh.to && sh.d > 200) this.k = 'look'; if (sh.d < 32) return ['c-s3', [{ g: 'LT' }, 'Ease in beside the flag'], 'tip']; if (sh.d < 80) return ['c-s2', [{ g: 'LT' }, 'Brake early and gently'], 'tip']; if (sh.d < 150 && input.device !== 'touch') return ['c-s1', [{ g: 'LB' }, 'Signal left for the stop'], 'tip']; return null; }
    if (this.k === 'look') { if (at || v < 3 || sh.d < 150) { this.t = 0; if (sh.pub.served.length > 4) this.over = true; return null; } if (this.t > 2 && this.t < 8) return ['c-lk', input.device === 'touch' ? [{ g: 'right' }, 'Change view, or drag the road to look round'] : [{ g: 'right' }, 'Change view', { g: 'RS' }, 'look round'], 'tip']; if (this.t >= 8) this.over = true; return null; }
    this.over = true; return null;
  };

  function update(dt) {
    menu.update(dt); const ph = ctx.phase; if (ph === 'drive' && shift && watch.on) { if (ctx.hold) return; if (!shift.done) shift.update(dt); hud.update(dt, view()); watch.update(dt); return; }
    if (ph === 'drive' && shift) {
      if (!drive()) stand(dt);
      shift.update(dt); if (reportT > 0 && (reportT -= dt) <= 0) { finish(act.final); return; }
      if (shift && !shift.done) { byTouch(); const p = promptFor(dt); p ? hud.setPrompt(...p) : hud.setPrompt(null); }
      if (shift) hud.update(dt, view());
    } else hud.update(dt, null);
  }
  /* a stand-in for the driving model, so shifts can be played before it lands */
  function stand(dt) { const b = ctx.state.bus, a = input.axes, r = shift.route; b.a = b.doors > .05 ? -3 : a.throttle * 1.6 - a.brake * 4 - (b.v > 0 ? .15 : 0); b.v = Math.max(0, b.v + b.a * dt); b.s += b.v * dt; const p = r.drive.at(b.s); b.x = p.x; b.y = p.y; b.h = r.drive.smoothHeading(b.s); b.z = ctx.data.height(p.x, p.y); b.limit = r.limitAt(b.s); b.doors = clamp(b.doors + (b.doorWant ? 1 : -1) * dt / 1.4, 0, 1); }
  ctx.on('button', ({ name }) => { if (drive() || ctx.phase !== 'drive') return; const b = ctx.state.bus; if (name === 'A' && b.v < .3) b.doorWant = !b.doorWant; if (name === 'LB') b.ind = b.ind === 1 ? 0 : 1; if (name === 'RB') b.ind = b.ind === -1 ? 0 : -1; if (name === 'hazards') b.ind = 2; });

  /* ---------- opening ---------- */
  document.body.dataset.phase = ctx.phase; if (!SHOT) scene();
  const had = !!navigator.serviceWorker?.controller; if (had) offline(ctx);      // a returning player: look for a new version at once, so it can be swapped in behind the loading screen. The first time, keeping files for later waits until the game is up
  ctx.on('ready', async () => {
    ctx.emit('settings', settingsOut(ctx)); document.body.dataset.phase = ctx.phase; if (SHOT) return;
    const L = loading(), b = ctx.state.bus, base = pending.done; const tick = p => { const a = pending.total > base ? (pending.done - base) / (pending.total - base) : 1; L.set(.45 + .55 * (.8 * p + .2 * a), p < .5 ? 'Laying out Teddington' : p < .85 ? 'Filling the high street' : 'Sweeping up the leaves'); };
    ctx.hold = true; await within(ctx.stream.settle(b.x, b.y, b.h, tick, true), 60); await shaders(); ctx.hold = false; ctx.emit('loaded', {}); L.ready(); if (!had) ctx.later('offline copy', () => offline(ctx));
    let went = false; function go() { if (went) return; went = true; input.captures.splice(input.captures.indexOf(any), 1); try { const s = sound(); if (s && s.unlock) s.unlock(); } catch (e) { ctx.warn('unlock', e); } awake(); L.gone(); window.__started = true; const o = note(BACK, 0) && kept(); setTimeout(() => note(LOST, 0), 60000); menu.title(); if (o) begin(o).then(() => ctx.emit('toast', { text: 'Carrying on from where you were' })); }
    const any = () => { go(); return true; }; input.captures.unshift(any); L.e.addEventListener('click', go);
    addEventListener('keydown', go, { once: true }); if (ctx.q.has('autostart')) go();
  });
  /* A phone can take the graphics card away from a page left in the background. Nothing drawn before survives that, so the page starts again and the shift goes on by itself from the same place (keep, above); after any other start the title only offers it. */
  const note = (k, v) => { try { const o = sessionStorage.getItem(k); if (v !== undefined) v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); return +(o || 0); } catch { return 0; } }, LOST = 'riverside-lost', BACK = 'riverside-back';
  if (!SHOT) ctx.renderer.domElement.addEventListener('webglcontextlost', () => {
    const n = note(LOST); if (keep()) note(BACK, 1); ctx.hold = true; note(LOST, n + 1); if (n >= 3) return ctx.emit('fatal', new Error('graphics lost ' + n + ' times'));      // over and over: ask before trying again
    const again = () => { if (document.hidden) return; document.removeEventListener('visibilitychange', again); setTimeout(() => location.reload(), 400); }; document.addEventListener('visibilitychange', again); again();
  });
  if (!SHOT) { document.addEventListener('visibilitychange', () => { if (document.hidden) keep(); }); addEventListener('pagehide', keep); }
  // Full screen and an awake screen, where the browser allows them. iPhones only do the second.
  let lock = null; const wake = async () => { try { if (!lock && navigator.wakeLock && !document.hidden) { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => lock = null); } } catch {} };
  function awake() { wake(); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); }); try { const d = document.documentElement; if (input.device === 'touch' && d.requestFullscreen && !matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch {} }
  return { startShift, update, pause, resume, rescue, menu, hud, get shift() { return shift; }, watch, act, FULL_ROUTES: act.full };
}

/* Plain, useful remarks from the log, for when the script module has none. */
function remarks(r) {
  const l = r.log, out = [], c = Object.fromEntries(r.cats.map(x => [x.id, x.pct]));
  if (l.person) out.push('You hit someone. We need to talk about that first.'); if (l.red) out.push(l.red > 1 ? `You went through ${l.red} red lights. That can\'t happen.` : 'You went through a red light. That can\'t happen again.');
  if (l.missed) out.push(l.missed > 1 ? `You missed ${l.missed} stops.` : 'You missed a stop.'); if (l.harsh > 2) out.push('Brake earlier and more gently.');
  if (l.speeding) out.push('Watch your speed. It\'s mostly twenty on that route.'); if (l.kerb > 1) out.push('You clipped the kerb more than once. Watch your nearside mirror as you pull in.'); if (l.wide) out.push('Pull in closer at the stops, so people can step straight onto the pavement.');
  if (c.smooth >= 85) out.push('Smooth on the brakes. Well done.'); if (c.stops >= 85) out.push('Good work at the stops, nice and close in.'); if (c.time >= 85) out.push('You kept to time.'); if (l.courtesy) out.push('Thanks for being patient out there.');
  if (!out.length) out.push('Good steady run. Same again tomorrow, please.'); return out.slice(0, 4);
}

/* Offline copy. A new version found while the start screen is up is swapped in at once; found later, it waits for the next launch. */
function offline(ctx) {
  if (!('serviceWorker' in navigator) || SHOT || ctx.q.has('dev') || !ctx.q.has('sw') && /^(localhost|127\.|\[::1\])/.test(location.hostname)) return;
  const sw = navigator.serviceWorker; let had = !!sw.controller, swapping = false;
  sw.addEventListener('controllerchange', () => { if (had && swapping && !window.__started) location.reload(); had = true; });
  const offer = w => { if (!w || !sw.controller) return; if (!window.__started) { swapping = true; w.postMessage('activate'); } else ctx.emit('toast', { text: 'An update is ready for next time' }); };
  sw.register('sw.js', { updateViaCache: 'none' }).then(reg => { offer(reg.waiting); reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if (w.state === 'installed') offer(w); }); }); reg.update().catch(() => {}); }).catch(e => ctx.warn('sw', e));
}
