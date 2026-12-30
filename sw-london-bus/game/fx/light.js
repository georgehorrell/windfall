/* Light, sky, weather, shadows, exposure, output. Everything other modules need is on ctx.mods.light (call it L) and ctx.state.env.

   UNITS. The scene is pre-exposed: whatever the hour, white paper in the street reads about 0.1 (night) to 1.5 (noon). So emissive surfaces must be set in the
   same scale. L.glow holds ready radiances that track the hour; assign emissiveIntensity (with a colour near 1) from it every frame or whenever env.night moves:
     L.glow.window  lit living-room window      L.glow.shop   shop interior         L.glow.sign   LED blind, matrix display
     L.glow.lamp    street-lamp head (0 by day) L.glow.head   headlamp face         L.glow.tail   tail lamp      L.glow.brake  brake, indicator
     L.glow.signal  traffic signal              L.glow.dash   dashboard, screens
   L.nits(cd) converts any luminance in cd/m2. L.on (0..1) says how far street lamps are switched on, L.windows (0..1) how many windows are lit.
   env.night 0..1 rises from dull afternoon to night.

   NIGHT LIGHTING. Do not add real lights. A top-down light map around the bus is sampled by all built-in lit materials:
     street lamps come from net.furniture() entries whose kind contains 'lamp' (optional fields arm, height, lux, warm 0 white .. 1 orange)
     vehicle headlamps come from traffic.obstaclesNear() (moving, or .lights = true)
     anything else: L.setLights(key, [{x, y, reach, E, warm, kind: 'lamp'|'beam'|'window', h}]) in world metres, E in lux, h = the way the light goes; pass null to remove. Good for shopfront spill: one 'window' per lit front, reach = its width, E 15-30.
   The bus's own dipped beams follow state.bus.headlights. Material that must not take lamp light: defines.FX_NO_LAMPS = 1.

   FOG is patched into three's fog chunks: every material with fog = true (default) fades to the sky behind it, and to nothing at the streaming edge. Custom ShaderMaterials: leave fog off, or copy uniforms from L.uniforms.

   WET ROADS. On a MeshStandardMaterial set material.defines.FX_WET = 1 (before first use) and lower its roughness where wet; its mirror reflection then looks into the last frame (screen space), falling back to the sky. For custom use:
   L.reflection = { texture (half-size last frame, rgb radiance, a = distance to the eye in metres), glsl, uniforms: fxHist, fxHistVP, fxHistEye }.

   SHADOWS. Set castShadow / receiveShadow normally. Things in streamed cells also land in the wide, cached cascade; moving things only in the near one (about 45 m).
   INTERIORS. The sky lights everything equally, so saloon and cab materials should use envMapIntensity 0.15-0.4 (set material.envMap = L.envTexture() ... or use scene default and darken with aoMap).
   QUALITY. ctx.quality.tier 0 (no post), 1, 2. ?perf shows costs. L.setTier(n), L.set({hour, weather, snap}).  URL: &hour= &weather= &rate= (game minutes per real minute) &tier= &nopost &noao */
import * as THREE from 'three';
import { U, R, REFLECT } from './chunks.js';
import { createSky, WEATHER, sunAt } from './sky.js';
import { createLamps } from './lamps.js';
import { createPost } from './post.js';
import { createRain } from './rain.js';
import { createPerf } from './perf.js';
import { createQuality } from './quality.js';
import { createPrimer, tidy } from './lean.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, KEYS = ['ov', 'dark', 'ext', 'H', 'hide', 'wet', 'rain'];
export async function create(ctx) {
  const { scene, renderer: r, state, q } = ctx, env = state.env, Q = ctx.quality; if (q.has('tier')) Q.tier = +q.get('tier'); Q.scale ??= 1;
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; r.setClearColor(0, 1);
  scene.fog = new THREE.FogExp2(0x9fb0bd, .0008); scene.environmentIntensity = 1;
  /* the target's alpha channel is a distance, so blended surfaces must leave it alone */
  const gl = r.getContext(), bfs = gl.blendFuncSeparate.bind(gl); gl.blendFuncSeparate = (a, b, c, d) => a === gl.SRC_ALPHA || b === gl.ONE_MINUS_SRC_ALPHA ? bfs(a, b, gl.ZERO, gl.ONE) : bfs(a, b, c, d);
  if (q.has('shot') || q.has('perf')) { const add = scene.add; scene.add = function (...o) { const m = /(?:world|bus|actors|fx|play|audio)\/([a-z]+)[^\n]*/.exec(new Error().stack.replace(/fx\/light\.js:[^\n]*scene\.add[^\n]*/i, '').split('\n').filter(l => !/Object\.add|Scene\.add|scene\.add/.test(l)).join('\n')); if (m) for (const x of o) x.userData.mod ??= m[1]; return add.apply(this, o); }; }   // lets tools/light_perf.mjs attribute cost
  const sky = await createSky(ctx), lamps = createLamps(ctx), post = createPost(ctx), rain = createRain(ctx), perf = createPerf(ctx); ctx.quality.control = createQuality(ctx, post, () => ctx.mods.light, perf);
  if (q.has('nopost')) post.P.enabled = false; if (q.has('noao')) post.P.ao = 0;

  /* two shadow cascades; light 1 adds nothing itself (see chunks.js) */
  const mk = (size, half, far, bias, nb, rad) => {
    const l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; const s = l.shadow; s.mapSize.set(size, size); const c = s.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = far; s.bias = bias; s.normalBias = nb; s.radius = rad; s.autoUpdate = false;
    s.map = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: false }); const d = s.map.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedShortType); d.format = THREE.DepthFormat; d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
    c.updateProjectionMatrix(); l.matrixAutoUpdate = l.target.matrixAutoUpdate = false; l.userData.half = half; l.userData.dist = far * .55; scene.add(l, l.target); return l;
  };
  /* near: everything that stands still within 44 m, sharp, drawn again only every few metres. far: the same out to 185 m. moving: bus, cars and people, every frame. */
  const near = mk(Q.tier ? 2048 : 1024, 44, 420, -.0004, .05, 1.7), far = mk(Q.tier > 1 ? 2048 : 1536, 185, 900, -.0006, .28, 1.3), moving = mk(Q.tier > 1 ? 2048 : 1024, 34, 420, -.0006, .06, 1.2); near.name = 'sun'; far.name = 'sunFar'; moving.name = 'sunMoving';
  near.shadow.camera.layers.set(5); far.shadow.camera.layers.set(3); moving.shadow.camera.layers.set(6); far.color.set(0); moving.color.set(0);
  const vx = new THREE.Vector3(), vy = new THREE.Vector3(), vz = new THREE.Vector3(), ce = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), sd = new THREE.Vector3(0, 1, 0);
  const aim = (l, c) => {                                                                                                // centre snapped to whole shadow texels so edges do not crawl
    vz.copy(sd); vx.crossVectors(UP, vz).normalize(); vy.crossVectors(vz, vx); const t = l.userData.half * 2 / l.shadow.mapSize.x, a = Math.round(c.dot(vx) / t) * t, b = Math.round(c.dot(vy) / t) * t, d = c.dot(vz);
    l.target.position.set(0, 0, 0).addScaledVector(vx, a).addScaledVector(vy, b).addScaledVector(vz, d); l.position.copy(l.target.position).addScaledVector(vz, l.userData.dist); l.updateMatrix(); l.updateMatrixWorld(true); l.target.updateMatrix(); l.target.updateMatrixWorld(true);
  };
  const flagged = new WeakSet(), at = { near: new THREE.Vector3(1e9, 0, 0), far: new THREE.Vector3(1e9, 0, 0) }, sunAt0 = { near: new THREE.Vector3(), far: new THREE.Vector3() }, dirty = { near: true, far: true }, age = { near: 0, far: 0 }; let primed = false, cellCount = '', scanT = 0;
  const flagCells = () => { let sig = 0; for (const c of ctx.stream.cells.values()) for (const e of c.parts.values()) if (e.obj) { sig++; if (!flagged.has(e.obj)) { flagged.add(e.obj); e.obj.traverse(m => { if (m.castShadow) { m.layers.enable(3); if (m.layers.mask & 1) m.layers.enable(5); } }); dirty.near = dirty.far = true; } } if (sig !== cellCount) { cellCount = sig; dirty.near = dirty.far = true; } };
  /* twice a second: whatever stands outside the streamed cells is either street furniture and trees (still) or it moves. Also: three draws see-through two-sided things twice and rebuilds their shader key every time, for no visible gain. */
  const scan = () => { const cells = new Set(); for (const c of ctx.stream.cells.values()) for (const e of c.parts.values()) if (e.obj) cells.add(e.obj);
    for (const o of scene.children) { const still = cells.has(o) || /^(nature|trees|tree |furniture|garden|refuge|buildings|ground)/.test(o.name || '') || /^(nature|furniture)/.test(o.userData.mod || ''); o.traverse(m => { if (m.castShadow && (m.layers.mask & 1)) m.layers.enable(still ? 5 : 6); tidy(m); }); } };

  const w = {}, tgt = {}; let snap = true, sinceEnv = 1e9, envEl = 99, envOv = -1, st = null, sinceSky = 1e9, last = { h: -1 }, exposure = 1, tiltE = 1; const lampOn = { v: 0 };
  const glow = {}, nits = cd => cd * (st ? st.unit : 1e-4), soft = (x, m) => x / (1 + x / m);
  const L = {
    env, glow, nits, post, sky, lamps, perf, rain, on: 0, windows: 0, exposure: 1, uniforms: U, WEATHER, sunAt, setLights: lamps.setLights, sun: near, sunFar: far, sunMoving: moving, shadows: true,
    reflection: { get texture() { return R.fxHist.value; }, glsl: REFLECT, uniforms: R }, envTexture: () => scene.environment,
    set(o) { if (o.hour !== undefined) env.hour = o.hour; if (o.weather) env.weather = o.weather; if (o.snap !== false) snap = true; },
    setTier(n) { if (n === Q.tier) return; Q.tier = n; },
  };
  ctx.on('bus:placed', () => { snap = true; }); ctx.on('shift:start', () => { snap = true; }); ctx.on('settings', s => { Q.control.settings(s); });
  const rate = +(q.get('rate') ?? 1), prime = createPrimer(ctx); ctx.rehearse(lamps.prepare);

  function weather(dt) {
    const W = WEATHER[env.weather] || WEATHER.clear; if (snap) { for (const k of KEYS) w[k] = W[k]; env.wet = w.wet; }
    const a = 1 - Math.exp(-dt / 9); for (const k of KEYS) w[k] += (W[k] - w[k]) * a;                                     // weather settles over about half a minute
    env.rain = w.rain < .01 ? 0 : w.rain; const goal = W.wet; env.wet += (goal - env.wet) * (1 - Math.exp(-dt / (goal > env.wet ? 40 : 200)));
  }
  function update(dt, time) {
    const b = state.bus; if (ctx.phase === 'drive') env.hour = (env.hour + dt / 3600 * rate) % 24;
    prime(); weather(dt); sinceSky += dt; sinceEnv += dt;
    if (snap || sinceSky > (KEYS.some(k => Math.abs(w[k] - (WEATHER[env.weather] || WEATHER.clear)[k]) > .002) ? .5 : 3) || Math.abs(env.hour - last.h) > .02) { st = sky.update(env.hour, w); sinceSky = 0; last.h = env.hour; }
    if (snap || (sinceEnv > 2.5 && (Math.abs(st.el - envEl) > .35 || Math.abs(w.ov - envOv) > .06))) { sky.bakeEnv(); envEl = st.el; envOv = w.ov; sinceEnv = 0; }
    scene.environmentIntensity = clamp(st.lumSky / sky.baked.lumE, .5, 2) * (1.05 - .43 * w.ov);
    sd.copy(st.dir); if (sd.y < .035) { sd.y = .035; sd.normalize(); }
    env.sunDir.copy(st.dir); const sunL = .2126 * st.sun[0] + .7152 * st.sun[1] + .0722 * st.sun[2]; near.color.setRGB(st.sun[0], st.sun[1], st.sun[2]); near.intensity = 1; env.sunColor.copy(near.color);
    env.night = st.night; L.on = sm(.42, .62, st.night); L.windows = sm(.12, .75, st.night); R.fxHistNight.value = 10 * L.on;
    /* luminances in cd/m2, squeezed so that night scenes keep colour in the lights */
    glow.window = soft(nits(130), 1.6) * (.25 + .75 * L.windows); glow.shop = soft(nits(260), 2.6); glow.lamp = L.on * soft(nits(9000), 14); glow.head = soft(nits(30000), 26); glow.tail = soft(nits(900), 3); glow.brake = soft(nits(5200), 9); glow.signal = soft(nits(4200), 8); glow.sign = soft(nits(1900), 3.4); glow.dash = soft(nits(60 + 240 * (1 - L.on)), .6);
    /* fog and streaming edge */
    const gz = b.z; U.fxFog.value.set(w.ext * (1 + .5 * env.rain), 1 / w.H, gz, 1); env.fog = w.ext; scene.fog.density = w.ext; U.fxEdge.value.set(b.x + Math.cos(b.h) * 120, -(b.y + Math.sin(b.h) * 120), 300, 432); if (st.dir) scene.fog.color.setRGB(st.sky[0] / 3.6, st.sky[1] / 3.6, st.sky[2] / 3.6);
    const D = ctx.mods.bus && ctx.mods.bus.dims, ch = Math.cos(b.h), shh = Math.sin(b.h), len = D ? D.length : 11, front = D && D.wheelbase ? D.wheelbase / 2 + (D.frontOverhang || 2.6) : len / 2, mid = front - len / 2;   // the state position is midway along the wheelbase
    U.fxBus.value.set(b.x + ch * mid, -(b.y + shh * mid), ch, shh); U.fxBusDim.value.set(len / 2, D ? D.width / 2 : 1.27, gz, D ? D.height : 4.4);
    U.fxBeam.value.set(b.headlights && ctx.mods.bus ? 13000 * st.unit * sm(.05, .5, st.night) : 0, U.fxBusDim.value.x + .05, .78, 0);
    lamps.update(Math.max(L.on, st.night > .05 ? .02 : 0), st.unit);
    /* exposure: known light, not a meter, so a dark cab never burns out the road. The eye gives a little when it looks into a low sun. */
    ctx.camera.getWorldDirection(ce); const into = Math.max(0, ce.dot(st.dir)) ** 6 * sm(0, .5, sunL), goal = 1.08 * (1.3 + .45 * w.ov * (1 - st.night)) * (1 - .22 * into); tiltE += (goal - tiltE) * (snap ? 1 : 1 - Math.exp(-dt * 1.6)); L.exposure = exposure = tiltE; post.P.sat = 1 - .14 * st.night; const n = st.night, mx = (a, b, c) => (a + (b - a) * w.ov) * (1 - n) + c * n; post.P.grade.set(mx(.03, .045, .014), mx(1.24, 1.34, 1.15), 1.05); post.P.bloom = .012 + .018 * n;
    rain.update(dt, time, st, w, L); snap = false;
  }
  function shadows() {
    if ((scanT += ctx.dt || .016) > .5 || !primed) { scanT = 0; scan(); if (primed && ctx.phase === 'drive' && !q.has('shot')) ctx.compile(scene); } const on = L.shadows && sm(0, .02, .7152 * st.sun[1] + .2126 * st.sun[0]) > 0; if (!on && primed) { dirty.near = dirty.far = true; return; }   // castShadow is never toggled, that would recompile every material mid-drive
    flagCells(); const b = state.bus, C = ctx.camera, cf = C.getWorldDirection(vx), fx = cf.x, fz = cf.z, fl = Math.hypot(fx, fz) || 1, e = C.matrixWorld.elements, dt = ctx.dt || .016; ce.set(e[12] + fx / fl * 24, b.z + 1, e[14] + fz / fl * 24); aim(moving, ce); moving.shadow.needsUpdate = true;
    const still = (k, l, move) => { age[k] += dt; if (primed && Math.hypot(ce.x - at[k].x, ce.z - at[k].z) < move && sunAt0[k].dot(sd) > .99999 && !(dirty[k] && age[k] > (k === 'near' ? .5 : 1.2))) return false; at[k].copy(ce); sunAt0[k].copy(sd); dirty[k] = false; age[k] = 0; aim(l, ce); l.shadow.needsUpdate = true; return true; };
    const did = still('near', near, 8); if (did && primed) return; const fk = Q.shadow ?? 1; if (far.userData.k !== fk) { far.userData.k = fk; const c = far.shadow.camera, half = far.userData.half = 185 * fk; c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); dirty.far = true; at.far.x = 1e9; } ce.set(b.x + Math.cos(b.h) * 95 * fk, b.z + 1, -(b.y + Math.sin(b.h) * 95 * fk)); still('far', far, 24); primed = true;      // never both in one frame, once going
  }
  function render(dt) {
    if (!st) update(0, 0); r.info.reset(); perf.begin(); ctx.camera.updateMatrixWorld(); shadows(); post.render(exposure, Q.scale, Q.tier, ctx.time); perf.end(dt);
  }
  weather(0); st = sky.update(env.hour, w); sky.bakeEnv(); envEl = st.el; envOv = w.ov; return Object.assign(L, { update, render, renderOnly(all) { ctx.camera.updateMatrixWorld(); if (all) { primed = false; shadows(); } else if (!primed) shadows(); post.render(exposure, Q.scale, Q.tier, ctx.time); }, get state() { return st; }, weatherNow: w });
}
