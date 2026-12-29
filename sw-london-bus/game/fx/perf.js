/* Resolution scaling to hold 60 fps, and the ?perf overlay. */
export function createPerf(ctx) {
  const r = ctx.renderer, Q = ctx.quality, STEPS = [1, .88, .77, .68, .6], auto = !ctx.q.has('shot') && !ctx.q.has('noscale'), show = ctx.q.has('perf'); let i = 0, acc = 0, n = 0, cpu = 0, t0 = 0, good = 0, ceil = 0, ceilT = 0, tryT = 0, prev = 0, el = null, tick = 0, stuck = 0;
  if (ctx.q.has('scale')) Q.scale = +ctx.q.get('scale');
  if (show) { el = document.createElement('pre'); el.style.cssText = 'position:fixed;left:max(8px,env(safe-area-inset-left));top:8px;z-index:99;margin:0;padding:6px 9px;background:rgba(0,0,0,.62);color:#dfe;font:11px/1.35 ui-monospace,Menlo,monospace;pointer-events:none;white-space:pre'; document.body.append(el); }
  const texBytes = t => { if (!t) return 0; if (t.userData && t.userData.bytes) return t.userData.bytes; if (t.isCompressedTexture) return (t.mipmaps || []).reduce((a, m) => a + (m.data ? m.data.byteLength : 0), 0); const im = t.image; if (!im) return 0; const w = im.width || 0, h = im.height || 0, bpp = t.type === 1016 ? 8 : t.type === 1015 ? 16 : t.format === 1028 ? 1 : 4; return w * h * (im.depth || 1) * bpp * (t.generateMipmaps ? 1.333 : 1); };
  function textures() {
    const seen = new Map(); ctx.scene.traverse(o => { const ms = o.material ? Array.isArray(o.material) ? o.material : [o.material] : []; for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) seen.set(v, v.name || (v.image && v.image.src && v.image.src.split('/').slice(-2).join('/')) || k); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture && !v.isRenderTargetTexture) seen.set(v, k); } } });
    const list = [...seen].map(([t, n]) => ({ n, b: texBytes(t) })).sort((a, b) => b.b - a.b); return { list, total: list.reduce((a, x) => a + x.b, 0) };
  }
  function memory() { let geo = 0; const gs = new Set(); ctx.scene.traverse(o => { const g = o.geometry; if (g && !gs.has(g)) { gs.add(g); for (const t of [...Object.values(g.attributes), g.index]) { const a = t && (t.array || t.data?.array); if (a && !gs.has(a)) { gs.add(a); geo += a.byteLength; } } } if (o.isInstancedMesh) geo += o.instanceMatrix.array.byteLength; });
    const L = ctx.mods.light, tex = textures(), sh = [L.sun, L.sunFar].reduce((a, l) => a + l.shadow.mapSize.x * l.shadow.mapSize.y * 5, 0), pmrem = 256 * 256 * 6 * 8 * 2.33 + 1024 * 512 * 8; const c = r.domElement; return { tex: tex.total, geo, targets: L.post.bytes() + sh + pmrem + 448 * 448 * 8, real: G.on ? G.read() : null, canvas: c.width * c.height * (r.getContextAttributes().antialias ? 8 * 4 + 4 : 12), list: tex.list }; }
  const mb = v => (v / 1048576).toFixed(0);
  /* real allocation count, only with ?perf or ?shot: watches the GL calls that reserve texture and renderbuffer memory */
  const G = { on: false, tex: 0, rb: 0 };
  if (show || ctx.q.has('shot')) {
    const gl = r.getContext(), size = new Map(), bound = {}, B = { [gl.R8]: 1, [gl.RG8]: 2, [gl.RGB8]: 3, [gl.RGBA16F]: 8, [gl.RGBA32F]: 16, [gl.R16F]: 2, [gl.R32F]: 4, [gl.RG16F]: 4, [gl.RG32F]: 8, [gl.DEPTH_COMPONENT16]: 2 }, bpp = f => B[f] || 4; G.on = true; let unit = 0, rbo = null;
    const wrap = (n, f) => { const o = gl[n]; if (o) gl[n] = function (...a) { f(...a); return o.apply(gl, a); }; }, cube = t => t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? gl.TEXTURE_CUBE_MAP : t, set = (o, k, b) => { if (!o) return; const m = size.get(o) || { kind: k, lv: new Map(), n: '' }; if (b[2]) m.n = b[2]; m.lv.set(b[0], b[1]); size.set(o, m); };
    wrap('activeTexture', u => { unit = u; }); wrap('bindTexture', (t, o) => { bound[unit + ':' + t] = o; }); wrap('bindRenderbuffer', (t, o) => { rbo = o; }); const cur = t => bound[unit + ':' + cube(t)];
    wrap('texStorage2D', (t, l, f, w, h) => { let b = 0; for (let i = 0; i < l; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * bpp(f); const C = f === gl.COMPRESSED_RGB8_ETC2 || (f >= 0x83F0 && f <= 0x83F1) ? 1 / 8 : f > 0x83F0 && f < 0x9400 && !B[f] && f !== gl.RGBA8 && f !== gl.SRGB8_ALPHA8 && f > 0x8C44 ? 1 / 4 : 1; set(cur(t), 'tex', ['s', b * C * (t === gl.TEXTURE_CUBE_MAP ? 6 : 1), w + 'x' + h + ' ' + f.toString(16)]); });
    wrap('texStorage3D', (t, l, f, w, h, d) => { let b = 0; for (let i = 0; i < l; i++) b += Math.max(1, w >> i) * Math.max(1, h >> i) * d * bpp(f); set(cur(t), 'tex', ['s', b, w + 'x' + h + 'x' + d + ' ' + f.toString(16)]); });
    wrap('texImage2D', (t, l, f, w, h, ...x) => { if (typeof w === 'number' && x.length >= 3) set(cur(t), 'tex', [t + ':' + l, w * h * bpp(f), w + 'x' + h + ' ' + f.toString(16)]); }); wrap('compressedTexImage2D', (t, l, f, w, h, b, d) => set(cur(t), 'tex', [t + ':' + l, d && d.byteLength || 0]));
    wrap('generateMipmap', t => { const m = size.get(cur(t)); if (m && !m.lv.has('s') && !m.lv.has('mip')) { let b = 0; for (const v of m.lv.values()) b += v; m.lv.set('mip', b / 3); } });
    wrap('renderbufferStorage', (t, f, w, h) => set(rbo, 'rb', ['s', w * h * bpp(f)])); wrap('renderbufferStorageMultisample', (t, n, f, w, h) => set(rbo, 'rb', ['s', w * h * bpp(f) * n])); wrap('deleteTexture', o => size.delete(o)); wrap('deleteRenderbuffer', o => size.delete(o));
    G.read = () => { let tex = 0, rb = 0; const big = []; for (const m of size.values()) { let b = 0; for (const v of m.lv.values()) b += v; if (m.kind === 'tex') tex += b; else rb += b; big.push([b, m.n]); } return { tex, rb, big: big.sort((a, b) => b[0] - a[0]).slice(0, 16).map(v => (v[0] / 1048576).toFixed(1) + ' (' + v[1] + ')') }; };
  }
  function begin() { t0 = performance.now(); }
  function end(dt) {
    cpu += performance.now() - t0; acc += dt; n++; if (acc < 1) return; const ms = acc / n * 1000, c = cpu / n; acc = n = cpu = 0; tick++;
    if (auto && ctx.phase === 'drive' && document.visibilityState !== 'hidden') {
      if (stuck > 0) stuck--; else if (ms > 18.6) { good = 0; if (prev && ms > prev * .94 && i >= 2) { i = Math.max(0, i - 2); stuck = 25; prev = 0; } /* a smaller picture did not help: it is the processor or a 30 Hz screen */ else if (i < STEPS.length - 1) { if (tryT > 0) { ceil = i + 1; ceilT = 60; } prev = ms; i++; } }
      else { prev = 0; if (ms < 17.4) good++; if (ceilT > 0) ceilT--; else ceil = 0; if (good > 10 && i > ceil) { i--; good = 0; tryT = 4; } } if (tryT > 0) tryT--; Q.scale = STEPS[i];
    }
    if (el) { const f = r.info.render, m = tick % 5 === 1 ? (el._m = memory()) : el._m || memory(); el.textContent = `${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms  cpu ${c.toFixed(1)} ms\nscale ${Q.scale}  tier ${Q.tier}  ${r.domElement.width}x${r.domElement.height}\ncalls ${f.calls}  tris ${(f.triangles / 1000).toFixed(0)}k\ntextures+targets ${mb(m.real.tex + m.real.rb)}  geometry ${mb(m.geo)}  canvas ${mb(m.canvas)} MB\ntotal ${mb(m.real.tex + m.real.rb + m.geo + m.canvas)} MB  programs ${r.info.programs.length}`; }
  }
  return { begin, end, memory, textures };
}
