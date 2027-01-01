/* Working mirrors (one small render per frame, in turn) and rain on the windscreen. Cab view only.
   Sets state.bus.wipe = {a, b}: sweep position 0..1 of the wipers, so the model's blades and the cleared arcs agree. */
import { clamp } from '../core/geo.js';
import { createSlim } from './mirrors_slim.js';
import { kind } from '../fx/quality.js';
const WIPE = [0, 3.1, 1.25], R = Math.PI / 180;                      // seconds per full cycle for each wiper setting
/* Convex glass: the view is wider than a flat mirror. yaw is outwards from straight back, pitch down, degrees. */
const VIEW = { L: { fov: 54, yaw: 7.5, pitch: -15, side: -1, far: 60 }, R: { fov: 48, yaw: 7.5, pitch: -9, side: 1, far: 75 }, saloon: { fov: 46, yaw: 0, pitch: -9, side: 0, far: 14 }, rear: { fov: 58, yaw: 0, pitch: -24, side: 0, far: 45 } };   // rear: the reversing camera, shown in the saloon mirror's glass
export function createMirrors(ctx, drive) {
  const { THREE, renderer, scene } = ctx, b = ctx.state.bus, cam = new THREE.PerspectiveCamera(50, 1, .1, 80); cam.matrixAutoUpdate = false; const view = new THREE.Matrix4(), frustum = new THREE.Frustum(); let n = 0, turn = 0, rest = false, set = null, tier = -1, own = null, was = '';
  const T = {}, dir = new THREE.Vector3(), up = new THREE.Vector3(), pos = new THREE.Vector3(), m = new THREE.Matrix4(), look = new THREE.Vector3(), hid = [], shown = [], hidLater = [], slim = createSlim(ctx); let skipped = 0, avg = 1 / 60, slow = 0, res = 1, boost = 15, warm = 0;
  let nHid = 0, nShown = 0;   // counted, not emptied: an emptied array gives its memory back and grows anew every picture
  const hide = o => { if (o && o.visible) { o.visible = false; hid[nHid++] = o; } }, show = o => { o.visible = true; shown[nShown++] = o; };
  function build(bus) {
    tier = ctx.quality.tier; const k = ([.62, 1, 1.5][tier] || 1) * res; let g = bus.mirrors; if (!g) { if (!bus.anchors?.mirrorL) return; own ||= {}; g = own; for (const [id, a, w, h] of [['L', 'mirrorL', .22, .42], ['R', 'mirrorR', .22, .42], ['saloon', 'mirrorSaloon', .34, .16]]) if (!g[id] && bus.anchors[a]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h)); q.position.set(...bus.anchors[a]); q.lookAt(...bus.anchors.eye); (bus.body || bus.root).add(q); g[id] = q; } }
    set = {}; for (const id in VIEW) {
      const mesh = g[id]; if (!mesh) continue; const old = T[id]; mesh.geometry.computeBoundingBox(); const s = mesh.geometry.boundingBox.getSize(new THREE.Vector3()), d = [s.x, s.y, s.z].sort((a, b) => b - a), asp = mesh.userData.aspect || (id === 'saloon' ? Math.max(d[0], d[1]) / Math.min(d[0], d[1]) : Math.min(d[0], d[1]) / Math.max(d[0], d[1])), H = Math.round((id === 'saloon' ? 128 : 320) * k), W = Math.round(H * asp);
      const rt = T[id] = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, samples: tier ? 4 : 0, resolveDepthBuffer: false }); rt.texture.wrapS = THREE.RepeatWrapping; rt.texture.repeat.set(-1, 1); rt.texture.offset.set(1, 0);
      const mat = new THREE.MeshBasicMaterial({ map: rt.texture, color: 0xe4e8ea, fog: false }); set[id] = { rt, mesh, asp, mat, old, ready: false };
      if (id !== 'saloon' && !mesh.userData.rim) { const c = mesh.geometry.boundingBox.getCenter(new THREE.Vector3()), rim = mesh.userData.rim = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: 0x08090a, fog: false, side: THREE.DoubleSide })); rim.scale.set(1.13, 1.07, 1); rim.position.set(-c.x * .13, -c.y * .07, -.006); mesh.add(rim); mesh.userData.size = mesh.scale.clone(); }
    }
  }
  /* leave out what this mirror cannot show: whole cells away from the strip of road behind, and everything outside for the saloon mirror */
  const near = {};
  function trim(id) {
    const cells = ctx.stream?.cells, c = Math.cos(b.h), s = Math.sin(b.h); if (id === 'saloon') for (const g of scene.children) if (/^(traffic|parked|nature|furniture|garden|people)/.test(g.name)) hide(g); else for (const o of g.children) if (o.name === 'cars') hide(o);
    if (id !== 'saloon' && tier < 2) for (const o of scene.children) if (/^(nature|furniture|garden)/.test(o.name)) hide(o);   // trees cost more than the rest of the street and are specks at this size
    if (!cells) return; let N = near[id]; const ver = ctx.stream.version; if (!N || N.ver !== ver || Math.abs(b.x - N.x) + Math.abs(b.y - N.y) > 3 || Math.abs(b.h - N.h) > .05) {
      N = near[id] = { ver, x: b.x, y: b.y, h: b.h, off: [], slim: [] }; for (const e of cells.values()) { let far = id === 'saloon'; if (!far) { far = true; for (let d = 0; d <= 75 && far; d += 15) { const l = VIEW[id].side * -d * .22, x = b.x - c * d - s * l, y = b.y - s * d + c * l, dx = Math.max(0, Math.abs(x - (e.cx + .5) * 250) - 125), dy = Math.max(0, Math.abs(y - (e.cy + .5) * 250) - 125); if (dx * dx + dy * dy < 225) far = false; } } for (const [p, q] of e.parts) if (q.obj) { if (far) N.off.push(q.obj); else if (/buildings|ground/.test(p.name)) N.slim.push(q.obj); } } }
    for (const o of N.off) hide(o); for (const o of N.slim) slim.cell(id, o, cam, b, show, hide);
  }
  let wh = null; const wheels = (id, on) => { wh ||= ctx.mods.bus.root.getObjectByName('wheels'); if (wh?.isBatchedMesh) for (let i = id === 'L' ? 1 : 0; i < 4; i += 2) try { wh.setVisibleAt(i, on); } catch { /* a wheel fewer */ } };   // only the pair on this side
  /* before the first picture of the street the shadow maps have been made but never drawn, and WebGL refuses every draw that wants one (three.js then binds an ordinary texture): wait a frame for them, ten at most */
  let waited = 0; const noShadows = () => { const l = ctx.mods.light; if (renderer.shadowMap.enabled && l && [l.sun, l.sunFar, l.sunMoving].some(q => q?.castShadow && !(q.shadow.map && renderer.properties.get(q.shadow.map.depthTexture || q.shadow.map.texture).__webglTexture)) && waited < 30) { waited++; return true; } waited = 0; return false; };
  function draw(id, bus) {
    const s = set[id]; if (!s || noShadows()) return; if (!s.ready) scene.updateMatrixWorld();   // the very first picture comes before the scene has ever been drawn
     if (id === 'saloon' && b.reversing) id = 'rear'; const v = VIEW[id], M = (bus.body || bus.root).matrixWorld, a = id === 'rear' ? [-(bus.dims?.length || 10.4) / 2 - .05, 2.75, 0] : bus.anchors[{ L: 'mirrorL', R: 'mirrorR', saloon: 'mirrorSaloon' }[id]];
    pos.set(a[0] - (id === 'saloon' ? .06 : .02), a[1], a[2] + v.side * .04); const y = v.yaw * R, p = v.pitch * R; dir.set(-Math.cos(y) * Math.cos(p), Math.sin(p), v.side * Math.sin(y) * Math.cos(p)); look.copy(pos).add(dir); up.set(0, 1, 0);
    m.lookAt(pos, look, up).setPosition(pos); cam.matrix.multiplyMatrices(M, m); cam.matrixWorld.copy(cam.matrix); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.matrixWorldNeedsUpdate = false; cam.fov = v.fov; cam.aspect = s.asp; cam.far = v.far; cam.near = id === 'saloon' ? .05 : .12; cam.updateProjectionMatrix();
    const old = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate, mw = scene.matrixWorldAutoUpdate, tm = renderer.toneMapping, inside = bus.setView; for (const k in set) set[k].mesh.visible = false; const gv = glass && glass.visible; if (glass) glass.visible = false;
    if (inside) bus.setView(id === 'saloon' ? 'saloon' : 'mirror'); renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; scene.matrixWorldAutoUpdate = false; renderer.toneMapping = THREE.NoToneMapping;
    if (id !== 'saloon') slim.begin(id); trim(id); if (id !== 'saloon') { const bm = ctx.mods.bus; (bm.root || bm.body).traverseVisible(o => { if (/^(passengers|caster)/.test(o.name)) hidLater.push(o); }); for (const o of hidLater) hide(o); hidLater.length = 0; slim.bus(id, bm.root, cam, s.rt.height, show, hide); if (id !== 'rear') wheels(id, false); } else { const bm = ctx.mods.bus; bm.body.traverseVisible(o => { if (/^(movers|caster)/.test(o.name)) hidLater.push(o); }); for (const o of hidLater) hide(o); hidLater.length = 0; slim.bus(id, bm.body, cam, s.rt.height, show, hide); }
    const i0 = renderer.info.render, t0 = renderer.info.autoReset ? 0 : i0.triangles, c0 = renderer.info.autoReset ? 0 : i0.calls;
    try { renderer.setRenderTarget(s.rt); renderer.clear(); renderer.render(scene, cam); if (!s.ready) { if (s.old) { s.mesh.material.dispose(); s.old.dispose(); s.old = null; } s.mesh.material = s.mat; s.ready = true; }   // keep what was there until the first picture is in
      s.tris = i0.triangles - t0; s.calls = i0.calls - c0; } catch (e) { ctx.warn('mirror', e); }
    if (id === 'L' || id === 'R') wheels(id, true); for (let i = 0; i < nHid; i++) hid[i].visible = true; for (let i = 0; i < nShown; i++) shown[i].visible = false; nHid = nShown = 0; renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = au; renderer.shadowMap.needsUpdate = nu; scene.matrixWorldAutoUpdate = mw; renderer.toneMapping = tm; if (inside) bus.setView(b.cam); for (const k in set) set[k].mesh.visible = true; if (glass) glass.visible = gv;
  }

  // ---- rain on the glass
  let glass = null, phase = 0, dry = 99, wetness = 0, running = 0; const U = { uT: { value: 0 }, uRain: { value: 0 }, uPhase: { value: 0 }, uPeriod: { value: 0 }, uDry: { value: 99 }, uSpeed: { value: 0 }, uLight: { value: new THREE.Color(.6, .65, .7) }, uPiv: { value: [new THREE.Vector2(-.5, 1), new THREE.Vector2(.55, 1)] }, uFlow: { value: 0 } };
  const mat = () => new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec2 p; uniform vec2 uPiv[2]; void main(){ p = vec2(position.z, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: `
    precision highp float; varying vec2 p; uniform float uT, uRain, uPhase, uPeriod, uDry, uSpeed, uFlow; uniform vec3 uLight; uniform vec2 uPiv[2];
    vec3 h3(vec2 q){ vec3 a = fract(vec3(q.xyx) * vec3(.1031, .1030, .0973)); a += dot(a, a.yxz + 33.33); return fract((a.xxy + a.yzz) * a.zyx); }
    float since(){ float best = uDry; if (uPeriod <= 0.) return best;                       // seconds since a blade last went over this point
      for (int i = 0; i < 2; i++) { vec2 d = p - uPiv[i]; float r = length(d); if (r < .16 || r > .98) continue; float a = atan(d.y, -d.x) / 1.92 - .02; if (a < 0. || a > 1.) continue; float T = uPeriod, u = a * T * .5, w = T - u, q = uPhase * T; float s1 = mod(q - u, T), s2 = mod(q - w, T); best = min(best, min(s1, s2)); } return best; }
    vec4 drops(vec2 q, float size, float sn, float seed){ vec2 c = floor(q / size), f = fract(q / size) - .5; vec4 o = vec4(0.); vec3 r = h3(c + seed); r = h3(c + seed + floor(uT * .11 + r.y) * 7.); float life = sn * (.12 + uRain * .55); if (r.z > min(.62, life * (.25 + r.x * .9)) * min(1., uRain * 1.6 + .12)) return o; float rad = (.12 + .26 * r.y * r.y) * min(1., .5 + sn * .4); vec2 e = f - (r.xy - .5) * .5; e.y *= .82; float d = length(e) / rad; if (d > 1.) return o; float k = smoothstep(1., .72, d); return vec4(e / rad, k, r.x); }
    void main(){ float sn = since(), T = uT; vec2 q = p; vec3 col = vec3(0.); float al = 0.;
      for (int i = 0; i < 3; i++) { float s = i == 0 ? .030 : i == 1 ? .017 : .009; vec4 d = drops(q + float(i) * 3.7, s, sn, float(i) * 17.); if (d.z > 0.) { float lens = -d.y * .5 + .5; float rim = smoothstep(.45, 1., length(d.xy)); vec3 c = uLight * mix(.32, 1.25, lens * lens) * (1. - rim * .45) + smoothstep(.35, .0, length(d.xy - vec2(-.35, .4))) * uLight * .5; col = mix(col, c, d.z); al = max(al, d.z * (i == 2 ? .34 : .55)); } }
      vec2 g = vec2(q.x / .034, 0.); float cx = floor(g.x); vec3 r = h3(vec2(cx, 5.)); float y = q.y * .8 + uFlow * (.35 + r.x) + r.y * 9., cy = floor(y); vec3 r2 = h3(vec2(cx, cy)); float run = step(r2.x, uRain * .5) * step(.35, sn); float wx = (fract(g.x) - .5 - sin(q.y * 23. + r.z * 40.) * .16) * 2.6, fy = fract(y); float tr = exp(-wx * wx * 9.) * smoothstep(0., .05, fy) * smoothstep(1., .15, fy) * run; if (tr > .03) { col = mix(col, uLight * (.55 + .5 * wx), tr * .8); al = max(al, tr * .38); }
      float film = smoothstep(.0, .5, sn) * uRain * .05, smear = exp(-sn * 9.) * .10 * min(1., uRain * 3.); col = mix(uLight * .9, col, step(.01, al)); al = max(al, film + smear); if (al < .004) discard; gl_FragColor = vec4(col, al);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  function wetGlass(bus) { const parent = bus?.body || bus?.root; if (!parent) return; const w = bus.anchors?.wipers; if (w) w.forEach((a, i) => U.uPiv.value[i]?.set(a[2], a[1])); const src = bus.windscreen; let geo; if (src && src.geometry) geo = src.geometry; else { const x = (w ? w[0][0] : 5.44) - .17; geo = new THREE.PlaneGeometry(2.36, 1.62, 1, 1).rotateY(Math.PI / 2).translate(x, 1.86, 0); } glass = new THREE.Mesh(geo, mat()); if (src && src.geometry) { glass.position.copy(src.position); glass.quaternion.copy(src.quaternion); } glass.renderOrder = 20; glass.frustumCulled = false; parent.add(glass); glass.visible = false; }
  ctx.rehearse?.(() => { if (ctx.mods.bus && !glass) wetGlass(ctx.mods.bus); const G = new THREE.Group(), g = new THREE.PlaneGeometry(.1, .1), t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; G.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, fog: false })), new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide }))); return G; });   // and the mirrors themselves, which are made at the first look from the cab
  /* a new shift: the glass as wet as the weather, and the wipers already going if it rains */
  let fresh = 0; ctx.on('shift:start', () => { fresh = 3; });
  function rain(dt, bus) {
    if (fresh && !--fresh) { const r = ctx.state.env.rain || 0; wetness = r; dry = 9; b.wipers = r > .6 ? 2 : r > .05 ? 1 : 0; }
    const e = ctx.state.env, set = b.wipers | 0; if (set || phase > 0) { const P = WIPE[set] || WIPE[1]; running = P; phase += dt / P; if (phase >= 1) phase = set ? phase % 1 : 0; dry = .5; } else { dry += dt; running = 0; }
    b.wipe = phase < .5 ? phase * 2 : 2 - phase * 2; b.wipePhase = phase; wetness += clamp((e.rain || 0) - wetness, -dt * .05, dt * .4); const on = b.cam === 'cab' && wetness > .01 && ctx.phase !== 'title' && ctx.phase !== 'menu'; if (glass) glass.visible = on; if (!on) return;
    if (!glass) wetGlass(bus); if (!glass) return;
    U.uT.value = (U.uT.value + dt) % 7200; U.uFlow.value = (U.uFlow.value + dt * (.12 + Math.max(0, .5 - Math.abs(b.v) * .03))) % 997; U.uRain.value = wetness; U.uPhase.value = phase; U.uPeriod.value = running; U.uDry.value = Math.min(12, dry); U.uSpeed.value = b.v;
    const f = scene.fog?.color, c = U.uLight.value; if (f) c.copy(f).multiplyScalar(1.05); else c.setRGB(.55, .6, .66); c.multiplyScalar(1 - .55 * (e.night || 0)); c.r += .02; c.g += .02; c.b += .02;
  }
  return {
    get targets() { return T; }, views: VIEW, get set() { return set; }, slim, refresh() { const u = ctx.mods.bus; if (!u) return; if (!set) build(u); slim.work(b, true); for (const id in set || {}) draw(id, u); },
    update(dt) {
      const bus = ctx.mods.bus; rain(dt, bus); slim.work(b, false, ctx.phase !== 'drive' ? 6 : b.cam === 'cab' && boost > 0 ? (boost--, 8) : undefined);   // in every view and while loading, so a drive starts with the light mirrors
      if (set && b.cam !== was) { was = b.cam; boost = 15; for (const id in set) { const u = set[id].mesh.userData; if (u.size) { set[id].mesh.scale.copy(u.size); u.rim.visible = was === 'cab'; } } } if (!bus || b.cam !== 'cab' || ctx.phase === 'title' || ctx.phase === 'menu' || ctx.phase === 'paused' || ctx.q?.has?.('nomirrors')) return; if (!set || tier !== ctx.quality.tier) build(bus); if (!set) return;
      for (const id in set) { const M = set[id].mesh, z = M.userData.size; if (z) M.scale.copy(z).multiplyScalar(1.3); }   // a touch over life size: this has to work on a phone
      if (dt > 0 && dt < .2) avg += (dt - avg) * .05;
      // a struggling phone gets smaller mirror pictures first, never slower ones
      slow = avg > (kind === 'phone' && (ctx.quality.half || ctx.quality.beat > 20) ? .042 : .029) ? slow + dt : Math.max(0, slow - dt); if (slow > 4 && res > .6) { slow = 0; res *= .8; build(bus); }
      if (warm < 4) { warm++; for (const id in set) draw(id, bus); return; }   // light and fog settle during the first frames
      for (const id in set) if (!set[id].ready) return draw(id, bus);
      // One small picture every frame, never none and never two: an even cost, so no hitching. The outside pair share the frames (30 Hz each); the saloon mirror moves little and gets one frame in twelve.
      if (kind !== 'phone' && (skipped = (skipped + 1) % (ctx.quality.mirrorEvery || 1))) return;   // fx/quality.js asks for fewer pictures on a struggling machine
      n++; view.multiplyMatrices(ctx.camera.projectionMatrix, ctx.camera.matrixWorldInverse); frustum.setFromProjectionMatrix(view);
      const seen = id => set[id] && frustum.intersectsObject(set[id].mesh), out = ['L', 'R'].filter(seen);
      /* a phone draws in every second frame when only one outside mirror is in view (30 a second, as when there are two) or when it is short of time, and the saloon mirror takes its turn in between: the beat of the outside ones stays even */
      if (kind === 'phone' && avg < .025 && out.length && (out.length === 1 || ctx.quality.mirrorEvery > 1)) { if (rest = !rest) { if (n % (b.reversing ? 4 : 12) < 2 && seen('saloon')) draw('saloon', bus); return; } return draw(out[turn++ % out.length], bus); }
      if (n % (b.reversing ? 3 : 12) === 0 && seen('saloon')) { draw('saloon', bus); if (kind !== 'phone') return; }      // on a phone on top of the outside one, whose even beat shows more than this small picture costs

      if (!out.length) return; draw(out[turn++ % out.length], bus); if (out.length > 1 && avg > .025) draw(out[turn++ % out.length], bus);   // at 30 fps both, so each still runs at 30 Hz
    },
  };
}
