/* Encounters, passengers' talk, control's radio and the shift report. Content lives in lines*.js; this file decides when it is heard.
   Emits: say {who,text,kind,dur}, mood/score {delta,reason}, time {delta s, + = lost}, sfx {name}, encounter {id,on}.
   ?enc=<id> forces an encounter at the first chance (dev). */
import { parseLines, parseChats, hash } from './lines.js';
import { ENCOUNTERS } from './lines_encounters.js';
import * as R from './lines_report.js';

const KEY = 'riverside.script', clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const split = r => { const i = r.indexOf('|'); return i < 0 ? ['Passenger', r.trim()] : [r.slice(0, i).trim(), r.slice(i + 1).trim()]; };
export const cleanName = n => (n || '').split(' / ')[0];

/* Which part of the map a stop belongs to. Names used twice in the area (Kings Road, Park Road...) take the area of the stop before. */
const AREA = [
  ['lab', /^National Physical/], ['stadium', /Twickenham Stadium|Tayben|Chudleigh|Heatham House/], ['fulwell', /Fulwell|Princes Road|Gloucester Road|Trafalgar Road|Sixth Cross/],
  ['lock', /Teddington Lock|^Manor Road$|Cambridge Road/], ['teddington', /Broad Street|Elmfield|Teddington Library|Teddington Memorial|Teddington Park|Grove Gardens|Kingston Lane|Marston|St Mark's Road|Fairfax Road|Shacklegate/],
  ['strawberry', /Mallard|Michelham|Strawberry|St Mary's University|Southfield|Popes Grotto/], ['twick', /York Street|Poulett|London Road \/ Twick|Heath Road|Twickenham Station|Twickenham Green|Prince Albert/],
  ['marble', /Lebanon|Orleans|Marble Hill|St Stephen|Cambridge Park|Cresswell/], ['kew', /Kew|Manor Circus|Sandycombe|Marksbury|Mortlake Road|Chalkers|Courtlands|Taylor Avenue|West Park|Manor Grove|Victoria Gate|^The Avenue|Pagoda|Lion Gate/],
  ['ham', /Petersham|Sudbrook|Sandy Lane|Ham Gate|Ham Parade|Ham Common|Nightingale|Robins Court|Compass|Dysart|Lock Road|Mariner|Ashburnham|Ham Street|Clifford|Northweald|Dukes Avenue|Barnfield|^Richmond Road/],
  ['richmond', /George Street|Richmond Station|Richmond Bus|Richmond Circus|Richmond Hill|Quadrant|Eton Street|Church Road$|Sheendale|Evelyn|Hill Rise|Vineyard|Dynevor|St Matthias|Marchmont|Cambrian|Sheen Road \/|St Mary's Grove/],
  ['sheen', /Lonsdale|Spinney|Washington|Newport|Red Lion|Ranelagh|Barnes|Queen'?s Ride|Priory|Priests|Richmond Park Road|Sheen|Berwyn|Graemesdyke|Thornton/],
  ['surbiton', /Tolworth|Surbiton|Princes Avenue|King Charles|Broomfield|Hollyfield|Browns|South Terrace|St Mark's Church|The Crescent|Maple/],
  ['court', /Hampton Court|Hampton Lodge/], ['hamptonhill', /Oxford Road|Parkside|Cross Street|Holly Road/], ['hampton', /Uxbridge Road|Hampton|Park Close|Garrick|St Alban|Ormond|Hanworth Road|Windmill|Queens Road|Longford/],
  ['kingston', /Kingston|Tudor Drive|Tiffin|Durlston|Latchmere|Windsor Road|Eden Street|Brook Street|Cromwell|Kingsgate|Hampton Wick|Woffington|Lower Teddington|Gordon|Audric|Alexandra|Wyndham|Wingfield|Hollybush|Kelvedon|Brunswick|Manor Gate|Norbiton|St James|Guildhall/],
  ['whitton', /Kneller|Warren|Admiral|Whitton|Hounslow|Pownall|Grove Road|Treaty|Douglas/]];
const FIRST = [['kingston', /Hampton Wick/], ['kew', /^Kew/], ['sheen', /North Sheen/], ['fulwell', /^Fulwell/], ['surbiton', /Surbiton/], ['twick', /^London Road|Heath Road/]];
export function areasOf(stops) {
  let last = null; const out = stops.map(s => { const n = s.name, k = (/^(Kings Road|Park Road)$/.test(n) ? null : [...FIRST, ...AREA].find(a => a[1].test(n))) || null; if (k) last = k[0]; return k ? k[0] : last; });
  for (let i = out.length - 2; i >= 0; i--) out[i] ||= out[i + 1]; return out.map(a => a || 'teddington');
}

export async function create(ctx) {
  /* the cones of the road works event are the one thing on the script's list whose shader nothing else uses (tools/shader_sweep.mjs lists them) */
  if (ctx.rehearse && ctx.THREE) ctx.rehearse(() => { const T = ctx.THREE, g = new T.PlaneGeometry(.1, .1); g.setAttribute('color', new T.BufferAttribute(new Float32Array(12), 3)); const m = new T.InstancedMesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: .55 }), 1); m.setMatrixAt(0, new T.Matrix4()); m.castShadow = true; return m; });
  const LINES = parseLines(), CHATS = parseChats(), byTag = {}; for (const l of LINES) (byTag[l.tag] ||= []).push(l);
  const rand = ctx.rand || Math.random, bus = ctx.state.bus, env = ctx.state.env; let force = ctx.q && ctx.q.get && ctx.q.get('enc');
  const pickOf = a => a[Math.floor(rand() * a.length)];

  /* ---------- memory between shifts ---------- */
  const H = { n: 0, enc: {}, flags: {}, mail: [], seen: [] };
  try { const o = JSON.parse(globalThis.localStorage.getItem(KEY)); if (o && typeof o === 'object') { for (const k in H) if (o[k] && typeof o[k] === typeof H[k] && Array.isArray(o[k]) === Array.isArray(H[k])) H[k] = o[k]; } } catch (e) { /* private mode or first visit */ }
  const save = () => { if (ctx.state.shift?.watch) return; if (H.seen.length > 900) H.seen = H.seen.slice(-900); try { globalThis.localStorage.setItem(KEY, JSON.stringify(H)); } catch (e) { /* keep playing */ } };
  let used = new Set(), seen = new Map(H.seen.map((k, i) => [k, i]));
  /* Never twice in a run; between runs, whatever was heard longest ago. */
  function fresh(list) {
    const c = list.filter(l => !used.has(l.key)); if (!c.length) return null;
    const n = c.filter(l => !seen.has(l.key)); let l;
    if (n.length) l = pickOf(n); else { c.sort((a, b) => seen.get(a.key) - seen.get(b.key)); l = pickOf(c.slice(0, Math.max(1, c.length >> 2))); }
    used.add(l.key); H.seen.push(l.key); return l;
  }
  const pick = (...tags) => { for (const t of tags) { const l = byTag[t] && fresh(byTag[t]); if (l) return l; } return null; };

  /* ---------- state of this run ---------- */
  let run = null, tally = null;
  const S = () => ctx.state.shift, stops = () => run.route.stops;
  const fill = t => { const s = S(), r = run && run.route; return t.replaceAll('{route}', r ? r.route : 'bus').replaceAll('{next}', cleanName(r && s && r.stops[s.next] ? r.stops[s.next].name : 'the next stop')).replaceAll('{to}', cleanName(r ? r.to : 'the end')); };
  const newTally = () => ({ harsh: 0, red: 0, kerb: 0, missed: 0, speed: 0, collision: 0, off: 0, served: 0, runner: 0, boarded: 0, notes: [] });
  const isMatch = () => !!(S() && S().match), aboard = () => S() && S().aboard !== undefined ? S().aboard : 1;

  /* ---------- speech: one voice at a time ---------- */
  let queue = [], talkT = 0, quiet = 0, own = false;
  const durOf = t => clamp(1.5 + t.length * .056, 2.4, 7.6);
  function say(who, text, { pri = 0, kind, ttl = 6, delay = 0, once = false } = {}) {
    if (who === 'Control') kind = 'control';
    queue.push({ who, text: fill(text), kind: kind || 'passenger', pri, ttl, delay, once }); queue.sort((a, b) => b.pri - a.pri);
  }
  const busyTalk = p => talkT > 0 || queue.some(q => q.pri >= p);
  function react(tags, { chance = 1, pri = 1, ttl = 4, gap = 20, delay = .5 } = {}) {
    if (!run || rand() > chance || enc && enc.phase === 'ask' || run.react < gap || busyTalk(pri)) return false;
    const l = pick(...[].concat(tags)); if (!l) return false; run.react = 0; say(l.who, l.text, { pri, ttl, delay }); return true;
  }
  function speech(dt) {
    talkT -= dt; quiet = talkT > 0 ? 0 : quiet + dt; run.react += dt; run.crash += dt;
    for (const q of queue) { q.delay -= dt; if (q.delay <= 0 && talkT <= 0) q.ttl -= dt * (q.pri >= 3 ? 0 : 1); }
    queue = queue.filter(q => q.ttl > 0);
    if (talkT > 0) return;
    const i = queue.findIndex(q => q.delay <= 0); if (i < 0) return; const q = queue.splice(i, 1)[0], dur = durOf(q.text);
    talkT = dur + .35; quiet = 0; own = true; ctx.emit('say', { who: q.who, text: q.text, kind: q.kind, dur }); own = false;
  }
  ctx.on('say', d => { if (!own && d && d.text) { if (d.kind === 'control') queue = queue.filter(q => q.kind !== 'control' || !q.once); talkT = Math.max(talkT, Math.min(4, durOf(d.text))); quiet = 0; } });

  /* ---------- encounters ---------- */
  let enc = null;                                            // the one in progress: {e, node, phase, t, handle, s, stop}
  const drops = [];                                          // staged things to clear away, with a deadline
  const hourIn = (h, w) => !w || (h >= w[0] && h <= w[1]) || (h + 24 >= w[0] && h + 24 <= w[1]);
  const BEAST = new Set(['stag', 'deer', 'swan']), canStage = () => !!(ctx.mods.traffic && ctx.mods.traffic.spawnScripted);
  function weight(e, area, stop, road) {
    if (H.enc[e.id] === H.n || run.skip.has(e.id)) return 0;
    if (e.needs && !(H.flags[e.needs] < H.n)) return 0;
    if (e.area && !e.area.includes(area)) return 0;
    if (!hourIn(env.hour, e.hours)) return 0;
    if (e.weather && !e.weather.includes(env.weather)) return 0;
    if (e.match !== undefined && e.match !== isMatch()) return 0;
    if (e.ahead && !stops().some((s, i) => i > stop && i <= run.to && e.ahead.test(s.name))) return 0;
    if (road ? e.at !== 'road' : e.at === 'road' && (!e.told || canStage())) return 0;
    let w = e.w || 1; if (e.area) w *= 1.35; if (e.star && !H.enc[e.id]) w *= 2.5;                 // local colour first
    const last = H.enc[e.id]; if (last) { const gap = H.n - last, cool = e.cool ?? 3; w *= gap <= cool ? .02 : Math.min(1, .35 + gap / (cool * 3 + 3)); }
    return w;
  }
  function choose(area, stop, road) {
    if (force && !run.forced) { const e = ENCOUNTERS.find(x => x.id === force); if (e && (!e.at || (e.at === 'road') === road || !road && !canStage())) { run.forced = true; return e; } }
    const c = ENCOUNTERS.map(e => [e, weight(e, area, stop, road)]).filter(x => x[1] > 0); let r = rand() * c.reduce((a, x) => a + x[1], 0);
    for (const x of c) if ((r -= x[1]) <= 0) return x[0]; return null;
  }
  const sumW = (area, stop, road) => ENCOUNTERS.reduce((a, e) => a + weight(e, area, stop, road), 0);
  /* Slots are stop numbers. A slot that passes unused stays owed and is spent at the next chance. */
  function planSlots(from, to) {
    const n = to - from - 1; if (n < 1) return []; const k = clamp(Math.round(n * .33), 1, 9), out = [];
    for (let i = 0; i < k; i++) { let s = from + 1 + Math.floor((i + .15 + rand() * .7) * n / k); while (out.includes(s)) s++; if (s < to) out.push(s); }
    return out;
  }
  const owed = k => run.slots.length && run.slots[0] <= k;
  function begin(e, o) {
    enc = { e, node: 'start', phase: 'wait', t: 0, wait: o.wait ?? 2.2, ...o }; run.slots.shift(); run.sinceEnc = 0; run.count++;
    H.enc[e.id] = H.n; save(); if (e.sfx && !enc.beast) ctx.emit('sfx', { name: e.sfx }); ctx.emit('encounter', { id: e.id, on: true });
    if (e.at === 'stop' && e.actor && ctx.mods.people && ctx.mods.people.actor) try { enc.handle = ctx.mods.people.actor(e.actor, { route: run.route.id, stop: o.stop, board: true }); } catch (x) { ctx.warn('script actor', x); }
  }
  const letGo = h => { if (h) { try { h.release && h.release(); } catch (x) { ctx.warn('script release', x); } if (h.blocks) drops.push({ h, t: 25 }); } };   // a released actor is an ordinary passenger from then on
  function finish() {
    if (!enc) return; const e = enc.e; if (enc.stay && enc.handle && enc.handle.decline) try { enc.handle.decline(); } catch (x) { ctx.warn('script decline', x); }                     // stay: they are not coming with us
    if (enc.answered && e.needs) { delete H.flags[e.needs]; } letGo(enc.handle); enc = null; if (ctx.state) ctx.state.talk = null; save(); ctx.emit('encounter', { id: e.id, on: false });
  }
  const nodeOf = () => enc.told && enc.node === 'start' ? enc.e.told : enc.e[enc.node];
  /* Somebody says something, the driver answers by themselves, they answer back: a few short lines that come and go. Nothing waits for the player. The horn is the only answer that is theirs to give. */
  function open() {
    const n = nodeOf(); enc.phase = 'ask'; enc.t = 0; queue = queue.filter(q => q.pri >= 3);
    const face = enc.handle; if (ctx.state && ctx.state.watch) ctx.state.talk = () => face && face.head || null;      // the camera turns to them only when nobody is driving
    say(BEAST.has(enc.e.kind) && !enc.told ? '' : n[0], n[1], { pri: 5, ttl: 40 });
  }
  function reply() {
    const c = nodeOf()[2], all = c.map((_, i) => i).filter(i => !enc.staged || i !== enc.e.horn), kind = all.filter(i => c[i].fx.mood > 0), spoken = kind.filter(i => !c[i].act), l = spoken.length ? spoken : kind.length ? kind : all;
    return l[Math.floor(rand() * l.length)] ?? 0;
  }
  function answer(i, own) {
    if (!enc || enc.phase !== 'ask') return; const c = nodeOf()[2][i], why = c.label.replace(/\.$/, ''), { mood, score, time } = c.fx; enc.answered = true;
    if (mood && (own || mood > 0)) ctx.emit('mood', { delta: mood, reason: why });
    if (own && score) ctx.emit('score', { delta: score, reason: score > 0 ? 'Good with people' : 'Used the horn', tone: score > 0 ? 'good' : 'bad' });
    if (own) queue = queue.filter(q => q.pri < 4); else if (!c.act) say('You', /[.?!]$/.test(c.label) ? c.label : c.label + '.', { pri: 5, ttl: 40 });
    c.say.forEach(r => say(r[0], r[1], { pri: 4, ttl: 40 }));
    if (c.stay === 'gone' && enc.handle && enc.handle.decline) enc.handle.decline('gone'); else enc.stay = c.stay;
    if (c.free) { letGo(enc.handle); enc.handle = null; } if (c.set) H.flags[c.set] = H.n; if (c.clear) delete H.flags[c.clear]; if (c.mail) H.mail.push({ n: H.n, text: c.mail }); if (c.note) tally.notes.push(c.note);
    if (c.echo) run.echoes.push({ at: Math.min(run.at + c.echo.in, run.to - 1), say: c.echo.say, mood: Math.max(0, c.echo.mood || 0) });
    enc.hold = clamp(2.5 + (time || 0) * .25, 3, 12.5);                                                                            // on the road the time it costs is spent for real
    enc.phase = 'reply'; enc.t = 0; enc.go = c.go || null; save();
  }
  /* the bus stands for a reason of its own: at a stop, or for a red light in front of it */
  function heldUp() { if (bus.doors || stops().some(q => Math.abs(q.s - bus.s) < 14)) return true; const g = ctx.mods.net?.nextSignal?.(run.route.id, bus.s + 4); return !!g && g.state !== 'g' && g.dist < 70; }
  function stepEncounter(dt) {
    if (!enc) return; const v = Math.abs(bus.v), talking = talkT > 0 || queue.some(q => q.pri >= 4); enc.t += dt; enc.life = (enc.life || 0) + dt;
    if (enc.life > 180 && !(enc.staged && enc.phase === 'wait')) { finish(); return; }                // whatever happened, it is over now
    if (enc.staged && enc.phase === 'wait') {
      if (enc.beast && !enc.handle) { if ((enc.look = (enc.look || 0) - dt) <= 0) { enc.look = .25; putBeast(); } if (!enc) return; }
      const d = enc.s - bus.s; if (d < -8 || enc.life > 400) { finish(); return; }
      if (d > 45 && d < 160 && enc.handle) { if (bus.queueing && v < .3) enc.held = (enc.held || 0) + dt; else if (v > 2) enc.held = 0; if (enc.held > 20) { finish(); return; } }      // the queue in front of it reaches back to us: we would never get near enough for it to begin, so let the road go
      if (d >= 160 && enc.handle) { if (v > 2) enc.held = 0; else if (v < 1 && !heldUp()) enc.held = (enc.held || 0) + dt; if (enc.held > 20) { finish(); return; } }      // and so does a longer one
      if (d > 45 || !enc.handle) { enc.near = 0; return; } if (!enc.near) enc.life = Math.min(enc.life, 60); enc.near = (enc.near || 0) + dt;
      if (v < 2 && bus.horn && enc.e.horn !== undefined) { open(); answer(enc.e.horn, true); return; }
      if (v < .3) { enc.still = (enc.still || 0) + dt; if (enc.still > .8) open(); } else enc.still = 0;
      if (enc.near > 60) finish(); return;
    }
    if (enc.phase === 'wait') {
      if (v > 1) { if (enc.t > .5) { run.slots.unshift(run.at); delete H.enc[enc.e.id]; run.skip.add(enc.e.id); run.count--; finish(); } return; }   // pulled away before it started: try again later
      if (enc.t > enc.wait && talkT <= 0 && (!enc.handle || enc.handle.there !== false || enc.t > 10)) open(); else if (enc.t > 14) open(); return;
    }
    if (enc.phase === 'ask') {
      if (enc.staged && bus.horn && enc.t > .5 && enc.e.horn !== undefined) answer(enc.e.horn, true); else if (enc.t > 1 && !talking || enc.t > 25) answer(reply()); return;
    }
    if (enc.phase === 'reply') {
      if (enc.staged && !enc.freed) { if (enc.t < enc.hold) return; enc.freed = true; letGo(enc.handle); enc.handle = null; }
      if (talking && enc.t < 40) return;
      if (enc.go && enc.e[enc.go]) { enc.node = enc.go; enc.go = null; open(); return; } finish();
    }
  }
  function enterLeg(k) {                                      // between stop k and k + 1
    for (const x of run.echoes.filter(x => x.at <= k)) { x.say.forEach((r, i) => say(...split(r), { pri: 3, ttl: 40, delay: 3 + i * .1 })); if (x.mood) ctx.emit('mood', { delta: x.mood, reason: 'It came good' }); }
    run.echoes = run.echoes.filter(x => x.at > k);
    if (enc || !canStage() || k + 1 > run.to || bus.off > 12) return;
    const a = stops()[k].s, b = stops()[k + 1].s, br = run.bridge !== null && run.bridge > a && run.bridge < b, area = br ? 'bridge' : run.areas[k + 1];
    if (!br && !(owed(k + 1) && k + 1 < run.to || force && !run.forced)) return;
    const w = sumW(area, k + 1, true), o = sumW(run.areas[k + 1], k + 1, false); if (!w || rand() > (br ? .7 : 1.5 * w / (w + o)) && !force) return;
    const s = spot(a, b, br ? run.bridge : null); if (s === null) return; const e = choose(area, k + 1, true); if (!e) return;
    if (BEAST.has(e.kind)) { if (!owed(k + 1)) run.slots.unshift(k + 1); begin(e, { staged: true, beast: true, handle: null, s, stop: k + 1, end: b }); return; }
    let h = null; try { h = ctx.mods.traffic.spawnScripted(e.kind, { route: run.route.id, s, hold: true }); } catch (x) { ctx.warn('script stage', x); } if (!h) return;
    if (!owed(k + 1)) run.slots.unshift(k + 1); begin(e, { staged: true, handle: { blocks: true, release: () => h.release && h.release(), remove: () => h.remove && h.remove() }, s, stop: k + 1 });
  }
  /* An animal walks into the road when the bus is close enough to see it, behind the car in front if there is one, so the driver has it in view and not the back of a queue. */
  function putBeast() {
    const T = ctx.mods.traffic, r = run.route, d = enc.s - bus.s; if (d > 125) return; let lead = Infinity;
    try { for (const o of T.obstaclesNear ? T.obstaclesNear(bus.x, bus.y, 135) : []) { if (o.parked || !o.kind) continue; const q = r.drive.nearest(o.x, o.y, bus.s + 60, 90); if (Math.abs(q.off) < 1.7 && q.s > bus.s + 4 && q.s < lead) lead = q.s; } } catch (x) { ctx.warn('script lead', x); }
    let at = null; if (lead > enc.s + 14) { if (d < 95) at = enc.s; } else if (lead - 14 - bus.s > 45 && enc.s - lead < 45) at = lead - 14; if (at === null && d < 50) at = enc.s; if (at === null) return;
    let h = null, a = null; const ahead = enc.e.kind === 'swan' ? 7.5 : 3.5; try { h = T.spawnScripted(enc.e.kind, { route: r.id, s: at, hold: true }); } catch (x) { ctx.warn('script stage', x); } if (!h) { finish(); return; }
    try { a = ctx.mods.people && ctx.mods.people.actor && ctx.mods.people.actor(enc.e.kind, { route: r.id, s: at + ahead, off: 3, herd: 9 }); if (a && a.walkTo) { const p = r.drive.at(at + ahead); a.walkTo(p.x, p.y); } } catch (x) { ctx.warn('script beast', x); }
    enc.s = at; if (enc.e.sfx) ctx.emit('sfx', { name: enc.e.sfx });
    enc.handle = { blocks: true, release: () => { h.release && h.release(); a && a.release && a.release(); }, remove: () => h.remove && h.remove() };   // the animal itself goes when it is out of sight
  }
  function spot(a, b, want) {                                 // clear road: away from stops, signals and crossings, and far enough ahead not to appear out of nothing
    const net = ctx.mods.net, id = run.route.id, ok = s => { if (s - a < 70 || b - s < 60 || s - bus.s < 75) return false; for (const f of ['nextSignal', 'nextCrossing']) { const q = net && net[f] && net[f](id, s - 45); if (q && q.s !== undefined && q.s < s + (f === 'nextSignal' ? 70 : 30)) return false; } const T = ctx.mods.traffic; return !T?.roomForWorks || T.roomForWorks(id, s) !== false; };      // not across the mouth of a side road either: cars turning out would wedge
    if (want !== null) return want - bus.s > 60 ? want : null; for (const f of [.55, .45, .65, .35, .75, .5, .6, .4, .7, .3, .8]) if (ok(a + (b - a) * f)) return a + (b - a) * f; return null;
  }
  function atStop(k) {                                        // doors open at stop k
    if (run.done.has(k)) return; run.done.add(k); tally.served++;
    if (enc || off || k <= run.from || k >= run.to || !(owed(k) || force && !run.forced)) return;
    const e = choose(run.areas[k], k, false); if (e) { if (!owed(k)) run.slots.unshift(k); begin(e, { stop: k, told: e.at === 'road' }); }
  }

  /* ---------- the shift ---------- */
  function start(sh) {
    const r = sh && ctx.data && ctx.data.routes && ctx.data.routes[sh.route]; stopAll(); if (!r) { run = null; return; }
    H.n++; used = new Set(); seen = new Map(H.seen.map((k, i) => [k, i])); tally = newTally(); off = false;
    const from = sh.from ?? 0, to = sh.to ?? r.stops.length - 1;
    run = { skip: new Set(), route: r, from, to, areas: areasOf(r.stops), slots: planSlots(from, to), done: new Set(), echoes: [], at: from, react: 20, crash: 99, sinceEnc: 0, count: 0, next: 40, radio: 80 + rand() * 90, still: 0, asked: false, closed: 0, smooth: 0, late: 100, dist: 0, bridge: null };
    try { const q = r.drive.nearest(1605, 3020); if (Math.abs(q.off) < 60) run.bridge = q.s; } catch (e) { /* no geometry: no swan */ }      // Richmond Bridge
    if (H.mail.length && H.mail[0].n < H.n) { const m = split(H.mail.shift().text); say(m[0], m[1], { pri: 3, ttl: 200, delay: 20 }); } save();
  }
  function stopAll() { if (enc) finish(); for (const d of drops) try { d.h.remove && d.h.remove(); } catch (e) { ctx.warn('script remove', e); } drops.length = 0; queue = []; talkT = 0; }
  ctx.on('shift:start', d => start(d && d.shift || S())); ctx.on('shift:end', stopAll); ctx.on('phase', d => { if (d && /menu|title|report/.test(d.phase)) { stopAll(); if (d.phase !== 'report') run = null; } });

  let off = false, offT = 0, runner = null;
  const on = (t, f) => ctx.on(t, d => { if (run && ctx.phase === 'drive') f(d || {}); });
  on('doors:open', () => { const k = nearStop(); if (k !== null) atStop(k); });
  on('passenger:board', d => { tally.boarded++; if (runner && d.person === runner.person && runner.person !== undefined) { runner = null; tally.runner++; react('runner:wait', { chance: .8, gap: 2, pri: 2 }); return; }
    const h = env.hour, x = [isMatch() && 'board:match', env.rain > .2 && 'board:rain', (h > 21.5 || h < 5) && 'board:night', h > 6 && h < 9.5 && 'board:am'].filter(Boolean), r = rand();
    react(r < .2 ? ['dest', 'board'] : x.length && r < .6 ? [pickOf(x), 'board'] : ['board'], { chance: .16, gap: 18, delay: .3 }); });
  on('passenger:alight', () => react('alight', { chance: .2, gap: 14 }));
  on('runner', d => { if (d.caught === true) { tally.runner++; react('runner:wait', { chance: .8, gap: 2, pri: 2 }); } else if (d.caught === false) react('runner:left', { chance: .5, gap: 5, pri: 2 }); else runner = { person: d.person, t: 30 }; });
  on('stop:depart', () => { if (runner) { runner = null; react('runner:left', { chance: .5, gap: 5, pri: 2, delay: 1.5 }); } });
  on('harsh', d => { tally.harsh++; run.smooth = 0; if (aboard()) react('harsh:' + (byTag['harsh:' + d.type] ? d.type : 'brake'), { chance: .35, pri: 2, gap: 25 }); });
  on('kerb', d => { tally.kerb++; run.smooth = 0; if (aboard() && (d.speed ?? 3) > 2) react('kerb', { chance: .55, pri: 2 }); });
  on('collision', d => { tally.collision++; run.smooth = 0; if (aboard()) crash(d); });
  /* A scrape gets one remark at most. Only a serious crash, or hitting somebody, gets two people talking. */
  function crash({ kind = '', speed = 2 }) {
    const person = /^person/.test(kind); if (enc && enc.phase === 'ask' || run.crash < 20) return;
    if (!person && speed < 4.5) { if (speed > 1 || kind === 'mirror') react(kind === 'mirror' ? 'collision:mirror' : 'collision', { chance: .7, pri: 2 }); return; }
    queue = queue.filter(q => q.pri > 3); run.crash = run.react = 0; run.next = Math.max(run.next, 60);
    [person ? 'collision:person' : 'collision:bad', person ? 'collision:help' : 'collision:after'].forEach((tag, i) => { const l = pick(tag); if (l) say(l.who, l.text, { pri: 3, ttl: 8, delay: .3 + i * 3.5 }); });
  }
  on('redlight', () => { tally.red++; if (aboard()) react('redlight', { chance: .7, pri: 2, gap: 8 }); });
  on('overspeed', () => { tally.speed++; if (aboard()) react('overspeed', { chance: .3, gap: 45 }); });
  on('stop:missed', () => { tally.missed++; if (aboard()) react(S().bell === false ? 'missed:wait' : 'missed', { chance: .7, pri: 2, gap: 3 }); });   // bell is up only when somebody wanted this stop
  on('bell', () => react('bell', { chance: .04, gap: 30 }));
  on('offroute', d => { if (!!d.on === off) return; off = !!d.on; offT = 18; if (off) { tally.off++; queue = queue.filter(q => q.pri > 3); } const l = pick(off ? 'offroute' : 'onroute'); if (l) say(l.who, l.text, { pri: 3, ttl: 12, delay: off ? 1 : .5, once: true }); });   // dropped if the shift's own control call covers it
  const nearStop = () => { let b = null, m = 28; for (const s of stops()) { const d = Math.abs(s.s - bus.s); if (d < m) { m = d; b = s.i; } } return b; };

  function chatter(dt) {
    const v = Math.abs(bus.v), sh = S() || {}, k = nearStop(), n = aboard(), late = sh.late || 0; run.next -= dt; run.radio -= dt; run.late += dt;
    if (bus.horn && !run.horned) react('horn', { chance: .2, gap: 40, delay: 1 }); run.horned = bus.horn;
    if (bus.kneel > .8 && !run.knelt) react('kneel', { chance: .3, gap: 12 }); run.knelt = bus.kneel > .8;
    run.smooth = v > 3 ? run.smooth + dt : run.smooth; run.still = v < .2 && bus.doors < .1 ? run.still + dt : 0; if (!run.still) run.asked = false;
    if (off) { offT -= dt; if (offT <= 0) { offT = 40; const l = rand() < .5 && n ? pick('offroute:pax', 'offroute') : pick('offroute', 'offroute:pax'); if (l) say(l.who, l.text, { pri: 3, ttl: 10 }); } return; }
    if (enc && enc.phase !== 'wait' || busyTalk(0)) return;
    if (n && !run.asked && run.still > 7 && k !== null && !run.done.has(k)) { run.asked = true; react('doors', { chance: .7, gap: 15 }); return; }
    if (n && run.still > 30 && (k === null || run.done.has(k))) { run.still = -40; react('idle', { gap: 40, chance: .5 }); return; }
    if (n && run.smooth > 240) { run.smooth = 0; if (react('smooth', { chance: .4, gap: 40 })) return; }
    if (quiet < 15 || v < 2 && bus.doors > .1) return;
    if (run.radio <= 0) {
      run.radio = 200 + rand() * 160; const tag = late > 180 && rand() < .5 ? 'radio:late' : late < -75 && rand() < .7 ? 'radio:early' : isMatch() && rand() < .4 ? 'radio:match' : sh.mood > 80 && rand() < .4 ? 'radio:praise' : 'radio';
      const l = pick(tag, 'radio'); if (l) { say(l.who, l.text, { pri: 1, ttl: 8 }); return; }
    }
    if (run.next > 0 || quiet < 25 || !n) return; run.next = 55 + rand() * 35;
    const h = env.hour, w = env.weather, area = run.bridge !== null && Math.abs(run.bridge - bus.s) < 110 ? 'bridge' : run.areas[clamp(run.at + 1, 0, run.areas.length - 1)], r = rand();
    if (r < .5) { const c = fresh(CHATS.filter(c => (!c.area || c.area.includes(area)) && (!c.hours || hourIn(h, c.hours)) && (!c.match || isMatch()) && (!c.weather || env.rain > .2))); if (c) { c.rows.forEach(l => say(l.who, l.text, { pri: 1, ttl: 60, kind: 'passenger' })); return; } }
    if (r > .75 || area === 'bridge') { const l = pick('place:' + area); if (l) { say(l.who, l.text); return; } }
    const t = [w === 'fog' ? 'fog' : env.rain > .2 ? 'rain' : w === 'clear' && h > 8 && h < 16.5 && 'clear', env.night > .5 && 'night', sh.standing > 4 && 'full', n < 4 && 'empty', run.late > 200 && (late > 180 ? 'late' : late < -75 && 'early')].filter(Boolean);
    const tag = t.length && rand() < .55 ? pickOf(t) : 'place:' + area; if (tag === 'late' || tag === 'early') run.late = 0; const l = pick(tag, 'place:' + area); if (l) say(l.who, l.text);
  }

  function update(dt) {
    if (!run || ctx.phase !== 'drive') return;
    for (let i = drops.length; i--;) if ((drops[i].t -= dt) <= 0) { const h = drops.splice(i, 1)[0].h; try { h.remove && h.remove(); } catch (e) { ctx.warn('script remove', e); } }
    if (runner && (runner.t -= dt) <= 0) runner = null;
    while (run.at + 1 < stops().length && bus.s > stops()[run.at + 1].s + 14 && !off) { run.at++; if (run.at < run.to) enterLeg(run.at); }
    if (run.at === run.from && !run.off && bus.s > stops()[run.from].s + 5 && bus.v > 1) { run.off = true; enterLeg(run.from); }
    if (bus.doors > .9 && Math.abs(bus.v) < .2) { const k = nearStop(); if (k !== null) atStop(k); }                                    // in case the event was missed
    stepEncounter(dt); chatter(dt); speech(dt);
  }

  /* ---------- the report ---------- */
  function report(st = {}) {
    const t = tally || newTally(), num = (...a) => { for (const v of a) if (Array.isArray(v)) return v.length; else if (typeof v === 'number' && isFinite(v)) return v; return 0; };
    const x = { harsh: num(st.harsh, t.harsh), red: num(st.red, st.reds, st.redlights, t.red), kerb: num(st.kerb, st.kerbs, t.kerb), missed: num(st.missed, t.missed), speed: num(st.speed, st.overspeed, t.speed), collision: num(st.collision, st.collisions, t.collision), off: num(st.offroute, t.off), served: num(st.stopsServed, st.served, t.served), runner: num(st.runner, st.runners, t.runner) };
    const sh = S() || {}, mood = num(st.mood, sh.mood, 60), late = num(st.late, sh.late), min = Math.round(late / 60);
    const per = 8 / Math.max(8, x.served);                    // a long route has more chances to go wrong
    const pct = num(st.pct, st.total, clamp(52 + mood * .5 - (x.harsh * 1.6 + x.red * 9 + x.kerb * 2.5 + x.missed * 8 + x.collision * 7 + x.speed * 1.5 + x.off * 4) * per - Math.max(0, min - 2) * 2, 0, 100));
    const g = R.GRADES.find(q => q[1] === ({ 'A+': 'A*', E: 'See me' }[st.grade] || st.grade)) || R.GRADES.find(q => pct >= q[0]), G = g[1], band = pct >= 82 ? 'high' : pct >= 50 ? 'mid' : 'low';
    const one = (list, n) => { const l = fresh(list.map(s => ({ text: s, key: hash(s) }))) || { text: pickOf(list) }; return fill(l.text).replaceAll('{n}', n); };
    const bad = [['red', x.red * 9], ['collision', x.collision * 8], ['missed', x.missed * 7], ['harsh', x.harsh > 1 ? x.harsh * 2 : 0], ['kerb', x.kerb > 1 ? x.kerb * 2.4 : 0], ['speed', x.speed > 1 ? x.speed * 1.5 : 0], ['off', x.off * 4], ['late', min >= 3 ? min * 1.5 : 0], ['early', min <= -2 ? 5 : 0]].filter(b => b[1] > 0).sort((a, b) => b[1] - a[1]);
    const good = [x.runner && 'runner', !x.harsh && x.served > 2 && 'clean', Math.abs(late) < 60 && x.served > 2 && 'time', !x.missed && x.served > 3 && 'stops', mood > 80 && 'mood'].filter(Boolean);
    const count = k => k === 'late' ? min : k === 'stops' ? x.served : x[k], rem = [one(R.OPEN[G])];
    if (bad.length) { const k = bad[0][0], c = count(k); rem.push(one(c === 1 && R.FAULT[k + '1'] || R.FAULT[k], c)); } else if (good.length) { const k = pickOf(good); rem.push(one(R.GOOD[k], count(k))); }
    if (t.notes.length) rem.push(pickOf(t.notes)); else if (bad.length && good.length) rem.push(one(R.GOOD[good[0]], count(good[0])));
    rem.push(one(R.CLOSE[band]));
    const qk = bad.length && band !== 'high' && R.QUOTE[bad[0][0]] && rand() < .7 ? bad[0][0] : x.runner && rand() < .6 ? 'runner' : band, q = split(one(R.QUOTE[qk])); save();
    return { grade: G, title: g[2], pct: Math.round(pct), headline: one(R.HEAD[G]), remarks: rem, text: rem.join(' '), quote: { who: q[0], text: q[1] }, notes: t.notes.slice() };
  }

  return { update, report, stop: stopAll, force(id) { force = id; if (run) run.forced = false; },                                    // force: the test pages' way to ask for one encounter linesFor: (tag, n = 1) => { const o = []; while (o.length < n) { const l = pick(tag); if (!l) break; o.push({ who: l.who, text: fill(l.text) }); } return o; },
    /* what is standing in the road for a story, while it lasts; end(): the animal walks off, the vehicle drives on */
    get scene() { return enc && enc.staged && enc.handle ? { id: enc.e.id, s: enc.s, phase: enc.phase, end: finish } : null; },
    get encounter() { return enc && { id: enc.e.id, phase: enc.phase }; }, get count() { return run ? run.count : 0; }, get plan() { return run && run.slots.slice(); }, history: H, tags: Object.keys(byTag) };
}
