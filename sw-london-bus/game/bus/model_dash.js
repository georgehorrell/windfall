/* Live canvases: LED displays (outside blinds and the saloon sign), instrument cluster, ticket machine. All redraw only when something changed. */
import * as THREE from 'three';
import { kind } from '../fx/quality.js';
/* a phone sends this picture to its graphics chip whole at every redraw, up to ten times a second while the needles move: there it is smaller and redrawn five times a second */
const PHONE = kind === 'phone';
const FONT = '"Inter","Helvetica Neue",Arial,sans-serif';
export function makeDisplays(ctx, M) {
  const dash = {}; const gain = { value: 2 }; let led = null, route = '', dest = '', sign = '', nextSign = 0;
  /* ---- LED matrix: one texel per lamp, dots drawn in the shader and blended to an average when they get small */
  function ledSetup(L) {
    const c = document.createElement('canvas'); c.width = L.W; c.height = L.H; const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.colorSpace = THREE.NoColorSpace;
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.toneMapped = true;
    m.onBeforeCompile = s => {
      s.uniforms.uLed = { value: t }; s.uniforms.uGain = gain; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv; varying vec2 vL;'.replace('attribute vec2 uv; ', '')).replace('#include <begin_vertex>', `#include <begin_vertex>\nvL = uv * vec2(${L.W}., ${L.H}.);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLed; uniform float uGain; varying vec2 vL;').replace('#include <color_fragment>', `
        vec2 c = floor(vL) + .5, d = vL - c, S = vec2(${L.W}., ${L.H}.); float w = max(length(dFdx(vL)), length(dFdy(vL))); float on = texture2D(uLed, c / S).r, av = texture2D(uLed, vL / S).r;
        float dot_ = 1. - smoothstep(.30, .30 + max(.12, w), length(d)); float far = smoothstep(.35, .9, w); float v = mix(on * dot_ * 1.9 + dot_ * .012, av * .62, far); diffuseColor.rgb = vec3(1., .47, .06) * v * uGain + vec3(.004);`);
    };
    led = { c, g: c.getContext('2d', { willReadFrequently: true }), t, L, m };
  }
  function ledText(k, s, o = {}) {                                   // crisp 1-bit text fitted into a region
    const [x, y, w, h] = led.L[k], g = led.g; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#000'; g.fillRect(x, y, w, h); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    let px = o.px || h; const sq = o.sq || 1, W = o.w || w; g.font = `${o.b || 700} ${px}px ${FONT}`; let m = g.measureText(s).width, kx = Math.min(1, W / (m || 1)); if (kx < .72) { px = Math.max(o.min || 8, Math.floor(px * kx / .72)); g.font = `${o.b || 700} ${px}px ${FONT}`; m = g.measureText(s).width; kx = Math.min(1, W / m); }
    g.translate(o.at === 'l' ? x + (o.x || 0) : x + (o.x || 0) + (W - m * kx) / 2, y + h / 2 + px * .36 * sq + (o.dy || 0)); g.scale(kx, sq); g.fillText(s, 0, 0); g.restore();
  }
  function crisp(k) { const [x, y, w, h] = led.L[k], d = led.g.getImageData(x, y, w, h); for (let i = 0; i < d.data.length; i += 4) { const v = d.data[i] > 105 ? 255 : 0; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; } led.g.putImageData(d, x, y); }
  /* two balanced lines, or the one line if it has no space to break at */
  const halves = (g, s) => { let best = [s], w = 1e9; for (let i = s.indexOf(' '); i > 0; i = s.indexOf(' ', i + 1)) { const a = s.slice(0, i).replace(/\s*\/$/, ''), b = s.slice(i + 1).replace(/^\/\s*/, ''), m = Math.max(g.measureText(a).width, g.measureText(b).width); if (a && b && m < w) { w = m; best = [a, b]; } } return best; };
  const wide = (g, s, px, b = 700) => { g.font = `${b} ${px}px ${FONT}`; return g.measureText(s).width; };
  /* a name too long for one readable line goes on two, as on the real blinds */
  const lines = (p, h) => { const q = Math.floor(h * .47), one = p.px * Math.min(1, p.w / wide(led.g, p.s, p.px) / .72); if (one >= q * 1.45) return [p]; const s = halves(led.g, p.s); return s.length < 2 ? [p] : s.map((s, i) => ({ ...p, s, px: q, y: i * h / 2, h: h / 2 })); };
  function row(k, parts) { const [x, y, w, h] = led.L[k], g = led.g; g.fillStyle = '#000'; g.fillRect(x, y, w, h); const keep = led.L[k]; for (const p of parts.flatMap(p => p.two ? lines(p, h) : [p])) { led.L[k] = [x + p.x, y + (p.y || 0), p.w, p.h || h]; ledText(k, p.s, { px: p.px, at: p.at, b: p.b }); led.L[k] = keep; } crisp(k); led.t.needsUpdate = true; }
  function setBlind(r, d) {
    route = String(r ?? ''); dest = String(d ?? ''); if (!led) return; const n = route.length > 2 ? 58 : 44;
    row('front', [{ x: 15, w: 200 - n - 29, s: dest, px: 25, two: 1 }, { x: 200 - n - 9, w: n, s: route, px: 36, b: 800 }]); row('side', [{ x: 2, w: 50, s: route, px: 32, b: 800 }, { x: 58, w: 108, s: dest, px: 26, two: 1 }]); row('rear', [{ x: 1, w: 58, s: route, px: 33, b: 800 }]);
  }
  function setSign(s) { if (s === sign || !led) return; sign = s; row('saloon', [{ x: 2, w: 156, s, px: 16 }]); }
  /* ---- instrument cluster: a backlit panel with two dials, redrawn when a needle has moved enough to see */
  const CW = 800, CH = 300, CX = [138, 662], CY = 152, R = 122, A0 = Math.PI * .78, A1 = Math.PI * 2.22, TAU = Math.PI * 2, live = {};
  function panel(w, h, FIT = 1) { const c = document.createElement('canvas'); c.width = w * FIT; c.height = h * FIT; const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: t, color: 0xffffff }); const g = c.getContext('2d', PHONE ? { willReadFrequently: true } : undefined); if (PHONE) g.scale(FIT, FIT); return { c, g, t, m, sig: '' }; }
  const T = (g, s, x, y, px, col, w = 600, al = 'center') => { g.font = `${w} ${px}px ${FONT}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y); };
  function dial(g, cx, max, step, lab, minor, f) {
    const gr = g.createRadialGradient(cx, CY - 30, 10, cx, CY, R); gr.addColorStop(0, '#1b2227'); gr.addColorStop(1, '#07090b'); g.fillStyle = gr; g.beginPath(); g.arc(cx, CY, R, 0, TAU); g.fill();
    for (let v = 0; v <= max + 1e-6; v += minor) { const a = A0 + (A1 - A0) * v / max, big = Math.abs(v / step - Math.round(v / step)) < 1e-6; g.strokeStyle = f && f(v) || (big ? '#eef2f0' : '#8b9698'); g.lineWidth = big ? 4 : 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 6), CY + Math.sin(a) * (R - 6)); g.lineTo(cx + Math.cos(a) * (R - (big ? 24 : 16)), CY + Math.sin(a) * (R - (big ? 24 : 16))); g.stroke(); if (big && lab) T(g, String(Math.round(v)), cx + Math.cos(a) * (R - 42), CY + Math.sin(a) * (R - 42), 21, '#eef2f0'); }
  }
  function needle(g, cx, t, col, len = R - 18, w = 5) { const a = A0 + (A1 - A0) * Math.max(-.01, Math.min(1.02, t)); g.save(); g.translate(cx, CY); g.rotate(a); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-14, -w / 2 + 3, len + 12, w); g.fillStyle = col; g.beginPath(); g.moveTo(-18, -w * .8); g.lineTo(len, -w * .25); g.lineTo(len, w * .25); g.lineTo(-18, w * .8); g.fill(); g.restore(); g.fillStyle = '#15191c'; g.beginPath(); g.arc(cx, CY, 15, 0, TAU); g.fill(); g.strokeStyle = '#30373b'; g.lineWidth = 2; g.stroke(); }
  const arrow = (g, x, y, d, on) => { g.fillStyle = on ? '#4dff7c' : '#12251a'; g.beginPath(); g.moveTo(x + d * 17, y); g.lineTo(x - d * 2, y - 15); g.lineTo(x - d * 2, y - 6); g.lineTo(x - d * 16, y - 6); g.lineTo(x - d * 16, y + 6); g.lineTo(x - d * 2, y + 6); g.lineTo(x - d * 2, y + 15); g.fill(); };
  const clock = h => { const m = Math.floor(((h % 24) + 24) % 24 * 60); return String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const cut = (g, s, w) => { while (s.length > 3 && g.measureText(s).width > w) s = s.slice(0, -2).trimEnd() + '\u2026'; return s; };
  const name = (g, s, x, y, w, px, px2, col, gap) => { if (wide(g, s, px, 600) <= w) return T(g, s, x, y, px, col, 600, 'left'); const l = halves(g, s); l.forEach((t, i) => { const m = wide(g, t, px2, 600), q = Math.max(12, Math.floor(px2 * Math.min(1, w / m))); g.font = `600 ${q}px ${FONT}`; T(g, cut(g, t, w), x, y + (l.length > 1 ? (i - .5) * gap : 0), q, col, 600, 'left'); }); };
  function face() { const c = document.createElement('canvas'); c.width = CW; c.height = CH; const g = c.getContext('2d'); g.fillStyle = '#050607'; g.fillRect(0, 0, CW, CH); dial(g, CX[0], 60, 10, true, 5); T(g, 'mph', CX[0], CY + 74, 17, '#9aa5a6', 500); dial(g, CX[1], 12, 2, true, 1, v => v < 5 ? '#ff5a46' : null); T(g, 'AIR bar', CX[1], CY + 74, 17, '#9aa5a6', 500); return c; }
  function cluster(fl) {
    const b = ctx.state.bus, sh = ctx.state.shift, k = live.cluster, mph = Math.abs(b.v) * 2.23694, air = b.air ?? 9.2, lim = Math.round(b.limit || 0), over = mph > lim + 1.5, hr = ctx.state.env.hour, st = sh && ctx.data?.routes?.[sh.route]?.stops?.[sh.next], late = sh ? Math.round((sh.late || 0) / 60) : 0;
    const L = b.ind > 0 && fl, Rr = b.ind && b.ind !== 1 && fl, door = b.doors > .02, bell = !!(sh && sh.bell), sig = [Math.round(mph * (PHONE ? 2 : 4)), Math.round(air * (PHONE ? 5 : 14)), lim, clock(hr), st && st.name, late, L, Rr, door, bell, b.handbrake, b.gear, b.gearNo, b.kneel > .05, b.headlights, over].join(); if (sig === k.sig) return; k.sig = sig;
    const g = k.g; g.drawImage(live.face, 0, 0); if (lim) { const a = A0 + (A1 - A0) * lim / 60; g.strokeStyle = '#ff4a36'; g.lineWidth = 7; g.beginPath(); g.arc(CX[0], CY, R - 3, a, A1); g.stroke(); }
    T(g, String(Math.round(mph)), CX[0], CY + 44, 34, over ? '#ff6a52' : '#eef2f0', 700); needle(g, CX[0], mph / 60, '#ff7a2e'); needle(g, CX[1], (air - .35) / 12, '#c9d2d2', R - 30, 4); needle(g, CX[1], air / 12, '#ff7a2e');
    // centre screen
    g.fillStyle = '#0a1216'; g.beginPath(); g.roundRect(276, 14, 248, 272, 10); g.fill(); arrow(g, 300, 38, -1, L); arrow(g, 500, 38, 1, Rr); T(g, clock(hr), 400, 39, 32, '#eaf3f0', 600);
    g.fillStyle = '#1c2a30'; g.fillRect(288, 62, 224, 2); T(g, b.gear || 'N', 326, 104, 62, b.gear === 'R' ? '#ffb02e' : '#eaf3f0', 700); if (b.gear === 'D') T(g, String(b.gearNo || 1), 360, 122, 24, '#8fa3a6', 600);
    g.strokeStyle = '#d23b2b'; g.lineWidth = 8; g.fillStyle = '#f4f4f0'; g.beginPath(); g.arc(454, 106, 33, 0, TAU); g.fill(); g.stroke(); T(g, String(lim), 454, 108, 32, '#101010', 800);
    const chip = (x, w, s, on, col) => { g.fillStyle = on ? col : '#121c20'; g.beginPath(); g.roundRect(x, 152, w, 30, 6); g.fill(); T(g, s, x + w / 2, 168, 16, on ? '#0b0d0e' : '#3d4b50', 700); }; chip(288, 70, 'DOORS', door, '#ffb02e'); chip(363, 74, 'BRAKE', b.handbrake, '#ff5a46'); chip(442, 70, 'STOP', bell, '#ffd23c');
    T(g, 'Next stop', 290, 204, 14, '#7f9296', 500, 'left'); name(g, st ? st.name : 'Not in service', 290, 227, 222, 21, 17, '#eaf3f0', 17); if (sh) T(g, late > 0 ? late + ' min late' : late < 0 ? -late + ' min early' : 'On time', 290, 264, 19, late > 1 ? '#ffb02e' : late < -1 ? '#7fc4ff' : '#5fe08a', 600, 'left'); if (b.kneel > .05) T(g, 'KNEEL', 510, 260, 17, '#ffb02e', 700, 'right'); else if (b.headlights) T(g, 'LIGHTS', 510, 260, 17, '#3fae6b', 700, 'right'); k.t.needsUpdate = true;
  }
  let scans = 0, okT = 0; ctx.on?.('passenger:board', () => { scans++; okT = 1.6; }); ctx.on?.('shift:start', () => { scans = 0; });
  function etm(dt) {
    const k = live.etm, sh = ctx.state.shift; okT = Math.max(0, okT - dt); const sig = [route, dest, scans, okT > 0, sh && sh.aboard, clock(ctx.state.env.hour)].join(); if (sig === k.sig) return; k.sig = sig; const g = k.g, ok = okT > 0;
    g.fillStyle = ok ? '#0f5a34' : '#0c1a2c'; g.fillRect(0, 0, 360, 210); g.fillStyle = ok ? '#148046' : '#14304e'; g.fillRect(0, 0, 360, 44); T(g, 'RIVERSIDE', 14, 23, 20, '#e8eef0', 700, 'left'); T(g, clock(ctx.state.env.hour), 346, 23, 22, '#e8eef0', 600, 'right');
    if (ok) { g.strokeStyle = '#d8ffe4'; g.lineWidth = 16; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(132, 118); g.lineTo(166, 152); g.lineTo(232, 82); g.stroke(); T(g, 'Thank you', 180, 186, 22, '#d8ffe4', 600); }
    else { T(g, route || '\u2013', 14, 82, 46, '#ffd23c', 800, 'left'); g.font = `600 24px ${FONT}`; name(g, dest || 'Not in service', 118, 83, 232, 24, 20, '#e8eef0', 22); g.fillStyle = '#1b3a5c'; g.fillRect(14, 116, 332, 2); T(g, 'Boarded', 14, 140, 17, '#8fa9c0', 500, 'left'); T(g, String(scans), 14, 176, 36, '#e8eef0', 700, 'left'); T(g, 'On board', 130, 140, 17, '#8fa9c0', 500, 'left'); T(g, String(sh ? sh.aboard ?? 0 : 0), 130, 176, 36, '#e8eef0', 700, 'left'); g.fillStyle = '#ffd23c'; g.beginPath(); g.roundRect(246, 134, 100, 58, 8); g.fill(); T(g, 'READY', 296, 164, 21, '#14202c', 800); }
    k.t.needsUpdate = true;
  }
  live.cluster = panel(CW, CH, PHONE ? .7 : 1); live.etm = panel(360, 210); live.face = face(); dash.canvas = live.cluster.c; dash.texture = live.cluster.t; let tick = 1;
  function build(spec, ex, GC, find) {
    const out = []; if (ex.led) { ledSetup(ex.led); setBlind(route || 'R68', dest || 'Not in service'); setSign('Riverside Buses'); }
    dash.led = led; return out;
  }
  function update(dt, time, view) {
    const n = ctx.state.env.night || 0; gain.value = 2.2 - .7 * n; live.cluster.m.color.setScalar(1.15 - .55 * n); live.etm.m.color.setScalar(1 - .5 * n); tick += dt;
    if ((view === 'cab' || view === 'seat') && (tick > (PHONE ? .19 : .095) || dt < 1e-3)) { const b = ctx.state.bus; cluster(b.ind && M.lampU.value[b.ind === 1 ? 2 : 3] > 6 ? 1 : 0); etm(tick || dt); tick = 0; }
    const sh = ctx.state.shift; if (led && time > nextSign) { nextSign = time + .25; const st = sh && ctx.data?.routes?.[sh.route]?.stops?.[sh.next]; const s = st ? st.name : route && dest ? route + ' to ' + dest : 'Riverside Buses', pg = wide(led.g, s, 16) > 215 ? halves(led.g, s) : [s]; if (sh && sh.bell) pg.unshift('Bus stopping'); setSign(pg[Math.floor(time / 2.5) % pg.length]); }
  }
  return { build, update, setBlind, setSign, dash, clusterMat: live.cluster.m, etmMat: live.etm.m, get ledMat() { return led && led.m; } };
}
