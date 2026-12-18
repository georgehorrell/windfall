'use strict';
/* Sound effects, ambience and music, all synthesised with Web Audio: there are no audio files.
   Browsers only allow sound after a tap, click or key press, so audioStart() is called from those. */

const AU = { ctx: null, sound: true, music: true, musicMode: 'tracks', trackEl: null, out: null, sfx: null, mus: null, verb: null, wet: null, noise: null, wind: null, hum: null, lp: null };

function audioStart() {
  if (AU.ctx) { if (AU.ctx.state !== 'running') { try { AU.ctx.resume().catch(() => { }); } catch (e) { /* not allowed yet */ } } return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  let c;
  try { c = new AC(); } catch (e) { return; }
  AU.ctx = c;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(c.destination);
  AU.lp = c.createBiquadFilter(); AU.lp.type = 'lowpass'; AU.lp.frequency.value = 20000; AU.lp.connect(comp);     // closes when your head is under water
  AU.out = c.createGain(); AU.out.gain.value = 0.9; AU.out.connect(AU.lp);
  AU.sfx = c.createGain(); AU.sfx.gain.value = AU.sound ? 1 : 0; AU.sfx.connect(AU.out);
  AU.mus = c.createGain(); AU.mus.gain.value = AU.music ? 0.3 : 0; AU.mus.connect(AU.out);
  // one shared noise buffer and a generated reverb tail
  const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = n.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  AU.noise = n;
  const len = Math.floor(c.sampleRate * 2.8), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  AU.verb = c.createConvolver(); AU.verb.buffer = ir;
  AU.wet = c.createGain(); AU.wet.gain.value = 0.5; AU.verb.connect(AU.wet); AU.wet.connect(AU.out);
  AU.caveSend = c.createGain(); AU.caveSend.gain.value = 0; AU.sfx.connect(AU.caveSend); AU.caveSend.connect(AU.verb);   // effects echo underground
  // music: a tape-style echo into the reverb
  AU.musIn = c.createGain(); AU.musIn.connect(AU.mus);
  const dl = c.createDelay(1.5); dl.delayTime.value = 0.46; const fb = c.createGain(); fb.gain.value = 0.34; const dw = c.createGain(); dw.gain.value = 0.3;
  AU.musIn.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(dw); dw.connect(AU.mus);
  const ms = c.createGain(); ms.gain.value = 0.55; AU.musIn.connect(ms); ms.connect(AU.verb);
  // ambience beds: wind and machine hum, silent until the game raises them
  const ws = c.createBufferSource(); ws.buffer = n; ws.loop = true;
  const wf = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.5;
  AU.wind = c.createGain(); AU.wind.gain.value = 0; AU.windF = wf; ws.connect(wf); wf.connect(AU.wind); AU.wind.connect(AU.sfx); ws.start();
  AU.hum = c.createGain(); AU.hum.gain.value = 0;
  const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 260; hf.connect(AU.hum); AU.hum.connect(AU.sfx);
  for (const f of [55, 110.6, 164.2]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = c.createGain(); g.gain.value = f < 60 ? 0.5 : 0.22; o.connect(g); g.connect(hf); o.start(); }
  MUS.nextBar = c.currentTime + 5;
  // recorded tracks play through one <audio> element. Playing a silent clip inside this tap lets it start later by itself.
  try {
    const a = new Audio(); a.preload = 'auto';
    const wav = new Uint8Array(44 + 800), dv = new DataView(wav.buffer);
    'RIFF'.split('').forEach((ch, i) => dv.setUint8(i, ch.charCodeAt(0))); dv.setUint32(4, 36 + 800, true);
    'WAVEfmt '.split('').forEach((ch, i) => dv.setUint8(8 + i, ch.charCodeAt(0))); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
    'data'.split('').forEach((ch, i) => dv.setUint8(36 + i, ch.charCodeAt(0))); dv.setUint32(40, 800, true); wav.fill(128, 44);
    a.src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
    const pr = a.play(); if (pr && pr.catch) pr.catch(() => { });
    AU.trackEl = a;
    AU.trackGain = c.createGain(); AU.trackGain.gain.value = 2;
    try { c.createMediaElementSource(a).connect(AU.trackGain); AU.trackGain.connect(AU.mus); } catch (e) { a.volume = 0.5; }
    a.addEventListener('ended', () => { if (TRK.name) { TRK.name = ''; TRK.restUntil = c.currentTime + 50 + Math.random() * 70; } });
    a.addEventListener('error', () => { if (TRK.name) trackFailed(); });
    TRK.restUntil = c.currentTime + 2.5;
  } catch (e) { TRK.failed = true; }
}
for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, audioStart, true);
document.addEventListener('visibilitychange', () => { if (!document.hidden && AU.ctx && AU.ctx.state !== 'running') audioStart(); });
// a recorded track would carry on playing with the game in the background, so it stops and picks up again with the page
document.addEventListener('visibilitychange', () => {
  const a = AU.trackEl; if (!a || !TRK.name) return;
  try { if (document.hidden) a.pause(); else if (AU.musicMode === 'tracks') { const pr = a.play(); if (pr && pr.catch) pr.catch(() => { }); } } catch (e) { /* nothing to resume */ }
});
const audioLive = () => !!AU.ctx && AU.ctx.state === 'running';
function setSound(on) { AU.sound = on; if (AU.ctx) AU.sfx.gain.setTargetAtTime(on ? 1 : 0, AU.ctx.currentTime, 0.05); }
// mode: 'tracks' plays the recorded soundtrack, 'gen' the generated music, 'off' neither
function setMusic(mode) {
  AU.musicMode = mode; AU.music = mode !== 'off';
  if (AU.ctx) AU.mus.gain.setTargetAtTime(AU.music ? 0.3 : 0, AU.ctx.currentTime, 0.3);
  if (mode !== 'tracks' && AU.trackEl && TRK.name) { TRK.name = ''; try { AU.trackEl.pause(); } catch (e) { /* already stopped */ } }
}

/* ---------- building blocks ---------- */
function burst(o) {                                          // a filtered slice of noise
  if (!audioLive() || !AU.sound) return;
  const c = AU.ctx, t = c.currentTime + (o.when || 0), dur = o.dur || 0.1;
  const s = c.createBufferSource(); s.buffer = AU.noise;
  const f = c.createBiquadFilter(); f.type = o.type || 'bandpass'; f.Q.value = o.q || 1;
  f.frequency.setValueAtTime(o.freq || 800, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime((o.gain || 0.3) * 2.6, t + (o.attack || 0.003)); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);   // filtered noise carries little energy, so it is boosted
  s.connect(f); f.connect(g); g.connect(AU.sfx);
  s.start(t, Math.random() * 1.5, dur + 0.05);
}
function blip(o) {                                           // a short pitched tone, optionally sliding
  if (!audioLive() || !AU.sound) return;
  const c = AU.ctx, t = c.currentTime + (o.when || 0), dur = o.dur || 0.12;
  const os = c.createOscillator(); os.type = o.type || 'sine';
  os.frequency.setValueAtTime(o.freq, t);
  if (o.to) os.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(o.gain || 0.15, t + (o.attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  os.connect(g); g.connect(AU.sfx);
  os.start(t); os.stop(t + dur + 0.03);
}
const jit = (v, a) => v * (1 - a + Math.random() * 2 * a);

/* ---------- materials ---------- */
const MAT = {
  stone: { freq: 1500, q: 1.1, dur: 0.07, gain: 0.34, low: 150 },
  dirt: { freq: 480, q: 0.8, dur: 0.09, gain: 0.34, low: 110 },
  sand: { freq: 2600, q: 0.5, dur: 0.11, gain: 0.2, low: 0 },
  gravel: { freq: 1900, q: 0.7, dur: 0.1, gain: 0.3, low: 120 },
  wood: { freq: 560, q: 4, dur: 0.08, gain: 0.4, low: 190 },
  leaf: { freq: 4200, q: 0.6, dur: 0.1, gain: 0.15, low: 0 },
  snow: { freq: 900, q: 0.5, dur: 0.11, gain: 0.22, low: 0 },
  glass: { freq: 5200, q: 6, dur: 0.12, gain: 0.2, low: 0, ring: 2400 },
  metal: { freq: 2800, q: 6, dur: 0.1, gain: 0.26, low: 0, ring: 880 }
};
const MAT_OF = {};
(function () {
  const set = (m, ...keys) => keys.forEach(k => { MAT_OF[B[k]] = m; });
  set('dirt', 'grass', 'dirt', 'snowgrass'); set('sand', 'sand'); set('gravel', 'gravel'); set('snow', 'snow');
  set('wood', 'log', 'pinelog', 'planks', 'table', 'chest', 'batbox', 'torch', 'deadbush');
  set('leaf', 'leaves', 'pineleaves', 'tallgrass', 'flower_red', 'flower_yellow');
  set('glass', 'glass', 'ice', 'lamp'); set('metal', 'casing', 'generator', 'solar', 'cable', 'macerator', 'efurnace', 'quarry');
})();
const matOf = id => MAT[MAT_OF[id] || 'stone'];

/* ---------- effects ---------- */
const SFX = {
  dig(id, vol) { const m = matOf(id), v = vol || 1; burst({ freq: jit(m.freq, 0.12), q: m.q, dur: m.dur, gain: m.gain * 0.75 * v }); if (m.ring) blip({ freq: jit(m.ring, 0.05), dur: 0.08, gain: 0.05 * v, type: 'triangle' }); },
  step(id) { const m = matOf(id); burst({ freq: jit(m.freq * 0.8, 0.18), q: m.q, dur: m.dur * 0.8, gain: m.gain * 0.5 }); },
  break(id, vol) {
    const m = matOf(id), v = vol || 1;
    burst({ freq: jit(m.freq, 0.1), q: m.q, dur: m.dur * 2.4, gain: m.gain * 1.1 * v });
    burst({ freq: jit(m.freq * 0.6, 0.1), q: m.q, dur: m.dur * 1.6, gain: m.gain * 0.7 * v, when: 0.04 });
    if (m.low) blip({ freq: m.low, to: m.low * 0.5, dur: 0.14, gain: 0.26 * v });
    if (m.ring) { blip({ freq: jit(m.ring, 0.04), dur: 0.22, gain: 0.09 * v, type: 'triangle' }); blip({ freq: jit(m.ring * 1.5, 0.04), dur: 0.16, gain: 0.06 * v, type: 'triangle', when: 0.03 }); }
  },
  place(id) { const m = matOf(id); blip({ freq: 170, to: 90, dur: 0.09, gain: 0.3 }); burst({ freq: jit(m.freq * 0.7, 0.1), q: m.q, dur: m.dur, gain: m.gain * 0.5 }); },
  pickup() { blip({ freq: jit(700, 0.08), to: 1050, dur: 0.09, gain: 0.1 }); },
  craft() { blip({ freq: 523, dur: 0.1, gain: 0.12, type: 'triangle' }); blip({ freq: 784, dur: 0.14, gain: 0.12, type: 'triangle', when: 0.08 }); },
  deny() { blip({ freq: 190, to: 150, dur: 0.1, gain: 0.1, type: 'square' }); },
  hurt() { blip({ freq: 190, to: 70, dur: 0.24, gain: 0.3, type: 'sawtooth' }); burst({ freq: 300, q: 0.7, dur: 0.16, gain: 0.25 }); },
  eat() { for (let i = 0; i < 3; i++) burst({ freq: jit(1300, 0.2), q: 2, dur: 0.07, gain: 0.22, when: i * 0.13 }); },
  land(speed) { const v = Math.min(1, speed / 16); blip({ freq: 120, to: 55, dur: 0.12, gain: 0.12 + 0.3 * v }); burst({ freq: 400, q: 0.6, dur: 0.1, gain: 0.1 + 0.2 * v }); },
  splash() { burst({ type: 'lowpass', freq: 2600, to: 320, q: 0.8, dur: 0.45, gain: 0.16, attack: 0.01 }); burst({ freq: 3200, q: 0.5, dur: 0.25, gain: 0.06, when: 0.05 }); },
  mobHop(v) { blip({ freq: jit(250, 0.1), to: 120, dur: 0.13, gain: 0.14 * v }); burst({ freq: 700, q: 1.5, dur: 0.07, gain: 0.08 * v }); },
  mobHit() { blip({ freq: 320, to: 90, dur: 0.11, gain: 0.18, type: 'square' }); burst({ freq: 900, q: 1, dur: 0.09, gain: 0.25 }); },
  mobDie() { blip({ freq: 420, to: 55, dur: 0.34, gain: 0.2, type: 'triangle' }); burst({ type: 'lowpass', freq: 1800, to: 200, dur: 0.3, gain: 0.2 }); },
  ui() { blip({ freq: 1250, dur: 0.025, gain: 0.05, type: 'triangle' }); },
  open() { blip({ freq: 440, to: 660, dur: 0.07, gain: 0.07, type: 'triangle' }); },
  close() { blip({ freq: 620, to: 400, dur: 0.07, gain: 0.07, type: 'triangle' }); },
  slot() { burst({ freq: 2400, q: 2, dur: 0.035, gain: 0.12 }); },
  drill(v) { burst({ freq: jit(2600, 0.1), q: 5, dur: 0.09, gain: 0.14 * v }); blip({ freq: 95, to: 60, dur: 0.1, gain: 0.25 * v }); },
  crackle(v) { burst({ type: 'highpass', freq: jit(2600, 0.3), dur: 0.025 + Math.random() * 0.03, gain: (0.05 + Math.random() * 0.12) * v }); },
  drip() {
    if (!audioLive() || !AU.sound) return;
    const c = AU.ctx, t = c.currentTime, os = c.createOscillator(), g = c.createGain(), f = jit(1500, 0.25);
    os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.09);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0006, t + 0.12);
    os.connect(g); g.connect(AU.verb); g.connect(AU.sfx); os.start(t); os.stop(t + 0.15);
  }
};

/* ---------- music: slow generated ambient pieces with gaps of quiet between them ---------- */
const CHORDS = {                                                 // pad voicing, then the notes a melody may use (MIDI numbers)
  D: [[38, 50, 57, 62, 66], [62, 64, 66, 69, 71, 74, 76, 78, 81]],
  G: [[43, 55, 59, 62, 66], [62, 66, 67, 69, 71, 74, 78, 79]],
  Bm: [[47, 54, 59, 62, 66], [59, 62, 64, 66, 69, 71, 74, 78]],
  A: [[45, 52, 57, 61, 64], [61, 64, 66, 69, 73, 76, 78]],
  Em: [[40, 52, 59, 62, 67], [64, 67, 69, 71, 74, 76, 79]],
  Fsm: [[42, 54, 57, 61, 64], [61, 64, 66, 69, 73, 76]]
};
const MOODS = {
  day: { chords: ['D', 'G', 'Bm', 'A', 'Em', 'G'], density: 0.36, pad: 0.05, bright: 2600 },
  night: { chords: ['Bm', 'G', 'Em', 'Fsm', 'D'], density: 0.26, pad: 0.055, bright: 1700 },
  cave: { chords: ['Bm', 'Em', 'Fsm'], density: 0.1, pad: 0.06, bright: 1100 }
};
const MUS = { nextBar: 0, barsLeft: 0, restUntil: 0, last: 69, chord: 'D', bar: 6.4 };
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function padNote(midi, t, dur, gain, bright) {
  const c = AU.ctx, g = c.createGain(), f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = bright * 0.42;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 2.4); g.gain.setValueAtTime(gain, t + dur - 1); g.gain.linearRampToValueAtTime(0.0001, t + dur + 3);
  for (const det of [-5, 6]) { const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(midi); o.detune.value = det; o.connect(f); o.start(t); o.stop(t + dur + 3.1); }
  f.connect(g); g.connect(AU.musIn);
}
function pluck(midi, t, gain, bright) {
  const c = AU.ctx, g = c.createGain(), f = c.createBiquadFilter(), fr = mtof(midi);
  f.type = 'lowpass'; f.frequency.setValueAtTime(bright, t); f.frequency.exponentialRampToValueAtTime(500, t + 2.2);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + 3);
  const a = c.createOscillator(); a.type = 'triangle'; a.frequency.value = fr;
  const b = c.createOscillator(); b.type = 'sine'; b.frequency.value = fr * 2.005; const bg = c.createGain(); bg.gain.value = 0.22;
  a.connect(f); b.connect(bg); bg.connect(f); f.connect(g); g.connect(AU.musIn);
  a.start(t); b.start(t); a.stop(t + 3.1); b.stop(t + 3.1);
}
function scheduleBar(t, moodName) {
  const m = MOODS[moodName], pool = m.chords;
  // wander: mostly step to a neighbouring chord in the list, sometimes jump
  let i = pool.indexOf(MUS.chord); if (i < 0) i = 0;
  i = Math.random() < 0.7 ? (i + 1) % pool.length : Math.floor(Math.random() * pool.length);
  MUS.chord = pool[i];
  const ch = CHORDS[MUS.chord], bar = MUS.bar;
  ch[0].forEach((n, k) => padNote(n, t, bar, m.pad * (k === 0 ? 1.5 : 1), m.bright));
  const notes = ch[1];
  for (let s = 0; s < 8; s++) {
    if (Math.random() > m.density) continue;
    // prefer a note near the last one, so lines move by step more than by leap
    let best = notes[0], bs = 1e9;
    for (const n of notes) { const sc = Math.abs(n - MUS.last) + Math.random() * 7; if (sc < bs && n !== MUS.last) { bs = sc; best = n; } }
    MUS.last = best;
    const when = t + s * bar / 8 + (Math.random() - 0.5) * 0.06;
    pluck(best, when, 0.11 + Math.random() * 0.07, m.bright);
    if (Math.random() < 0.16) pluck(best + (notes.includes(best + 7) ? 7 : 12), when + 0.02, 0.06, m.bright);
  }
}
/* recorded soundtrack: tracks from the Terasology soundtrack by Chris Köbke, see CREDITS.md */
const TRACKS = { day: ['PeacefulWorld', 'ShootingStars', 'Heaven', 'Snowflakes'], night: ['NightTheme', 'Snowflakes', 'Heaven'] };
const TRK = { name: '', last: '', restUntil: 0, fails: 0, failed: false };
const trackTitle = n => n.replace(/([a-z])([A-Z])/g, '$1 $2');
function trackFailed() { TRK.name = ''; if (++TRK.fails >= 2) TRK.failed = true; if (AU.ctx) TRK.restUntil = AU.ctx.currentTime + 15; }   // offline, most likely: the generated music takes over
function startTrack(mood) {
  const pool = TRACKS[mood] || TRACKS.day, pick = pool.filter(n => n !== TRK.last), name = pick[Math.floor(Math.random() * pick.length)];
  TRK.name = name; TRK.last = name;
  const a = AU.trackEl;
  try {
    a.src = 'music/' + name + '.mp3';
    const pr = a.play();
    if (pr && pr.then) pr.then(() => { TRK.fails = 0; if (typeof toast === 'function') toast('♪ ' + trackTitle(name) + ' · Chris Köbke'); }, trackFailed);
  } catch (e) { trackFailed(); }
}
/* called every frame. st: { wind 0..1, cave bool, under bool, hum 0..1, fire 0..1, mood 'day'|'night'|'cave' } */
let dripT = 6;
function audioFrame(dt, st) {
  if (!audioLive()) return;
  const c = AU.ctx, now = c.currentTime;
  AU.wind.gain.setTargetAtTime(AU.sound ? st.wind * (0.05 + 0.03 * Math.sin(now * 0.31) + 0.02 * Math.sin(now * 0.83)) : 0, now, 0.6);
  AU.windF.frequency.setTargetAtTime(360 + 260 * st.wind + 80 * Math.sin(now * 0.17), now, 0.8);
  AU.hum.gain.setTargetAtTime(st.hum * 0.05, now, 0.25);
  AU.lp.frequency.setTargetAtTime(st.under ? 520 : 20000, now, 0.08);
  AU.caveSend.gain.setTargetAtTime(st.cave ? 0.5 : 0.06, now, 0.5);
  if (st.fire > 0 && Math.random() < dt * 9 * st.fire) SFX.crackle(st.fire);
  if (st.cave) { dripT -= dt; if (dripT <= 0) { dripT = 3 + Math.random() * 9; SFX.drip(); } }
  if (!AU.music) return;
  if (AU.musicMode === 'tracks' && AU.trackEl && !TRK.failed) {
    if (TRK.name) return;                                      // a track is playing
    if (st.mood !== 'cave') { if (now >= TRK.restUntil) startTrack(st.mood); return; }   // quiet between tracks
  }                                                            // underground, and when tracks cannot load, the generated music plays
  if (MUS.nextBar < now - 1) MUS.nextBar = now + 0.2;          // the page was in the background
  while (MUS.nextBar < now + 0.6) {
    if (now >= MUS.restUntil) {
      if (MUS.barsLeft <= 0) MUS.barsLeft = 9 + Math.floor(Math.random() * 6);
      scheduleBar(MUS.nextBar, st.mood);
      if (--MUS.barsLeft <= 0) MUS.restUntil = MUS.nextBar + MUS.bar + 35 + Math.random() * 45;
    }
    MUS.nextBar += MUS.bar;
  }
}
