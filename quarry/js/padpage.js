'use strict';
/* The phone's end of the controller link: read the controller clipped to the phone (or the touch controls on this
   page) and send its state to the game on the other screen. See js/link.js for how messages travel. */
const $ = id => document.getElementById(id);
const CODE_KEY = 'voxel-quarry-pad-code';
const stateEl = $('state'), padChip = $('padChip'), codeBtn = $('codeBtn'), entry = $('entry'), codeIn = $('codeIn'), entryErr = $('entryErr');
const nonce = Math.random().toString(36).slice(2, 8);
let code = '', link = null, libs = 'idle', libsAt = 0;
let seq = 0, lastD = -1e9, lastR = -1e9, dirtyD = true, dirtyR = true, lastSnap = '';
let hostQ = -1, hostAt = -1e9, everHost = false, rtt = 0;

/* ---- pairing ---- */
function onHost(m) {
  if (typeof m.q !== 'number') return;
  const now = performance.now();
  if (m.q <= hostQ && now - hostAt < 2500) return;          // an older copy; a reloaded game starts counting again
  hostQ = m.q; hostAt = now; everHost = true;
  if (m.e && typeof m.d === 'number') { const r = now - m.e - m.d; if (r >= 0 && r < 5000) rtt = rtt ? rtt * 0.75 + r * 0.25 : r; }
}
function connect(c) {
  code = c; codeBtn.textContent = c;
  try { localStorage.setItem(CODE_KEY, c); } catch (e) { /* private mode: the address still carries it */ }
  try { history.replaceState(null, '', '#' + c); } catch (e) { location.hash = c; }
  if (link) link.close();
  link = null; hostQ = -1; hostAt = -1e9; everHost = false; rtt = 0; dirtyD = dirtyR = true;
  startLink();
}
function startLink() {
  if (link || libs === 'loading' || !code) return;
  libs = 'loading'; libsAt = performance.now();
  linkLoadLibs().then(got => {
    if (!got.peer && !got.mqtt) { libs = 'failed'; return; }
    libs = 'ok'; if (!link && code) link = makeLink('pad', code, onHost);
  });
}
function askCode(msg) {
  entry.hidden = false; entryErr.textContent = msg || ''; codeIn.value = '';
  setTimeout(() => { try { codeIn.focus(); } catch (e) { /* needs a tap on some phones */ } }, 50);
}
$('entryForm').addEventListener('submit', e => {
  e.preventDefault();
  const c = codeIn.value.trim().toUpperCase();
  if (!linkCodeOk(c)) { entryErr.textContent = 'That is not a code. It is five letters, with no I or O.'; return; }
  entry.hidden = true; codeIn.blur(); connect(c);
});
codeBtn.addEventListener('click', () => askCode(''));
addEventListener('hashchange', () => { const c = location.hash.slice(1).toUpperCase(); if (linkCodeOk(c) && c !== code) connect(c); });

/* ---- the controller clipped to the phone ---- */
const STANDALONE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
let touchedOnce = false, blocked = false;
function readPhys() {
  let pads;
  try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { blocked = true; return null; }
  let gp = null;
  for (let i = 0; i < pads.length; i++) { const p = pads[i]; if (p && p.connected !== false && (!gp || (p.mapping === 'standard' && gp.mapping !== 'standard'))) gp = p; }
  return gp;
}

/* ---- touch controls, which also light up to mirror the real controller ---- */
const tAxes = [0, 0, 0, 0]; let tBits = 0;
const btnEls = [];
for (const b of document.querySelectorAll('[data-b]')) {
  const i = +b.dataset.b; btnEls.push([i, b]);
  const set = on => { if (on) tBits |= 1 << i; else tBits &= ~(1 << i); };
  b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* fine */ } set(true); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => set(false));
  b.addEventListener('contextmenu', e => e.preventDefault());
}
const stickEls = [];
for (const s of document.querySelectorAll('.stick')) {
  const ax = +s.dataset.ax, knob = s.firstElementChild; stickEls.push([ax, s, knob]);
  let id = null;
  const move = e => {
    const r = s.getBoundingClientRect(), rad = r.width * 0.36;
    let x = (e.clientX - (r.left + r.width / 2)) / rad, y = (e.clientY - (r.top + r.height / 2)) / rad;
    const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
    tAxes[ax] = x; tAxes[ax + 1] = y;
  };
  s.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { s.setPointerCapture(id); } catch (_) { /* fine */ } move(e); });
  s.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(ev, e => { if (e.pointerId === id) { id = null; tAxes[ax] = tAxes[ax + 1] = 0; } });
}

/* ---- keep the screen on: controller input does not count as touching the phone ---- */
let wake = null;
function keepAwake() {
  if (wake || !navigator.wakeLock || document.hidden) return;
  navigator.wakeLock.request('screen').then(w => { wake = w; w.addEventListener('release', () => { wake = null; }); }, () => { });
}
addEventListener('pointerdown', () => { touchedOnce = true; keepAwake(); }, true);

/* ---- send loop ---- */
const quiet = v => Math.abs(v) < 0.08 ? 0 : v;
function build(axes, bits, l, r) { return { n: nonce, q: ++seq, a: axes, b: bits, l, r, t: Math.round(performance.now()) }; }
function bye() { if (link) link.send({ n: nonce, q: ++seq, bye: 1, t: 0 }, true); lastSnap = ''; }
document.addEventListener('visibilitychange', () => { if (document.hidden) bye(); else { dirtyD = dirtyR = true; keepAwake(); } });
addEventListener('pagehide', bye);

let physSeen = false, shownState = '', shownPad = '';
function setState(text, cls) { const k = cls + text; if (k === shownState) return; shownState = k; stateEl.textContent = text; stateEl.className = 'chip ' + cls; }
function setPadChip(text, good) { if (text === shownPad) return; shownPad = text; padChip.textContent = text; padChip.className = 'chip' + (good ? ' good' : ''); }

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now(), gp = readPhys();
  // merge the real controller with the touch controls
  const axes = [0, 0, 0, 0]; let bits = tBits, l = 0, r = 0;
  for (let i = 0; i < 4; i++) { const p = gp ? quiet(gp.axes[i] || 0) : 0; axes[i] = Math.round(Math.max(-1, Math.min(1, p || tAxes[i])) * 127); }
  if (gp) {
    for (let i = 0; i < gp.buttons.length && i < LINK_BUTTONS; i++) { const b = gp.buttons[i]; if (b && (b.pressed || b.value > 0.4)) bits |= 1 << i; }
    l = Math.round(((gp.buttons[6] && gp.buttons[6].value) || 0) * 100); r = Math.round(((gp.buttons[7] && gp.buttons[7].value) || 0) * 100);
  }
  if (bits >> 6 & 1) l = Math.max(l, 100); if (bits >> 7 & 1) r = Math.max(r, 100);
  if (gp && !physSeen) { physSeen = true; document.body.classList.add('phys'); }

  // show it
  for (const [i, el] of btnEls) el.classList.toggle('on', (bits >> i & 1) === 1);
  for (const [ax, s, knob] of stickEls) {
    const x = axes[ax] / 127, y = axes[ax + 1] / 127;
    knob.style.transform = 'translate(' + (x * 68).toFixed(0) + '%,' + (y * 68).toFixed(0) + '%)';
    s.classList.toggle('on', x !== 0 || y !== 0);
  }
  setPadChip(blocked ? 'Controllers are blocked here. Open this page in Safari.' : gp ? 'Controller on' : physSeen ? 'Controller unplugged' : STANDALONE && !touchedOnce ? 'Tap once, then press a controller button' : 'Press a controller button, or use the touch controls', !!gp);

  // send: at once on any change by the direct path, at most 30 times a second through the relays, and a heartbeat when idle
  if (link) {
    link.tick();
    const snap = axes.join() + '|' + bits + '|' + l + '|' + r;
    if (snap !== lastSnap) { lastSnap = snap; dirtyD = dirtyR = true; }
    const direct = link.directOpen() && link.directLive();
    const wantD = link.directOpen() && (dirtyD || now - lastD > 250);
    const wantR = direct ? now - lastR > 1000 : (dirtyR && now - lastR >= 33) || now - lastR > 250;
    if (wantD || wantR) {
      link.send(build(axes, bits, l, r), wantR);
      lastD = now; dirtyD = false;
      if (wantR) { lastR = now; dirtyR = false; }
    }
    const heard = now - hostAt < 3000;
    if (heard) setState('Connected · ' + (direct ? 'direct' : 'relay') + (rtt ? ' · ' + Math.max(1, Math.round(rtt / 2)) + ' ms' : ''), 'good');
    else if (everHost) setState('Lost the game. Retrying…', 'bad');
    else if (!link.signalUp() && !link.relayUp()) setState('Connecting…', '');
    else setState('Looking for the game. Is Phone controller on there?', '');
  } else if (!code) setState('Enter the code from the laptop', '');
  else if (libs === 'failed') { setState('Cannot reach the connection service. Is the phone online?', 'bad'); if (now - libsAt > 5000) startLink(); }
  else setState('Starting…', '');
}

{
  let c = location.hash.slice(1).toUpperCase();
  if (!linkCodeOk(c)) { try { c = localStorage.getItem(CODE_KEY) || ''; } catch (e) { c = ''; } }
  if (linkCodeOk(c)) connect(c); else askCode('');
  keepAwake();
  requestAnimationFrame(frame);
}
