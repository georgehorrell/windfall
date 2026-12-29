// The wire between the game (role 'host') and the phone page (role 'pad'). No server of ours and no account.
// Direct: a WebRTC connection (introduced by the PeerJS service) with two channels: 'fast' (unordered, never resent) carries the 60 Hz state,
// the reliable one repeats a packet whenever a button changes. Relay: public MQTT brokers, used only while the direct path is silent.
// The code never leaves the two screens. Slow-hashed, it gives three unrelated secrets: relay topic, direct address and an AES key, so
// relay traffic is sealed and a stranger watching the brokers can neither read, forge nor find the direct address.
const PREFIX = 'riverside-bus-pad/1/';                     // this game's own: the hash input and the topic both start with it
export const NET = () => ({
  // the first is on the ordinary https port, which strict networks let through; its login is the published public one
  mqtt: [['wss://public.cloud.shiftr.io', { username: 'public', password: 'public' }], 'wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'],
  peer: {},                                                // extra PeerJS options; false switches the direct path off
  ...(globalThis.BUS_NET || {}),                           // tests set this before the page loads
});

/* ---------- the code: 8 letters and digits, about 10^12 possibilities ---------- */
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
export const codeOk = c => typeof c === 'string' && c.length === 8 && [...c].every(x => ABC.includes(x));
export const showCode = c => c.slice(0, 4) + ' ' + c.slice(4);
export function newCode() {
  let s = ''; const r = new Uint8Array(1);
  while (s.length < 8) { crypto.getRandomValues(r); if (r[0] < 248) s += ABC[r[0] % 31]; }
  return s;
}
export const randomId = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(16).padStart(2, '0')).join('');
const enc = new TextEncoder(), dec = new TextDecoder(), hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
export async function secrets(code) {
  if (!globalThis.crypto || !crypto.subtle) throw new Error('This page must be opened over https.');
  const k = await crypto.subtle.importKey('raw', enc.encode(code), 'PBKDF2', false, ['deriveBits']);
  const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(PREFIX), iterations: 150000 }, k, 512));
  return { topic: PREFIX + hex(b.subarray(0, 12)), peer: 'rbus1-' + hex(b.subarray(12, 28)), key: await crypto.subtle.importKey('raw', b.slice(32, 64), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
let lib = null;
export const loadLib = () => lib ||= import(/* @vite-ignore */ new URL('vendor/phone-link.js', document.baseURI).href).catch(e => { lib = null; throw e; });

/* ---------- controller packets ----------
   {v:1, k:'s', n: phone id, p: page epoch, q: counter, a:[lx,ly,rx,ry] -127..127, l, r: triggers 0..100, h:[[change counter, button bits]...] newest last, t: phone clock, g: 1 = real controller}
   or {v:1, k:'bye', n, p, q}. Returns a clean, clamped copy, or null for anything malformed. */
export const MAX = 900, BUTTONS = 17, FULL = (1 << BUTTONS) - 1;
const num = (x, lo, hi) => typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : null, count = x => Number.isSafeInteger(x) && x >= 0;
export function checkPad(m) {
  if (!m || typeof m !== 'object' || m.v !== 1 || typeof m.n !== 'string' || !/^[0-9a-f]{12}$/.test(m.n) || !count(m.p) || !count(m.q)) return null;
  if (m.k === 'bye') return { bye: true, n: m.n, p: m.p, q: m.q };
  if (m.k !== 's' || !Array.isArray(m.a) || m.a.length !== 4 || !Array.isArray(m.h) || !m.h.length || m.h.length > 8) return null;
  const a = m.a.map(x => num(x, -127, 127)), l = num(m.l, 0, 100), r = num(m.r, 0, 100), t = num(m.t, 0, 1e12); if (a.includes(null) || l === null || r === null || t === null) return null;
  let c = -1; const h = []; for (const e of m.h) { if (!Array.isArray(e) || e.length !== 2 || !count(e[0]) || e[0] <= c || !count(e[1]) || e[1] > FULL) return null; c = e[0]; h.push([c, e[1]]); }
  return { n: m.n, p: m.p, q: m.q, a: a.map(x => x / 127), l: l / 100, r: r / 100, h, t, g: m.g === 1 };
}
const parse = d => { if (typeof d !== 'string' || d.length > MAX) return null; try { const m = JSON.parse(d); return m && typeof m === 'object' ? m : null; } catch { return null; } };

/* ---------- one end of the link ---------- onMsg(message or null, 'direct' | 'relay') */
export function makeLink(role, sec, { Peer, mqtt }, onMsg) {
  const host = role === 'host', net = NET(), now = () => performance.now(), up = sec.topic + (host ? '/h' : '/p'), dn = sec.topic + (host ? '/p' : '/h');
  let dead = false, peer = null, peerAt = -1e9, dialAt = -1e9, conns = [], directAt = -1e9, relayAt = -1e9, clients = [];
  const take = (m, via) => { if (dead) return; if (m) via === 'direct' ? directAt = now() : relayAt = now(); onMsg(m, via); };
  const shut = c => { conns = conns.filter(x => x !== c); try { c.k.close(); } catch {} };

  function adopt(k) {
    const c = { k, fast: null, at: now(), born: now() }; conns.push(c);
    const got = d => { const m = parse(d); if (m) c.at = now(); take(m, 'direct'); };
    const opened = () => {
      c.at = now(); if (c.fast) return;
      // agreed in advance on both sides, so it needs no further signalling
      try { const f = c.fast = k.peerConnection.createDataChannel('fast', { negotiated: true, id: 20, ordered: false, maxRetransmits: 0 }); f.onmessage = e => got(e.data); f.onerror = () => {}; } catch { c.fast = null; }
    };
    k.on('open', opened); if (k.open) opened();
    k.on('data', got); k.on('close', () => shut(c)); k.on('error', () => shut(c)); k.on('iceStateChanged', s => { if (s === 'failed' || s === 'closed') shut(c); });
    return c;
  }
  function peerStart() {
    peerAt = now(); const o = { debug: 0, ...net.peer }; let p; try { p = host ? new Peer(sec.peer, o) : new Peer(o); } catch { return; }
    peer = p; p.on('error', () => {});                     // every failure is retried from tick()
    p.on('open', () => { if (peer === p && !host) dial(); });
    p.on('connection', k => { if (!host || dead) return k.close(); if (conns.length > 5) shut(conns.reduce((a, b) => a.at < b.at ? a : b)); adopt(k); });
  }
  function dial() {
    if (dead || !peer || !peer.open || peer.disconnected) return;
    const c = conns[0], t = now(); if (c && (c.k.open ? t - Math.max(c.at, c.born) < 2500 : t - dialAt < 6000) || t - dialAt < 1500) return;
    for (const x of [...conns]) shut(x); dialAt = t;
    try { const k = peer.connect(sec.peer, { reliable: true, serialization: 'raw', label: 'pad' }); k && adopt(k); } catch {}
  }
  if (net.mqtt) for (const at of net.mqtt) {
    const [url, login] = Array.isArray(at) ? at : [at];
    let c; try { c = mqtt.connect(url, { ...login, clientId: 'rb' + randomId(), clean: true, connectTimeout: 8000, reconnectPeriod: 2500, keepalive: 20, queueQoSZero: false, timerVariant: 'native' }); } catch { continue; }
    c.on('connect', () => { try { c.subscribe(dn, { qos: 0 }); } catch {} }); c.on('error', () => {});
    c.on('message', async (t, d) => {
      if (dead || t !== dn || d.length < 29 || d.length > MAX + 28) return;
      let m; try { m = parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.slice(0, 12) }, sec.key, d.slice(12)))); } catch { return; }   // not sealed with our code
      take(m, 'relay');
    });
    clients.push(c);
  }
  async function relay(s) {
    if (!clients.some(c => c.connected)) return;
    const iv = crypto.getRandomValues(new Uint8Array(12)); let e; try { e = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sec.key, enc.encode(s))); } catch { return; }
    if (dead) return; const b = new Uint8Array(12 + e.length); b.set(iv); b.set(e, 12);
    for (const c of clients) if (c.connected) try { c.publish(up, b, { qos: 0 }); } catch {}
  }
  const tick = () => {
    if (dead) return; const t = now();
    if (net.peer !== false) {
      if (!peer || peer.destroyed) { if (t - peerAt > 3000) peerStart(); }
      else if (peer.disconnected && t - peerAt > 3000) { peerAt = t; try { peer.reconnect(); } catch { peer = null; } }
      if (!host) dial();
    }
    if (host) for (const c of [...conns]) if (t - c.at > 20000) shut(c);
  };
  const timer = setInterval(tick, 500); tick();
  return {
    /* o.sure = also on the reliable channel; o.relay = also through the brokers; o.fast === false = brokers only */
    send(m, o = {}) {
      if (dead) return; const s = JSON.stringify(m);
      if (o.fast !== false) for (const c of conns) if (c.k.open) {
        const f = c.fast && c.fast.readyState === 'open' ? c.fast : null;
        if (f && f.bufferedAmount < 4000) try { f.send(s); } catch {}
        if (o.sure || !f) try { if (!c.k.dataChannel || c.k.dataChannel.bufferedAmount < 16000) c.k.send(s); } catch {}
      }
      if (o.relay) relay(s);
    },
    directLive: (ms = 800) => conns.some(c => c.k.open) && now() - directAt < ms, relayLive: (ms = 2500) => now() - relayAt < ms,
    online: () => !!(peer && peer.open && !peer.disconnected) || clients.some(c => c.connected),
    /* after a phone lock or a change of network: old sockets may look open but be dead, so start again */
    kick() { if (dead) return; for (const c of [...conns]) shut(c); dialAt = -1e9; try { peer && peer.destroy(); } catch {} peer = null; peerAt = -1e9; for (const c of clients) try { c.reconnecting || c.reconnect(); } catch {} tick(); },
    close() { dead = true; clearInterval(timer); for (const c of [...conns]) shut(c); for (const c of clients) try { c.end(true); } catch {} try { peer && peer.destroy(); } catch {} clients = []; peer = null; },
  };
}
