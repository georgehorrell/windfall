// Small shared UI helpers: element builder, line icons, button glyphs, settings store. Used by input, hud, menu and game.
export const el = (tag, props = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c !== null && c !== undefined && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const I = {
  doors: '<rect x="4" y="3" width="16" height="18" rx="1.6"/><path d="M12 3v18M9 11v3M15 11v3"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 1.8H4.4zM10 21h4M12 5V3"/>',
  horn: '<path d="M4 10v4h3.5l7 4V6l-7 4zM17.5 9.5a4 4 0 0 1 0 5M20 7a7.6 7.6 0 0 1 0 10"/>',
  left: '<path d="M11 5 4 12l7 7v-4.2h9V9.2h-9z"/>', right: '<path d="m13 5 7 7-7 7v-4.2H4V9.2h9z"/>',
  camera: '<path d="M3.5 7.5h4L9 5h6l1.5 2.5h4v11h-17z"/><circle cx="12" cy="12.8" r="3.4"/>',
  pause: '<path d="M8.5 5v14M15.5 5v14"/>', more: '<g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></g>', close: '<path d="m6 6 12 12M18 6 6 18"/>',
  handbrake: '<circle cx="12" cy="12" r="6"/><path d="M4 6.5a9.6 9.6 0 0 0 0 11M20 6.5a9.6 9.6 0 0 1 0 11M10.4 15V9h2a1.8 1.8 0 0 1 0 3.6h-2"/>',
  kneel: '<path d="M4 5h16v9H4zM4 9.5h16M12 16v5M9.5 18.8 12 21l2.5-2.2"/>',
  wipers: '<path d="M3 15a13 13 0 0 1 18 0M12 20 7 10.6M12 20l6-8.4"/><circle cx="12" cy="20" r=".8"/>',
  lights: '<path d="M10 6c5 0 8 2.5 8 6s-3 6-8 6c-1.6-2-1.6-10 0-12zM7 8l-4 1M6.6 12H2.5M7 16l-4 1"/>',
  hazard: '<path d="M12 4 3 19.5h18zM12 9.5 7.8 16.8h8.4z"/>', back: '<path d="M4 12a8 8 0 1 0 2.6-5.9L4 8.5M4 4v4.5h4.5"/>',
  phone: '<rect x="2.5" y="7" width="19" height="10" rx="2"/><path d="M5.5 10.5v3"/>', chevL: '<path d="m14.5 5-7 7 7 7"/>', chevR: '<path d="m9.5 5 7 7-7 7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.2 2"/>', person: '<circle cx="12" cy="6.5" r="3.2"/><path d="M5.5 20.5c0-5 2.4-8 6.5-8s6.5 3 6.5 8"/>',
};
export const icon = (n, cls = '') => el('span', { class: 'ic ' + cls, html: `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>` });
/* The mark: a reach of the river bending through a field. */
export const MARK = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="13" fill="#f3ead6"/><path d="M-2 46C12 46 13 18 27 18s12 28 25 28c6 0 9-4 14-9" fill="none" stroke="#0f3b31" stroke-width="10"/><path d="M-2 46C12 46 13 18 27 18s12 28 25 28c6 0 9-4 14-9" fill="none" stroke="#ffb02e" stroke-width="1.7" stroke-dasharray="4 4"/></svg>';
export const brand = () => el('div', { class: 'brand' }, el('span', { class: 'mark', html: MARK }), el('span', { class: 'word' }, 'Riverside Buses'));

const KEYS = { A: 'F', B: 'Space', X: 'K', Y: 'H', LB: 'Q', RB: 'E', LT: 'S', RT: 'W', LS: 'A D', RS: ', .', up: 'R', down: 'L', right: 'C', left: 'V', menu: 'Esc', view: 'Backspace' };
const MENUKEYS = { A: 'Enter', B: 'Esc', X: '2', Y: '3' };
const TOUCH = { A: ['doors', 'Doors'], B: ['handbrake', 'Handbrake'], X: ['kneel', 'Kneel'], Y: ['horn', 'Horn'], LB: ['left', ''], RB: ['right', ''], LT: [null, 'Brake'], RT: [null, 'Go'], LS: [null, 'Steer'], RS: [null, 'Road'], right: ['camera', ''], menu: ['pause', ''], view: ['back', ''] };
export const device = () => document.body.dataset.device || 'touch';
/* A picture of the control for the device in hand. */
export function glyph(name, where = 'drive') {
  const d = device();
  if (d === 'pad') return el('span', { class: 'gl gl-pad gl-' + name }, { up: '↑', down: '↓', left: '←', right: '→', menu: '≡', view: '⧉', LS: 'L', RS: 'R' }[name] || name);
  if (d === 'key') return el('span', { class: 'gl gl-key' }, where === 'menu' && MENUKEYS[name] || KEYS[name] || name);
  if (where === 'menu') return null;
  const t = TOUCH[name]; if (!t) return null;
  return el('span', { class: 'gl gl-touch' }, t[0] ? icon(t[0]) : null, t[1] || null);
}

export const store = {
  get(k, d) { try { const v = localStorage.getItem('riverside-bus:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('riverside-bus:' + k, JSON.stringify(v)); } catch {} },
};
export const DEFAULTS = { steerHelp: 'gentle', sens: 5, invert: false, cam: 'cab', volume: 8, voices: 8, engine: 7, ambience: 7, music: 7, quality: 'auto', season: 'autumn', fps: false, subtitles: true, tips: true };
export function initSettings(ctx) {
  if (ctx.settings) return ctx.settings;
  const s = ctx.settings = { ...DEFAULTS, ...store.get('settings', {}) }, tier = () => { if (!ctx.q.has('tier')) ctx.quality.tier = s.quality === 'best' || s.quality === 'high' ? 2 : 1; };
  if (s.cam === 'upper') s.cam = 'seat';                                                             // the top deck went when the buses became single deckers
  tier();
  ctx.setSetting = (k, v) => { s[k] = v; store.set('settings', s); if (k === 'quality') tier(); ctx.emit('settings', settingsOut(ctx, k)); };
  return s;
}
/* what other modules hear: the stored values plus help as 0, 1, 2 for bus/drive.js */
export const settingsOut = (ctx, changed) => ({ ...ctx.settings, help: { off: 0, gentle: 1, strong: 2 }[ctx.settings.steerHelp] ?? 1, ...(changed === 'quality' ? { tier: ctx.quality.tier } : {}), changed });
export const mph = v => v * 2.23694;
export const km = m => (m / 1000).toFixed(m < 9950 ? 1 : 0) + ' km';
export const hhmm = h => { const m = Math.round(((h % 24 + 24) % 24) * 60) % 1440; return String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
/* "York Street / Twickenham" is the official form; on signs show the part that names the place. */
export const cleanStop = n => n.replace(/\s*\/\s*/g, ', ');
export const cleanLetter = l => l && !l.startsWith('->') ? l : '';
