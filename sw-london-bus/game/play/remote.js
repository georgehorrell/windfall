// Phone as controller, the game's side. Nothing starts until open() is called from the menu. What arrives becomes a stand-in for a standard
// gamepad (pad(), read by input.js once a frame), so axes, buttons, menus and dead zones all work exactly as with a real one.
import { el, store } from './ui-kit.js';
import { cleanCode, codeOk, newCode, showCode, secrets, loadLib, checkPad, makeLink, BUTTONS } from './remote-link.js';

const STALE = 300, HOLD = 20000, PAUSE = 2500;            // ms without input: let go and brake; how long a silent phone keeps its place; pause the game once stopped
const BRAKE = .26, RAMP = 450;                            // trigger travel of the failsafe brake, and how long it takes to come on
const CSS = `.phone{--g:calc(var(--u)*4)}.ph-body{display:grid;grid-template-columns:auto 1fr;gap:calc(var(--u)*7);align-items:start;flex:1;min-height:0}.ph-l{display:flex;flex-direction:column;gap:calc(var(--u)*2);width:calc(var(--u)*40)}
.ph-qr{width:calc(var(--u)*40);height:calc(var(--u)*40);border-radius:calc(var(--u)*2);background:#fff;display:block}.ph-code{font-weight:700;font-size:calc(var(--u)*5.9);letter-spacing:.05em;line-height:1;text-align:center;white-space:nowrap}
.ph-r{display:flex;flex-direction:column;gap:calc(var(--u)*2.6);font-size:.94em}#ui .ph-r ol{display:grid;gap:calc(var(--u)*1.5);counter-reset:n}.ph-r li{display:grid;grid-template-columns:1.9em 1fr;counter-increment:n}.ph-r li:before{content:counter(n);color:var(--amber);font-weight:700}.ph-r small{color:var(--soft);font-size:.86em;display:block}
.ph-state{display:flex;align-items:center;gap:.6em;font-weight:600;font-size:1.12em}.ph-state:before{content:"";width:.62em;height:.62em;border-radius:50%;background:var(--amber);flex:none}.ph-state.ok:before{background:var(--good)}.ph-state.bad:before{background:var(--red)}
#ph-note{position:absolute;left:50%;top:24%;transform:translate(-50%,-.6em);z-index:40;background:var(--cream);color:var(--ink);font-weight:600;font-size:1.2em;padding:.5em 1em;border-radius:.5em;opacity:0;transition:opacity .2s,transform .2s;pointer-events:none;white-space:nowrap}#ph-note.on{opacity:1;transform:translate(-50%,0)}#ph-note.bad{background:var(--red);color:#fff}`;

export function create(ctx) {
  const now = () => performance.now(), root = document.getElementById('ui');
  let on = false, link = null, code = '', gen = 0, startedAt = 0, error = '', timer = 0, seq = 0, beaconAt = 0;
  let who = '', epoch = 0, lastQ = -1, lastC = -1, seen = -1e9, readAt = 0, stamp = 0, stampAt = 0, via = '', real = false, refusedAt = -1e9;
  let bits = 0, mask = 0, queue = [], a = [0, 0, 0, 0], l = 0, r = 0, lost = true, ever = false, lostAt = 0, reads = 0, paused = false, held = 0, was = -1, drops = 0;
  const pad = { index: 'phone', id: 'Phone', mapping: 'standard', connected: true, quiet: false, axes: [0, 0, 0, 0], buttons: Array.from({ length: BUTTONS }, () => ({ pressed: false, value: 0 })) };
  const forget = () => { who = ''; epoch = 0; lastQ = lastC = -1; };
  const letGo = () => { held |= bits | mask; a = [0, 0, 0, 0]; l = r = 0; bits = 0; queue = []; };

  function heard(raw, how) {
    const m = checkPad(raw); if (!m) { drops++; return; }
    const t = now();
    if (m.n !== who) { if (who && t - seen < HOLD) { refusedAt = t; return; } if (m.bye) return; forget(); who = m.n; epoch = m.p; }   // one phone at a time
    else if (m.p !== epoch) { if (m.p < epoch && t - seen < 2000) return; epoch = m.p; lastQ = lastC = -1; }                             // that phone reloaded its page
    if (m.q <= lastQ) return;                             // stale, or the copy that came the other way
    lastQ = m.q;
    if (m.bye) { seen = Math.min(seen, t - STALE - 1); return; }
    const back = lost || t - seen > STALE, last = m.h[m.h.length - 1];
    const blink = back && lastC >= 0 && t - seen < 1200;
    if (back) { if (!lost) letGo(); queue = []; bits = 0; mask = blink ? held : last[1]; held = 0; if (lost) { lost = false; welcome(); } }     // a button held all through must be let go before it counts again
    if (!back && lastC < 0) { queue = []; bits = 0; mask = last[1]; }
    else if (!back || blink) for (const [c, b] of m.h) if (c > lastC) queue.push(b);                             // presses made in a brief gap still count; after a long one they do not
    if (queue.length > 12) queue = queue.slice(-12);
    if (last[0] > lastC) lastC = last[0];
    a = m.a; l = m.l; r = m.r; seen = t; stamp = m.t; stampAt = t; via = how; real = m.g;
  }
  function welcome() { pad.quiet = false; paused = false; reads = 0; if (!ever || noteT === Infinity) note(ever ? 'Phone back' : 'Phone connected', false, 1800); ever = true; beaconAt = 0; }

  /* called by input.js once a frame */
  function get() {
    if (!on || !ever) return null;
    const t = now(); if (t - readAt > 200 && !lost) seen = Math.max(seen, t - STALE * .6); readAt = t;       // the game itself stood still: messages are waiting, the phone is not gone
    if (!lost && t - seen > STALE) { lost = true; lostAt = t; reads = 0; letGo(); }
    let brake = l, fwd = r;
    if (lost) {
      const other = ctx.mods.input && ctx.mods.input.device !== 'pad', b = ctx.state.bus;
      if (++reads > 2 && (other || ctx.phase !== 'drive')) return null;                                         // someone took the keyboard, or there is nothing to stop
      pad.quiet = true; brake = fwd = 0;
      // Brake only while the bus moves: at a standstill the same pedal engages reverse. In reverse the pedals swap, so the other one slows it.
      if (ctx.phase === 'drive' && Math.abs(b.v) > .25) { const f = BRAKE * Math.min(1, (t - lostAt) / RAMP); if (b.reversing) fwd = f; else brake = f; }
      if (!paused && ctx.phase === 'drive' && !other && t - lostAt > PAUSE && Math.abs(b.v) < .3) { paused = true; ctx.emit('pad:lost'); }
    } else if (queue.length) { const s = queue.shift(); mask &= s; bits = s & ~mask; }                          // one change a frame, so a quick tap is never lost
    for (let i = 0; i < 4; i++) pad.axes[i] = a[i];
    for (let i = 0; i < BUTTONS; i++) { const p = pad.buttons[i], v = bits >> i & 1; p.pressed = !!v; p.value = v; }
    pad.buttons[6].value = Math.max(pad.buttons[6].value, brake); pad.buttons[7].value = Math.max(pad.buttons[7].value, fwd);
    return pad;
  }

  const status = () => !on ? 'off' : error ? 'failed' : !link ? 'starting' : ever && !lost && now() - seen <= STALE * 2 ? 'connected' : ever ? 'reconnecting' : link.online() ? 'waiting' : 'starting';
  function words() {
    const s = status(), slow = now() - startedAt > 12000;
    if (now() - refusedAt < 4000) return ['A second phone tried to join and was refused', 'bad'];
    if (s === 'failed') return [error, 'bad']; if (s === 'connected') return [(real ? 'Phone and controller connected' : 'Phone connected') + (link.directLive() ? '' : '. Slower route, expect some lag'), 'ok'];
    if (s === 'reconnecting') return ['Phone lost. Reconnecting', 'bad']; if (s === 'waiting') return ['Ready. Waiting for the phone', ''];
    return slow && link && !link.online() ? ['Cannot reach the connection service. Is this Mac online?', 'bad'] : ['Starting', ''];
  }

  /* ---------- on the picture ---------- */
  let noteEl = null, noteT = 0;
  function note(text, bad, ms) { noteEl ||= root.appendChild(el('div', { id: 'ph-note', role: 'status' })); noteEl.textContent = text; noteEl.className = 'on' + (bad ? ' bad' : ''); noteT = ms ? now() + ms : Infinity; }
  let view = null;
  function drawView() { if (!view || !view.e.isConnected) return; const [t, c] = words(); if (view.state.textContent !== t) view.state.textContent = t; view.state.className = 'ph-state ' + c; }
  async function drawQR() {
    if (!view) return; const v = view, url = padUrl(), c = v.qr; v.code.textContent = showCode(code);
    try {
      const { qrcode } = await loadLib(); if (view !== v || url !== padUrl()) return; const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), k = Math.floor(600 / (n + 8)), o = Math.floor((600 - n * k) / 2), g = c.getContext('2d');
      c.width = c.height = 600; g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600); g.fillStyle = '#0a211b'; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) g.fillRect(o + x * k, o + y * k, k, k);
    } catch (e) { ctx.warn('phone qr', e); }
  }
  const padUrl = () => new URL('pad.html', document.baseURI).href + '#' + code;

  /* ---------- running ---------- */
  function tick() {
    if (!link) { drawView(); return; }
    const t = now(), live = !lost && t - seen <= STALE * 2, m = ctx.mods.input && ctx.mods.input.menuOpen || ctx.state.watch ? 1 : 0, rv = ctx.state.bus.reversing ? 1 : 0, key = m + rv * 2;
    if (ever && t - seen > 700 && ctx.phase !== 'boot' && (lost || t - readAt > 1000)) { if (noteT !== Infinity && !paused && t - lostAt < 60000 && !(ctx.phase === 'drive' && ctx.mods.input.device !== 'pad')) note(ctx.phase === 'drive' ? 'Phone lost. Braking gently, reconnecting' : 'Phone lost. Reconnecting', true); if (t - lostAt > 60000 || ctx.phase === 'drive' && ctx.mods.input.device !== 'pad') noteT = 0; }
    if (noteEl && t > noteT) noteEl.className = noteEl.className.replace('on', '').trim();
    if (who && t - seen > HOLD) forget();
    const relayed = live && !link.directLive();
    if (key !== was || t - beaconAt > 250) {
      const due = key !== was || (relayed ? seq % 2 === 0 : seq % 8 === 0); was = key; beaconAt = t; seq++;
      const base = { v: 1, k: 'h', q: seq, to: who, e: stamp, d: Math.round(t - stampAt), m, r: rv }, b = ctx.state.bus;
      if (due) link.send(base, { relay: true, fast: false });
      link.send({ ...base, i: b.ind, o: b.doors > .5 ? 1 : 0 });
    }
    drawView();
  }
  async function start() {
    const g = ++gen; error = ''; startedAt = now(); link = null; forget(); letGo(); ever = false; lost = true; seen = -1e9; seq = 0; store.set('phone-code', code); drawQR();
    try { const [s, lib] = await Promise.all([secrets(code), loadLib()]); if (g !== gen || !on) return; link = makeLink('host', s, lib, heard); }
    catch (e) { if (g !== gen) return; error = /https/.test(e.message) ? e.message : 'Could not load the phone link. Check the connection and try again.'; ctx.warn('phone', e); }
  }
  function open() {
    if (on && !error) return; on = true; if (!document.getElementById('ph-css')) document.head.append(el('style', { id: 'ph-css' }, CSS));
    if (!codeOk(code)) { const c = cleanCode(store.get('phone-code', '')); code = codeOk(c) ? c : newCode(); }
    clearInterval(timer); timer = setInterval(tick, 100); start();
  }
  function stop() { gen++; if (link) link.close(); link = null; on = false; letGo(); ever = false; lost = true; clearInterval(timer); if (noteEl) noteEl.className = ''; }
  function renew() { if (link) link.close(); code = newCode(); on = true; start(); }

  const buzz = (s, ms) => { if (link && !lost) link.send({ v: 1, k: 'x', s, ms }, { sure: true }); };
  ctx.on('collision', () => buzz(1, 260)); ctx.on('kerb', () => buzz(.5, 120)); ctx.on('harsh', () => buzz(.3, 90));

  /* the menu page: btn is menu.js's button maker, so pad, keys, mouse and thumb all reach it */
  function makeView(btn, back) {
    const qr = el('canvas', { class: 'ph-qr', width: 600, height: 600, role: 'img', 'aria-label': 'Code to scan with the phone' }), c = el('div', { class: 'ph-code' }, showCode(code)), state = el('div', { class: 'ph-state', role: 'status' }, '');
    const li = (t, s) => el('li', {}, el('span', {}, t, s ? el('small', {}, s) : null));
    const e = el('div', { class: 'ph-body' }, el('div', { class: 'ph-l' }, qr, c), el('div', { class: 'ph-r' }, state, el('ol', {},
      li('Scan the code with the phone’s camera and open the page.', 'Or open pad.html beside this game and type the code.'),
      li('Clip on the Backbone, tap the phone, press any button.', 'Without one, the phone shows its own wheel and pedals.'),
      li('On this Mac: Control Centre, Screen Mirroring, pick the TV.', 'Use it as a separate display, or match the resolution to the TV.'),
      li('Move this window to the TV, then press Control, Command and F.', 'That fills the screen. HDMI has the least delay. Set the TV to Game mode.')),
      el('div', { class: 't-row' }, btn('Done', () => back(), { id: 'ph-done', first: true, class: 'hero' }), btn('New code', renew, { id: 'ph-new', class: 'line' }), btn('Switch off', () => { stop(); back(); }, { id: 'ph-off', class: 'line' }))));
    view = { e, qr, code: c, state }; drawQR(); setTimeout(drawView); return e;
  }
  return { open, stop, renew, pad: get, view: makeView, buzz, get status() { return status(); }, get axes() { return pad.axes; }, get buttons() { return pad.buttons; }, get lastSeen() { return seen; }, get code() { return code; }, get url() { return padUrl(); }, get via() { return via; }, get dropped() { return drops; } };
}
