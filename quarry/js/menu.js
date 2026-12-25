'use strict';
/* Front end: title screen, main menu, pause, settings and how to play. The world keeps drawing behind all of them. */

const front = $('front'), frontPane = $('frontPane');
let started = false, paused = false, splashUp = false, menuName = '', freshWorld = false, titleYaw = 0.6;
const frontOpen = () => !front.hidden;
function syncChrome() { document.body.classList.toggle('infront', !started || paused); }
function hideFront() { front.hidden = true; splashUp = false; if (!uiOpen) setFocus(null); syncChrome(); }

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
function logo(big) { const h = el('h1', 'logo' + (big ? ' big' : '')); h.append(el('span', '', 'VOXEL'), document.createElement('br'), el('span', 'q', 'QUARRY')); return h; }
function item(label, sub, fn, cls) {
  const b = el('button', 'mbtn foc' + (cls ? ' ' + cls : '')); b.type = 'button';
  b.append(el('span', '', label)); if (sub) b.append(el('small', '', sub));
  b.addEventListener('click', () => { SFX.slot(); fn(); });
  return b;
}
const when = ts => new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const onOff = v => v ? 'On' : 'Off';
const PHONE_OK = typeof setPhone === 'function' && !SANDBOXED;   // pairing needs outside connections, which the Claude app's frame does not allow

function showSplash() {
  started = false; paused = false; splashUp = true; menuName = 'splash';
  front.hidden = false; front.className = 'splash';
  frontPane.textContent = '';
  frontPane.append(logo(true), el('p', 'tag', 'Mine it. Wire it. Let the quarry dig.'), el('p', 'prompt', matchMedia('(pointer: coarse)').matches ? 'TAP TO START' : 'CLICK OR PRESS ANY BUTTON'));
  setFocus(null); syncChrome();
}
// the first tap also lets iPhone hand the page controller input and sound
function leaveSplash() { if (!splashUp) return; splashUp = false; audioStart(); SFX.open(); showMenu('title'); }
front.addEventListener('click', () => { if (splashUp) leaveSplash(); });

function showMenu(name, keepIndex) {
  if (uiOpen) return;
  if (name === 'pause') { if (!started) name = 'title'; else if (!paused) { paused = true; saveNow(); for (const k in keys) keys[k] = false; if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock(); } }
  if (name === 'help' && !frontOpen()) paused = started;                       // opened straight from the game with H
  menuName = name; splashUp = false;
  front.hidden = false; front.className = 'menu ' + name;
  frontPane.textContent = '';
  const w = worldMeta(worldId), list = el('div', 'items'), back = started ? 'pause' : 'title';
  if (name === 'title') {
    frontPane.append(logo(false));
    list.append(
      item(freshWorld ? 'Start' : 'Continue', (w ? w.name : 'World') + ' · ' + (mode === 'creative' ? 'Creative' : 'Survival') + (w && !freshWorld ? ' · ' + when(w.played) : ''), enterGame, 'primary'),
      item('New world', '', newWorld),
      item('Worlds', worldIndex.list.length + ' saved', () => openUI({ worlds: true })),
      item('Settings', '', () => showMenu('settings')),
      item('How to play', '', () => showMenu('help')),
      item('Credits', '', () => showMenu('credits')));
    if (PHONE_OK && !matchMedia('(pointer: coarse)').matches) list.children[3].after(item('Phone controller', phone.on ? 'On' : '', () => showMenu('phone')));
    frontPane.append(list, el('p', 'foot', 'Saves on this device as you play.'));
  } else if (name === 'pause') {
    frontPane.append(el('h2', 'head', 'PAUSED'), el('p', 'sub', (w ? w.name : 'World') + ' · saved just now'));
    list.append(
      item('Resume', '', enterGame, 'primary'),
      item('Worlds', '', () => openUI({ worlds: true })),
      item('Settings', '', () => showMenu('settings')),
      item('How to play', '', () => showMenu('help')),
      item('Save and exit to title', '', () => { saveNow(); started = false; paused = false; showMenu('title'); }));
    frontPane.append(list);
  } else if (name === 'settings') {
    frontPane.append(el('h2', 'head', 'SETTINGS'));
    const again = () => showMenu('settings', true);
    list.append(
      item('Game mode', mode === 'creative' ? 'Creative' : 'Survival', () => { setMode(mode === 'survival' ? 'creative' : 'survival'); again(); }),
      item('Sound effects', onOff(AU.sound), () => { setSound(!AU.sound); saveSettings(); again(); }),
      item('Music', { tracks: 'Soundtrack', gen: 'Generated', off: 'Off' }[AU.musicMode], () => { setMusic({ tracks: 'gen', gen: 'off', off: 'tracks' }[AU.musicMode]); saveSettings(); again(); }),
      item('Textures', packOn ? PACK.name : 'Built-in', () => { try { localStorage.setItem(TEXTURE_KEY, packOn ? 'builtin' : 'pack'); } catch (e) { toast('Could not change textures here'); return; } saveNow(); location.reload(); }),
      item('View distance', viewDist + ' chunks', () => { setView(VIEWS[(VIEWS.indexOf(viewDist) + 1) % VIEWS.length]); saveSettings(); again(); }),
      item('Sun shadows', onOff(shadows), () => { shadowsPinned = true; setShadows(!shadows); saveSettings(); again(); }));
    if (document.fullscreenEnabled) list.append(item('Full screen', onOff(!!document.fullscreenElement), () => {
      try { const p = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); if (p && p.then) p.then(again, () => toast('Full screen is blocked here')); }
      catch (e) { toast('Full screen is blocked here'); }
    }));
    if (PHONE_OK) list.append(item('Phone controller', phone.on ? 'On' : 'Off', () => showMenu('phone')));
    list.append(item('Back', '', () => showMenu(back), 'back'));
    frontPane.append(list);
  } else if (name === 'phone') {
    // play on this screen with a phone, and the controller clipped to it, as the gamepad
    frontPane.append(el('h2', 'head', 'PHONE CONTROLLER'));
    const again = () => showMenu('phone', true);
    list.append(
      item('Phone controller', onOff(phone.on), () => { setPhone(!phone.on); again(); }),
      item('Back', '', () => showMenu(back), 'back'));
    frontPane.append(list);
    if (phone.on) {
      const pair = el('div', 'pair'), qr = el('canvas'), side = el('div', 'pairText'), status = el('p', 'pairStatus', '');
      qr.width = qr.height = 360; qr.hidden = true; qr.setAttribute('aria-label', 'QR code for the phone page');
      const url = phoneUrl().replace(/#.*$/, '').replace(/^https?:\/\//, '');
      const steps = el('ol');
      const s1 = el('li'); s1.append('On the phone, scan the code, or open ', el('b', '', url), ' and type ', el('b', 'code', phone.code), '.');
      steps.append(s1, el('li', '', 'Press any button on the controller clipped to the phone. With no controller, the phone shows touch controls.'),
        el('li', '', 'Click this window once so the game can play sound.'));
      side.append(steps, status, el('p', 'foot', 'The code stays the same next time, so the phone page can live on its Home Screen.'));
      pair.append(qr, side); frontPane.append(pair);
      phone.ui = { status, qr, drawn: false };
    } else {
      frontPane.append(el('p', 'sub', 'Play on this screen and hold the phone as the gamepad. It needs both devices online; on the same Wi-Fi the link is usually direct.'));
      phone.ui = null;
    }
  } else if (name === 'help') {
    frontPane.append(el('h2', 'head', 'HOW TO PLAY'));
    list.append(item('Back', '', () => showMenu(back), 'back'));
    frontPane.append(list);
    const cols = el('div', 'help');
    const steps = el('ol');
    for (const s of ['Hold R2 on a tree to collect logs.', 'Press Y for the bag. Craft planks, sticks, then a crafting table.', 'Place the table with L2 and press L2 on it for tools.', 'A pickaxe gets stone. Eight cobblestone makes a furnace.', 'Smelt ore into ingots, then build machines. A generator touching a machine powers it; a quarry digs by itself.', 'Light torches. Creatures appear wherever it is dark.'])
      steps.append(el('li', '', s));
    const a = el('section'); a.append(el('h3', '', 'FIRST STEPS'), steps);
    const dl = el('dl');
    for (const r of [['L stick', 'Move'], ['R stick', 'Look'], ['R2', 'Hold to mine, or hit'], ['L2', 'Place, eat, or open a block'], ['L1 R1', 'Hotbar slot'], ['Y', 'Bag and crafting'], ['A', 'Jump. In a screen: pick up, craft'], ['X', 'In a screen: send across, craft all'], ['B', 'Back'], ['L3', 'Sprint'], ['Menu', 'Pause'], ['View', 'Worlds']])
      dl.append(el('dt', '', r[0]), el('dd', '', r[1]));
    const b = el('section'); b.append(el('h3', '', 'CONTROLLER'), dl);
    const c = el('section');
    c.append(el('h3', '', 'TOUCH'), el('p', '', 'Drag the left side to move and the right side to look. Hold still on the right side to mine. Buttons for jump, use and the bag sit on the right.'),
      el('h3', '', 'KEYBOARD'), el('p', '', 'WASD and mouse. Space jumps, Shift sprints, E opens the bag, Q sends a stack, R takes half, 1 to 9 pick a slot, Esc pauses. In creative, F flies and [ ] change the block page.'));
    cols.append(a, b, c); frontPane.append(cols);
  }
  else if (name === 'credits') {
    frontPane.append(el('h2', 'head', 'CREDITS'));
    list.append(item('Back', '', () => showMenu(back), 'back'));
    frontPane.append(list);
    const cols = el('div', 'help');
    const link = (text, url) => { const a = el('a', '', text); a.href = url; a.target = '_blank'; a.rel = 'noopener'; return a; };
    const tx = el('section'), p1 = el('p');
    p1.append('Block and item textures are from ', link('Pixel Perfection', 'https://github.com/Athemis/PixelPerfectionCE'), ' by XSSheep and the Pixel Perfection CE contributors, used under ', link('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'), '. Changes: grey foliage tinted, animations cut to one frame, copper and tin recoloured from iron. Machines and creatures are drawn by the game.');
    tx.append(el('h3', '', 'TEXTURES'), p1);
    const mu = el('section'), p2 = el('p');
    p2.append('Peaceful World, Shooting Stars, Heaven, Snowflakes and Night Theme by Chris Köbke, from the ', link('Terasology soundtrack, Volume 1', 'https://github.com/Terasology/ChrisVolume1OST'), '. Terasology licenses its artwork under ', link('CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'), '; the soundtrack repository carries the Apache 2.0 licence. Converted from Ogg to MP3.');
    mu.append(el('h3', '', 'MUSIC'), p2);
    const gm = el('section');
    gm.append(el('h3', '', 'GAME'), el('p', '', 'Code, sound effects, generated music and machine art were written for this game. Sound effects are synthesised as you play.'));
    cols.append(tx, mu, gm); frontPane.append(cols);
  }
  const els = frontPane.querySelectorAll('.foc');
  setFocus(els[keepIndex ? Math.min(lastFocusIndex, els.length - 1) : 0] || null);
  syncChrome();
}
let lastFocusIndex = 0;
// remember which row had the cursor, so a settings row keeps it after its label is redrawn
frontPane.addEventListener('click', e => { const b = e.target.closest && e.target.closest('.foc'); if (b) { const i = Array.from(frontPane.querySelectorAll('.foc')).indexOf(b); if (i >= 0) lastFocusIndex = i; } }, true);
function frontBack() {
  if (splashUp || menuName === 'title') return;
  SFX.close();
  if (menuName === 'pause') enterGame(); else showMenu(started ? 'pause' : 'title');
}
function enterGame() {
  const wasFresh = freshWorld;
  started = true; paused = false; freshWorld = false;
  hideFront();
  if (wasFresh && mode === 'survival') toast('Hold R2 on a tree for logs. Y opens the bag.');
}
$('menuBtn').addEventListener('click', () => showMenu('pause'));
document.addEventListener('visibilitychange', () => { if (document.hidden && started && !paused && !uiOpen) showMenu('pause'); });

if (window.claude && window.claude.hot && window.claude.hot.ready) window.claude.hot.ready(start);
else start((window.claude && window.claude.hot && window.claude.hot.data) || {});
