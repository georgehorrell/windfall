/* variants of the after-effects, for gpu_split.mjs --with */
{ const T = __bus.mods.light.post, V = __split.variants, P = T.P, defs = d => () => { const o = { ...T.aoM.defines }; Object.assign(T.aoM.defines, d); T.aoM.needsUpdate = true; return () => { T.aoM.defines = o; T.aoM.needsUpdate = true; }; }, u = (n, v) => () => { const x = T.aoM.uniforms[n], o = x.value; x.value = v; return () => { x.value = o; }; };
  V['X discards'] = () => { P.discard = false; return () => { P.discard = true; }; }; V['X shading 8 taps, small copies'] = u('lodK', 1); V['X shading 5 taps'] = defs({ TAPS: 5 });
  V['X shading at half its size'] = () => { const a = T.aoT, w = a.width, h = a.height; a.setSize(w >> 1, h >> 1); return () => a.setSize(w, h); };
  V['X MSAA 2'] = () => { const m = T.main; m.dispose(); m.samples = 2; return () => { m.dispose(); m.samples = 4; }; }; V['X sharpening'] = () => { const o = P.sharp; P.sharp = 0; return () => { P.sharp = o; }; }; }
