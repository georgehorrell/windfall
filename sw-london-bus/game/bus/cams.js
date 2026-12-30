/* Cameras. ctx.state.bus.cam: 'cab' | 'seat' (inside), 'chase' | 'road' (outside). Title, menu and watching run a sequence of shots, chosen in cams_shots.js.
   While watching, ctx.state.watch.cam is 'auto' or one of the four; set() and cycle() then change that and leave the player's setting alone. */
import { clamp, damp, wrapAngle, lerp } from '../core/geo.js';
import { createShots } from './cams_shots.js';
export const CAMS = ['cab', 'chase', 'road', 'seat'], WATCH = ['auto', 'cab', 'chase', 'road', 'seat'];
const R = Math.PI / 180, sm = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
export function createCams(ctx, drive) {
  const { THREE } = ctx, cam = ctx.camera, b = ctx.state.bus, V = THREE.Vector3, tmp = new V(), eye = new V(), look = new V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ');
  let face = 0, faceY = 0, faceP = 0;                          // turned to somebody who is talking to the driver
  let lx = 0, ly = 0, door = 0, turn = 0, hx = 0, hz = 0, ch = b.h, orbit = 0, oTilt = 0, arm = 13.5, fov = 0, cutNow = true, road = null, was = '', t = 0, hum = 0, back = 0, ox = 0, oy = 0, jolt = 0, jt = 0, jf = 0, jl = 0;
  const pos = new V(), aim = new V(), tall = () => drive.dims?.height || 4.35, shots = createShots(ctx, drive), SEAT = { x: 1.8, y: 1.62, z: -.53, yaw: 0, pitch: -.03, hfov: 82 };
  /* sensible field of view: hold the horizontal angle, but never let a tall or very wide screen push the vertical one to extremes */
  const vf = (hDeg, lo = 34, hi = 64) => clamp(2 * Math.atan(Math.tan(hDeg * R / 2) / cam.aspect) / R, lo, hi);
  const setFov = (f, dt, near = .08) => { fov = fov && !cutNow ? damp(fov, f, 5, dt) : f; if (Math.abs(cam.fov - fov) > .01 || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); } };
  const bodyM = () => { const m = ctx.mods.bus; if (m && (m.body || m.root)) { const o = m.body || m.root; o.updateWorldMatrix(true, false); return o.matrixWorld; } E.set(b.roll, b.h, b.pitch); return M.makeRotationFromEuler(E).setPosition(b.x, b.z, -b.y); };
  const anchor = (k, d) => { const a = ctx.mods.bus?.anchors?.[k]; return a ? Array.isArray(a) ? a : [a.x, a.y, a.z] : d; };
  const solid = (x, y) => { const f = ctx.mods.buildings?.blockedAt; return !!(f && f(x, y)); };
  const world = (f, l, up) => { const c = Math.cos(b.h), s = Math.sin(b.h); return [b.x + c * f - s * l, b.y + s * f + c * l, b.z + up]; };
  const groundZ = (x, y) => { const g = ctx.mods.ground; return g?.surface ? g.surface(x, y)?.z ?? ctx.data.height(x, y) : ctx.data.height(x, y); };
  const kindAt = (x, y) => ctx.mods.ground?.surface?.(x, y)?.kind;

  /* a knock: a short damped shake, stronger with the impulse. Settings {shake: false} or a system wish for less motion turn it down */
  const calm = () => ctx.settings?.shake === false || ctx.settings?.shake === 'off' ? 0 : ctx.settings?.shake === 'low' || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? .3 : 1;
  const knock = e => { const J = e?.impulse || 0; if (J < 250) return; const k = clamp(Math.sqrt(J / 90000), .04, 1) * calm(); if (k < jolt * .6) return; jolt = k; jt = 0; const c = Math.cos(b.h), s = Math.sin(b.h); jf = (e.nx || 0) * c + (e.ny || 0) * s; jl = -(e.nx || 0) * s + (e.ny || 0) * c; }; ctx.on('collision', knock); ctx.on('jolt', knock);
  ctx.on('kerb', e => { const k = clamp(.10 + (e?.speed || 0) * .035, 0, .4) * (e?.rear ? .6 : 1) * calm(); if (k < jolt) return; jolt = k; jt = jf = jl = 0; });            // up a kerb: a thump from below
  function shake(dt, out) {
    if (jolt < .004) return; jt += dt; const e = jolt * Math.exp(-jt * 6.5), k = out ? 1.4 : 1; if (e < .003) { jolt = 0; return; } const w = Math.sin(jt * 47) * e, q = Math.sin(jt * 61 + 1) * e, fwd = Math.exp(-jt * 9) * Math.sin(Math.min(jt * 16, 3.14)) * jolt, c = Math.cos(b.h), s = Math.sin(b.h), f = (out ? 0 : fwd * .16 * jf) + w * .012 * k, l = (out ? 0 : fwd * .12 * jl) + q * .012 * k;
    cam.position.x += c * f - s * l; cam.position.z -= s * f + c * l; cam.position.y += w * .03 * k; Q.setFromEuler(E.set(w * .014 - (out ? 0 : fwd * .035 * Math.abs(jf)), q * .007, q * .016, 'YXZ')); cam.quaternion.multiply(Q);
  }
  function inside(dt, seat) {
    const ax = ctx.mods.input?.axes || {}, st = seat && { ...SEAT, ...ctx.mods.bus?.anchors?.seatCam }, S = seat ? [st.x, st.y, st.z] : anchor('eye', [3.85, 2.05, .62]), still = Math.abs(b.v) < .3;
    lx = damp(lx, ax.lookX || 0, 7, dt); ly = damp(ly, ax.lookY || 0, 7, dt); const busy = Math.abs(ax.lookX || 0) > .1;
    door = damp(door, !seat && still && b.doors > .3 && !busy ? 1 : 0, busy ? 6 : 2.2, dt); turn = damp(turn, clamp(b.lock || 0, -.6, .6) * (seat ? .1 : .42) * sm(Math.abs(b.v) / 3 + .3), 3.5, dt);
    // the head lags the body a little: forward under braking, outwards in bends, plus a trace of engine shiver
    hx = damp(hx, clamp(-(b.lonG || 0), -.5, .5) * .11, 6, dt); hz = damp(hz, clamp(b.latG || 0, -.4, .4) * .13, 6, dt); hum += dt * (b.rpm || 700) / 60 * 6.28 * .5; const j = .00045 * (1 + (b.load || 0));
    const m = bodyM(); eye.set(S[0] + hx, S[1] + Math.sin(hum) * j - Math.abs(hx) * .15, S[2] + hz).applyMatrix4(m);
    let yaw = (seat ? st.yaw : 10.5 * R) + turn - lx * 1.75 + door * 62 * R, pit = (seat ? st.pitch : -5 * R) + ly * .7 - door * 7 * R;
    let who = null; if (!seat && still && !busy && ctx.state.talk) who = ctx.state.talk(); if (who) { const dx = who.x - eye.x, dy = who.y + eye.z, d = Math.hypot(dx, dy), a = wrapAngle(Math.atan2(dy, dx) - b.h), p = clamp(Math.atan2(who.z - eye.y, d) - Math.atan(.36 * Math.tan(cam.fov * R / 2)), -.6, .3); if (d > 3.2 || a < .3 || a > 2) who = null; else if (face < .02) { faceY = a; faceP = p; } else { faceY = damp(faceY, a, 4, dt); faceP = damp(faceP, p, 4, dt); } }
    face = damp(face, who ? 1 : 0, busy ? 6 : 3, dt); if (face > .004) { yaw += (faceY - lx * 1.75 - yaw) * face; pit += (faceP + ly * .7 - pit) * face; }
    E.set(-(b.roll || 0) * 0, b.h + yaw - Math.PI / 2, pit + (b.pitch || 0) * .55 * Math.cos(yaw), 'YXZ'); E.set(pit + (b.pitch || 0) * .55 * Math.cos(yaw), b.h + yaw - Math.PI / 2, -(b.roll || 0) * .5 * Math.cos(yaw), 'YXZ');
    cam.quaternion.setFromEuler(E); cam.position.copy(eye); setFov(vf(seat ? st.hfov : 93, 40, 64), dt);
  }
  function chase(dt) {
    back = damp(back, b.reversing ? 1 : 0, 2, dt);
    const ax = ctx.mods.input?.axes || {}, A = [-11.2 - tall(), 2.55 + tall(), 0]; orbit = damp(orbit, (ax.lookX || 0) * 2.6, 4, dt); oTilt = damp(oTilt, (ax.lookY || 0) * .4, 4, dt);
    if (cutNow) ch = b.h; ch += wrapAngle(b.h + clamp(b.lock || 0, -.5, .5) * .35 - ch) * (1 - Math.exp(-dt * (1.1 + Math.abs(b.v) * .16))); const a = ch - orbit, c = Math.cos(a), s = Math.sin(a), px = b.x + Math.cos(b.h) * 1.2, py = b.y + Math.sin(b.h) * 1.2;
    let want = -A[0] + 1.6 + clamp(b.v * .12, 0, 1.8) + back * 2.2; for (let d = 6; d <= want + .6; d += .8) if (solid(px - c * d, py - s * d)) { want = Math.max(5.5, d - 1.2); break; } arm = cutNow ? want : damp(arm, want, want < arm ? 9 : 1.2, dt);
    const h = A[1] + back * 1.6 + (want < 9 ? (9 - want) * .5 : 0) + oTilt * -9, x = px - c * arm, y = py - s * arm; pos.set(x, Math.max(b.z + Math.max(1.2, h), groundZ(x, y) + 1), -y);
    aim.set(px + c * (6 - back * 7), b.z + .9, -(py + s * 6)); if (cutNow) { eye.copy(pos); look.copy(aim); } else { eye.set(pos.x, damp(eye.y, pos.y, 4, dt), pos.z); look.set(aim.x, damp(look.y, aim.y, 5, dt), aim.z); }
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); setFov(vf(74, 36, 60), dt, .25);
  }
  /* stand on the pavement ahead and let the bus come past */
  function pick(ahead) {
    const r = drive.route, L = r && r.drive, s0 = b.s + ahead, onRoute = L && Math.abs(b.off) < 8 && s0 < L.length - 2; let best = null, bs = -1e9;
    for (const d of [0, 5, -5, 10]) for (const side of [1, -1]) for (const o of [2.6, 3.4, 4.4, 5.6, 7, 9, 11.5]) {
      let x, y, h; if (onRoute) { const p = L.at(s0 + d); h = L.smoothHeading(s0 + d); x = p.x - Math.sin(h) * o * side; y = p.y + Math.cos(h) * o * side; } else { [x, y] = world(ahead + d, o * side, 0); h = b.h; }
      const k = kindAt(x, y), z = groundZ(x, y); let q = (k === 'foot' ? 12 : k === 'grass' ? 7 : k === 'garden' ? 1 : k ? -9 : o > 5 ? 4 : 0) + (side > 0 ? 1.5 : 0) - Math.abs(d) * .2 - o * .35; if (solid(x, y)) q -= 60;
      let hid = 0; for (let i = 1; i < 8; i++) if (solid(lerp(x, b.x, i / 8), lerp(y, b.y, i / 8))) hid++; q -= hid * 6; for (const e of drive.obstacles()) if (Math.hypot(e.x - x, e.y - y) < 2.5) q -= 8; if (q > bs) { bs = q; best = { x, y, z, s: s0 + d, side, up: 1.62 }; }
    }
    return best;
  }
  function roadside(dt) {
    if (road) { const d = Math.hypot(road.x - b.x, road.y - b.y), c = Math.cos(b.h) * (road.x - b.x) + Math.sin(b.h) * (road.y - b.y); if (c < 7.5 || d > 75) road = null; }
    if (!road) { road = pick(clamp(20 + b.v * 2.2, 20, 42)); cutNow = true; } if (!road) return chase(dt);
    const d = Math.hypot(road.x - b.x, road.y - b.y), f = clamp((d - 6) / 25, 0, 1), [ax, ay, az] = world(lerp(1.5, 3.5, f), 0, .4 * tall()); const sway = Math.sin(t * .9) * .012; eye.set(road.x + sway, road.z + road.up + Math.sin(t * 1.3) * .01, -road.y); aim.set(ax, az, -ay); if (cutNow) look.copy(aim); else look.lerp(aim, 1 - Math.exp(-dt * 7));
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); turnHead(dt); setFov(clamp(vf(lerp(78, 34, sm(d / 42))), 16, 60), dt, .15);
  }
  /* a sequence of shots round the bus as the autopilot drives it: the title screen, and watching */
  function auto(dt, ti) {
    const w = shots.update(dt, { title: ti, look: Math.abs(ox) + Math.abs(oy) + Math.abs(lx) > .06 }), k = w.k === 'cab' || w.k === 'seat' ? w.k : 'road'; if (w.cut) { cutNow = true; lx = ly = door = turn = face = 0; }
    if (b.cam !== k) { b.cam = k; ctx.mods.bus?.setView?.(k); }              // this frame already: the bus was updated before the camera
    if (k !== 'road') return inside(dt, k === 'seat');
    pos.set(w.P[0], w.P[2], -w.P[1]); aim.set(w.A[0], w.A[2], -w.A[1]); if (cutNow) { eye.copy(pos); look.copy(aim); } else { eye.set(pos.x, damp(eye.y, pos.y, 3, dt), pos.z); look.set(aim.x, damp(look.y, aim.y, 3, dt), aim.z); }
    cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(look); turnHead(dt); setFov(vf(w.f, 16, 60), dt, .2);
  }
  /* looking round in a view from outside: the head turns, the camera stays */
  function turnHead(dt) { const ax = ctx.mods.input?.axes || {}; ox = damp(ox, ax.lookX || 0, 5, dt); oy = damp(oy, ax.lookY || 0, 5, dt); if (Math.abs(ox) + Math.abs(oy) < .002) return; E.setFromQuaternion(cam.quaternion, 'YXZ'); E.y -= ox * 1.6; E.x = clamp(E.x + oy * .6, -1.3, 1.1); cam.quaternion.setFromEuler(E); }
  const api = {
    get list() { return CAMS; }, cut() { cutNow = true; road = null; shots.reset(); },
    set(c) { if (c === 'upper') c = 'seat'; const w = ctx.state.watch; if (w) { if (!WATCH.includes(c) || w.cam === c) return; w.cam = c; if (c !== 'auto') b.cam = c; ctx.emit('cam', { cam: c }); return; } if (!CAMS.includes(c) || b.cam === c) return; b.cam = c; ctx.emit('cam', { cam: c }); },
    cycle(d) { const w = ctx.state.watch, l = w ? WATCH : CAMS, i = Math.max(0, l.indexOf(w ? w.cam : b.cam)); api.set(l[(i + d + l.length) % l.length]); }, shots,
    update(dt) {
      t += dt; if (ctx.q?.has?.('eye')) return; const ti = ctx.phase === 'title' || ctx.phase === 'menu', mode = ti || ctx.state.watch?.cam === 'auto' ? 'auto' : b.cam;
      if (mode !== was) { was = mode; cutNow = true; road = null; lx = ly = door = turn = orbit = ox = oy = 0; shots.reset(); }
      if (mode === 'auto') auto(dt, ti); else if (mode === 'chase') chase(dt); else if (mode === 'road') roadside(dt); else inside(dt, mode === 'seat');
      if (!ti) shake(dt, b.cam === 'chase' || b.cam === 'road'); cutNow = false; cam.updateMatrixWorld(true);
    },
  };
  return api;
}
