// All sound. Loads the packs, wakes the audio on the first touch, turns events into sounds, reads out stops and lines. The desk itself is mix.js.
import { Bank } from './bank.js';
import { createMix } from './mix.js';
import { createVoice, readTime } from './voice.js';
import { spoken } from './places.js';
export async function create(ctx) {
  const R = Math.random, quiet = ctx.q?.has?.('shot') && !ctx.q.has('sound'), AC = globalThis.AudioContext || globalThis.webkitAudioContext; let ac = null, bank = null, mix = null, tag = null, awake = false, hidden = false, stuck = 0, lastNow = -1;
  if (AC && !quiet) try {
    try { ac = new AC({ latencyHint: 'interactive' }); } catch { ac = new AC(); }
    bank = new Bank(ac); mix = createMix(ctx, ac, bank);
    const get = (u, n = 0) => bank.load(u).catch(e => n < 3 ? new Promise(r => setTimeout(r, 1500 * (n + 1))).then(() => get(u, n + 1)) : ctx.warn('sound pack', e));
    const all = () => get('assets/audio/bus.pack').then(() => { for (const n of ['impact', 'world']) if (ctx.later) ctx.later(n + ' sounds', () => get(`assets/audio/${n}.pack`)); else get(`assets/audio/${n}.pack`); }); if (ctx.ready) ctx.on('loaded', all); else all();   // nobody can hear anything behind the loading screen: the pictures go first, then the bus itself, and the street while driving
  } catch (e) { ctx.warn('audio', e); ac = mix = null; }
  const play = (n, o) => { try { return mix ? mix.play(n, o) : null; } catch (e) { ctx.warn('play', e); return null; } }, live = () => ctx.phase === 'drive';

  // ---- voice
  let vol = 1; const voice = createVoice(ctx, {
    volume: () => hidden || ctx.phase === 'paused' ? 0 : vol,
    chime(kind) { if (kind === 'announce') { play('chime', { to: 'cab', g: .5, must: 1 }); return 1.15; } if (kind === 'control') { play('squelch', { to: 'cab', g: .4, must: 1 }); return .28; } return 0; },
    duck(on, kind) { mix && mix.duck(on ? kind === 'passenger' ? .62 : .42 : 1); }, done(kind) { if (kind === 'control') play('squelch', { to: 'cab', g: .25, rate: 1.15 }); },
  });
  const say = (text, who = 'Announcement', kind, opt) => { try { voice.say(text, who, kind, opt); } catch (e) { ctx.warn('say', e); } };

  // ---- waking up, and staying awake through calls, lock screens and tab switches
  function silentTag() {                                              // a looping silent element moves iOS out of the ringer channel, so the mute switch does not silence the game
    if (tag || typeof document === 'undefined') return; const n = 8000, b = new Uint8Array(44 + n), d = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); }; w(0, 'RIFF'); d.setUint32(4, 36 + n, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, n, true); b.fill(128, 44);
    tag = document.createElement('audio'); tag.setAttribute('playsinline', ''); tag.setAttribute('x-webkit-airplay', 'deny'); tag.disableRemotePlayback = true; tag.loop = true; tag.preload = 'auto'; tag.src = URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function wake() {
    if (!ac || hidden) return; if (ac.state !== 'running') { try { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); } catch {} } if (tag && tag.paused) { const p = tag.play(); if (p && p.catch) p.catch(() => {}); }
  }
  function unlock() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; else if (/iP(hone|ad|od)|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) silentTag(); } catch {}
    wake(); if (!ac || awake) { if (!awake) voice.unlock(); awake = true; return; } awake = true;
    try { const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, ac.sampleRate); s.connect(ac.destination); s.start(); } catch {} voice.unlock();
  }
  if (typeof document !== 'undefined' && !quiet) {
    for (const t of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) addEventListener(t, () => { if (!awake) unlock(); else if (ac && ac.state !== 'running') wake(); }, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (hidden) { voice.hush(); tag && tag.pause(); ac && ac.state === 'running' && ac.suspend().catch(() => {}); } else if (awake) { wake(); setTimeout(wake, 400); setTimeout(wake, 1500); } });
    addEventListener('pageshow', () => { hidden = false; if (awake) wake(); }); if (ac) ac.onstatechange = () => { if (awake && !hidden && ac.state !== 'running' && ac.state !== 'closed') setTimeout(wake, 250); };
    // menus: a small tick when the highlight moves, a soft note on a press
    const ui = document.getElementById('ui'); if (ui && globalThis.MutationObserver) { let f = null, first = true; new MutationObserver(l => { if (live()) return; for (const m of l) { const e = m.target; if (e !== f && e.classList && e.classList.contains('focus')) { f = e; if (!first) blip('uiMove'); first = false; } } }).observe(ui, { subtree: true, attributes: true, attributeFilter: ['class'] }); ui.addEventListener('click', e => { if (!live() && e.target.closest && e.target.closest('button,[data-f],[role=button]')) blip('uiOk'); }, true); }
  }
  let blipAt = 0; const blip = (n, g = .7) => { const t = performance.now(); if (t - blipAt < 55) return; blipAt = t; play(n, { to: 'ui', g, must: 1 }); };

  // ---- settings: sliders run 0..10
  function levels(s = ctx.settings || {}) { const f = (v, d) => Math.min(1.7, (Math.max(0, v ?? d) / d) ** 1.3); vol = Math.min(1, (s.voices ?? 8) / 8) * Math.min(1, (s.volume ?? 8) / 8) ** .7; mix && mix.setVolumes({ volume: f(s.volume, 8), engine: f(s.engine, 7), ambience: f(s.ambience, 7), music: f(s.music, 7) }); }
  levels(); ctx.on('settings', s => levels(s));

  // ---- events
  const later = []; let clock = 0; const after = (d, f) => later.push([clock + d, f]), every = {}, once = (k, gap) => { if (clock - (every[k] ?? -99) < gap) return false; every[k] = clock; return true; };
  const inside = () => ctx.state.bus.cam !== 'chase' && ctx.state.bus.cam !== 'road';
  const steps = (n, g, gap, o = {}) => { let t = o.in || 0; for (let i = 0; i < n; i++) { play('step', { to: o.to || 'body', g: g * (.7 + .3 * R()) * (o.grow ? .35 + .65 * i / n : 1), vary: .14, in: t }); t += gap * (.9 + .2 * R()); } };
  const on = (t, f) => ctx.on(t, d => { if (ctx.phase === 'paused' || ctx.phase === 'boot') return; f(d || {}); });
  on('bell', () => play('bell', { to: 'cab', g: .5, must: 1 }));
  on('passenger:board', d => { const p = d.person || {}, no = p.declined || p.fare === false || p.card === 'declined' || p.tap === 'no'; steps(3, .26, .34); play(no ? 'tapNo' : 'tapOk', { to: 'cab', g: .30, in: .3, pan: -.35 }); });
  on('passenger:alight', () => steps(4, .24, .3)); on('runner', () => steps(12, .5, .27, { grow: true }));
  /* What was hit decides the layers, how hard decides how many. Heavy things are judged by impulse (kg m/s), light ones by speed. */
  const HIT = [['person', /person|people|child/i], ['mirror', /mirror/i], ['bike', /bi(ke|cycle)|cycl|moped|scooter|trolley/i], ['car', /car|van|lorry|truck|bus(?!.?(stop|flag))|taxi|coach|tipper|vehicle|drive|parked|bay|turn|road/i], ['hedge', /hedge|bush|shrub|plant|flower/i], ['fence', /fence|gate|barrier|crate|bench|board/i], ['bin', /bin|cabinet|box(?!.*pillar)|cone|works|skip/i], ['bollard', /bollard|beacon/i], ['sign', /sign|flag|pole|post|lamp|rail|shelter|signal|light/i]];
  const kindOf = k => /pillar|post ?box|cone/i.test(k) ? /cone/i.test(k) ? 'bollard' : 'wall' : (HIT.find(h => h[1].test(k)) || ['wall'])[0];
  on('collision', d => {
    const k = kindOf(d.kind || ''), v = Math.abs(d.speed || 1), heavy = k === 'car' || k === 'wall', s = Math.min(1, heavy && d.impulse > 0 ? Math.sqrt(d.impulse / (k === 'wall' ? 30000 : 9000)) : v / 6.5), pan = mix && d.x !== undefined ? mix.side(d.x, d.y) : 0, g = .25 + .75 * s;
    if (k !== 'person' && !once('hit' + k, .18)) return; const p = (n, o) => play(n, { pan, vary: .08, must: 1, ...o });
    if (k === 'person') { p('thump0', { g: .28 }); mix && mix.gasp(1); return; }
    if (k === 'car') { p(s > .45 ? 'crunch1' : 'crunch0', { g }); if (s > .3) p('glass', { g: .16 + .45 * s, in: .06 + .05 * R() }); if (s > .75) p('crunch0', { g: .5 * s, in: .16, rate: .85 }); if (!d.obstacle?.parked && once('hoot', 6) && R() < .55) play('honk', { to: 'town', g: .4, in: 1, pan, vary: .1 }); }
    else if (k === 'wall') { p('wall', { g }); if (s > .4) p('crunch0', { g: .55 * s, in: .02, rate: .9 }); if (s > .7) p('glass', { g: .3 * s, in: .1 }); }
    else if (k === 'bike') { p('sign', { g: .5 * g, rate: 1.35 }); p('bin', { g: .3 * g, rate: 1.5, in: .08 }); }
    else p(k, { g: g * { mirror: .8, bin: .85, sign: .7, bollard: .8, hedge: .75, fence: .8 }[k], rate: 1.08 - .16 * s });
    if (k === 'sign' && s > .5) p('bollard', { g: .4 * s });
    if (heavy || s > .6 && k !== 'hedge') play('thump1', { g: .5 * s, in: .03 }); if (s > .3 && k !== 'hedge') { play('rattle2', { to: 'cab', g: .5 * s, in: .08 }); if (heavy) mix && mix.gasp(s); }
  });
  on('jolt', d => { const s = Math.min(1, d.strength || .5), pan = mix && d.x !== undefined ? mix.side(d.x, d.y) : 0; play('crunch1', { pan, vary: .08, must: 1, g: .3 + .6 * s }); play('thump1', { g: .5 * s, in: .03 }); if (s > .3) { play('rattle2', { to: 'cab', g: .5 * s, in: .08 }); mix && mix.gasp(s); } });   // what we were pushing has run up against something
  on('scrape', d => mix && mix.scrape(d)); ctx.on('alarm', d => d && mix && mix.alarm(d)); on('reverse', () => play('click', { to: 'cab', g: .5 })); ctx.on('bus:placed', () => mix && mix.clear());
  on('kerb', d => { const s = Math.min(1, .35 + (d.speed || 1) / 6); play('kerb', { g: s, vary: .08, must: 1 }); play('rattle' + (R() * 4 | 0), { to: 'cab', g: .4 * s, in: .06 }); });
  on('harsh', d => { const g = Math.min(1, (d.g || .3) / .5); mix && mix.gasp(.35 + .4 * g); play('rattle' + (R() * 4 | 0), { to: 'cab', g: .45 * g }); play('creak' + (R() * 3 | 0), { to: 'cab', g: .25 * g, in: .1 }); if (d.type === 'brake' && g > .75) play('squeal', { g: .30 * g * (1 - .7 * (ctx.state.env.wet || 0)) }); if (d.type === 'corner') play('thump1', { g: .35 * g, in: .15 }); });
  on('redlight', () => { play('dash', { to: 'cab', g: .3 }); if (once('hoot', 8)) play('honk', { to: 'town', g: .42, in: .7, pan: R() - .5, vary: .08 }); }); on('overspeed', () => { if (once('over', 6)) play('dash', { to: 'cab', g: .24 }); });
  on('offroute', d => { if (d.on !== false && once('off', 5)) play('squelch', { to: 'cab', g: .35 }); }); on('stop:missed', () => { mix && mix.gasp(.8); play('bell', { to: 'cab', g: .4, in: .4 }); play('bell', { to: 'cab', g: .4, in: .75 }); });
  on('stop:arrive', () => { play('creak1', { to: 'cab', g: .10 }); }); on('doors:open', () => mix && mix.gasp(.12)); on('doors:closed', () => play('thump1', { g: .16 }));
  on('score', d => { if (live() && !ctx.state.watch && Math.abs(d.delta || 0) >= 5 && once('score', 1.2)) play(d.tone === 'bad' ? 'bad' : 'good', { to: 'ui', g: d.tone === 'bad' ? .22 : .17 }); });
  on('recover', () => play('uiBack', { to: 'ui', g: .6 })); on('toast', () => { if (once('toast', .8)) play('uiMove', { to: 'ui', g: .6 }); }); on('dialog', () => play('uiOk', { to: 'ui', g: .4 })); on('dialog:choice', () => play('uiMove', { to: 'ui', g: .8 }));
  on('button', d => { if (live() && /^(up|down|LB|RB|X)$/.test(d.name)) play('click', { to: 'cab', g: .4 }); });
  const SFX = {
    parakeets() { for (let i = 0; i < 9; i++) play('parakeet' + (i % 3), { to: inside() ? 'cab' : 'town', g: .30 + .15 * R(), vary: .12, in: i * .34 + R() * .25, pan: R() * 1.6 - .8 }); }, stag: () => play('stag', { to: 'town', g: 1, must: 1 }), choir: () => play('choir', { to: 'cab', g: .6, must: 1 }), rugby: () => play('rugby', { to: 'town', g: .8, must: 1 }),
    bark: () => { play('dog', { to: 'cab', g: .5, vary: .06, must: 1 }); play('dog', { to: 'cab', g: .4, in: 1.4, vary: .08 }); }, bellspam() { let t = 0; for (let i = 0; i < 9; i++) { play('bell', { to: 'cab', g: .42, in: t, must: 1 }); t += .16 + R() * .22; } }, honk: () => play('honk', { to: 'town', g: .7, must: 1 }),
  };
  /* Beds and calls are decoded on demand, so a first call may find nothing yet: decode, then play. */
  const NEED = { stag: ['stag'], choir: ['choir'], rugby: ['rugby'], honk: ['honk'] };
  on('sfx', async d => { const f = SFX[d.name]; if (!f || !bank) return; for (const k of NEED[d.name] || []) await bank.need(k); f(); });

  // lines: the script and control emit `say`, the HUD writes them, we speak them
  ctx.on('say', d => { if (d && d.text && !d.voiced && ctx.phase !== 'paused') say(d.text, d.who || 'Passenger', d.kind || 'passenger', { shown: true, dur: d.dur }); });
  on('dialog', d => { if (d.text) say(d.text, d.who || 'Passenger', 'passenger', { shown: true }); });

  // stops
  let told = '', close = -1; const shift = () => ctx.state.shift, stopOf = i => { const s = shift(); return s && ctx.data.routes[s.route]?.stops[i]; };
  const announce = t => { if (api.announcements && t !== told) { told = t; say(t, 'Announcement', 'announce'); } };
  on('shift:start', () => { told = ''; close = -1; play('good', { to: 'ui', g: .5 }); after(9, () => { const s = shift(), r = s && ctx.data.routes[s.route]; if (r && live()) announce(`${r.route}, to ${spoken(stopOf(s.to)?.name || r.to)}`); }); });
  on('stop:depart', d => { const s = shift(); if (!s) return; const i = (d.stop ?? s.next - 1) + 1; after(4.5, () => { const st = stopOf(i); if (st && live()) announce(i === s.to ? `The next stop is the last on this bus. ${spoken(st.name)}` : `Next stop, ${spoken(st.name)}`); }); });
  function nearStop() { const s = shift(), b = ctx.state.bus; if (!s || !live() || s.next === close) return; const st = stopOf(s.next); if (!st) return; const d = st.s - b.s; if (d < 75 && d > 8 && b.v > 1.5) { close = s.next; announce(s.next === s.to ? `${spoken(st.name)}. This bus finishes here. Thank you for riding with Riverside` : spoken(st.name)); } }
  on('shift:end', () => { voice.hush(); play('good', { to: 'ui', g: .8 }); });
  ctx.on('phase', d => { const p = d && d.phase || ctx.phase; if (p === 'paused') { voice.hush(); play('uiBack', { to: 'ui', g: .6 }); } if (p === 'title' || p === 'menu') { later.length = 0; voice.hush(); } });

  function update(dt) {
    if (ctx.phase !== 'paused') clock += dt; for (let i = later.length - 1; i >= 0; i--) if (later[i][0] <= clock) { const f = later.splice(i, 1)[0][1]; f(); }
    nearStop(); voice.update(dt); if (!mix || !awake || hidden) return;
    mix.update(dt); if (ac.state === 'running') { stuck = ac.currentTime === lastNow ? stuck + dt : 0; lastNow = ac.currentTime; if (stuck > 2) { stuck = -3; ac.suspend().then(() => ac.resume()).catch(() => {}); } }   // iOS sometimes reports running with a stopped clock after a call
  }
  const api = { update, unlock, say, play, ui: n => blip({ move: 'uiMove', ok: 'uiOk', back: 'uiBack', good: 'good', bad: 'bad' }[n] || n), sfx: n => ctx.emit('sfx', { name: n }), announcements: true, readTime, hush: voice.hush, get busy() { return voice.busy; }, get context() { return ac; }, get voice() { return voice; }, mix };
  return api;
}
