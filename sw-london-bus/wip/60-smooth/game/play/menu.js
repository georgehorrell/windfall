// Every screen that is not the road: loading, tap to start, title, shift choice, duty card, pause, settings, credits, report.
// Screens are plain DOM. Anything with data-f can be reached by pad, keys, mouse and thumb alike.
import { el, icon, glyph, brand, device, store, km, hhmm, cleanStop, cleanLetter } from './ui-kit.js';
import { clamp } from '../core/geo.js';
import { SEASON } from '../world/season.js';

const TIMES = [[8.1, 'Morning'], [11.5, 'Midday'], [15.25, 'Low sun'], [16.6, 'Dusk'], [21.4, 'Night']];
const WEATHER = [['clear', 'Clear'], ['overcast', 'Overcast'], ['drizzle', 'Drizzle'], ['rain', 'Rain'], ['fog', 'Fog']];
/* Copied from SOURCES.md so the required lines show even if the build's credits file is missing. */
const REQUIRED = [
  'Roads and buildings: © OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright). Buildings also from Overture Maps and Microsoft ML Buildings.',
  'Heights: © Environment Agency copyright and/or database right 2021, 2022, 2023, Open Government Licence v3.',
  'Bus routes and stops: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights.',
  'Street trees: Greater London Authority, London Datastore.'];
const WHAT = { map: 'Unfolding the map', input: 'Checking the controls', light: 'Waiting for daylight', ground: 'Laying the roads', net: 'Setting the signals', buildings: 'Putting up the high street', nature: 'Planting the trees', furniture: 'Placing the stops', bus: 'Bringing the bus round', drive: 'Building up the air', traffic: 'Letting the traffic go', people: 'Waking the passengers', sound: 'Testing the bell', script: 'Calling control', game: 'Signing on' };

/* ---------- loading: exists before anything else does ---------- */
let load = null;
export function loading() {
  if (load) return load; const root = document.getElementById('ui'), bar = el('i'), what = el('span', {}, 'Unfolding the map'), pct = el('span', { class: 'l-pct' }, ''), start = el('div', { class: 'l-start' }, el('b', {}, 'Tap to start'), el('span', {}, 'Sound on. Controller welcome.'));
  const e = el('div', { id: 'loading' }, el('div', { class: 'l-river', html: '<svg viewBox="0 0 1600 740" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path class="r1" d="M-80 640C260 650 270 250 560 240s330 420 640 400c220-14 230-300 520-330"/><path class="r2" d="M-80 640C260 650 270 250 560 240s330 420 640 400c220-14 230-300 520-330"/></svg>' }),
    el('div', { class: 'l-body' }, brand(), el('h1', {}, 'South-west London, by bus.'), el('div', { class: 'l-foot' }, el('div', { class: 'l-line' }, bar), el('div', { class: 'l-txt' }, what, pct)), start));
  let p = 0; load = { e, set(q, w) { p = Math.max(p, clamp(q, 0, 1)); bar.style.transform = `scaleX(${p})`; pct.textContent = Math.round(p * 100) + '%'; if (w && (WHAT[w] || w)) what.textContent = WHAT[w] || w; }, ready() { p = 1; bar.style.transform = 'scaleX(1)'; e.classList.add('ready'); start.querySelector('b').textContent = device() === 'key' ? 'Click or press a key to start' : 'Tap to start'; }, slow(t) { if (!e.classList.contains('ready') && !e.classList.contains('fail')) pct.textContent = t; }, fail(t) { e.classList.add('fail'); what.textContent = t + ' Tap to try again.'; e.addEventListener('click', () => location.reload()); addEventListener('keydown', () => location.reload(), { once: true }); }, gone() { e.classList.add('gone'); setTimeout(() => e.remove(), 900); } };
  root.replaceChildren(e); return load;
}

export function createMenu(ctx, act) {
  const root = document.getElementById('ui'), input = ctx.mods.input, host = el('div', { id: 'menu' }), veil = el('div', { id: 'veil' }), S = ctx.settings; root.append(host, veil);
  root.append(el('div', { id: 'rotate' }, icon('phone'), el('b', {}, 'Turn your phone sideways'), el('span', {}, 'The bus needs the width of the road.')));
  let stack = [], cur = null;

  /* ---------- plumbing ---------- */
  const click = k => { const s = ctx.mods.sound; if (s && s.ui) try { s.ui(k); } catch (e) { ctx.warn('sound.ui', e); } };
  const F = () => cur ? [...cur.e.querySelectorAll('[data-f]')].filter(x => !x.disabled && x.offsetParent !== null) : [];
  let at = null;
  /* a mouse lying still under a menu that has just opened must not choose: browsers report it as entering, and as moving by nothing */
  let mx = -1, my = -1, moved = false; addEventListener('pointermove', e => { moved = mx >= 0 && (e.clientX !== mx || e.clientY !== my); mx = e.clientX; my = e.clientY; }, { capture: true, passive: true });
  function focus(e, scroll = true) { if (at === e) return; if (at) at.classList.remove('focus'); at = e; if (!e) return; e.classList.add('focus'); if (cur) cur.last = e.dataset.f; if (e.onfocusrow) e.onfocusrow(); if (scroll && e.closest('.scroll')) e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  function move(d) {
    const list = F(); if (!list.length) return; if (!at || !list.includes(at)) return focus(list[0]);
    if ((d === 'left' || d === 'right') && at.adjust) { at.adjust(d === 'right' ? 1 : -1); click('move'); return; }
    if (at.adjust) { const e = list[list.indexOf(at) + (d === 'down' ? 1 : -1)]; if (e) { focus(e); click('move'); } return; }      // left and right change a row, so up and down go through all of them in reading order, both columns, and on to the button beside the list
    const a = at.getBoundingClientRect(), h = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1; let best = null, bs = 1e9;
    for (const e of list) if (e !== at) {
      const r = e.getBoundingClientRect(), main = h ? (sg > 0 ? r.left - a.right : a.left - r.right) : (sg > 0 ? r.top - a.bottom : a.top - r.bottom); if (main < -6) continue;
      const lo = h ? Math.max(a.top, r.top) - Math.min(a.bottom, r.bottom) : Math.max(a.left, r.left) - Math.min(a.right, r.right), side = Math.max(0, lo); if (h && side > 0) continue;
      const q = Math.max(0, main) + side * 2.2 + (h ? 0 : Math.abs(r.left - a.left) * .05); if (q < bs) { bs = q; best = e; }
    }
    if (best) { focus(best); click('move'); }
  }
  input.captures.unshift((n, repeat) => {
    if (!cur) return false;
    if (n === 'up' || n === 'down' || n === 'left' || n === 'right') move(n);
    else if (repeat) return true;
    else if (n === 'A') { if (at && at.isConnected) { at.classList.add('hit'); const e = at; setTimeout(() => e.classList.remove('hit'), 140); e.click(); } else focus(F()[0]); }
    else if (n === 'B') { if (cur.back) { click('back'); cur.back(); } }
    else if (n === 'menu') { if (cur.name === 'pause') act.resume(); else if (cur.menuKey) cur.menuKey(); }
    else if (cur.keys && cur.keys[n]) cur.keys[n]();
    return true;
  });
  function show(s, push = true) {
    if (cur) { cur.e.classList.add('out'); const o = cur.e; setTimeout(() => o.remove(), 220); if (push) stack.push(cur); }
    cur = s; at = null; host.replaceChildren(...[...host.children].filter(c => c.classList.contains('out')), s.e); s.e.classList.remove('out'); s.e.style.pointerEvents = 'none'; setTimeout(() => s.e.style.pointerEvents = '', 240);   // a double tap must not press what has just appeared
    input.menuOpen = true; document.body.classList.add('in-menu');
    const l = F(); focus(l.find(e => e.dataset.f === s.last) || l.find(e => e.dataset.first !== undefined) || l[0] || null, false);
  }
  function back() { const p = stack.pop(); if (!p) return; const o = cur.e; o.classList.add('out'); setTimeout(() => o.remove(), 220); cur = null; if (p.redraw) p.e = p.redraw(); show(p, false); }
  function hide() { stack = []; if (cur) { const o = cur.e; o.classList.add('out'); setTimeout(() => o.remove(), 260); } cur = null; at = null; input.menuOpen = false; document.body.classList.remove('in-menu'); }
  let fid = 0; const btn = (label, fn, o = {}) => { const b = el('button', { class: 'btn ' + (o.class || ''), 'data-f': o.id || 'f' + fid++, 'data-first': o.first, onclick: () => { click('ok'); fn(); }, onpointermove: e => { if (e.pointerType === 'mouse' && moved) focus(b, false); } }, o.lead, el('span', { class: 'b-txt' }, el('b', {}, label), o.sub ? el('small', {}, o.sub) : null), o.tail); return b; };
  const hints = (...h) => el('div', { class: 'hints' }, h.map(([g, t]) => el('span', {}, glyph(g, 'menu'), t)));
  ctx.on('device', () => { for (const h of host.querySelectorAll('.hints')) if (h._h) h.replaceWith(mkHints(h._h)); });
  const mkHints = l => { const h = hints(...l); h._h = l; return h; };
  const panel = (cls, ...k) => el('section', { class: 'screen ' + cls }, ...k);
  const head = (t, sub) => el('header', { class: 's-head' }, el('button', { class: 'backb', 'aria-label': 'Back', onclick: () => { if (cur && cur.back) { click('back'); cur.back(); } } }, icon('chevL')), el('div', {}, el('h2', {}, t), sub ? el('p', {}, sub) : null));
  /* a row whose value steps left and right */
  function row(label, opts, get, set, o = {}) {
    const val = el('span', { class: 'r-val' }), bar = o.bar ? el('span', { class: 'r-bar' }, Array.from({ length: opts.length - 1 }, () => el('i'))) : null, idx = () => Math.max(0, opts.findIndex(x => x[0] === get()));
    const draw = () => { const i = idx(); if (bar) [...bar.children].forEach((c, k) => c.classList.toggle('on', k < i)); val.textContent = opts[i][1]; r.classList.toggle('lo', !o.wrap && i === 0); r.classList.toggle('hi', !o.wrap && i === opts.length - 1); };
    const step = d => { let i = idx() + d; i = o.wrap ? (i + opts.length) % opts.length : clamp(i, 0, opts.length - 1); set(opts[i][0]); draw(); };
    const arrow = d => el('button', { class: 'r-arr', 'aria-label': d < 0 ? 'Less' : 'More', onclick: e => { e.stopPropagation(); focus(r, false); step(d); click('move'); } }, icon(d < 0 ? 'chevL' : 'chevR'));
    const r = el('div', { class: 'row ' + (o.class || ''), 'data-f': o.id || label, 'data-first': o.first, onclick: () => { const i = idx(); set(opts[(i + 1) % opts.length][0]); draw(); click('ok'); }, onpointermove: e => { if (e.pointerType === 'mouse' && moved) focus(r, false); } }, el('span', { class: 'r-lab' }, label, o.note ? el('small', {}, o.note) : null), el('span', { class: 'r-ctl' }, arrow(-1), bar, val, arrow(1)));
    r.adjust = step; draw(); return r;
  }

  /* ---------- a phone as the controller (remote.js, loaded apart so the game runs without it; nothing goes online until open()) ---------- */
  let makeRemote = null; import('./remote.js').then(m => { makeRemote = m.create; if (cur && cur.redraw && (cur.name === 'title' || cur.name === 'pause')) { const f = cur.last; cur.e.remove(); cur.e = cur.redraw(); cur.last = f; at = null; host.append(cur.e); focus(F().find(e => e.dataset.f === f) || F()[0], false); } }).catch(() => {});
  function phone() { try { const r = ctx.mods.remote ||= makeRemote(ctx); r.open(); show({ name: 'phone', e: panel('phone', head('Use phone as controller'), r.view(btn, back), mkHints([['A', 'Choose'], ['B', 'Back']])), back }); } catch (e) { ctx.warn('remote', e); } }
  const phoneBtn = cls => makeRemote ? btn('Use phone as controller', phone, { id: 'phone', class: cls }) : null;

  /* ---------- title ---------- */
  const routeChip = id => el('span', { class: 'chip' }, id.split('-')[0]);
  function title() {
    if (turned) return again();                                                                      // the season was changed during the drive that has just ended
    stack = []; const best = store.get('best', {}), on = act.kept(), R = on && ctx.data.routes[on.route], presets = act.presets().slice(0, on ? 1 : 9);      // the offer takes the place of the second shift, which is still under All shifts
    const mk = () => panel('title', el('div', { class: 't-col' }, brand(), el('div', { class: 't-main' },
      on ? btn(on.watch ? 'Carry on watching' : 'Carry on', () => act.start(on), { id: 'carry', first: true, class: 'hero', lead: routeChip(on.route), sub: `To ${R.to}, ${on.s === undefined ? 'at' : 'after'} ${cleanStop(R.stops[on.from].name)}` }) : null,
      presets.map((p, i) => btn(p.name, () => duty(p), { id: 'p' + i, first: !on && i === 0, class: !on && i === 0 ? 'hero' : 'second', lead: routeChip(p.route), sub: `${p.to - p.from + 1} stops, ${km(act.length(p))}, about ${act.minutes(p)} min` + (best[act.key(p)] ? `. Best grade ${best[act.key(p)][0].grade}` : '') })),
      el('div', { class: 't-watch' }, btn('Watch the route', () => act.watch(watchFor()), { id: 'watch', class: 'second', lead: icon('camera'), sub: watchSub() }), btn('Choose', () => pickWatch(), { id: 'wpick', class: 'second' })),
      el('div', { class: 't-row' }, act.full ? btn('All shifts', () => choose(), { id: 'all', class: 'quiet' }) : null, btn('Settings', () => settings(), { id: 'set', class: 'quiet' }), btn('Credits', () => credits(), { id: 'cred', class: 'quiet' }), phoneBtn('quiet')))), mkHints([['A', 'Choose']]));
    show({ name: 'title', e: mk(), redraw: mk }, false);
  }
  /* ---------- watching: the whole route with nobody at the controls ---------- */
  const watchFor = () => { const o = { route: 'R68-in', hour: 15.25, weather: 'clear', ...store.get('watch', {}) }; if (!ctx.data.routes[o.route]) o.route = Object.keys(ctx.data.routes)[0]; return o; };
  const watchSub = () => { const o = watchFor(), n = (l, v) => (l.find(x => x[0] === v) || l[0])[1].toLowerCase(), r = ctx.data.routes[o.route]; return `${r.route} to ${r.to}, ${n(TIMES, o.hour)}, ${n(WEATHER, o.weather)}`; };
  function pickWatch() {
    const o = watchFor(), ids = Object.keys(ctx.data.routes).filter(i => /^(R68|33)-/.test(i)).sort((a, b) => (b[0] === 'R') - (a[0] === 'R') || a.localeCompare(b)), set = (k, v) => { o[k] = v; store.set('watch', o); };
    const go = () => btn('Start watching', () => act.watch(o), { id: 'go', class: 'hero', first: true });
    show({ name: 'watch', e: panel('choose', head('Watch the route'), el('div', { class: 'c-body' }, el('div', { class: 'rows' }, row('Route', ids.map(i => [i, `${ctx.data.routes[i].route} to ${ctx.data.routes[i].to}`]), () => o.route, v => set('route', v), { wrap: true }), row('Time', TIMES, () => o.hour, v => set('hour', v), { wrap: true }), row('Weather', WEATHER, () => o.weather, v => set('weather', v), { wrap: true })), el('div', { class: 'c-sum' }, el('p', {}, 'The bus drives itself from the first stop to the last, then comes back. Nothing is scored.'), go())), mkHints([['A', 'Choose'], ['B', 'Back']])), back });
  }
  /* ---------- all shifts ---------- */
  function choose() {
    const R = ctx.data.routes, ids = Object.keys(R).filter(i => ctx.q.has('full') || /^(R68|33)-/.test(i)).sort((a, b) => (a.startsWith('R68') ? -2 : a.startsWith('33') ? -1 : 0) - (b.startsWith('R68') ? -2 : b.startsWith('33') ? -1 : 0) || a.localeCompare(b)), o = { route: ids[0], len: 'hop', from: 0 };
    const legs = () => { const n = R[o.route].stops.length - 1; return o.len === 'full' ? n : o.len === 'half' ? Math.ceil(n / 2) : Math.min(7, n); };
    const mk = () => {
      const e = panel('choose'), draw = keep => {
        const r = R[o.route], n = r.stops.length - 1, L = legs(); o.from = clamp(o.from, 0, n - L); const starts = o.len === 'full' ? [[0, cleanStop(r.stops[0].name)]] : r.stops.slice(0, n - L + 1).map(s => [s.i, cleanStop(s.name)]);
        const rows = [row('Route', ids.map(i => [i, `${R[i].route} to ${R[i].to}`]), () => o.route, v => { o.route = v; o.from = 0; draw('Route'); }, { wrap: true, first: true }), row('Length', [['hop', 'Short hop'], ['half', 'Half route'], ['full', 'Full route']], () => o.len, v => { o.len = v; draw('Length'); }), row('Start at', starts, () => o.from, v => { o.from = v; draw('Start at'); })];
        const p = { route: o.route, from: o.from, to: o.from + L }; const foc = keep;
        e.replaceChildren(head('Choose a shift'), el('div', { class: 'c-body' }, el('div', { class: 'rows' }, rows), el('div', { class: 'c-sum' }, routeChip(o.route), el('h3', {}, `${cleanStop(r.stops[p.from].name)} to ${cleanStop(r.stops[p.to].name)}`), el('p', {}, `${L + 1} stops, ${km(act.length(p))}, about ${act.minutes(p)} minutes`), btn('Take this shift', () => duty({ ...p, name: '' }), { id: 'go', class: 'hero' }))), mkHints([['A', 'Choose'], ['B', 'Back']]));
        if (foc) { at = null; focus([...e.querySelectorAll('[data-f]')].find(x => x.dataset.f === foc)); }
      }; draw(); return e;
    };
    show({ name: 'choose', e: mk(), back });
  }
  /* ---------- duty card ---------- */
  let duties = store.get('duty', { hour: 15.25, weather: 'clear' });
  function duty(p) {
    act.preview(p, duties);
    const mk = () => {
      const r = ctx.data.routes[p.route], rugby = r.stops.some(s => s.i >= p.from && s.i <= p.to && /^York Street/.test(s.name)), list = el('ol', { class: 'd-stops scroll' }), times = el('div'), sign = el('span');
      const draw = () => { const T = act.timetable(p); sign.textContent = 'Sign on ' + hhmm(duties.hour); list.replaceChildren(...r.stops.slice(p.from, p.to + 1).map(s => el('li', {}, el('time', {}, hhmm(duties.hour + (s.i === p.from ? T[s.i].dep : T[s.i].arr) / 3600)), el('i'), el('span', {}, cleanStop(s.name), cleanLetter(s.letter) ? el('small', {}, cleanLetter(s.letter)) : null)))); };
      const set = (k, v) => { duties = { ...duties, [k]: v }; store.set('duty', duties); act.preview(p, duties); draw(); }; draw();
      return panel('duty', el('div', { class: 'd-card' }, el('div', { class: 'd-head' }, routeChip(p.route), el('div', {}, el('b', {}, 'towards ' + r.to), sign)), list),
        el('div', { class: 'd-side' }, head('Your duty', `${p.to - p.from + 1} stops, ${km(act.length(p))}, about ${act.minutes(p)} minutes`), el('div', { class: 'rows' }, row('Time', TIMES, () => duties.hour, v => set('hour', v), { wrap: true }), row('Weather', WEATHER, () => duties.weather, v => set('weather', v), { wrap: true }), rugby ? row('Match day', yn, () => !!duties.match, v => set('match', v), { note: 'Rugby at Twickenham' }) : null), btn('Start driving', () => act.start({ ...p, ...duties, match: rugby && !!duties.match }), { id: 'go', first: true, class: 'hero' }), mkHints([['A', 'Start'], ['B', 'Back']])));
    };
    show({ name: 'duty', e: mk(), back: () => { back(); act.preview(null); } });
  }
  /* ---------- settings ---------- */
  /* the season's pictures are chosen while loading: on the title a change loads the page again, during a drive that waits until the title comes back */
  let turned = '', soon = 0; const again = () => { const u = new URL(location.href); u.searchParams.delete('season'); clearTimeout(soon); soon = setTimeout(() => location.replace(u.href), 350); };
  const turn = v => { if (v === (turned || SEASON)) return; turned = v === SEASON ? '' : v; ctx.setSetting('season', v); clearTimeout(soon); if (turned && ctx.phase !== 'paused') again(); };
  const lv = Array.from({ length: 11 }, (_, i) => [i, String(i)]), put = k => v => ctx.setSetting(k, v), g = k => () => S[k], yn = [[false, 'Off'], [true, 'On']];
  function settings() {
    const mk = () => panel('settings', head('Settings'), el('div', { class: 'rows scroll two' },
      el('h3', {}, 'Driving'), row('Steering help', [['off', 'Off'], ['gentle', 'Gentle'], ['strong', 'Strong']], g('steerHelp'), put('steerHelp'), { first: true, note: 'Keeps the bus in its lane' }), row('Sensitivity', lv.slice(1), g('sens'), put('sens'), { bar: true }), row('Invert look', yn, g('invert'), put('invert')), row('Driving tips', yn, g('tips'), v => { ctx.setSetting('tips', v); if (v) act.retip(); }),
      el('h3', {}, 'Picture'), row('Start in', [['cab', 'Cab'], ['chase', 'Behind the bus'], ['road', 'Roadside'], ['seat', 'Passenger seat']], g('cam'), put('cam'), { note: 'Camera view' }), row('Graphics', [['auto', 'Auto'], ['smooth', 'Smooth'], ['balanced', 'Balanced'], ['best', 'Best']], () => ({ low: 'smooth', high: 'best' })[S.quality] || S.quality, put('quality'), { note: 'Auto suits this device' }), row('Season', [['autumn', 'Autumn'], ['summer', 'Summer']], () => turned || SEASON, turn, { note: ctx.phase === 'paused' ? 'From the next start' : 'Loads the game again' }), row('Show frame rate', yn, g('fps'), put('fps')), row('Subtitles', yn, g('subtitles'), put('subtitles')),
      el('h3', {}, 'Sound'), row('Everything', lv, g('volume'), put('volume'), { bar: true }), row('Voices', lv, g('voices'), put('voices'), { bar: true }), row('Engine', lv, g('engine'), put('engine'), { bar: true }), row('Street', lv, g('ambience'), put('ambience'), { bar: true }), row('Music', lv, g('music'), put('music'), { bar: true })), mkHints([['A', 'Change'], ['B', 'Back']]));
    show({ name: 'settings', e: mk(), back });
  }
  /* ---------- credits ---------- */
  let made = null;
  function credits() {
    const body = el('div', { class: 'cr scroll' }); const fill = () => {
      const extra = (made || []).filter(x => x.module !== 'SOURCES' && !REQUIRED.includes(x.text)), by = {}; for (const x of extra) (by[x.module] ||= []).push(x.text);
      body.replaceChildren(el('h3', {}, 'Map data'), ...REQUIRED.map(t => el('p', {}, t)), ...Object.entries(by).flatMap(([m, l]) => [el('h3', {}, { people: 'People', bus: 'Bus', cars: 'Traffic', traffic: 'Traffic', ground: 'Ground', nature: 'Trees and gardens', buildings: 'Buildings', light: 'Sky and light', sound: 'Sound', furniture: 'Street furniture', game: 'Lettering and interface', script: 'Words' }[m] || m[0].toUpperCase() + m.slice(1)), ...l.map(t => el('p', {}, t))]),
        el('h3', {}, 'Please note'), el('p', {}, 'Riverside Buses is an invented operator. The shops, passengers and incidents are invented too. Not connected with Transport for London or any bus company.')); };
    fill(); if (!made) fetch('data/credits.json').then(r => r.ok ? r.json() : null).then(j => { if (Array.isArray(j)) { made = j; fill(); } }).catch(() => {});
    show({ name: 'credits', e: panel('credits', head('Credits'), body, mkHints([['B', 'Back']])), back, scroll: body });
  }
  /* ---------- pause ---------- */
  function pause() {
    if (act.watching()) { const mk = () => panel('pause', el('div', { class: 'p-col' }, el('h2', {}, 'Paused'), btn('Carry on watching', act.resume, { id: 'res', first: true, class: 'hero' }), btn('Drive from here', act.driveHere, { id: 'here', class: 'line', sub: 'Take the wheel for the rest of the route' }), el('div', { class: 't-row' }, btn('Next route', act.watchNext, { id: 'wn', class: 'line' }), btn('Stop watching', act.quit, { id: 'end', class: 'line' }), btn('Settings', settings, { id: 'set', class: 'line' }), phoneBtn('line'))), mkHints([['A', 'Choose'], ['B', 'Carry on']])); return show({ name: 'pause', e: mk(), redraw: mk, back: act.resume }, false); }
    const mk = () => panel('pause', el('div', { class: 'p-col' }, el('h2', {}, 'Paused'), btn('Carry on', act.resume, { id: 'res', first: true, class: 'hero' }), btn('Back on the road', act.rescue, { id: 'resc', class: 'line', sub: 'Puts the bus in its lane if it is stuck' }), el('div', { class: 't-row' }, btn('Settings', settings, { id: 'set', class: 'line' }), btn('Start again', act.restart, { id: 'again', class: 'line' }), btn('End shift', () => confirm('End the shift here?', 'You will get a report on the driving so far.', 'End shift', act.endEarly), { id: 'end', class: 'line' }), phoneBtn('line'))), keysCard(), mkHints([['A', 'Choose'], ['B', 'Carry on']]));
    show({ name: 'pause', e: mk(), redraw: mk, back: act.resume }, false);
  }
  function confirm(t, sub, yes, fn) { show({ name: 'confirm', e: panel('confirm', el('div', { class: 'p-col' }, el('h2', {}, t), el('p', {}, sub), el('div', { class: 't-row' }, btn(yes, fn, { class: 'hero', id: 'y' }), btn('Keep driving', () => back(), { class: 'line', id: 'n', first: true })))), back }); }
  const keysCard = () => { const t = device() === 'touch', L = t ? [['LS', 'Left thumb: steer'], ['RT', 'Slide up for more'], ['LT', 'Stopped? Let go, then hold to reverse'], ['A', 'Open and close'], ['LB', 'Indicate'], ['right', 'Change view'], ['RS', 'Drag it to look round']] : [['LS', 'Steer'], ['RT', 'Accelerate'], ['LT', 'Brake'], ['A', 'Doors'], ['LB', 'Indicate left'], ['RB', 'Indicate right'], ['Y', 'Horn'], ['X', 'Kneel'], ['B', 'Handbrake'], ['right', 'Change view'], ['up', 'Wipers'], ['down', 'Headlights'], ['RS', 'Look round'], ['LT', 'Let go, then hold: reverse']]; return el('div', { class: 'keys' }, L.map(([k, v]) => el('div', {}, glyph(k), el('span', {}, v)))); };
  /* ---------- report ---------- */
  function report(r, remarks, list, rank) {
    stack = []; const lt = r.late, late = Math.abs(lt) < 75 ? 'On time' : Math.round(Math.abs(lt) / 60) + ' min ' + (lt > 0 ? 'late' : 'early'), stat = (v, k) => el('div', {}, el('b', {}, v), el('span', {}, k));
    const long = r.grade.length > 2, none = r.early, rep = panel('report', el('div', { class: 'r-paper' },
      el('div', { class: 'r-head' }, el('div', {}, el('h2', {}, 'Driver’s report'), el('p', {}, `${r.route.split('-')[0]}  ${cleanStop(r.fromName)} to ${cleanStop(r.toName)}`)), el('div', { class: 'r-grade' + (long && !none ? ' long' : '') }, el('b', {}, none ? '–' : r.grade), el('span', {}, r.verdict))),
      el('div', { class: 'r-stats' }, stat(r.score.toLocaleString('en-GB'), 'points'), stat(`${r.stopsServed} of ${r.planned}`, 'stops served'), stat(r.passengers, 'boarded'), stat(late, 'at the end')),
      el('div', { class: 'r-cats' }, r.cats.map(c => el('div', { class: c.pct >= 66 ? '' : c.pct >= 45 ? 'mid' : 'low' }, el('span', {}, c.name), el('i', {}, el('u', { style: { transform: `scaleX(${c.pct / 100})` } })), el('b', {}, c.pct)))),),
      el('div', { class: 'r-side' }, el('div', { class: 'r-rem scroll' }, r.headline ? el('h3', {}, r.headline) : null, remarks.slice(0, 4).map(t => el('p', {}, t)), r.quote && r.quote.text ? el('blockquote', {}, '“' + r.quote.text + '”', el('cite', {}, r.quote.who || 'A passenger')) : null), !list.length ? null : el('div', { class: 'r-best' }, el('h3', {}, rank === 0 && list.length > 1 ? 'A new best on this shift' : 'Best on this shift'), el('ol', {}, list.slice(0, 3).map((b, i) => el('li', { class: i === rank ? 'me' : '' }, el('b', {}, b.grade), el('span', {}, b.score.toLocaleString('en-GB')), el('small', {}, b.date))))), el('div', { class: 't-row' }, btn('Drive again', act.restart, { id: 'again', first: true, class: 'hero' }), btn('Finish', act.quit, { id: 'quit', class: 'line' })), mkHints([['A', 'Choose']])));
    show({ name: 'report', e: rep, back: act.quit }, false);
  }
  return { title, choose, duty, settings, credits, pause, report, hide, back, get open() { return !!cur; }, get name() { return cur && cur.name; },
    veil(on, text) { veil.textContent = text || ''; veil.classList.toggle('on', !!on); },
    update(dt) { if (cur && input.scroll) { const s = cur.e.querySelector('.scroll'); if (s) s.scrollTop += input.scroll * dt * 700; } } };
}
