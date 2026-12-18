'use strict';
/* The game's end of the phone-controller link (js/link.js): pairing, and a stand-in gamepad that the phone feeds.
   The rest of the game reads it exactly as it reads a real controller. */
const PHONE_KEY = 'voxel-quarry-phone';
const remotePad = {
  remote: true, connected: true, mapping: 'standard', id: 'Phone controller', axes: [0, 0, 0, 0],
  buttons: Array.from({ length: LINK_BUTTONS }, () => ({ pressed: false, value: 0 }))
};
const phone = { on: false, code: '', link: null, loading: false, failed: false, nonce: '', q: -1, lastAt: -1e9, via: '', echo: 0, echoAt: 0, seq: 0, beaconAt: 0, wasLive: false, ui: null };

function phoneClear() { remotePad.axes.fill(0); for (const b of remotePad.buttons) { b.pressed = false; b.value = 0; } }
function phoneMsg(m, via) {
  if (typeof m.n !== 'string' || typeof m.q !== 'number') return;
  const now = performance.now();
  if (m.n !== phone.nonce) {                                // one phone at a time; another takes over once the first goes quiet
    if (phone.nonce && now - phone.lastAt < 2000) return;
    phone.nonce = m.n; phone.q = -1;
  }
  if (m.q <= phone.q) return;                               // an older copy that came by the slower path
  phone.q = m.q; phone.via = via; phone.echo = +m.t || 0; phone.echoAt = now;
  if (m.bye) { phoneClear(); phone.lastAt = -1e9; return; } // the phone page went to the background
  phone.lastAt = now;
  const a = Array.isArray(m.a) ? m.a : [], bits = m.b | 0, unit = v => Math.max(0, Math.min(1, (+v || 0) / 100));
  for (let i = 0; i < 4; i++) remotePad.axes[i] = Math.max(-1, Math.min(1, (+a[i] || 0) / 127));
  for (let i = 0; i < LINK_BUTTONS; i++) { const on = (bits >> i & 1) === 1, b = remotePad.buttons[i]; b.pressed = on; b.value = on ? 1 : 0; }
  remotePad.buttons[6].value = Math.max(remotePad.buttons[6].value, unit(m.l));
  remotePad.buttons[7].value = Math.max(remotePad.buttons[7].value, unit(m.r));
}
// input older than this is dropped, so a lost phone cannot leave the player running
function remotePadLive() { return phone.link && performance.now() - phone.lastAt < 1200 ? remotePad : null; }

function phoneStart() {
  if (phone.link || phone.loading) return;
  phone.loading = true; phone.failed = false;
  linkLoadLibs().then(got => {
    phone.loading = false;
    if (!phone.on || phone.link) return;
    if (!got.peer && !got.mqtt) { phone.failed = true; return; }
    phone.link = makeLink('host', phone.code, phoneMsg);
  });
  linkLoadLib(VQ_NET.libs.qr).catch(() => { });
}
function phoneStop() {
  if (phone.link) phone.link.close();
  phone.link = null; phone.nonce = ''; phone.q = -1; phone.lastAt = -1e9; phone.wasLive = false; phoneClear();
}
function setPhone(on, newCode) {
  if (newCode || !linkCodeOk(phone.code)) { phoneStop(); phone.code = linkNewCode(); }
  phone.on = on;
  lsSet(PHONE_KEY, { on, code: phone.code });
  if (on) phoneStart(); else phoneStop();
}
function phoneLoad() {
  const s = lsGet(PHONE_KEY) || {};
  if (linkCodeOk(s.code)) phone.code = s.code;
  if (s.on && !SANDBOXED) setPhone(true);
}
const phoneUrl = () => new URL('pad.html', location.href).href.split(/[?#]/)[0] + '#' + phone.code;
function phoneStatus() {
  if (!phone.on) return 'Off';
  if (phone.failed) return 'Could not reach the connection service. Check this computer is online, then switch it off and on.';
  if (phone.loading || !phone.link) return 'Starting…';
  if (remotePadLive()) return 'Phone connected · ' + (phone.link.directLive() ? 'direct link' : 'through a relay, expect some lag');
  return phone.link.signalUp() || phone.link.relayUp() ? 'Ready. Waiting for the phone…' : 'Connecting…';
}

// once a frame: notice the phone arriving and leaving, tell it we are here, and keep the pairing screen current
function phoneTick() {
  const now = performance.now(), live = !!remotePadLive();
  if (live !== phone.wasLive) {
    phone.wasLive = live;
    if (!live) phoneClear();
    if (phone.on) toast(live ? 'Phone controller connected' : 'Phone controller lost');
  }
  if (phone.link && now - phone.beaconAt > (live ? 500 : 2000)) {
    phone.beaconAt = now; phone.seq++;
    phone.link.send({ q: phone.seq, e: phone.echo, d: Math.round(now - phone.echoAt), s: started && !paused ? 1 : 0 }, !phone.link.directLive() || phone.seq % 4 === 0);
  }
  const ui = phone.ui;
  if (ui && ui.status.isConnected) {
    const s = phoneStatus();
    if (ui.status.textContent !== s) { ui.status.textContent = s; ui.status.classList.toggle('good', live); }
    if (!ui.drawn && phone.on && window.qrcode) { ui.drawn = linkDrawQR(ui.qr, phoneUrl()); ui.qr.hidden = !ui.drawn; }
  }
}
