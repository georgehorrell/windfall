// The phone's side: reads the controller clipped to it, or the touch controls on this page, and sends the state to the game.
import { cleanCode, codeOk, showCode, randomId, secrets, loadLib, makeLink, BUTTONS } from './remote-link.js';

const $ = i => document.getElementById(i), body = document.body, now = () => performance.now(), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const get = (k, d) => { try { return localStorage.getItem('riverside-bus:' + k) || d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem('riverside-bus:' + k, v); } catch {} };
// A random name for this phone, only so that the game can tell it from a second one.
let me = get('pad-id', ''); if (!/^[0-9a-f]{12}$/.test(me)) put('pad-id', me = randomId());
const epoch = Date.now();

/* ---------- link ---------- */
let code = '', link = null, gen = 0, failed = '', retryAt = 0, q = 0, sentAt = 0, relayAt = 0, soon = false;
let hostQ = -1, hostAt = -1e9, ever = false, busy = false, rtt = 0, menu = true, started = false, away = false, awayAt = 0;
function heard(m, via) {
  if (!m || m.v !== 1) return; const t = now();
  if (m.k === 'x') { rumble(+m.s, +m.ms); return; }
  if (m.k !== 'h' || !Number.isSafeInteger(m.q)) return; if (m.q <= hostQ && t - hostAt < 1500) return;   // the slower copy; a restarted game counts from nought
  hostQ = m.q; hostAt = t; ever = true; busy = typeof m.to === 'string' && m.to !== '' && m.to !== me;
  if (m.to === me && Number.isFinite(m.e) && Number.isFinite(m.d) && m.e > 0) { const r = t - m.e - m.d; if (r >= 0 && r < 5000) rtt = rtt ? rtt * .7 + r * .3 : r; }
  menu = m.m === 1; gear(m.r === 1); if ('i' in m) { light(4, m.i === 1 || m.i === 2); light(5, m.i === -1 || m.i === 2); light(0, m.o === 1); }
}
async function connect(c) {
  const g = ++gen; code = c; put('pad-code', c); $('code').textContent = showCode(c); try { history.replaceState(null, '', '#' + c); } catch {}
  if (link) link.close(); link = null; failed = ''; hostQ = -1; hostAt = -1e9; ever = busy = false; rtt = 0;
  try { const [s, lib] = await Promise.all([secrets(c), loadLib()]); if (g === gen) link = makeLink('pad', s, lib, heard); }
  catch (e) { if (g === gen) { failed = /https/.test(e.message) ? e.message : 'Could not load. Is this phone online?'; retryAt = now() + 4000; } }
}

/* ---------- buttons: every change is numbered, and each packet repeats the last few, so one lost packet cannot lose a press ---------- */
let bits = 0, changes = 0; const hist = [[0, 0]], tBits = new Map();
function setBits(b) { if (b === bits) return; bits = b; hist.push([++changes, b]); if (hist.length > 6) hist.shift(); soon = true; }
const els = [...document.querySelectorAll('[data-b]')].map(e => [+e.dataset.b, e]);
const light = (i, on) => { for (const [k, e] of els) if (k === i && e.closest('.drive')) e.classList.toggle('lit', !!on); };
for (const [i, e] of els) {
  let id = null; const up = ev => { if (ev.pointerId !== id) return; id = null; tBits.delete(e); e.classList.remove('on'); frame(); };
  e.addEventListener('pointerdown', ev => { ev.preventDefault(); if (id !== null) return; id = ev.pointerId; try { e.setPointerCapture(id); } catch {} tBits.set(e, i); e.classList.add('on'); frame(); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(t, up);
}

let reversing = false;
function gear(r) { if (r === reversing) return; reversing = r; body.classList.toggle('reversing', r); const [a, b] = document.querySelectorAll('.pedal span'); a.textContent = r ? 'Reverse' : 'Brake'; b.textContent = r ? 'Forward' : 'Go'; $('gear').hidden = !r; }

/* ---------- touch steering and pedals ---------- */
const T = { x: 0, l: 0, r: 0 }, zones = [];
function zone(z, start, move, end) {
  let id = null; const off = () => { if (id !== null) { id = null; z.classList.remove('on'); end(); } }; zones.push(off);
  z.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { z.setPointerCapture(id); } catch {} z.classList.add('on'); start(e); });
  z.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(t, e => { if (e.pointerId === id) off(); });
}
// The thumb may land anywhere: travel counts from there, and past full lock the centre follows, so letting back answers at once.
const steer = $('steer'), knob = steer.querySelector('.knob'); let x0 = 0, range = 80;
const drawSteer = () => knob.style.transform = `translateX(${T.x * (steer.clientWidth / 2 - 50)}px)`;
zone(steer, e => { x0 = e.clientX; range = clamp(steer.clientWidth / 2 - 50, 50, 110); }, e => { let d = e.clientX - x0; if (Math.abs(d) > range) { x0 = e.clientX - Math.sign(d) * range; d = Math.sign(d) * range; } T.x = d / range; drawSteer(); }, () => { T.x = 0; drawSteer(); });
const pedals = $('pedals'), [pB, pG] = pedals.querySelectorAll('.pedal i'); let which = 'l';
function pedal(e, first) {
  const b = pedals.getBoundingClientRect(), x = (e.clientX - b.left) / b.width; which = first ? (x < .5 ? 'l' : 'r') : x < .44 ? 'l' : x > .56 ? 'r' : which;
  T.l = T.r = 0; T[which] = .15 + .85 * clamp((b.bottom - b.height * .12 - e.clientY) / (b.height * .72), 0, 1); drawPedals();
}
const drawPedals = () => { pB.style.transform = `scaleY(${T.l})`; pG.style.transform = `scaleY(${T.r})`; };
zone(pedals, e => pedal(e, true), e => pedal(e), () => { T.l = T.r = 0; drawPedals(); });
function letGo() { for (const z of zones) z(); tBits.clear(); for (const [, e] of els) e.classList.remove('on'); }

/* ---------- the real controller ---------- */
let touchOnly = false, hadPad = false;
function readPad() { let l = []; try { l = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch {} l = l.filter(p => p && p.connected !== false && p.buttons.length > 9); return l.find(p => p.mapping === 'standard') || l[0] || null; }
const val = b => !b ? 0 : b.value > 0 ? b.value : b.pressed ? 1 : 0;
function rumble(s, ms) {
  if (!started || !(s > 0) || !(ms > 0)) return; s = clamp(s, 0, 1); ms = clamp(ms, 0, 500); const p = readPad(), v = p && p.vibrationActuator;
  try { if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * .6 }).catch(() => {}); else if (navigator.vibrate) navigator.vibrate(ms * s); } catch {}
}

/* ---------- every frame ---------- */
const undead = (v, d) => v ? Math.sign(v) * (d + (1 - d) * Math.abs(v)) : 0;   // the game cuts a dead zone for sticks; touch needs none, so cancel it
function frame() {
  if (!started || away) return; const t = now(), gp = readPad(), a = [0, 0, 0, 0]; let l = undead(T.l, .03), r = undead(T.r, .03), b = 0; for (const i of tBits.values()) b |= 1 << i;
  a[0] = undead(T.x, .09);
  if (gp) {
    for (let i = 0; i < 4; i++) { const v = +gp.axes[i] || 0; if (Math.abs(v) > Math.abs(a[i])) a[i] = v; }
    for (let i = 0; i < BUTTONS && i < gp.buttons.length; i++) if (i !== 6 && i !== 7 && val(gp.buttons[i]) > .5) b |= 1 << i;
    l = Math.max(l, val(gp.buttons[6])); r = Math.max(r, val(gp.buttons[7]));
  }
  if (!!gp !== hadPad) { hadPad = !!gp; touchOnly = false; if (gp) letGo(); }
  setBits(b);
  if (link && (soon || t - sentAt > 13)) {
    const direct = link.directLive(), host = t - hostAt < 3000, relay = !direct && t - relayAt > (host && !busy ? (soon ? 0 : 33) : 1000);   // until the game answers, only a knock each second
    if ((!busy && soon) || relay || t - sentAt > (busy ? 1000 : 13)) {
      const m = { v: 1, k: 's', n: me, p: epoch, q: ++q, a: a.map(x => Math.round(clamp(x, -1, 1) * 127)), l: Math.round(clamp(l, 0, 1) * 100), r: Math.round(clamp(r, 0, 1) * 100), h: hist.slice(-6), t: Math.round(t), g: gp ? 1 : 0 };
      link.send(m, { sure: soon, relay }); sentAt = t; if (relay) relayAt = t; soon = false;
    }
  }
  body.classList.toggle('menu', menu); body.classList.toggle('real-pad', !!gp && !touchOnly);
  if (gp && !touchOnly) { $('mB').style.backgroundSize = l * 100 + '% 100%'; $('mG').style.backgroundSize = r * 100 + '% 100%'; const w = Math.abs(a[0]) * 50; $('mS').style.backgroundSize = w + '% 100%'; $('mS').style.backgroundPosition = (a[0] < 0 ? (50 - w) : 50) / (100 - w || 1) * 100 + '% 0'; }
}
const loop = () => { requestAnimationFrame(loop); frame(); };
let shown = '';
function say() {
  const t = now(), live = t - hostAt < 1500; if (failed && t > retryAt && code) { retryAt = t + 9999; connect(code); }
  const [s, c] = !code ? ['Type the code from the Mac', ''] : failed ? [failed, 'bad'] : busy && live ? ['Another phone is already driving', 'bad']
    : live ? [(link.directLive() ? 'Connected' : 'Connected, slower route') + (rtt ? ', ' + Math.max(1, Math.round(rtt / 2)) + ' ms' : ''), 'ok'] : ever ? ['Lost the game. Reconnecting', 'bad'] : link && link.online() ? ['Looking for the game on the Mac', ''] : ['Connecting', ''];
  if (s + c !== shown) { shown = s + c; $('state').textContent = s; $('state').className = c; }
}
setInterval(say, 200);

/* ---------- lock, unlock, leave ---------- */
let wake = null; const awake = () => { if (wake || !navigator.wakeLock || document.hidden) return; navigator.wakeLock.request('screen').then(w => { wake = w; w.addEventListener('release', () => wake = null); }, () => {}); };
const bye = () => { if (away) return; away = true; awayAt = now(); letGo(); setBits(0); if (link && started) link.send({ v: 1, k: 'bye', n: me, p: epoch, q: ++q }, { sure: true, relay: true }); };
const back = () => { if (!away || document.hidden) return; away = false; if (link && now() - awayAt > 1500) link.kick(); if (started) awake(); };
document.addEventListener('visibilitychange', () => document.hidden ? bye() : back()); addEventListener('pagehide', bye); addEventListener('pageshow', back);
addEventListener('online', () => link && link.kick()); addEventListener('blur', letGo);
for (const t of ['gesturestart', 'contextmenu', 'dblclick', 'selectstart']) addEventListener(t, e => { if (e.target.id !== 'codeIn') e.preventDefault(); }, { passive: false });
addEventListener('touchmove', e => e.preventDefault(), { passive: false }); addEventListener('pointerdown', awake, true);

/* ---------- opening ---------- */
const entry = $('entry'), input = $('codeIn'), ask = () => { entry.hidden = false; $('err').textContent = ''; $('cancel').hidden = !code; input.value = ''; input.focus(); };
entry.firstElementChild.addEventListener('submit', e => { e.preventDefault(); const c = cleanCode(input.value); if (!codeOk(c)) { $('err').textContent = 'That is not a code. It has eight letters and numbers.'; return; } entry.hidden = true; input.blur(); connect(c); });
$('cancel').addEventListener('click', () => entry.hidden = true); $('code').addEventListener('click', ask); $('useTouch').addEventListener('click', () => touchOnly = true);
$('start').addEventListener('click', () => { started = true; $('start').hidden = true; awake(); if (!code) ask(); });
const fromHash = () => cleanCode(location.hash.slice(1)); addEventListener('hashchange', () => { const c = fromHash(); if (codeOk(c) && c !== code) connect(c); });
{ let c = fromHash(); if (!codeOk(c)) c = cleanCode(get('pad-code', '')); if (codeOk(c)) connect(c); }
loop();
