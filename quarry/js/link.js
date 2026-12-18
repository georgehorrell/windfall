'use strict';
/* Phone-as-controller link, shared by the game (role 'host') and pad.html (role 'pad').
   There is no server of our own and no account. Each message goes out over WebRTC (PeerJS) and, when that path is
   not carrying traffic, over public MQTT relays as well; the receiver keeps the newest. The five-letter code is the
   only gate, and the relays are public, so nothing but controller input and a status line ever travels here. */
const VQ_NET = Object.assign({
  mqtt: ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'],
  peer: null,                                              // extra PeerJS options; false switches WebRTC off
  libs: {
    peer: 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
    mqtt: 'https://unpkg.com/mqtt@5.10.1/dist/mqtt.min.js',
    qr: 'https://unpkg.com/qrcode-generator@1.4.4/qrcode.js'
  }
}, window.VQ_NET_OVERRIDE || {});

const linkCodeOk = c => typeof c === 'string' && /^[A-HJ-NP-Z]{5}$/.test(c);
function linkNewCode() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ', r = new Uint8Array(5); let s = '';
  try { crypto.getRandomValues(r); } catch (e) { for (let i = 0; i < 5; i++) r[i] = Math.random() * 256; }
  for (let i = 0; i < 5; i++) s += a[r[i] % a.length];
  return s;
}

const linkLibLoads = {};
function linkLoadLib(url) {
  if (!url) return Promise.reject(new Error('no library'));
  return linkLibLoads[url] || (linkLibLoads[url] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = url; s.async = true;
    s.onload = () => res();
    s.onerror = () => { delete linkLibLoads[url]; s.remove(); rej(new Error('could not load ' + url)); };
    document.head.append(s);
  }));
}
// either transport is enough, so this resolves when both have settled and says which ones arrived
function linkLoadLibs() {
  const ok = p => p.then(() => true, () => false);
  return Promise.all([ok(VQ_NET.peer === false ? Promise.reject() : linkLoadLib(VQ_NET.libs.peer)), ok(VQ_NET.mqtt ? linkLoadLib(VQ_NET.libs.mqtt) : Promise.reject())])
    .then(([peer, mqtt]) => ({ peer: peer && !!window.Peer, mqtt: mqtt && !!window.mqtt }));
}

function linkDrawQR(cvs, text) {
  if (!window.qrcode) return false;
  try {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    const n = q.getModuleCount(), mg = 2, sz = cvs.width, cell = sz / (n + mg * 2), g = cvs.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, sz, sz); g.fillStyle = '#16181d';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) g.fillRect((c + mg) * cell, (r + mg) * cell, cell + 0.6, cell + 0.6);
    return true;
  } catch (e) { return false; }
}

/* One end of a link. onMsg(message, 'direct' | 'relay') gets everything that arrives; the caller drops stale copies. */
function makeLink(role, code, onMsg) {
  const isHost = role === 'host', TOPIC = 'vq1/' + code + '/', hostId = 'vq1-' + code.toLowerCase() + '-host', td = new TextDecoder();
  let clients = [], peer = null, conns = [], hconn = null, dead = false, peerTries = 0, lastDial = -1e9;
  let directAt = -1e9, relayAt = -1e9;
  const take = (m, via) => {
    if (dead || !m || typeof m !== 'object') return;
    if (via === 'direct') directAt = performance.now(); else relayAt = performance.now();
    onMsg(m, via);
  };

  function mqttStart() {
    if (!window.mqtt || !VQ_NET.mqtt) return;
    for (const url of VQ_NET.mqtt) {
      let c;
      try { c = window.mqtt.connect(url, { clientId: 'vq_' + Math.random().toString(16).slice(2, 10), clean: true, connectTimeout: 8000, reconnectPeriod: 3000, keepalive: 30 }); }
      catch (e) { continue; }
      c.on('connect', () => { try { c.subscribe(TOPIC + (isHost ? 'p' : 'h'), { qos: 0 }); } catch (e) { /* retried on the next connect */ } });
      c.on('message', (tp, pl) => { let m; try { m = JSON.parse(typeof pl === 'string' ? pl : td.decode(pl)); } catch (e) { return; } take(m, 'relay'); });
      c.on('error', () => { });
      clients.push(c);
    }
  }

  function dial() {
    if (isHost || dead || !peer || peer.destroyed || peer.disconnected || !peer.open) return;
    const now = performance.now();
    if (hconn && (hconn.open || now - lastDial < 7000)) return;
    if (hconn) { try { hconn.close(); } catch (e) { /* already gone */ } }
    lastDial = now;
    try {
      const k = peer.connect(hostId, { reliable: false, serialization: 'json' });
      k.on('data', m => take(m, 'direct'));
      const drop = () => { if (hconn === k) hconn = null; };
      k.on('close', drop); k.on('error', drop);
      hconn = k;
    } catch (e) { /* tried again from tick() */ }
  }

  function peerStart() {
    if (dead || !window.Peer || VQ_NET.peer === false) return;
    const opts = Object.assign({ debug: 0 }, VQ_NET.peer || {});
    let p;
    try { p = isHost ? new window.Peer(hostId, opts) : new window.Peer(opts); } catch (e) { return; }
    peer = p;
    p.on('open', () => { peerTries = 0; if (!isHost) dial(); });
    p.on('connection', k => {
      if (!isHost) { try { k.close(); } catch (e) { /* not ours */ } return; }
      conns.push(k);
      k.on('data', m => take(m, 'direct'));
      const drop = () => { conns = conns.filter(x => x !== k); };
      k.on('close', drop); k.on('error', drop);
    });
    p.on('disconnected', () => { setTimeout(() => { try { if (peer === p && !p.destroyed && !dead) p.reconnect(); } catch (e) { /* next tick */ } }, 1500); });
    p.on('error', e => {
      // after a reload the old page's name can stay taken for a few seconds
      if (e && e.type === 'unavailable-id' && peer === p && peerTries++ < 8) {
        try { p.destroy(); } catch (_) { /* gone */ }
        peer = null; setTimeout(() => { if (!peer && !dead) peerStart(); }, 3000);
      }
    });
  }

  mqttStart(); peerStart();

  return {
    role, code,
    // always goes direct when that path is open; relayToo also publishes it through the relays
    send(obj, relayToo) {
      if (dead) return;
      if (isHost) { for (const k of conns) if (k.open) { try { k.send(obj); } catch (e) { /* closing */ } } }
      else if (hconn && hconn.open) { try { hconn.send(obj); } catch (e) { /* closing */ } }
      if (relayToo) {
        const s = JSON.stringify(obj);
        for (const c of clients) if (c.connected) { try { c.publish(TOPIC + (isHost ? 'h' : 'p'), s, { qos: 0 }); } catch (e) { /* reconnecting */ } }
      }
    },
    tick() { if (!isHost && !dead) dial(); },
    directOpen: () => isHost ? conns.some(k => k.open) : !!(hconn && hconn.open),
    directLive: (ms = 1500) => performance.now() - directAt < ms,          // heard from the other end by WebRTC lately
    relayLive: (ms = 1500) => performance.now() - relayAt < ms,
    relayUp: () => clients.some(c => c.connected),
    signalUp: () => !!(peer && peer.open),
    close() {
      dead = true;
      for (const c of clients) { try { c.end(true); } catch (e) { /* gone */ } }
      clients = [];
      if (peer) { try { peer.destroy(); } catch (e) { /* gone */ } }
      peer = null; conns = []; hconn = null;
    }
  };
}

/* Controller state on the wire: { n: sender, q: counter, a: [lx, ly, rx, ry] in -127..127, b: button bits 0..16,
   l / r: triggers 0..100, t: sender clock for the round-trip reading }. */
const LINK_BUTTONS = 17;
