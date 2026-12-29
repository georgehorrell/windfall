/* The ?perf overlay with its report, the frame-rate pill from Settings, and the memory count. Adaptation lives in quality.js. */
import { createTrace } from './trace.js';
export function createPerf(ctx) {
  const r = ctx.renderer, Q = ctx.quality, show = ctx.q.has('perf'); let n = 0, cpu = 0, t0 = 0, el = null, txt = null, pill = null, tick = 0  , wall0 = 0;
  const trace = show ? createTrace(ctx) : null;
  if (show) {
    el = document.createElement('div'); el.style.cssText = 'position:fixed;left:max(8px,env(safe-area-inset-left));top:8px;z-index:99;padding:6px 9px;background:rgba(0,0,0,.62);color:#dfe;font:11px/1.35 ui-monospace,Menlo,monospace;white-space:pre;pointer-events:none'; txt = document.createElement('pre'); txt.style.cssText = 'margin:0;font:inherit';
    const bt = document.createElement('button'); bt.textContent = 'Copy report'; bt.style.cssText = 'pointer-events:auto;margin-top:6px;padding:9px 14px;font:600 13px system-ui;color:#062;background:#bfe8c8;border:0;border-radius:7px;touch-action:manipulation';
    const stop = e => e.stopPropagation(); for (const k of ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup']) bt.addEventListener(k, stop);
    bt.addEventListener('click', async e => { stop(e); const m = memory(), t = trace.text(`memory: textures and targets ${mb(m.real.tex + m.real.rb)}, geometry ${mb(m.geo)}, canvas ${mb(m.canvas)} MB\nquality: ${ctx.quality.control.text()}`); let ok = false;
      try { await navigator.clipboard.writeText(t); ok = true; } catch { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;left:0;top:0;width:60vw;height:60vh;z-index:100;font:12px monospace;pointer-events:auto'; document.body.append(a); a.focus(); a.select(); try { ok = document.execCommand('copy'); } catch {} if (ok) a.remove(); else a.addEventListener('blur', () => a.remove()); }
      bt.textContent = ok ? 'Copied' : 'Select and copy the text'; setTimeout(() => { bt.textContent = 'Copy report'; }, 2500); });
    el.append(txt, bt); document.body.append(el);
  }
  const showRate = on => { if (on && !pill) { pill = document.createElement('div'); pill.style.cssText = 'position:fixed;right:max(10px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));z-index:60;padding:3px 9px;border-radius:9px;background:rgba(8,22,18,.66);color:#e9f3ec;font:600 13px/1.4 system-ui;font-variant-numeric:tabular-nums;pointer-events:none'; document.body.append(pill); } else if (!on && pill) { pill.remove(); pill = null; } };
  const texBytes = t => { if (!t) return 0; if (t.userData && t.userData.bytes) return t.userData.bytes; if (t.isCompressedTexture) return (t.mipmaps || []).reduce((a, m) => a + (m.data ? m.data.byteLength : 0), 0); const im = t.image; if (!im) return 0; const w = im.width || 0, h = im.height || 0, bpp = t.type === 1016 ? 8 : t.type === 1015 ? 16 : t.format === 1028 ? 1 : 4; return w * h * (im.depth || 1) * bpp * (t.generateMipmaps ? 1.333 : 1); };
  function textures() {
    const seen = new Map(); ctx.scene.traverse(o => { const ms = o.material ? Array.isArray(o.material) ? o.material : [o.material] : []; for (const m of ms) { for (const k in m) { const v = m[k]; if (v && v.isTexture) seen.set(v, v.name || (v.image && v.image.src && v.image.src.split('/').slice(-2).join('/')) || k); } if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (v && v.isTexture && !v.isRenderTargetTexture) seen.set(v, k); } } });
    const list = [...seen].map(([t, n]) => ({ n, b: texBytes(t) })).sort((a, b) => b.b - a.b); return { list, total: list.reduce((a, x) => a + x.b, 0) };
  }
  function memory() { let geo = 0; const gs = new Set(); ctx.scene.traverse(o => { const g = o.geometry; if (g && !gs.has(g)) { gs.add(g); for (const t of [...Object.values(g.attributes), g.index]) { const a = t && (t.array || t.data?.array); if (a && !gs.has(a)) { gs.add(a); geo += a.byteLength; } } } if (o.isInstancedMesh) geo += o.instanceMatrix.array.byteLength; });
    const L = ctx.mods.light, tex = textures(), sh = [L.sun, L.sunFar, L.sunMoving].reduce((a, l) => a + l.shadow.mapSize.x * l.shadow.mapSize.y * 3, 0), pmrem = 256 * 256 * 6 * 8 * 2.33 + 1024 * 512 * 8; const c = r.domElement; return { tex: tex.total, geo, targets: L.post.bytes() + sh + pmrem + 448 * 448 * 8, real: G.on ? G.read() : null, canvas: c.width * c.height * (r.getContextAttributes().antialias ? 8 * 4 + 4 : 12), list: tex.list }; }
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
    const t = performance.now(); if (trace) trace.end(ctx.phase === 'drive' && document.visibilityState !== 'hidden'); ctx.quality.control.frame(t, t - t0); cpu += t - t0; n++; if (!wall0) wall0 = t; if (t - wall0 < 1000) return; const ms = (t - wall0) / n, c = cpu / n; wall0 = t; n = cpu = 0; tick++;
    if (pill) pill.textContent = Math.round(1000 / ms) + ' fps';
    if (el) { const f = r.info.render, m = tick % 5 === 1 ? (el._m = memory()) : el._m || memory(); txt.textContent = `${(1000 / ms).toFixed(0)} fps  ${ms.toFixed(1)} ms  drawing ${c.toFixed(1)} ms\nscale ${Q.scale.toFixed(2)} step ${Q.step ?? 0}  tier ${Q.tier}  ${r.domElement.width}x${r.domElement.height}\ncalls ${f.calls}  tris ${(f.triangles / 1000).toFixed(0)}k\ntextures+targets ${mb(m.real.tex + m.real.rb)}  geometry ${mb(m.geo)}  canvas ${mb(m.canvas)} MB\ntotal ${mb(m.real.tex + m.real.rb + m.geo + m.canvas)} MB  programs ${r.info.programs.length}`; }
  }
  return { begin, end, showRate, memory, textures, trace };
}
