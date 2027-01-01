// Gamepad (standard mapping, Backbone first), touch and keyboard, all reduced to `axes` and named buttons.
// Buttons go first to `captures` (menus); anything not taken there becomes a `button` event for the bus.
import { clamp, damp } from '../core/geo.js';
import { el, icon, initSettings } from './ui-kit.js';

const PAD = ['A', 'B', 'X', 'Y', 'LB', 'RB', null, null, 'view', 'menu', 'L3', 'R3', 'up', 'down', 'left', 'right'];
const KEY = { KeyF: 'A', Enter: 'A', Space: 'B', KeyK: 'X', KeyH: 'Y', KeyQ: 'LB', KeyE: 'RB', KeyC: 'right', KeyV: 'left', KeyR: 'up', KeyL: 'down', Escape: 'menu', KeyP: 'menu', Backspace: 'view', Digit1: 'A', Digit2: 'X', Digit3: 'Y' };
const MKEY = { Enter: 'A', Space: 'A', Escape: 'B', Backspace: 'B', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right', KeyP: 'menu' };
const DIRS = new Set(['up', 'down', 'left', 'right']);

export async function create(ctx) {
  const settings = initSettings(ctx), root = document.getElementById('ui'), body = document.body;
  const axes = { steer: 0, throttle: 0, brake: 0, lookX: 0, lookY: 0, menuX: 0, menuY: 0, touch: false };
  const captures = [], down = new Map(), keys = new Set();
  let padId = null, padSeen = false, navT = 0, navDir = null, scrollY = 0;

  const setDevice = d => { if (body.dataset.device === d) return; body.dataset.device = d; if (d !== 'touch') releaseTouch(); ctx.emit('device', { device: d }); };
  const press = (name, repeat = false) => {
    for (const c of captures) if (c(name, repeat)) { down.set(name, 'ui'); return; }
    if (repeat) return;
    down.set(name, 'bus'); ctx.emit('button', { name });
    if (name === 'LB' && down.get('RB') === 'bus' || name === 'RB' && down.get('LB') === 'bus') ctx.emit('button', { name: 'hazards' });
  };
  const release = name => { const d = down.get(name); down.delete(name); if (d === 'bus') ctx.emit('button:up', { name }); };

  /* ---------- keyboard ---------- */
  const menuish = () => api.menuOpen;
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.code === 'Tab') return;
    const n = (menuish() ? MKEY : KEY)[e.code];
    if (n || /^Arrow|^Key|Comma|Period|Space/.test(e.code)) { e.preventDefault(); setDevice('key'); }
    if (e.repeat) { if (menuish() && DIRS.has(n)) press(n, true); return; }
    keys.add(e.code); if (n) { heldKey.set(e.code, n); press(n); }
  });
  const heldKey = new Map();
  addEventListener('keyup', e => { keys.delete(e.code); const n = heldKey.get(e.code); if (n) { heldKey.delete(e.code); release(n); } });
  const letGo = () => { keys.clear(); for (const n of [...down.keys()]) release(n); heldKey.clear(); releaseTouch(); };
  addEventListener('blur', letGo); document.addEventListener('visibilitychange', () => { if (document.hidden) { letGo(); ctx.emit('hidden'); } });

  /* ---------- touch ---------- */
  const T = { steer: 0, throttle: 0, brake: 0, lookX: 0, lookY: 0 };
  const layer = el('div', { id: 'touch' }), look = el('div', { class: 't-look' });
  const knob = el('div', { class: 't-knob' }, el('i'), el('i'), el('i')), fill = el('div', { class: 't-fill' }), track = el('div', { class: 't-track' }, el('div', { class: 't-mid' }), fill, knob), steerZone = el('div', { class: 't-steer', 'aria-label': 'Steering' }, track);
  const pedal = (k, t) => { const f = el('div', { class: 'p-fill' }), e = el('div', { class: 'pedal p-' + k }, f, el('div', { class: 'p-ribs' }), el('span', {}, t)); e.fill = f; return e; };
  const pB = pedal('brake', 'Brake'), pG = pedal('go', 'Go'), pedalZone = el('div', { class: 't-pedals' }, pB, pG);
  const btn = (name, ic, label, cls = '') => {
    const b = el('div', { class: 'tb ' + cls, 'data-btn': name, role: 'button', 'aria-label': label }, icon(ic), cls.includes('wide') ? el('span', {}, label) : null); let id = null;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (id !== null) return; id = e.pointerId; try { b.setPointerCapture(id); } catch {} touched(e); b.classList.add('on'); press(name); });
    const up = e => { if (e.pointerId !== id) return; id = null; b.classList.remove('on'); release(name); };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    return b;
  };
  const extra = el('div', { class: 't-extra' }, btn('right', 'camera', 'View', 'wide'), btn('B', 'handbrake', 'Handbrake', 'wide'), btn('X', 'kneel', 'Kneel', 'wide'), btn('up', 'wipers', 'Wipers', 'wide'), btn('down', 'lights', 'Lights', 'wide'));
  const more = el('div', { class: 'tb t-more', role: 'button', 'aria-label': 'More controls' }, icon('more'));
  more.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); touched(e); layer.classList.toggle('extra'); });
  layer.append(look, steerZone, pedalZone,
    el('div', { class: 't-right' }, btn('A', 'doors', 'Doors', 'wide t-doors'), btn('Y', 'horn', 'Horn')),
    el('div', { class: 't-top' }, more, btn('menu', 'pause', 'Pause')), extra);
  root.append(layer);
  const touched = e => { if (e.pointerType !== 'mouse') setDevice('touch'); };
  const zone = (z, start, move, end) => {
    let id = null; z.release = () => { if (id !== null) { id = null; end(); } };
    z.begin = e => { if (id !== null) return false; id = e.pointerId; try { z.setPointerCapture(id); } catch {} touched(e); start(e); return true; };
    z.addEventListener('pointerdown', e => { e.preventDefault(); if (e.pointerType !== 'mouse' && z.pass && z.pass(e)) return; z.begin(e); });
    z.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(t, e => { if (e.pointerId === id) { id = null; end(); } });
  };
  // Steering: the thumb may land anywhere in the zone; travel is measured from there, and dragging past full lock drags the centre along so letting back responds at once.
  let x0 = 0, range = 90;
  const drawSteer = () => { const p = -T.steer; knob.style.transform = `translateX(${p * trackHalf()}px)`; fill.style.transform = `scaleX(${p})`; };
  let half = 0; const trackHalf = () => half ||= track.clientWidth / 2 - knob.clientWidth / 2; addEventListener('resize', () => half = 0);
  zone(steerZone, e => { x0 = e.clientX; range = clamp(trackHalf(), 60, 130); track.classList.add('on'); },
    e => { let d = e.clientX - x0; if (Math.abs(d) > range) { x0 = e.clientX - Math.sign(d) * range; d = Math.sign(d) * range; } T.steer = -d / range; drawSteer(); },
    () => { T.steer = 0; track.classList.remove('on'); drawSteer(); });
  // Pedals: which one is by side, how far is by height. The thumb can slide from one to the other.
  let which = null;
  const pedalAt = (e, first) => {
    const r = pedalZone.getBoundingClientRect(), x = (e.clientX - r.left) / r.width; which = first ? (x < .5 ? 'brake' : 'throttle') : x < .45 ? 'brake' : x > .55 ? 'throttle' : which;
    const a = clamp((r.bottom - r.height * .1 - e.clientY) / (r.height * .75), 0, 1); T.throttle = T.brake = 0; T[which] = .18 + .82 * a; drawPedals();
  };
  const drawPedals = () => { pB.fill.style.transform = `scaleY(${T.brake})`; pG.fill.style.transform = `scaleY(${T.throttle})`; pB.classList.toggle('on', T.brake > 0); pG.classList.toggle('on', T.throttle > 0); };
  zone(pedalZone, e => pedalAt(e, true), e => pedalAt(e), () => { T.throttle = T.brake = 0; drawPedals(); });
  let lx = 0, ly = 0;
  zone(look, e => { lx = e.clientX; ly = e.clientY; layer.classList.remove('extra'); }, e => { T.lookX = clamp((e.clientX - lx) / (innerWidth * .16), -1, 1); T.lookY = clamp((ly - e.clientY) / (innerHeight * .3), -1, 1); }, () => { T.lookX = T.lookY = 0; });
  // A thumb that comes down a little beside the wheel or the pedals means them, not a look round.
  look.pass = e => { const r = pedalZone.getBoundingClientRect(), W = innerWidth, V = innerHeight; if (e.clientX < W * .4 && e.clientY > V * .36) return steerZone.begin(e); return r.width > 0 && e.clientX > r.left - W * .05 && e.clientY > r.top - V * .08 && pedalZone.begin(e); };
  function releaseTouch() { for (const z of [steerZone, pedalZone, look]) z.release && z.release(); }
  addEventListener('pointerdown', touched, true);
  for (const t of ['gesturestart', 'contextmenu', 'dblclick']) addEventListener(t, e => e.preventDefault(), { passive: false });
  addEventListener('touchmove', e => { if (!e.target.closest || !e.target.closest('.scroll')) e.preventDefault(); }, { passive: false });
  /* a phone, whether held or in a controller: the display keeps to what is needed to drive (ui.css, data-compact) */
  const small = matchMedia('(max-height:520px)'), compact = () => body.toggleAttribute('data-compact', small.matches || body.dataset.device === 'touch'); small.addEventListener('change', compact); ctx.on('device', compact); compact();
  setDevice(ctx.q.get('device') || (matchMedia('(pointer: coarse)').matches ? 'touch' : 'key'));

  /* ---------- gamepad ---------- */
  const val = b => !b ? 0 : typeof b === 'number' ? b : b.value > 0 ? b.value : b.pressed ? 1 : 0;
  const dead = (v, d) => Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d);
  const was = [];
  function pads() { try { return navigator.getGamepads ? [...navigator.getGamepads()].filter(p => p && p.connected !== false && p.buttons.length > 9) : []; } catch { return []; } }
  addEventListener('gamepadconnected', () => padSeen = true);
  addEventListener('gamepaddisconnected', () => { for (let i = 0; i < 16; i++) if (was[i]) { was[i] = false; PAD[i] && release(PAD[i]); } if (body.dataset.device === 'pad') { setDevice('touch'); ctx.emit('pad:lost'); } });
  function readPad() {
    const list = pads(), ph = ctx.mods.remote?.pad?.(); if (ph) list.unshift(ph);   // ph: a phone standing in as a pad (remote.js)
    if (!list.length) return null;
    const p = list.find(g => g.mapping === 'standard') || list[0]; if (padId !== p.index) { padId = p.index; was.length = 0; }
    const x = dead(p.axes[0] || 0, .09), y = dead(p.axes[1] || 0, .12), rx = dead(p.axes[2] || 0, .12), ry = dead(p.axes[3] || 0, .12), lt = dead(val(p.buttons[6]), .03), rt = dead(val(p.buttons[7]), .03);
    let act = x || y || rx || ry || lt || rt;
    for (let i = 0; i < 16; i++) { const on = val(p.buttons[i]) > .5; if (on) act = true; if (on !== !!was[i]) { was[i] = on; if (on) setDevice('pad'); if (PAD[i]) on ? press(PAD[i]) : release(PAD[i]); } }
    if (act && !p.quiet) setDevice('pad');
    return { x, y, rx, ry, lt, rt, dir: was[12] ? 'up' : was[13] ? 'down' : was[14] ? 'left' : was[15] ? 'right' : null };
  }

  /* ---------- merge ---------- */
  let kSteer = 0, kGo = 0, kBr = 0, rev = false;
  function update(dt) {
    const rv = !!ctx.state.bus.reversing; if (rv !== rev) { rev = rv; pB.lastChild.textContent = rv ? 'Reverse' : 'Brake'; pG.lastChild.textContent = rv ? 'Forward' : 'Go'; layer.classList.toggle('reversing', rv); }
    const g = readPad(), k = c => keys.has(c), m = menuish(), drv = !m && ctx.phase === 'drive';
    const ks = drv ? (k('ArrowLeft') || k('KeyA') ? 1 : 0) - (k('ArrowRight') || k('KeyD') ? 1 : 0) : 0, kg = drv && (k('ArrowUp') || k('KeyW')) ? 1 : 0, kb = drv && (k('ArrowDown') || k('KeyS')) ? 1 : 0;
    kSteer = damp(kSteer, ks * .8, ks ? 3.2 : 7, dt); if (Math.abs(kSteer) < .004) kSteer = 0;
    kGo = kg ? Math.min(.85, kGo + dt * 1.1) : Math.max(0, kGo - dt * 4); kBr = kb ? Math.min(.8, kBr + dt * .8) : Math.max(0, kBr - dt * 5);
    const curve = v => { const a = Math.abs(v), e = 2.1 - settings.sens * .12; return Math.sign(v) * Math.pow(a, e) * Math.min(1, .62 + settings.sens * .076); };
    let steer = kSteer, go = kGo, br = kBr, lX = (k('Period') ? 1 : 0) - (k('Comma') ? 1 : 0), lY = 0;
    if (g) { steer += curve(-g.x); go = Math.max(go, g.rt); br = Math.max(br, g.lt); lX += g.rx; lY -= g.ry; }
    if (T.steer) steer += curve(T.steer); go = Math.max(go, T.throttle); br = Math.max(br, T.brake); lX += T.lookX; lY += T.lookY;
    axes.touch = body.dataset.device === 'touch' && !kSteer && !kGo && !kBr;      // drive_touch.js: only the thumb gets help with the pedals
    axes.steer = drv ? clamp(steer, -1, 1) : 0; axes.throttle = drv ? clamp(go, 0, 1) : 0; axes.brake = drv ? clamp(br, 0, 1) : 0;
    axes.lookX = drv ? clamp(lX, -1, 1) : 0; axes.lookY = drv ? clamp(settings.invert ? -lY : lY, -1, 1) : 0;
    if (m && g) {
      const d = Math.abs(g.x) > .55 && Math.abs(g.x) > Math.abs(g.y) ? (g.x > 0 ? 'right' : 'left') : Math.abs(g.y) > .55 ? (g.y > 0 ? 'down' : 'up') : null, both = d || g.dir;
      if (both !== navDir) { navDir = both; navT = .38; if (d) press(d, true); } else if (both && (navT -= dt) <= 0) { navT = .11; press(both, true); }
      api.scroll = g.ry;
    } else { navDir = null; api.scroll = 0; }
  }
  const api = { axes, captures, update, menuOpen: false, scroll: 0, press, release, setDevice, get device() { return body.dataset.device; }, get hasPad() { return padSeen; }, closeExtra() { layer.classList.remove('extra'); }, held: n => down.has(n) };
  return api;
}
