// Spoken lines through the device's own speech voices, with a queue that can never stall. Every line is also a `say` event, so it is subtitled.
const FEMALE = /\b(woman|girl|lady|mum|mother|sister|her|wife|queen|priya|aunt|nan|altos|daughter|nurse|she|granny|pam)\b/i, YOUNG = /\b(child|children|boy|girl|toddler|school(boy|girl)|student|kid|baby)\b/i, OLD = /\b(old|older|elderly|pensioner|nan|grand\w*|retired)\b/i, SILENT = /^(you\b|swan|stag|greyhound|dog|card reader$)/i;
const FN = /martha|kate|serena|stephanie|fiona|moira|karen|tessa|samantha|catherine|libby|sonia|hazel|susan|female|matilda|zoe|ava|allison|nicky/i, MN = /daniel|arthur|oliver|jamie|malcolm|gordon|lee|rishi|ryan|thomas|george|\bmale|aaron|fred\b|tom\b|alex/i, JUNK = /eloquence|\b(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|grandma|grandpa|flo|eddy|reed|rocko|sandy|shelley|junior|kathy|ralph)\b/i;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const readTime = t => Math.max(1.4, .55 + String(t).length * .066);
export function createVoice(ctx, hooks) {                              // hooks: chime(kind) -> seconds of lead-in, duck(on, kind), done(kind), volume()
  const S = globalThis.speechSynthesis, U = globalThis.SpeechSynthesisUtterance; let list = [], cur = null, q = [], misses = 0, deadUntil = 0, on = false, t = 0; const cast = new Map(), said = new Map();
  const scan = () => { try { const v = (S?.getVoices() || []).filter(v => /^en/i.test(v.lang) && !JUNK.test(v.name)), gb = v.filter(v => /GB|UK/i.test(v.lang)), nr = v.filter(v => /IE|AU|ZA|IN|NZ|scot/i.test(v.lang)); list = gb.length ? [...gb, ...nr] : v; cast.clear(); } catch { list = []; } };
  if (S) { scan(); try { S.addEventListener('voiceschanged', scan); } catch { S.onvoiceschanged = scan; } }
  const rank = v => (/enhanced|premium|natural|siri/i.test(v.name) ? 2 : 0) + (/GB|UK/i.test(v.lang) ? 1 : 0);
  function pick(who, kind) {
    const k = kind + '|' + who; if (cast.has(k)) return cast.get(k); const h = hash(who || kind), f = kind === 'announce' ? false : kind === 'control' ? true : FEMALE.test(who) || !/\b(man|boy|dad|father|king|his|klaus|derek|sir|he|husband|priest|vicar)\b/i.test(who) && h % 2 === 0;
    const m = list.filter(v => (f ? FN : MN).test(v.name) && !(f ? MN : FN).test(v.name)).sort((a, b) => rank(b) - rank(a)), pool = m.length ? m : list;
    const r = ((h >>> 8) % 100) / 100, c = { voice: null, pitch: 1, rate: 1, vol: 1 };
    if (kind === 'announce') Object.assign(c, { voice: pool[0], pitch: .96, rate: .94 });          // a calm man: deliberately nothing like the real buses
    else if (kind === 'control') Object.assign(c, { voice: pool[0], pitch: .92, rate: 1.06, vol: .9 });
    else Object.assign(c, { voice: pool[(h >>> 3) % Math.max(1, pool.length)], pitch: (YOUNG.test(who) ? 1.45 : OLD.test(who) ? .82 : .86) + r * .3, rate: (OLD.test(who) ? .88 : YOUNG.test(who) ? 1.08 : .98) + ((h >>> 16) % 100) / 100 * .14, vol: .85 });
    if (c.voice === undefined) c.voice = null; cast.set(k, c); return c;
  }
  const order = { control: 2, announce: 1, passenger: 0 };
  function say(text, who = 'Announcement', kind, opt = {}) {
    text = String(text || '').trim(); if (!text) return; kind ||= /control/i.test(who) ? 'control' : /announce/i.test(who) ? 'announce' : 'passenger';
    const last = said.get(text); if (last !== undefined && t - last < 6) return; said.set(text, t); if (said.size > 40) said.delete(said.keys().next().value);
    const e = { text, who, kind, quiet: !!opt.shown, dur: opt.dur, born: t }; let i = q.length; while (i > 0 && order[q[i - 1].kind] < order[kind]) i--; q.splice(i, 0, e);
    while (q.length > 5) { const k = q.findIndex(x => x.kind === 'passenger' && x.quiet); const [x] = q.splice(k < 0 ? q.length - 1 : k, 1); show(x); }
  }
  function show(e) { if (!e.quiet) { e.quiet = true; ctx.emit('say', { who: e.who, text: e.text, kind: e.kind, dur: e.dur || readTime(e.text), voiced: true }); } }
  function finish() { if (!cur) return; const c = cur; cur = null; if (c.u) c.u.onend = c.u.onerror = c.u.onstart = null; hooks.done(c.kind); if (!q.length) hooks.duck(false); }
  function begin(e) {
    cur = e; e.at = t; show(e); const lead = hooks.chime(e.kind, e) || 0, est = readTime(e.text); e.go = t + lead; e.until = t + lead + est; hooks.duck(true, e.kind);
    e.mute = !S || !U || !on || t < deadUntil || hooks.volume() <= .01 || e.kind === 'passenger' && SILENT.test(e.who) || !/[a-z]/i.test(e.text);
  }
  function speak(e) {
    e.spoke = true; if (e.mute) return;
    try {
      const u = e.u = new U(e.text.replace(/\bR68\b/g, 'R 68').replace(/[*_]/g, '')), c = pick(e.who, e.kind); if (c.voice) { u.voice = c.voice; u.lang = c.voice.lang; } else u.lang = 'en-GB';
      u.pitch = c.pitch; u.rate = c.rate; u.volume = Math.min(1, c.vol * hooks.volume()); e.until = t + readTime(e.text) * 1.7 + 3; e.startBy = t + 2.5;
      u.onstart = () => { misses = 0; e.startBy = 1e9; }; u.onend = () => { if (cur === e) finish(); }; u.onerror = () => { if (cur === e) { e.mute = true; e.u = null; e.until = Math.max(e.at + 1.2, e.go + readTime(e.text)); } };
      if (S.paused) S.resume(); S.speak(u);
    } catch { e.mute = true; }
  }
  return {
    say, pick, get busy() { return !!cur; }, get queue() { return q.length; }, get voices() { return list.length; },
    unlock() { if (on || !S || !U) { on = true; return; } on = true; try { scan(); const u = new U(' '); u.volume = 0; S.speak(u); } catch {} },
    hush() { for (const e of q) if (e.kind !== 'passenger') show(e); q = []; if (cur) { try { S?.cancel(); } catch {} finish(); } },
    update(dt) {
      t += dt;
      if (cur) {
        if (!cur.spoke && t >= cur.go) speak(cur);
        if (cur.spoke && !cur.mute && t > cur.startBy) { cur.mute = true; if (++misses >= 3) { deadUntil = t + 60; misses = 0; } try { S.cancel(); } catch {} if (cur) cur.until = Math.max(t, cur.go + readTime(cur.text)); }   // no voice came: the subtitle stands alone
        if (cur && t > cur.until) { if (cur.u && !cur.mute) try { S.cancel(); } catch {} finish(); }
      }
      while (!cur && q.length) { const e = q.shift(); if (e.kind === 'passenger' && e.quiet && t - e.born > 4.5) continue; begin(e); }
    },
  };
}
