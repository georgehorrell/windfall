'use strict';
/* Blocks with state: furnace, chest, and the powered machines with their energy network. */

/* ---------- stacks ---------- */
function invAdd(arr, id, n, a, b) {
  a = a || 0; b = b === undefined ? arr.length : b;
  const mx = DEF[id].stack;
  for (let i = a; i < b && n > 0; i++) { const s = arr[i]; if (s && s.id === id && s.n < mx) { const k = Math.min(n, mx - s.n); s.n += k; n -= k; } }
  for (let i = a; i < b && n > 0; i++) if (!arr[i]) { const k = Math.min(n, mx); arr[i] = { id, n: k }; n -= k; }
  return n;                                             // what did not fit
}
function invCount(arr, id) { let n = 0; for (const s of arr) if (s && s.id === id) n += s.n; return n; }
function invTake(arr, id, n) {
  for (let i = arr.length - 1; i >= 0 && n > 0; i--) { const s = arr[i]; if (s && s.id === id) { const k = Math.min(n, s.n); s.n -= k; n -= k; if (!s.n) arr[i] = null; } }
}
function canFit(slot, id, n) { return !slot || (slot.id === id && slot.n + n <= DEF[id].stack); }
function putInto(arr, i, id, n) { if (arr[i]) arr[i].n += n; else arr[i] = { id, n }; }

/* ---------- tile entities ---------- */
const TE = new Map();
const tkey = (x, y, z) => x + ',' + y + ',' + z;
const TE_KIND = {};
TE_KIND[B.furnace] = TE_KIND[B.furnace_lit] = 'furnace'; TE_KIND[B.chest] = 'chest';
TE_KIND[B.generator] = 'generator'; TE_KIND[B.solar] = 'solar'; TE_KIND[B.batbox] = 'batbox'; TE_KIND[B.cable] = 'cable';
TE_KIND[B.macerator] = 'macerator'; TE_KIND[B.efurnace] = 'efurnace'; TE_KIND[B.quarry] = 'quarry';
const SMELT_TIME = 6, OP_COST = 300, OP_TIME = 4, QUARRY_COST = 60, QUARRY_TIME = 0.25, QUARRY_R = 4;
const fuelSeconds = id => FUEL[id] / 10 * SMELT_TIME;
const isPowered = k => k !== 'furnace' && k !== 'chest';
let netDirty = true, nets = [];

function makeTE(kind, x, y, z) {
  const t = { k: kind, x, y, z, e: 0, cap: 0 };
  if (kind === 'furnace') { t.s = [null, null, null]; t.burn = 0; t.burnMax = 1; t.prog = 0; }
  else if (kind === 'chest') t.s = new Array(27).fill(null);
  else if (kind === 'generator') { t.s = [null]; t.burn = 0; t.burnMax = 1; t.cap = 4000; }
  else if (kind === 'solar') t.cap = 200;
  else if (kind === 'batbox') t.cap = 40000;
  else if (kind === 'macerator' || kind === 'efurnace') { t.s = [null, null]; t.prog = 0; t.cap = 1200; }
  else if (kind === 'quarry') { t.s = new Array(18).fill(null); t.cap = 4000; t.qy = y - 1; t.qi = 0; t.wait = 0; t.state = 'Needs power'; t.tx = x; t.ty = y - 1; t.tz = z; }
  return t;
}
function blockPlaced(x, y, z, id) {
  const kind = TE_KIND[id];
  if (kind && !TE.has(tkey(x, y, z))) { TE.set(tkey(x, y, z), makeTE(kind, x, y, z)); netDirty = true; }
}
// returns the stacks that were inside
function blockRemoved(x, y, z) {
  const k = tkey(x, y, z), t = TE.get(k);
  if (!t) return [];
  TE.delete(k); netDirty = true;
  return t.s ? t.s.filter(Boolean) : [];
}
const teAt = (x, y, z) => TE.get(tkey(x, y, z));

/* which slot of a machine takes this item, or -1 */
function teAccept(t, id) {
  switch (t.k) {
    case 'furnace': return SMELT[id] !== undefined ? 0 : (FUEL[id] ? 1 : -1);
    case 'generator': return FUEL[id] ? 0 : -1;
    case 'macerator': return MACERATE[id] ? 0 : -1;
    case 'efurnace': return SMELT[id] !== undefined ? 0 : -1;
    default: return -1;
  }
}
function slotAllows(t, i, id) {
  if (t.k === 'chest' || t.k === 'quarry') return true;
  if (t.k === 'furnace') return i === 0 || (i === 1 && !!FUEL[id]);
  if (t.k === 'generator') return !!FUEL[id];
  return i === 0;
}
const isOutput = (t, i) => (t.k === 'furnace' && i === 2) || ((t.k === 'macerator' || t.k === 'efurnace') && i === 1);

/* a chest directly above feeds a machine, a chest directly below collects from it */
function feedFromAbove(t, slot, want) {
  const c = teAt(t.x, t.y + 1, t.z);
  if (!c || c.k !== 'chest') return;
  for (let i = 0; i < c.s.length; i++) {
    const s = c.s[i];
    if (!s || !want(s.id) || !canFit(t.s[slot], s.id, 1)) continue;
    putInto(t.s, slot, s.id, 1); s.n--; if (!s.n) c.s[i] = null;
    return;
  }
}
function pushBelow(t, slot) {
  const s = t.s[slot]; if (!s) return;
  const c = teAt(t.x, t.y - 1, t.z);
  if (!c || c.k !== 'chest') return;
  const left = invAdd(c.s, s.id, 1);
  if (!left) { s.n--; if (!s.n) t.s[slot] = null; }
}

function process(t, table, dt, powered) {
  const src = t.s[0], outSlot = t.s.length - 1;
  let res = null, n = 1;
  if (src) { const r = table[src.id]; if (r !== undefined) { if (Array.isArray(r)) { res = r[0]; n = r[1]; } else res = r; } }
  const can = res !== null && canFit(t.s[outSlot], res, n);
  if (!can) { t.prog = 0; return false; }
  if (powered) {
    const need = OP_COST / OP_TIME * dt;
    if (t.e < need) return false;
    t.e -= need; t.prog += dt / OP_TIME;
  } else t.prog += dt / SMELT_TIME;
  if (t.prog >= 1) { t.prog = 0; putInto(t.s, outSlot, res, n); src.n--; if (!src.n) t.s[0] = null; }
  return true;
}

function dropFor(id) {
  const d = DEF[id];
  if (id === B.leaves || id === B.pineleaves || id === B.tallgrass) return null;
  return { id: d.drop !== undefined ? d.drop : id, n: d.dropN || 1 };
}

function tickTE(t, dt, day) {
  switch (t.k) {
    case 'furnace': {
      feedFromAbove(t, 0, id => SMELT[id] !== undefined);
      if (!t.s[1]) feedFromAbove(t, 1, id => !!FUEL[id] && SMELT[id] === undefined);
      const src = t.s[0], res = src ? SMELT[src.id] : undefined, can = res !== undefined && canFit(t.s[2], res, 1);
      if (t.burn <= 0 && can && t.s[1] && FUEL[t.s[1].id]) {
        t.burn = t.burnMax = fuelSeconds(t.s[1].id);
        t.s[1].n--; if (!t.s[1].n) t.s[1] = null;
      }
      const wasLit = t.lit;
      if (t.burn > 0) { t.burn -= dt; process(t, SMELT, dt, false); } else t.prog = 0;
      t.lit = t.burn > 0;
      if (t.lit !== wasLit && loadedAt(t.x, t.z)) setBlock(t.x, t.y, t.z, t.lit ? B.furnace_lit : B.furnace, true);
      pushBelow(t, 2);
      break;
    }
    case 'generator':
      feedFromAbove(t, 0, id => !!FUEL[id]);
      if (t.burn <= 0 && t.e < t.cap - 100 && t.s[0]) { t.burn = t.burnMax = fuelSeconds(t.s[0].id) / 2.4; t.s[0].n--; if (!t.s[0].n) t.s[0] = null; }
      if (t.burn > 0) { t.burn -= dt; t.e = Math.min(t.cap, t.e + 200 * dt); }
      break;
    case 'solar':
      t.sun = day > 0.5 && (getLight(t.x, t.y + 1, t.z) >> 4) >= 14;
      if (t.sun) t.e = Math.min(t.cap, t.e + 20 * dt);
      break;
    case 'macerator':
      feedFromAbove(t, 0, id => !!MACERATE[id]); t.on = process(t, MACERATE, dt, true); pushBelow(t, 1); break;
    case 'efurnace':
      feedFromAbove(t, 0, id => SMELT[id] !== undefined); t.on = process(t, SMELT, dt, true); pushBelow(t, 1); break;
    case 'quarry': tickQuarry(t, dt); break;
  }
}
function tickQuarry(t, dt) {
  // hand finished blocks to any chest touching the quarry
  for (const d of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
    const c = teAt(t.x + d[0], t.y + d[1], t.z + d[2]);
    if (!c || c.k !== 'chest') continue;
    for (let i = 0; i < t.s.length; i++) { const s = t.s[i]; if (!s) continue; const left = invAdd(c.s, s.id, s.n); if (left) s.n = left; else t.s[i] = null; }
  }
  if (t.qy < 1) { t.state = 'Finished: reached bedrock'; return; }
  t.wait -= dt;
  if (t.wait > 0) return;
  const side = QUARRY_R * 2 + 1;
  for (let guard = 0; guard < 400; guard++) {
    if (t.qi >= side * side) { t.qi = 0; t.qy--; if (t.qy < 1) return; }
    const dx = t.qi % side - QUARRY_R, dz = Math.floor(t.qi / side) - QUARRY_R, x = t.x + dx, z = t.z + dz;
    if (!loadedAt(x, z)) { t.state = 'Waiting: too far from you'; return; }
    const b = getB(x, t.qy, z);
    if ((dx === 0 && dz === 0) || b === 0 || SHAPE[b] === 1 || b === B.bedrock || teAt(x, t.qy, z)) { t.qi++; continue; }
    t.tx = x; t.ty = t.qy; t.tz = z;
    if (t.e < QUARRY_COST) { t.state = 'Needs power'; return; }
    const drop = dropFor(b);
    if (drop && invAdd(t.s.map(s => s ? { id: s.id, n: s.n } : null), drop.id, drop.n)) { t.state = 'Full: put a chest next to it'; return; }
    if (drop) invAdd(t.s, drop.id, drop.n);
    t.e -= QUARRY_COST; t.wait = QUARRY_TIME; t.qi++;
    setBlock(x, t.qy, z, 0, true);
    if (typeof quarryDug === 'function') quarryDug(t, b);
    t.state = 'Digging layer ' + t.qy;
    return;
  }
}

/* ---------- energy network ---------- */
const DIRS6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
function rebuildNets() {
  nets = []; netDirty = false;
  const seen = new Set();
  for (const t of TE.values()) {
    if (!isPowered(t.k) || seen.has(t)) continue;
    const comp = [], stack = [t]; seen.add(t);
    while (stack.length) {
      const a = stack.pop(); comp.push(a);
      for (const d of DIRS6) { const n = teAt(a.x + d[0], a.y + d[1], a.z + d[2]); if (n && isPowered(n.k) && !seen.has(n)) { seen.add(n); stack.push(n); } }
    }
    const net = { src: comp.filter(a => a.k === 'generator' || a.k === 'solar'), bat: comp.filter(a => a.k === 'batbox'), sink: comp.filter(a => a.k === 'macerator' || a.k === 'efurnace' || a.k === 'quarry') };
    if (net.src.length + net.bat.length && net.sink.length + net.bat.length) nets.push(net);
  }
}
function moveEnergy(from, to, rateOut, rateIn, dt) {
  let supply = 0, demand = 0;
  for (const a of from) supply += Math.min(a.e, rateOut * dt);
  for (const a of to) demand += Math.min(a.cap - a.e, rateIn * dt);
  const amt = Math.min(supply, demand);
  if (amt <= 0) return;
  for (const a of from) a.e -= Math.min(a.e, rateOut * dt) / supply * amt;
  for (const a of to) a.e += Math.min(a.cap - a.e, rateIn * dt) / demand * amt;
}
function tickMachines(dt, day) {
  if (netDirty) rebuildNets();
  for (const t of TE.values()) if (t.k !== 'cable' && t.k !== 'chest' && t.k !== 'batbox') tickTE(t, dt, day);
  for (const n of nets) {
    moveEnergy(n.src, n.sink, 800, 800, dt);       // generators feed machines first
    moveEnergy(n.src, n.bat, 800, 640, dt);        // what is left charges batteries
    moveEnergy(n.bat, n.sink, 640, 800, dt);       // batteries cover the shortfall
  }
}

/* ---------- what a machine shows when opened ---------- */
function teView(t) {
  const d = DEF[getB(t.x, t.y, t.z)] || {};
  const v = { title: (d.name || 'Machine').toUpperCase(), groups: [], bars: [], status: null };
  const pct = x => Math.max(0, Math.min(1, x));
  switch (t.k) {
    case 'furnace':
      v.groups = [['Smelt', [0]], ['Fuel', [1]], ['Out', [2]]];
      v.bars = [['Heat', () => pct(t.burn / t.burnMax)], ['Progress', () => pct(t.prog)]];
      v.status = () => 'A chest on top feeds it. A chest underneath collects.';
      break;
    case 'chest': v.groups = [['', Array.from({ length: 27 }, (_, i) => i)]]; break;
    case 'generator':
      v.groups = [['Fuel', [0]]];
      v.bars = [['Burn', () => pct(t.burn / t.burnMax)], ['Stored', () => pct(t.e / t.cap)]];
      v.status = () => Math.round(t.e) + ' / ' + t.cap + ' EU. Makes 200 EU a second while burning. Touch it to a machine, or run cable.';
      break;
    case 'solar':
      v.bars = [['Stored', () => pct(t.e / t.cap)]];
      v.status = () => (t.sun ? 'In sunlight: 20 EU a second.' : 'No sun: needs open sky and daylight.');
      break;
    case 'batbox':
      v.bars = [['Charge', () => pct(t.e / t.cap)]];
      v.status = () => Math.round(t.e) + ' / ' + t.cap + ' EU. Charges from generators and panels, and covers machines when they run short.';
      break;
    case 'macerator': case 'efurnace':
      v.groups = [[t.k === 'macerator' ? 'Grind' : 'Smelt', [0]], ['Out', [1]]];
      v.bars = [['Power', () => pct(t.e / t.cap)], ['Progress', () => pct(t.prog)]];
      v.status = () => (t.e < 20 ? 'No power. Connect a generator, panel or battery box.' : (t.k === 'macerator' ? 'Grinds one ore into two dusts. Smelt the dust for ingots.' : 'Smelts on power, no fuel needed.'));
      break;
    case 'quarry':
      v.groups = [['', Array.from({ length: 18 }, (_, i) => i)]];
      v.bars = [['Power', () => pct(t.e / t.cap)]];
      v.status = () => t.state + '. Digs a 9 by 9 pit under itself, 60 EU a block.';
      break;
  }
  return v;
}

/* ---------- save / load ---------- */
function saveTEs() {
  const out = [];
  for (const t of TE.values()) {
    if (t.k === 'cable') { out.push([t.k, t.x, t.y, t.z]); continue; }
    out.push([t.k, t.x, t.y, t.z, Math.round(t.e), t.s ? t.s.map(s => s ? [s.id, s.n] : 0) : 0, +(t.burn || 0).toFixed(1), +(t.burnMax || 1).toFixed(1), t.qy || 0, t.qi || 0]);
  }
  return out;
}
function loadTEs(list) {
  TE.clear(); netDirty = true;
  if (!Array.isArray(list)) return;
  for (const r of list) {
    if (!Array.isArray(r) || !makeTE(r[0], 0, 0, 0)) continue;
    const t = makeTE(r[0], r[1] | 0, r[2] | 0, r[3] | 0);
    if (r.length > 4) {
      t.e = Math.min(t.cap, +r[4] || 0);
      if (t.s && Array.isArray(r[5])) for (let i = 0; i < t.s.length; i++) { const s = r[5][i]; if (Array.isArray(s) && DEF[s[0]] && s[1] > 0) t.s[i] = { id: s[0], n: s[1] | 0 }; }
      if ('burn' in t) { t.burn = +r[6] || 0; t.burnMax = +r[7] || 1; }
      if (t.k === 'quarry') { t.qy = r[8] | 0; t.qi = r[9] | 0; }
    }
    TE.set(tkey(t.x, t.y, t.z), t);
  }
}
