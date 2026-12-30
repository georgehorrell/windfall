/* Watching: the autopilot runs the whole route and nobody has to drive. ctx.state.watch = {cam, trip} while it lasts; the shift itself (game-shift.js, {watch: true}) counts nothing.
   Here: the thin line on the picture, input, answering questions, lights and wipers, the way out of a jam, and carrying on after the last stop. */
import { el, glyph, cleanStop, hhmm } from './ui-kit.js';
import { clamp } from '../core/geo.js';
export const VIEWS = { auto: 'Changing views', cab: 'Cab', chase: 'Behind the bus', road: 'Roadside', seat: 'Passenger seat' };
const BACK = id => id.endsWith('-in') ? id.replace('-in', '-out') : id.replace('-out', '-in');

export function createWatch(ctx, g) {
  const root = document.getElementById('ui'), input = ctx.mods.input, body = document.body, b = ctx.state.bus, drive = () => ctx.mods.drive, R = () => ctx.data.routes;
  const chip = el('span', { class: 'chip' }), lab = el('span', { class: 'w-lab' }), stop = el('b'), time = el('span', { class: 'w-time' }), view = el('span', { class: 'w-view' }), help = el('span', { class: 'w-help' });
  const line = el('div', { id: 'watch' }, el('div', { class: 'w-row' }, chip, lab, stop, time), el('div', { class: 'w-row small' }, view, help)); root.append(line);
  const txt = (e, v) => { if (e._t !== v) { e._t = v; e.textContent = v; } };
  let on = false, awake = 0, viewT = 0, memory = null, cutting = false, stand = 0, atS = 0, slowT = 0, far = 0, farS = 0, last = null, ask = null, away = false, reason = '', free = 0; const picked = new Map(), log = { trips: 0, stops: 0, answers: 0, cuts: 0, jams: [] };

  /* ---------- in and out ---------- */
  const tell = () => { awake = 6; };
  const drawHelp = () => help.replaceChildren(...(input.device === 'touch' ? [] : [glyph('right'), 'Change view', glyph('menu'), 'Pause'].filter(Boolean))); ctx.on('device', drawHelp); drawHelp();
  function enter() {                                               // before the shift is made
    const s = ctx.mods.script; if (!on) { memory = s && s.history ? JSON.stringify(s.history) : null; on = true; ctx.state.watch = { cam: ctx.state.watch?.cam || 'auto', trip: 0 }; body.dataset.watch = ''; tell(); }
    Object.assign(drive().auto, { on: true, target: null, stops: true, dwell: 5, cruise: null, hold, cut }); stand = far = 0; atS = farS = -1e9; last = null; ask = null; ctx.state.watch.trip = ++log.trips;
  }
  function leave() {                                               // hands back the wheel, and the memory of what the player has met
    if (!on) return; const s = ctx.mods.script; if (s && s.stop) s.stop(); if (s && s.history && memory) { const o = JSON.parse(memory); for (const k in o) s.history[k] = o[k]; } memory = null; on = false; ctx.state.watch = null; delete body.dataset.watch; delete body.dataset.idle; line.className = ''; const a = drive().auto; Object.assign(a, { on: false, hold: null, cut: null });
  }
  /* the same road back, then the other route both ways */
  function after(id) { const w = ctx.state.watch, first = w.first ||= id, other = first.startsWith('33') ? 'R68' : '33', l = [first, BACK(first), other + '-in', other + '-out'].filter(i => R()[i]); return l[(l.indexOf(id) + 1) % l.length]; }

  /* ---------- cuts: nothing jumps while it is on the picture ---------- */
  const wait = s => new Promise(r => setTimeout(r, s * 1000));
  async function cut(fn, words = '') {
    if (cutting || !on) return; cutting = true; log.cuts++; ctx.hold = true; g.veil(true, words); try { await wait(.4); if (on) { fn(); await Promise.race([ctx.stream.settle(b.x, b.y, b.h, () => {}, true), wait(25)]); } } catch (e) { ctx.warn('watch cut', e); }
    ctx.hold = false; cutting = false; stand = 0; atS = b.s; await wait(.12); g.veil(false);
  }
  /* the doors stay open while people are still on their way, and while somebody is talking to the driver */
  const talking = () => { const s = ctx.mods.script, e = s && s.encounter; return !!(e && (e.phase !== 'wait' || g.shift && g.shift.phase === 'atstop')); };
  function hold() { const s = g.shift; if (!s || !on) return false; return s.phase === 'atstop' && (s.doorsWere && !s.ready || talking()); }

  /* standing still for no reason: wait, then carry on further down the road, behind a cut */
  function unstick(dt) {
    const s = g.shift, sg = drive().signal, red = sg && !sg.over && sg.state !== 'g' && sg.s - b.s < 200, was = reason; reason = talking() ? 'talk' : s.phase === 'atstop' || b.doors > .02 ? 'stop' : red ? 'red' : '';
    if (Math.abs(b.s - atS) > 3 || reason !== was && /talk|stop/.test(reason + was)) { atS = b.s; stand = free = 0; } stand += dt; if (!reason) free += dt;      // free: standing with nothing to wait for, added up over the changes of a light
    if (Math.abs(b.s - farS) > 25) { farS = b.s; far = 0; } else far += dt; if (free < 40 && stand < (reason === 'talk' ? 150 : 120) && far < 260) return;
    const again = last && Math.abs(b.s - last.s) < 160, why = drive().want?.why; last = { s: b.s }; stand = far = free = 0; if (log.jams.length < 200) log.jams.push([Math.round(ctx.time), s.pub.route, Math.round(b.s), why, reason]);
    if (s.pub.next >= s.to && (reason === 'stop' || again)) return g.next(after(s.pub.route)); const nx = s.stops[Math.min(s.to, s.pub.next)];
    cut(() => { if (again && nx.s - s.door - 25 > b.s) drive().reset(nx.s - s.door - 25); else drive().recover(true); });
  }

  /* ---------- questions: read it, think, press one ---------- */
  function answers(dt) {
    const d = g.hud.dialog; if (!d) { ask = null; return; }
    if (!ask || ask.id !== d.id || ask.d !== d) { const n = d.choices.length, l = picked.get(d.id) || [], left = d.choices.map((_, i) => i).filter(i => !l.includes(i)), i = (left.length ? left : d.choices.map((_, i) => i))[Math.random() * (left.length || n) | 0]; if (picked.size > 300) picked.clear(); picked.set(d.id, left.length > 1 ? [...l, i] : []); ask = { id: d.id, d, i, at: clamp(3 + (d.text.length + d.choices.reduce((a, c) => a + c.label.length, 0)) * .035, 6, 10), shown: false }; }
    if (d.age > ask.at && !ask.shown) { ask.shown = true; const l = document.querySelectorAll('.h-dialog .d-choice'); l.forEach((e, i) => e.classList.add(i === ask.i ? 'chosen' : 'passed')); }
    if (d.age > ask.at + 1.5) { log.answers++; const { id, i } = ask; ask = null; ctx.emit('dialog:choice', { id, index: i }); }
  }

  /* ---------- the line ---------- */
  function show(dt) {
    const s = g.shift, ax = input.axes; if (ax.steer || ax.throttle || ax.brake || ax.lookX || ax.lookY) tell(); awake -= dt; viewT -= dt; const up = awake > 0; if (up !== line._on) { line._on = up; line.className = up ? 'on' : ''; up ? delete body.dataset.idle : body.dataset.idle = ''; } if (!up) return;
    const at = s.phase === 'atstop', i = at ? s.here : s.pub.next; txt(chip, s.route.route); txt(lab, at ? (i === s.to ? 'Last stop' : 'At') : i === s.to ? 'Last stop' : 'Next stop'); txt(stop, cleanStop(s.stops[i].name)); txt(time, hhmm(ctx.state.env.hour)); txt(view, VIEWS[ctx.state.watch.cam]); view.classList.toggle('new', viewT > 0);
  }
  ctx.on('cam', () => { if (on) { viewT = 2.5; tell(); } });
  for (const t of ['pointerdown', 'pointermove', 'keydown']) addEventListener(t, () => { if (on) tell(); }, { passive: true, capture: true });
  input.captures.push((n, repeat) => {                             // after the menus and the question card, which come first
    if (!on || ctx.phase !== 'drive' || input.menuOpen) return false; tell(); if (repeat || cutting) return true;
    if (n === 'menu' || n === 'B' || n === 'view') g.pause(); else if (n === 'right' || n === 'A' || n === 'RB') drive().cycleCam(1); else if (n === 'left' || n === 'LB') drive().cycleCam(-1); return true;
  });
  ctx.on('stop:arrive', () => { if (on) log.stops++; });
  ctx.on('hidden', () => { if (on && ctx.phase === 'drive') { away = true; g.pause(); } }); document.addEventListener('visibilitychange', () => { if (!document.hidden && away) { away = false; if (on && ctx.phase === 'paused') g.resume(); g.wake(); } });

  function update(dt) {
    if (!on || !g.shift || cutting) return; answers(dt); show(dt); unstick(dt);
    slowT -= dt; if (slowT <= 0) { slowT = 1; const e = ctx.state.env; b.wipers = e.rain > .45 ? 2 : e.rain > .04 ? 1 : 0; b.headlights = e.night > .12 || e.rain > .04 || e.weather === 'fog' || e.weather === 'overcast'; }
  }
  return { enter, leave, update, after, cut, log, get on() { return on; }, get cutting() { return cutting; } };
}
