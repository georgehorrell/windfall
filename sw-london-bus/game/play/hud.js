// The driving display: next stop, lateness, speed, mood, prompts, subtitles, dialogue, score pops. Reads state, never writes it.
import { el, icon, glyph, mph, cleanStop } from './ui-kit.js';
import { clamp } from '../core/geo.js';

const MOODS = [[82, 'Delighted'], [66, 'Content'], [50, 'Settled'], [34, 'Restless'], [18, 'Grumbling'], [-1, 'Furious']];
export function createHud(ctx) {
  const root = document.getElementById('ui'), input = ctx.mods.input;
  const txt = (e, v) => { v = String(v); if (e._t !== v) { e._t = v; e.textContent = v; } }, cls = (e, c, on) => { on = !!on; const k = '_' + c; if (e[k] !== on) { e[k] = on; e.classList.toggle(c, on); } };
  const st = (e, k, v) => { if (e['$' + k] !== v) { e['$' + k] = v; e.style.setProperty(k, v); } };

  /* next stop */
  const nRoute = el('b', { class: 'n-route' }), nLed = el('span', { class: 'n-name' }), nSub = el('span', { class: 'n-sub' }, 'Next stop'), nDist = el('span', { class: 'n-dist' }), nLate = el('span', { class: 'n-late' });
  const nPips = el('div', { class: 'n-pips' });
  const next = el('div', { class: 'h-next' }, el('div', { class: 'n-led' }, nRoute, el('div', { class: 'n-clip' }, nLed)), el('div', { class: 'n-row' }, nDist, nSub, nLate), nPips);
  /* mood and score */
  const mWord = el('b'), mFill = el('i'), mScore = el('span', { class: 'm-score' }), mAboard = el('span', { class: 'm-aboard' });
  const pops = el('div', { class: 'pops', 'aria-live': 'polite' });
  const mood = el('div', { class: 'h-mood' }, el('div', { class: 'm-row' }, mWord, el('span', { class: 'm-pts' }, mScore, ' points')), el('div', { class: 'm-bar' }, mFill), el('div', { class: 'm-row small' }, mAboard), pops);
  /* speed */
  const sNum = el('b', { class: 's-num' }, '0'), sRev = el('span', { class: 's-rev', 'aria-label': 'Reverse' }, 'R'), sLim = el('span', { class: 's-lim' }, '20'), iL = icon('left', 's-ind'), iR = icon('right', 's-ind'), sig = el('span', { class: 's-sig' }, el('i'), el('i'), el('i'));
  const tDoors = el('span', { class: 'tell' }, icon('doors'), el('span')), tBell = el('span', { class: 'tell amber' }, icon('bell'), 'Stopping'), tBrake = el('span', { class: 'tell' }, icon('handbrake'), 'Handbrake'), tKneel = el('span', { class: 'tell' }, icon('kneel'), 'Lowered');
  const speed = el('div', { class: 'h-speed' }, el('div', { class: 'tells' }, tBell, tDoors, tKneel, tBrake), el('div', { class: 's-row' }, iL, el('div', { class: 's-dial' }, sNum, el('span', { class: 's-unit' }, 'mph')), sRev, sLim, sig, iR));
  /* stopping aid */
  const aBus = el('div', { class: 'a-bus' }), aFlag = el('div', { class: 'a-flag' }), aTxt = el('div', { class: 'a-txt' }), aGap = el('div', { class: 'a-txt' });
  const aid = el('div', { class: 'h-aid' }, el('div', { class: 'a-kerb' }, aFlag, aBus), el('div', { class: 'a-row' }, aTxt, aGap));
  /* words */
  const prompt = el('div', { class: 'h-prompt', 'aria-live': 'polite', onpointerdown: e => { if (!prompt.classList.contains('tap')) return; e.stopPropagation(); ctx.emit('button', { name: 'view' }); } }), subs = el('div', { class: 'h-subs' }), dlg = el('div', { class: 'h-dialog' }), low = el('div', { class: 'h-low' }, aid, prompt, subs, dlg);
  const hud = el('div', { id: 'hud' }, next, mood, speed, low), toast = el('div', { class: 'toast', role: 'status' });
  root.append(hud, toast);

  /* ---------- prompts: one at a time; `key` stops needless rebuilding ---------- */
  let pKey = null, pParts = null;
  function setPrompt(key, parts, tone = '') {
    const k = key && key + ctx.mods.input.device; if (k === pKey) return; pKey = k; pParts = parts;
    const touch = ctx.mods.input.device === 'touch', view = !!key && parts.some(p => p.view);      // the ones that put you back on the road: up out of the way of what you are stuck behind; by touch the whole box is the button
    prompt.className = 'h-prompt ' + tone + (key ? ' on' : '') + (view ? ' top' : '') + (view && touch ? ' tap' : ''); if (view) hud.append(prompt); else low.insertBefore(prompt, subs);
    if (key) prompt.replaceChildren(...parts.map(p => typeof p === 'string' ? el('span', {}, p) : p.view ? touch ? el('b', {}, 'Tap') : glyph('view') : glyph(p.g) || '').filter(Boolean));
  }

  /* ---------- subtitles ---------- */
  let q = [], cur = null, subT = 0;
  const WHO = { control: 'Control', announce: 'Announcement' };
  ctx.on('say', d => {
    if (!d || !d.text || ctx.settings && !ctx.settings.subtitles) return;
    if (d.kind === 'announce' && (cur && cur.kind === 'announce')) { cur = null; }
    q.push(d); if (q.length > 4) q.splice(0, q.length - 4);
  });
  function stepSubs(dt) {
    if (cur && (subT -= dt) > 0) return;
    if (cur) { cur = null; cls(subs, 'on', false); }
    if (!q.length || dialog) return;
    cur = q.shift(); subT = cur.dur || clamp(1.4 + cur.text.length * .055, 2.4, 8) * (q.length > 1 ? .75 : 1);
    subs.replaceChildren(el('b', { class: 'w-' + (cur.kind || 'passenger') }, cur.who ? name(cur.who) : WHO[cur.kind] || 'Passenger'), el('span', {}, cur.text)); cls(subs, 'on', true);
  }

  /* ---------- dialogue ---------- */
  const name = w => !w ? 'Passenger' : / two$/.test(w) ? 'Other ' + w[0].toLowerCase() + w.slice(1, -5) : w.replace(/, one$/, '');   // two people of a kind talking: Friend, Other friend
  let dialog = null; const BTN = ['A', 'X', 'Y'];
  function choose(i) { if (!dialog || dialog.age < .35 || !dialog.choices[i]) return; const d = dialog; closeDialog(); ctx.emit('dialog:choice', { id: d.id, index: i }); }
  function closeDialog() { dialog = null; cls(dlg, 'on', false); cls(hud, 'talking', false); }
  function drawDialog() {
    const d = dialog, bar = el('i');
    dlg.replaceChildren(el('div', { class: 'd-who' }, name(d.who), d.timeout ? el('span', { class: 'd-time' }, bar) : null), el('p', {}, d.text),
      el('div', { class: 'd-choices' }, d.choices.map((c, i) => el('button', { class: 'd-choice', onpointerdown: e => { e.preventDefault(); e.stopPropagation(); }, onclick: () => choose(i) }, input.device === 'touch' ? null : glyph(BTN[i], 'menu') && (input.device === 'key' ? el('span', { class: 'gl gl-key' }, i + 1) : glyph(BTN[i])), el('span', {}, c.label)))));
    d.bar = bar;
  }
  ctx.on('dialog', d => { if (!d) return; dialog = { ...d, choices: (d.choices || []).slice(0, 3), age: 0 }; if (!dialog.choices.length) dialog.choices = [{ label: 'Carry on' }]; q = q.filter(x => x.kind !== 'passenger'); drawDialog(); cls(dlg, 'low', !!d.road); cls(dlg, 'side', !d.road); cls(dlg, 'on', true); cls(hud, 'talking', true); });
  ctx.on('dialog:end', d => { if (dialog && (!d || !d.id || d.id === dialog.id)) closeDialog(); });
  ctx.on('device', () => { if (dialog) drawDialog(); const k = pParts; pKey = null; if (k && prompt.classList.contains('on')) prompt.replaceChildren(); });
  if (input) input.captures.push((n) => { if (!dialog || ctx.phase !== 'drive' || input.menuOpen || dialog.age < .35) return false; const i = BTN.indexOf(n); if (i < 0 || i >= dialog.choices.length) return false; choose(i); return true; });

  /* ---------- pops ---------- */
  function pop(delta, reason, tone) {
    const same = [...pops.children].find(p => p._r === reason && !p._gone);
    if (same) { same._d += delta; same.firstChild.textContent = (same._d > 0 ? '+' : '−') + Math.abs(same._d); same._life = 2.6; return; }
    const p = el('div', { class: 'pop ' + (tone || (delta < 0 ? 'bad' : 'good')) }, el('b', {}, (delta > 0 ? '+' : '−') + Math.abs(delta)), el('span', {}, reason)); p._r = reason; p._d = delta; p._life = tone === 'bad' ? 3.6 : 2.6;
    pops.append(p); while (pops.children.length > 3) pops.firstChild.remove();
  }
  let toastT = 0; const showToast = (t, s = 3.2) => { t = t.replace(/\bpress ([AX])\b/, (m, k) => input.device === 'touch' ? (k === 'A' ? 'tap Doors' : 'tap Kneel') : input.device === 'key' ? 'press ' + (k === 'A' ? 'F' : 'K') : m); txt(toast, t); cls(toast, 'on', true); toastT = s; };
  ctx.on('toast', d => d && d.text && showToast(d.text, d.time));

  let blink = 0, shownScore = 0, slowT = 0, pipFor = null;
  function update(dt, view) {
    if (toastT > 0 && (toastT -= dt) <= 0) cls(toast, 'on', false);
    const on = ctx.phase === 'drive' && !!view; cls(hud, 'on', on); if (!on) return;
    stepSubs(dt); for (const p of [...pops.children]) if ((p._life -= dt) <= 0) { p._gone = true; p.classList.add('gone'); if (p._life < -.4) p.remove(); }
    if (dialog) { dialog.age += dt; if (dialog.timeout) { st(dialog.bar, 'transform', `scaleX(${clamp(1 - dialog.age / dialog.timeout, 0, 1).toFixed(3)})`); if (dialog.age > dialog.timeout + .5) { const d = dialog; closeDialog(); ctx.emit('dialog:choice', { id: d.id, index: -1, timeout: true }); } } }
    const b = ctx.state.bus, S = ctx.state.shift, v = view;
    /* speed */
    const m = mph(Math.abs(b.v)), lim = v.limit; txt(sNum, m < .5 ? 0 : Math.round(m)); txt(sLim, lim); cls(speed, 'over', m > lim + 3); cls(speed, 'near', m > lim + .5 && m <= lim + 3);
    blink = (blink + dt) % .78; const lit = blink < .42; cls(iL, 'lit', lit && (b.ind === 1 || b.ind === 2)); cls(iR, 'lit', lit && (b.ind === -1 || b.ind === 2));
    cls(tBell, 'on', S.bell); cls(tDoors, 'on', b.doors > .05); txt(tDoors.lastChild, b.doors > .95 ? 'Doors open' : 'Doors moving'); cls(tKneel, 'on', b.kneel > .5); cls(tBrake, 'on', b.handbrake && Math.abs(b.v) < .3 && !S.atStop);
    cls(speed, 'rev', b.reversing); cls(sig, 'on', !!v.signal); if (v.signal) for (let i = 0; i < 3; i++) cls(sig.children[i], 'lit', v.signal === 'r' && i === 0 || v.signal === 'ra' && i < 2 || v.signal === 'a' && i === 1 || v.signal === 'g' && i === 2);
    cls(hud, 'still', Math.abs(b.v) < .5);
    /* next stop */
    txt(nRoute, v.route); const name = cleanStop(v.stopName); if (nLed._t !== name) { txt(nLed, name); nLed.style.animation = 'none'; const over = nLed.scrollWidth - nLed.parentNode.clientWidth; nLed.style.setProperty('--over', -Math.max(0, over) + 'px'); nLed.style.animation = over > 4 ? '' : 'none'; }
    txt(nSub, v.sub); txt(nDist, v.distText); txt(nLate, v.lateText); nLate.className = 'n-late ' + v.lateTone;
    const pk = v.from + ':' + v.to; if (pipFor !== pk) { pipFor = pk; nPips.replaceChildren(...Array.from({ length: Math.min(60, v.to - v.from + 1) }, () => el('i'))); }
    for (let i = 0; i < nPips.children.length; i++) { cls(nPips.children[i], 'done', v.from + i < S.next); cls(nPips.children[i], 'now', v.from + i === S.next); }
    /* mood */
    slowT -= dt; if (slowT <= 0) { slowT = .25; txt(mWord, MOODS.find(x => S.mood >= x[0])[1]); st(mFill, 'transform', `scaleX(${(S.mood / 100).toFixed(3)})`); mood.dataset.tone = S.mood > 50 ? 'good' : S.mood > 30 ? 'mid' : 'bad'; txt(mAboard, S.aboard + (S.standing > 0 ? ` aboard, ${S.standing} standing` : ' aboard')); }
    shownScore += (S.score - shownScore) * Math.min(1, dt * 7); if (Math.abs(S.score - shownScore) < 1) shownScore = S.score; txt(mScore, Math.round(shownScore).toLocaleString('en-GB'));
    /* stopping aid */
    const a = v.aid; cls(aid, 'on', !!a && !dialog); if (a) {
      const k = clamp(a.along / 16, -1, 1); st(aBus, '--x', (k * 30).toFixed(1) + '%'); st(aBus, '--y', (clamp(a.gap === null ? .6 : a.gap, 0, 2) * .42).toFixed(2) + 'em');
      txt(aTxt, Math.abs(a.along) < 1.2 ? 'Level with flag' : a.along < 0 ? Math.round(-a.along) + ' m to flag' : Math.round(a.along) + ' m past flag'); txt(aGap, a.gap === null ? '' : 'Kerb ' + (a.gap < .95 ? Math.max(0, Math.round(a.gap * 10) * 10) + ' cm' : a.gap.toFixed(1) + ' m')); cls(aid, 'good', Math.abs(a.along) < 2.5 && (a.gap === null || a.gap < .75));
    }
  }
  const reset = () => { q = []; cur = null; cls(subs, 'on', false); closeDialog(); pops.replaceChildren(); shownScore = 0; setPrompt(null); };
  return { update, setPrompt, pop, toast: showToast, reset, get dialog() { return dialog; } };
}
