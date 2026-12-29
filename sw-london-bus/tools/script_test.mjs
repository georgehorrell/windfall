// node tools/script_test.mjs [shifts] : plays shifts against a fake game and checks the script never repeats, sticks or leads nowhere.
import fs from 'node:fs'; import zlib from 'node:zlib';
import { Line, rng } from '../game/core/geo.js';
import { create, areasOf, cleanName } from '../game/play/script.js';
import { parseLines, parseChats } from '../game/play/lines.js';
import { ENCOUNTERS } from '../game/play/lines_encounters.js';
import * as R from '../game/play/lines_report.js';
const N = +(process.argv[2] || 200), rand = rng(7), fails = new Map(), bad = m => fails.set(m, (fails.get(m) || 0) + 1), check = (ok, m) => { if (!ok) bad(m); };
const store = new Map(); globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };

/* ---- the words ---- */
const lines = parseLines(), chats = parseChats(), chatRows = chats.flatMap(c => c.rows), all = [...lines, ...chatRows];
const MAX = 110, BAN = /oyster|tfl|\bmate\b|\bsir\b|\bmadam\b|good lad|good girl|driver'?s? (himself|herself)|—/i;
for (const l of all) { check(l.text.length <= MAX, 'long: ' + l.text); check(l.who && l.text, 'empty row'); check(!BAN.test(l.text), 'banned word: ' + l.text); }
check(new Set(lines.map(l => l.text)).size === lines.length, 'duplicate line'); check(new Set([...lines, ...chats].map(l => l.key)).size === lines.length + chats.length, 'key clash');
const need = ['board', 'board:am', 'board:night', 'board:rain', 'board:match', 'dest', 'alight', 'harsh:brake', 'harsh:accel', 'harsh:corner', 'smooth', 'late', 'early', 'missed', 'doors', 'kerb', 'runner:wait', 'runner:left', 'redlight', 'overspeed', 'horn', 'collision', 'idle', 'bell', 'kneel', 'full', 'empty', 'rain', 'fog', 'night', 'clear', 'offroute', 'offroute:pax', 'onroute', 'radio', 'radio:late', 'radio:early', 'radio:praise', 'radio:match'];
for (const t of need) check(lines.filter(l => l.tag === t).length >= 3, 'thin tag ' + t);
const ids = new Set(), sets = new Set(), needs = new Set(); let choices = 0, encLines = 0;
for (const e of ENCOUNTERS) {
  check(!ids.has(e.id), 'duplicate encounter ' + e.id); ids.add(e.id); if (e.needs) needs.add(e.needs); check(e.at !== 'road' || e.told && e.kind, e.id + ' has no text version');
  const nodes = Object.keys(e).filter(k => Array.isArray(e[k]) && Array.isArray(e[k][2])); check(nodes.includes('start'), e.id + ' no start');
  for (const k of nodes) { const [who, text, cs] = e[k]; encLines++; check(who && text.length <= 120, 'dialog long: ' + e.id + ' ' + text.length); check(!BAN.test(text), 'banned: ' + text); check(cs.length >= 2 && cs.length <= 3, e.id + ' choices');
    for (const c of cs) { choices++; encLines += c.say.length; check(c.label.length <= 36, 'label long: ' + c.label); check(c.say.length, e.id + ' silent choice'); check(c.fx.mood || c.fx.score || c.fx.time, e.id + ' choice without effect'); check(!c.go || e[c.go], e.id + ' go nowhere'); if (c.set) sets.add(c.set);
      for (const [w, t] of [...c.say, ...(c.echo ? c.echo.say : c.mail ? [c.mail] : []).map(r => r.split('|').map(s => s.trim()))]) { check(w && t && t.length <= MAX, 'reply long: ' + t); check(!BAN.test(t), 'banned: ' + t); }
      check(k !== 'start' || c.note, e.id + ' choice without a note'); } } }
for (const s of sets) check(needs.has(s), 'flag never used: ' + s); for (const s of needs) check(sets.has(s), 'flag never set: ' + s);

/* ---- the map ---- */
const base = new URL('../game/data/', import.meta.url), gz = f => JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL(f, base)))), drives = fs.existsSync(new URL('drives.json.gz', base)) ? gz('drives.json.gz') : null, routes = {};
for (const r of gz('routes.json.gz')) { const id = r.route + '-' + r.dir, d = drives && drives[id], drive = new Line((d ? d.line : r.line).map(v => v / 10)); routes[id] = { id, route: r.route, to: r.to, drive, stops: r.stops.map((s, i) => ({ i, name: s[0], letter: s[1], x: s[2] / 10, y: s[3] / 10, s: (d ? d.stops[i] : s[4]) / 10 })) }; }
const areas = new Set(Object.values(routes).flatMap(r => areasOf(r.stops))); areas.add('bridge'); for (const a of areas) check(lines.some(l => l.tag === 'place:' + a), 'no lines for ' + a);
for (const e of ENCOUNTERS) for (const a of e.area || []) check(areas.has(a), e.id + ' unknown area ' + a);
for (const r of Object.values(routes)) for (const s of r.stops) for (const l of lines) if (l.text.includes('{next}')) check(l.text.replace('{next}', cleanName(s.name)).replace('{route}', r.route).length <= MAX + 12, 'long once filled: ' + l.text + ' / ' + s.name);

/* ---- a fake game ---- */
async function shift(opt) {
  const H = {}, said = new Map(), log = { enc: [], says: 0, unanswered: 0, chosen: 0 }, state = { bus: { s: 0, v: 0, off: 0, doors: 0, kneel: 0, horn: false }, env: { hour: opt.hour, weather: opt.weather, rain: opt.weather === 'rain' ? .8 : 0, night: opt.hour > 17 ? 1 : 0 }, shift: null }, b = state.bus;
  let dialog = null, blockers = [], t = 0, speakUntil = 0;
  const ctx = { rand, state, data: { routes }, phase: 'drive', q: new URLSearchParams(), mods: {}, on(e, f) { (H[e] ||= []).push(f); return () => {}; }, emit(e, d) { for (const f of H[e] || []) f(d); }, warn(w, e) { bad('warn ' + w + ' ' + (e && e.stack)); } };
  if (opt.staged) { ctx.mods.traffic = { spawnScripted: (kind, o) => { if (opt.broken) throw new Error('x'); const h = { s: o.s, kind, held: true, release() { h.held = false; }, remove() { h.held = false; h.gone = true; } }; if (!opt.stuckActor) blockers.push(h); return h; } }; if (opt.broken) ctx.warn = () => {}; ctx.mods.people = { actor: () => ({ release() {} }) }; }
  ctx.on('say', d => { log.says++; const k = d.who + d.text; if (!d.fake) { check(!said.has(k), 'repeat in a run: ' + d.text); said.set(k, 1); check(!dialog, 'spoke over a dialogue'); check(!/[{}]/.test(d.text), 'unfilled: ' + d.text); check(t >= speakUntil - .01 || dialog, 'two voices at once'); speakUntil = t + d.dur; } });
  ctx.on('dialog', d => { speakUntil = t; check(!dialog, 'dialog over dialog'); check(Math.abs(b.v) < 2.3, 'dialog at speed'); check(d.choices.length > 1, 'no choices'); dialog = { ...d, t: 0, wait: 1 + rand() * 9, mode: rand() }; });
  ctx.on('dialog:end', d => { if (dialog && d.id === dialog.id) dialog = null; });
  ctx.on('encounter', d => { if (d.on) log.enc.push(d.id); });
  for (const e of ['mood', 'score', 'time']) ctx.on(e, d => check(isFinite(d.delta) && d.reason, 'bad ' + e));
  const m = await create(ctx), r = routes[opt.route], st = r.stops; b.s = st[opt.from].s; state.shift = { route: r.id, from: opt.from, to: opt.to, next: opt.from + 1, late: 0, mood: 60, aboard: 8, standing: 2, match: opt.match };
  ctx.emit('shift:start', { shift: state.shift });
  let k = opt.from, dwell = 8, stuck = 0, limit = (st[opt.to].s - st[opt.from].s) / 4 + (opt.to - opt.from + 2) * 150; b.doors = 1; ctx.emit('doors:open');
  while (t < limit) {
    const dt = .1; t += dt; b.horn = false;
    if (dialog) { dialog.t += dt; if (dialog.mode < .8 && dialog.t > dialog.wait) { const d = dialog; log.chosen++; dialog = null; ctx.emit('dialog:choice', { id: d.id, index: Math.floor(rand() * d.choices.length) }); } else if (dialog.mode > .9 && dialog.t > 16.5) { const d = dialog; dialog = null; log.unanswered++; ctx.emit('dialog:choice', { id: d.id, index: -1, timeout: true }); } }
    const block = blockers.find(h => h.held && h.s > b.s && h.s - b.s < 14);
    if (dwell > 0) {
      dwell -= dt; if (rand() < .03) ctx.emit('passenger:board', { person: {} }); if (rand() < .02) ctx.emit('passenger:alight', {});
      if (dwell <= 0) { if (dialog && opt.patient) { dwell = .5; continue_(); } else { b.doors = 0; ctx.emit('doors:closed'); ctx.emit('stop:depart', { stop: k }); if (k >= opt.to) break; k++; state.shift.next = k; } }
    } else if (block) { b.v = 0; stuck += dt; if (rand() < .01) b.horn = true; check(stuck < 200, 'blocked for good by ' + block.kind); }
    else {
      stuck = 0; b.v = Math.min(8, b.v + dt); const gap = st[k].s - b.s; if (gap < 30) b.v = Math.max(1, Math.min(b.v, gap / 3)); b.s += b.v * dt;
      if (rand() < .002) ctx.emit('harsh', { type: ['brake', 'accel', 'corner'][Math.floor(rand() * 3)], g: .4 }); if (rand() < .0008) ctx.emit('kerb', { speed: 3 }); if (rand() < .0004) ctx.emit('redlight', { id: 1 }); if (rand() < .001) ctx.emit('overspeed', { by: 4 }); if (rand() < .0002) { ctx.emit('offroute', { on: true }); setOff = 300; }
      if (setOff && !--setOff) ctx.emit('offroute', { on: false });
      if (gap < 1) { if (rand() < .1 && k < opt.to) { ctx.emit('stop:missed', { stop: k }); k++; state.shift.next = k; } else { b.v = 0; b.s = st[k].s; b.doors = 1; ctx.emit('stop:arrive', { stop: k }); ctx.emit('doors:open'); dwell = opt.patient ? 14 + rand() * 6 : 4 + rand() * 6; if (rand() < .1) ctx.emit('runner', { person: 5 }); } }
    }
    m.update(dt, t); if (opt.jump && rand() < .0001) b.s += 40;
  }
  check(k >= opt.to && t < limit, 'route not finished ' + opt.route); ctx.emit('shift:end', {}); check(!m.encounter, 'encounter left open'); check(!dialog, 'dialog left open'); check(blockers.every(h => !h.held), 'blocker left behind');
  check(new Set(log.enc.filter(x => x)).size === log.enc.length, 'encounter repeated in a run: ' + log.enc);
  const rep = m.report(opt.stats || {}); check(rep.remarks.length >= 2 && rep.remarks.length <= 4, 'remarks ' + rep.remarks.length); check(rep.headline && rep.quote.text && rep.title && !/[{}]|undefined|NaN/.test([rep.headline, rep.text, rep.quote.who, rep.quote.text].join(' ')), 'report ' + rep.text);
  log.rep = rep; log.t = t; log.m = m; log.count = m.count; return log;
  function continue_() {}
}
let setOff = 0;
const seen = {}, short = [], full = [], W = ['clear', 'overcast', 'drizzle', 'rain', 'fog'], keys = Object.keys(routes), grades = {}; let says = 0, sample;
for (let i = 0; i < N; i++) {
  setOff = 0; const first = i % 2 === 0, route = first ? 'R68-in' : keys[Math.floor(rand() * keys.length)], n = routes[route].stops.length; if (i % 25 === 0) store.clear();
  const L = await shift({ route, from: first ? 19 : 0, to: first ? 26 : n - 1, hour: 6 + rand() * 18, weather: W[Math.floor(rand() * 5)], match: rand() < .15, staged: rand() < .5, broken: rand() < .05, patient: rand() < .85, stats: rand() < .5 ? { pct: rand() * 100 } : {} });
  (first ? short : full).push(L); L.enc.forEach(e => seen[e] = (seen[e] || 0) + 1); says += L.says; grades[L.rep.grade] = (grades[L.rep.grade] || 0) + 1; sample = L.rep;
}
const avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), cs = short.map(l => l.count).sort((a, b) => a - b);
check(cs[Math.floor(cs.length * .15)] >= 1, 'too few encounters on the first stretch: ' + cs); check(cs.at(-1) <= 5, 'too many on the first stretch');
/* what can appear on Teddington Lock to Twickenham */
const a0 = new Set(areasOf(routes['R68-in'].stops).slice(20, 26)), fits = ENCOUNTERS.filter(e => !e.needs && (!e.area || e.area.some(a => a0.has(a)))).length; check(fits >= 12, 'only ' + fits + ' fit the first stretch');
/* every choice and every timeout, one by one, on a parked bus */
let walked = 0; for (const e of ENCOUNTERS) for (let c = -1; c < 3; c++) walked += await walk(e, c);
async function walk(e, c) {
  const H = {}, b = { s: 0, v: 0, off: 0, doors: 1, kneel: 0 }, r = routes['R68-in']; let ended = false, said = 0, turns = 0;
  const ctx = { rand, state: { bus: b, env: { hour: 12, weather: 'clear', rain: 0, night: 0 }, shift: { route: 'R68-in', from: 19, to: 26, next: 20, aboard: 5 } }, data: { routes }, phase: 'drive', q: new URLSearchParams('enc=' + e.id), mods: {}, on(t, f) { (H[t] ||= []).push(f); }, emit(t, d) { for (const f of H[t] || []) f(d); }, warn(w, x) { bad('walk ' + x); } };
  ctx.on('say', () => said++); ctx.on('encounter', d => { if (!d.on) ended = true; }); ctx.on('dialog', d => { turns++; if (c >= 0) setTimeout_(() => ctx.emit('dialog:choice', { id: d.id, index: Math.min(c, d.choices.length - 1) })); });
  let todo = []; const setTimeout_ = f => todo.push(f); const m = await create(ctx); b.s = r.stops[20].s; ctx.emit('shift:start', { shift: ctx.state.shift }); ctx.emit('doors:open');
  for (let i = 0; i < 1500 && !ended; i++) { m.update(.1, i / 10); const q = todo; todo = []; q.forEach(f => f()); } check(ended && said && turns, `stuck: ${e.id} choice ${c} (ended ${ended}, said ${said}, turns ${turns})`); return 1;
}
console.log(JSON.stringify({ ambientLines: lines.length, chats: chats.length, chatLines: chatRows.length, ambientTotal: all.length, tags: new Set(lines.map(l => l.tag)).size, encounters: ENCOUNTERS.length, callbacks: ENCOUNTERS.filter(e => e.needs).length, choices, encounterLines: encLines, reportLines: Object.values(R).flatMap(g => Array.isArray(g) ? [] : Object.values(g).flat()).length, fitFirstStretch: fits, walked }));
console.log('first stretch: ' + avg(short.map(l => l.count)) + ' encounters (' + cs[0] + '-' + cs.at(-1) + '), ' + avg(short.map(l => l.says)) + ' lines, ' + avg(short.map(l => l.t / 60)) + ' min | full routes: ' + avg(full.map(l => l.count)) + ' encounters, ' + avg(full.map(l => l.says)) + ' lines, ' + avg(full.map(l => l.t / 60)) + ' min');
console.log('never seen: ' + ENCOUNTERS.filter(e => !seen[e.id]).map(e => e.id).join(', ')); console.log('grades', grades, '\nsample:', sample.grade, sample.headline, '|', sample.text, '|', sample.quote);
console.log('Richmond Bridge offsets', Object.values(routes).map(r => { const q = r.drive.nearest(1605, 3020); return r.id + ' ' + Math.round(q.s) + '/' + Math.round(q.off); }).join(', '));
for (const [m, n] of [...fails].slice(0, 40)) console.log('FAIL x' + n, m); console.log(fails.size ? fails.size + ' kinds of failure' : 'ALL PASS'); process.exit(fails.size ? 1 : 0);
