'use strict';
/* The game itself: player, chunk streaming, mining and building, bag and machine screens, creatures, input, saving. */

const $ = id => document.getElementById(id);
const STORE = 'voxel-quarry-v3';
const DAYLEN = 600;

let mode = 'survival', slot = 0, page = 0, hp = 10, food = 10, air = 10, tod = 0.02, viewDist = 6;
let spawnPt = [8.5, 80, 8.5];
const inv = new Array(36).fill(null);                    // 0..8 is the hotbar
const P = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, hw: 0.3, h: 1.8, yaw: 0.6, pitch: -0.2, ground: false, fly: false, landV: 0 };
const EYE = 1.62;
const mobs = [];

/* ---------- chunk streaming ---------- */
const SPIRAL = [];
for (let dz = -13; dz <= 13; dz++) for (let dx = -13; dx <= 13; dx++) SPIRAL.push([dx, dz, Math.hypot(dx, dz)]);
SPIRAL.sort((a, b) => a[2] - b[2]);
function ensureChunk(cx, cz) { let c = chunkAt(cx, cz); if (!c) { c = generateChunk(cx, cz); chunks.set(c.key, c); } return c; }
// build the nearest chunk that needs it, then the next, until the time budget runs out
function streamChunks(ms, radius) {
  const pcx = Math.floor(P.x / 16), pcz = Math.floor(P.z / 16), t0 = performance.now();
  for (const o of SPIRAL) {
    if (o[2] > radius + 0.5) break;
    const cx = pcx + o[0], cz = pcz + o[1], c = chunkAt(cx, cz);
    if (c && c.meshed && !c.dirty) continue;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!chunkAt(cx + dx, cz + dz)) { ensureChunk(cx + dx, cz + dz); if (performance.now() - t0 > ms) return false; }
    lightAndMesh(chunkAt(cx, cz));
    if (performance.now() - t0 > ms) return false;
  }
  return true;
}
function unloadFar() {
  const pcx = Math.floor(P.x / 16), pcz = Math.floor(P.z / 16);
  for (const c of chunks.values()) if (Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)) > viewDist + 3) { freeChunk(c); chunks.delete(c.key); }
  lastK = -1; lastC = null;
}
function setBlock(x, y, z, id) {
  if (y < 0 || y >= WY) return;
  const cx = x >> 4, cz = z >> 4, lx = x & 15, lz = z & 15, li = (y * 16 + lz) * 16 + lx, k = ckey(cx, cz);
  let ed = edits.get(k); if (!ed) { ed = new Map(); edits.set(k, ed); }
  ed.set(li, id);
  const c = chunkAt(cx, cz);
  if (c) {
    const was = c.data[li];
    c.data[li] = id; c.dirty = true; if (id && y + 1 > c.top) c.top = y + 1;
    if (was !== id && !leafQuiet && (isLog(was) || isLeaf(was))) leafWatch(x, y, z);   // a trunk or a leaf went: the leaves around may have lost their tree
    // a block on the chunk's edge also changes the faces and shading next door
    const ex = lx === 0 ? -1 : lx === 15 ? 1 : 0, ez = lz === 0 ? -1 : lz === 15 ? 1 : 0;
    const mark = (dx, dz) => { const n = chunkAt(cx + dx, cz + dz); if (n) n.dirty = true; };
    if (ex) mark(ex, 0); if (ez) mark(0, ez); if (ex && ez) mark(ex, ez);
  }
  queueSave();
}

/* ---------- bodies ---------- */
function solid(x, y, z) {
  if (y < 0) return true;
  if (y >= WY) return false;
  const c = chunkAt(x >> 4, z >> 4);
  if (!c) return true;                                   // ground that is not built yet holds you up
  return SOLID[c.data[(y * 16 + (z & 15)) * 16 + (x & 15)]] === 1;
}
function hits(e) {
  const x0 = Math.floor(e.x - e.hw), x1 = Math.floor(e.x + e.hw), y0 = Math.floor(e.y), y1 = Math.floor(e.y + e.h), z0 = Math.floor(e.z - e.hw), z1 = Math.floor(e.z + e.hw);
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (solid(x, y, z)) return true;
  return false;
}
function moveAxis(e, a, d) {
  if (!d) return;
  const steps = Math.max(1, Math.ceil(Math.abs(d) / 0.4)), s = d / steps;
  for (let i = 0; i < steps; i++) {
    e[a] += s;
    if (!hits(e)) continue;
    if (a === 'y') {
      if (s < 0) { e.y = Math.floor(e.y) + 1; e.ground = true; e.landV = e.vy; } else e.y = Math.floor(e.y + e.h) - e.h - 0.001;
      e.vy = 0;
    } else {
      e[a] = s > 0 ? Math.floor(e[a] + e.hw) - e.hw - 0.001 : Math.floor(e[a] - e.hw) + 1 + e.hw + 0.001;
      e['v' + a] = 0;
    }
    return;
  }
}
function raycast(ox, oy, oz, dx, dy, dz, maxD) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
  let tmx = (dx > 0 ? x + 1 - ox : ox - x) * tdx, tmy = (dy > 0 ? y + 1 - oy : oy - y) * tdy, tmz = (dz > 0 ? z + 1 - oz : oz - z) * tdz;
  let px = x, py = y, pz = z, t = 0;
  for (let i = 0; i < 48; i++) {
    const b = getB(x, y, z);
    if (b !== 0 && SHAPE[b] !== 1) return { x, y, z, px, py, pz, b, t };
    px = x; py = y; pz = z;
    if (tmx < tmy && tmx < tmz) { t = tmx; x += sx; tmx += tdx; }
    else if (tmy < tmz) { t = tmy; y += sy; tmy += tdy; }
    else { t = tmz; z += sz; tmz += tdz; }
    if (t > maxD) return null;
  }
  return null;
}
function rayBox(o, d, m) {
  const mn = [m.x - m.hw, m.y, m.z - m.hw], mx = [m.x + m.hw, m.y + m.h, m.z + m.hw];
  let t0 = 0, t1 = 3.8;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-8) { if (o[i] < mn[i] || o[i] > mx[i]) return -1; continue; }
    let a = (mn[i] - o[i]) / d[i], b = (mx[i] - o[i]) / d[i];
    if (a > b) { const q = a; a = b; b = q; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return -1;
  }
  return t0;
}
let target = null, aimMob = null;

/* ---------- tools, mining, building ---------- */
const heldId = () => mode === 'creative' ? PALETTE[page * 9 + slot] : (inv[slot] ? inv[slot].id : 0);
const heldTool = () => { const d = DEF[heldId()]; return (d && d.tool) || null; };
function breakInfo(b) {
  const d = DEF[b], t = heldTool(), match = !!t && t.type === d.tool, can = d.tier === 0 || (match && t.tier >= d.tier);
  return { can, time: d.hard < 0 ? Infinity : d.hard === 0 ? 0.06 : d.hard * (can ? 1.5 : 5) / (match ? t.speed : 1) * 0.75 };
}
function breakBlock(x, y, z, b, can) {
  SFX.break(b);
  const inside = blockRemoved(x, y, z);
  setBlock(x, y, z, 0);
  const up = getB(x, y + 1, z);
  if (SHAPE[up] === 2 || up === B.torch) { setBlock(x, y + 1, z, 0); if (up === B.torch && mode === 'survival') dropItem(up, 1, x + 0.5, y + 1.2, z + 0.5, true); }
  if (mode !== 'survival') return;
  const cx = x + 0.5, cy = y + 0.3, cz = z + 0.5;
  if (can) {
    if (b === B.leaves || b === B.pineleaves) { const r = Math.random(); if (r < 0.07 && b === B.leaves) dropItem(B.apple, 1, cx, cy, cz, true); else if (r < 0.13) dropItem(B.stick, 1, cx, cy, cz, true); }
    else { const d = dropFor(b); if (d) dropItem(d.id, d.n, cx, cy, cz, true); }
  }
  for (const s of inside) dropItem(s.id, s.n, cx, cy, cz, true);
}

/* ---------- leaf decay: leaves with no trunk within reach wither away, unless someone placed them by hand ---------- */
const LEAF_REACH = 4;                                      // steps through leaves from a leaf to its nearest log; every grown canopy fits, and in thick forest a felled tree still clears
const isLeaf = b => b === B.leaves || b === B.pineleaves, isLog = b => b === B.log || b === B.pinelog;
const withering = new Map();                                // "x,y,z" -> [x, y, z, seconds until it is looked at]
let leafQuiet = false, leafTickT = 0, rustleT = 0;
function leafQueue(x, y, z, wait) { const k = x + ',' + y + ',' + z; if (!withering.has(k)) withering.set(k, [x, y, z, wait]); }
function leafWatch(x, y, z) {
  const R = LEAF_REACH;
  for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++)
    if (isLeaf(getB(x + dx, y + dy, z + dz))) leafQueue(x + dx, y + dy, z + dz, 0.8 + Math.random() * 5);
}
// placed leaves are in the world's list of edits; grown ones are not
function leafPlaced(x, y, z) { const ed = edits.get(ckey(x >> 4, z >> 4)); return !!ed && isLeaf(ed.get((y * 16 + (z & 15)) * 16 + (x & 15))); }
const leafSeen = new Set(), leafQ = [], LEAF_N = [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1];
function leafHasTrunk(x, y, z) {
  leafSeen.clear(); leafQ.length = 0; leafQ.push(x, y, z, 0); leafSeen.add(0);
  for (let i = 0; i < leafQ.length; i += 4) {
    const d = leafQ[i + 3];
    for (let n = 0; n < 18; n += 3) {
      const nx = leafQ[i] + LEAF_N[n], ny = leafQ[i + 1] + LEAF_N[n + 1], nz = leafQ[i + 2] + LEAF_N[n + 2], b = getB(nx, ny, nz);
      if (isLog(b)) return true;
      if (!isLeaf(b) || d + 1 >= LEAF_REACH) continue;
      const k = ((nx - x) * 32 + (ny - y)) * 32 + (nz - z);
      if (!leafSeen.has(k)) { leafSeen.add(k); leafQ.push(nx, ny, nz, d + 1); }
    }
  }
  return false;
}
function updateLeaves(dt) {
  rustleT -= dt; leafTickT -= dt;
  if (leafTickT <= 0) {                                     // a slow sweep near the player catches leaves left over from an earlier session
    leafTickT = 0.25;
    for (let i = 0; i < 24; i++) {
      const x = Math.floor(P.x + (Math.random() - 0.5) * 40), y = Math.floor(P.y - 8 + Math.random() * 30), z = Math.floor(P.z + (Math.random() - 0.5) * 40);
      if (isLeaf(getB(x, y, z))) leafQueue(x, y, z, 1 + Math.random() * 3);
    }
  }
  if (!withering.size) return;
  let budget = 6;
  const R = LEAF_REACH;
  for (const [k, w] of withering) {
    w[3] -= dt;
    if (w[3] > 0) continue;
    if (budget-- <= 0) break;
    const x = w[0], y = w[1], z = w[2], b = getB(x, y, z);
    if (!isLeaf(b)) { withering.delete(k); continue; }
    if (!loadedAt(x - R, z - R) || !loadedAt(x + R, z - R) || !loadedAt(x - R, z + R) || !loadedAt(x + R, z + R)) {   // its trunk may be in ground that is not built yet
      if (Math.abs(x - P.x) > 96 || Math.abs(z - P.z) > 96) withering.delete(k); else w[3] = 2;
      continue;
    }
    withering.delete(k);
    if (leafPlaced(x, y, z) || leafHasTrunk(x, y, z)) continue;
    leafQuiet = true; setBlock(x, y, z, 0); leafQuiet = false;
    if (mode === 'survival') { const r = Math.random(); if (r < 0.025 && b === B.leaves) dropItem(B.apple, 1, x + 0.5, y + 0.3, z + 0.5, true); else if (r < 0.075) dropItem(B.stick, 1, x + 0.5, y + 0.3, z + 0.5, true); }   // a whole canopy goes at once, so less per leaf than picking by hand
    const d = Math.hypot(x - P.x, y - P.y, z - P.z);
    if (rustleT <= 0 && d < 20) { rustleT = 0.12; SFX.break(b, 0.3 * (1 - d / 20)); }
  }
}

/* ---------- loose items: what a broken block gives pops out, lies in the world, and is picked up by walking to it ---------- */
const drops = [];
const DROP_LIFE = 300, DROP_MAX = 160;
function dropItem(id, n, x, y, z, pop) {
  if (!DEF[id] || !(n > 0)) return;
  if (drops.length >= DROP_MAX) drops.shift();
  const a = Math.random() * 6.283, sp = pop ? 0.7 + Math.random() * 1.1 : 0;
  drops.push({ id, n, x, y, z, vx: Math.cos(a) * sp, vy: pop ? 4 + Math.random() * 1.6 : 0, vz: Math.sin(a) * sp, hw: 0.125, h: 0.25, ground: false, landV: 0, age: pop ? 0 : 1, wait: pop ? 0.45 : 0, take: 0, spin: a });
}
const roomFor = id => inv.some(s => !s || (s.id === id && s.n < DEF[id].stack));
const gotNote = { id: 0, n: 0, t: -9 };
let fullNoteT = 0, pileT = 0;
function updateDrops(dt) {
  const px = P.x, py = P.y + P.h * 0.5, pz = P.z;
  let full = false;
  fullNoteT -= dt; pileT -= dt;
  for (let i = drops.length - 1; i >= 0; i--) {
    const d = drops[i];
    d.age += dt; d.wait -= dt; d.spin += dt * 2.2;
    if (d.age > DROP_LIFE) { drops.splice(i, 1); continue; }
    const dx = px - d.x, dy = py - (d.y + 0.12), dz = pz - d.z, dist = Math.hypot(dx, dy, dz);
    if (d.take) {                                           // on its way into the bag
      d.take += dt;
      const k = Math.min(1, dt * 14); d.x += dx * k; d.y += dy * k; d.z += dz * k;
      if (dist < 0.5 || d.take > 0.35) {
        const left = invAdd(inv, d.id, d.n), got = d.n - left;
        if (got) {
          if (gotNote.id === d.id && clock - gotNote.t < 1.6) gotNote.n += got; else { gotNote.id = d.id; gotNote.n = got; }
          gotNote.t = clock; SFX.pickup(); toast('+' + gotNote.n + ' ' + DEF[d.id].name); invChanged();
        }
        if (left) { d.n = left; d.take = 0; d.wait = 1.5; d.vy = 2.5; } else drops.splice(i, 1);
      }
      continue;
    }
    if (dist > 48) continue;                                // far off: it lies where it is
    const here = getB(Math.floor(d.x), Math.floor(d.y + 0.1), Math.floor(d.z));
    if (here === B.lava) { drops.splice(i, 1); continue; }
    if (SOLID[here]) { d.y += dt * 5; d.vy = 0; continue; } // a block was put on it: squeeze up and out
    if (SHAPE[here] === 1) { d.vy += (1.6 - d.vy) * Math.min(1, dt * 5); d.vx *= 0.9; d.vz *= 0.9; }   // it floats
    else d.vy -= 22 * dt;
    if (d.ground) { const f = Math.pow(0.0005, dt); d.vx *= f; d.vz *= f; }
    d.ground = false;
    moveAxis(d, 'x', d.vx * dt); moveAxis(d, 'z', d.vz * dt); moveAxis(d, 'y', d.vy * dt);
    if (d.wait <= 0 && Math.hypot(dx, dz) < 1.25 && d.y + d.h > P.y - 0.5 && d.y < P.y + P.h + 0.5) { if (roomFor(d.id)) d.take = 0.001; else full = true; }
  }
  if (pileT <= 0) {                                         // piles of the same thing lying together become one
    pileT = 0.5;
    for (let i = 0; i < drops.length; i++) {
      const a = drops[i]; if (!a.ground || a.take) continue;
      for (let j = drops.length - 1; j > i; j--) {
        const b = drops[j];
        if (b.id !== a.id || !b.ground || b.take || a.n + b.n > DEF[a.id].stack || Math.abs(a.x - b.x) > 0.7 || Math.abs(a.y - b.y) > 0.5 || Math.abs(a.z - b.z) > 0.7) continue;
        a.n += b.n; a.wait = Math.max(a.wait, b.wait); drops.splice(j, 1);
      }
    }
  }
  if (full && fullNoteT <= 0) { fullNoteT = 4; toast('Bag is full'); }
}
function placeBlock(id) {
  if (!target) return false;
  let x = target.px, y = target.py, z = target.pz;
  if (SHAPE[target.b] === 2) { x = target.x; y = target.y; z = target.z; }
  if (y < 1 || y >= WY || !loadedAt(x, z)) return false;
  const cur = getB(x, y, z);
  if (cur !== 0 && SHAPE[cur] !== 1 && SHAPE[cur] !== 2) return false;
  if (SOLID[id] && x + 1 > P.x - P.hw && x < P.x + P.hw && z + 1 > P.z - P.hw && z < P.z + P.hw && y + 1 > P.y && y < P.y + P.h) return false;
  if (SHAPE[id] === 2) { const under = getB(x, y - 1, z); if (under !== 1 && under !== 2 && under !== 8 && under !== 5) return false; }
  setBlock(x, y, z, id); blockPlaced(x, y, z, id); SFX.place(id);
  return true;
}
let placeCd = 0, breakCd = 0, atkCd = 0;
function useItem() {
  if (target) {
    if (target.b === B.table) { openUI({ craft: 1 }); placeCd = 0.6; return; }
    const t = teAt(target.x, target.y, target.z);
    if (t && t.k !== 'cable') { openUI({ te: t }); placeCd = 0.6; return; }
  }
  const id = heldId(), d = DEF[id];
  if (!d) return;
  if (mode === 'creative') { if (d.block) placeBlock(id); return; }
  const s = inv[slot];
  if (d.food) {
    if (food >= 9.5) { toast('Not hungry'); placeCd = 0.6; return; }
    food = Math.min(10, food + d.food); s.n--; if (!s.n) inv[slot] = null; invChanged(); SFX.eat(); toast('Ate ' + d.name.toLowerCase()); placeCd = 0.5; return;
  }
  if (d.block && placeBlock(id)) { s.n--; if (!s.n) inv[slot] = null; invChanged(); }
}
function doPick() {
  if (!target) return;
  if (mode === 'creative') { const i = PALETTE.indexOf(target.b === B.furnace_lit ? B.furnace : target.b); if (i >= 0) { page = Math.floor(i / 9); drawSlots(); select(i % 9); } }
  else for (let i = 0; i < 9; i++) if (inv[i] && inv[i].id === target.b) { select(i); return; }
}
const mine = { key: '', p: 0, snd: 0 };
const TIER_HINT = ['', 'Needs a pickaxe to drop anything', 'Needs a stone pickaxe or better', 'Needs an iron pickaxe or better'];
function mineTick(dt) {
  const key = target.x + ',' + target.y + ',' + target.z, info = breakInfo(target.b);
  if (key !== mine.key) { mine.key = key; mine.p = 0; mine.snd = 0; if (!info.can) toast(TIER_HINT[DEF[target.b].tier]); }
  mine.snd -= dt; if (mine.snd <= 0) { mine.snd = 0.21; SFX.dig(target.b); }
  mine.p += dt / info.time;
  if (mine.p < 1) return;
  mine.p = 0; mine.key = ''; food = Math.max(0, food - 0.015);
  breakBlock(target.x, target.y, target.z, target.b, info.can);
}
function hitMob(m) {
  const dx = m.x - P.x, dz = m.z - P.z, d = Math.hypot(dx, dz) || 1, t = heldTool();
  m.hp -= t ? t.dmg : 1; m.hurtT = 0.22; m.vx = dx / d * 6; m.vz = dz / d * 6; m.vy = 5; m.ground = false;
  SFX.mobHit();
  if (m.hp <= 0) { SFX.mobDie(); toast('Creature popped'); }
}

/* ---------- vitals ---------- */
let regenT = 0, starveT = 0, drownT = 0, burnT = 0;
const hurtEl = $('hurt');
function hurt(n) {
  if (mode !== 'survival') return;
  hp -= n; SFX.hurt();
  hurtEl.classList.add('on'); setTimeout(() => hurtEl.classList.remove('on'), 90);
  if (hp <= 0) {
    toast('You blacked out. Back at camp, bag intact.');
    P.x = spawnPt[0]; P.y = spawnPt[1]; P.z = spawnPt[2]; P.vx = P.vy = P.vz = 0;
    hp = 10; food = Math.max(food, 6); air = 10; mobs.length = 0;
  }
  drawVitals(); queueSave();
}
const dayFactor = () => { if (mode === 'creative') return 1; const s = Math.sin(tod * 6.2832) + 0.3, t = Math.min(1, Math.max(0, (s + 0.25) / 0.5)); return t * t * (3 - 2 * t); };
const brightness = (x, y, z, day) => { const l = getLight(x, y, z); return Math.max((l >> 4) * day, l & 15); };

/* ---------- creatures: they spawn in the dark, above ground at night and in caves at any hour ---------- */
let spawnT = 3;
function trySpawn(day) {
  const a = Math.random() * 6.283, r = 12 + Math.random() * 14, x = Math.floor(P.x + Math.cos(a) * r), z = Math.floor(P.z + Math.sin(a) * r);
  if (!loadedAt(x, z)) return;
  for (let y = Math.min(WY - 3, Math.floor(P.y) + 8), lo = Math.max(2, Math.floor(P.y) - 10); y >= lo; y--) {
    if (!SOLID[getB(x, y - 1, z)] || getB(x, y, z) !== 0 || getB(x, y + 1, z) !== 0) continue;
    if (brightness(x, y, z, day) >= 4) return;
    mobs.push({ x: x + 0.5, y, z: z + 0.5, vx: 0, vy: 0, vz: 0, hw: 0.38, h: 0.76, hp: 6, ground: false, landV: 0, hurtT: 0, atkT: 0.6, hopT: 0.3 });
    return;
  }
}
function updateMobs(dt, day) {
  spawnT -= dt;
  if (mobs.length < 6 && spawnT <= 0) { spawnT = 2.5; trySpawn(day); }
  for (let i = mobs.length - 1; i >= 0; i--) {
    const m = mobs[i], dx = P.x - m.x, dz = P.z - m.z, dist = Math.hypot(dx, dz) || 1;
    const sunlit = day > 0.6 && (getLight(Math.floor(m.x), Math.floor(m.y + 0.4), Math.floor(m.z)) >> 4) >= 12;
    if (dist > 56 || sunlit || m.hp <= 0 || !loadedAt(Math.floor(m.x), Math.floor(m.z))) { mobs.splice(i, 1); continue; }
    m.hurtT -= dt; m.atkT -= dt; m.hopT -= dt;
    if (SHAPE[getB(Math.floor(m.x), Math.floor(m.y + 0.3), Math.floor(m.z))] === 1) {
      m.vy += (2.5 - m.vy) * Math.min(1, dt * 4); m.vx = dx / dist * 1.4; m.vz = dz / dist * 1.4;
    } else {
      m.vy -= 27 * dt;
      if (m.ground) {
        m.vx *= 0.6; m.vz *= 0.6;
        if (m.hopT <= 0 && dist < 30) { m.vy = 8.2; m.vx = dx / dist * 3.4; m.vz = dz / dist * 3.4; m.hopT = 0.75 + Math.random() * 0.4; if (dist < 22) SFX.mobHop(1 - dist / 22); }
      }
    }
    m.ground = false;
    moveAxis(m, 'x', m.vx * dt); moveAxis(m, 'z', m.vz * dt); moveAxis(m, 'y', m.vy * dt);
    if (dist < 0.95 && P.y < m.y + m.h + 0.2 && P.y + P.h > m.y && m.atkT <= 0) {
      m.atkT = 1.1; P.vx += dx / dist * 7; P.vz += dz / dist * 7; P.vy = Math.max(P.vy, 4.5); hurt(1);
    }
  }
}

/* ---------- HUD ---------- */
function makeSlot(arr, i, te) {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'slot';
  const c = document.createElement('canvas'); c.width = c.height = 32; b.appendChild(c);
  b.appendChild(document.createElement('span'));
  b._arr = arr; b._i = i; b._te = te || null; b._key = '';
  return b;
}
function fillSlot(b, id, n) {
  const key = id + ':' + n;
  if (b._key === key) return; b._key = key;
  drawIcon(b.firstChild, id);
  b.lastChild.textContent = n > 1 ? n : '';
  b.setAttribute('aria-label', id ? DEF[id].name + (n > 1 ? ' ' + n : '') : 'Empty');
}
const slotsEl = $('slots'), slotBtns = [];
for (let i = 0; i < 9; i++) { const b = makeSlot(inv, i); b.id = 'slot' + (i + 1); b.addEventListener('click', () => select(i)); slotsEl.appendChild(b); slotBtns.push(b); }
function drawSlots() {
  for (let i = 0; i < 9; i++) {
    if (mode === 'creative') fillSlot(slotBtns[i], PALETTE[page * 9 + i], 1);
    else fillSlot(slotBtns[i], inv[i] ? inv[i].id : 0, inv[i] ? inv[i].n : 0);
  }
}
function select(i) {
  slot = (i + 9) % 9;
  for (let k = 0; k < 9; k++) slotBtns[k].classList.toggle('sel', k === slot);
  const id = heldId();
  $('barName').textContent = id ? DEF[id].name.toUpperCase() : 'EMPTY HAND';
}
function invChanged() { drawSlots(); select(slot); if (uiOpen) uiRefresh(); queueSave(); }

const hpEl = $('hp'), foodEl = $('food'), airEl = $('air');
for (const el of [hpEl, foodEl, airEl]) for (let i = 0; i < 10; i++) el.appendChild(document.createElement('i'));
let vitKey = '';
function drawVitals() {
  const h = Math.max(0, Math.ceil(hp)), f = Math.max(0, Math.ceil(food)), a = Math.max(0, Math.ceil(air)), key = h + '/' + f + '/' + a;
  if (key === vitKey) return; vitKey = key;
  for (let i = 0; i < 10; i++) { hpEl.children[i].className = i < h ? 'on' : ''; foodEl.children[i].className = i < f ? 'on' : ''; airEl.children[i].className = i < a ? 'on' : ''; }
  airEl.classList.toggle('show', a < 10);
}
const toastEl = $('toast'); let toastTimer = 0;
function toast(msg) { if (!msg) return; toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2400); }

const VIEWS = [4, 6, 8, 10];
function setView(v) { viewDist = v; }
let shadows = true, shadowsPinned = false;
function setShadows(v) { shadows = v; }
function setFly(v) { P.fly = v && mode === 'creative'; P.vy = 0; }
function setMode(m) {
  mode = m;
  if (m === 'survival') setFly(false); else mobs.length = 0;
  $('vitals').hidden = m !== 'survival';
  $('tFly').textContent = m === 'survival' ? 'BAG' : 'FLY';
  $('tPlace').textContent = m === 'survival' ? 'USE' : 'PLACE';
  mine.p = 0; mine.key = '';
  for (const b of slotBtns) b._key = '';
  drawSlots(); select(slot); drawVitals(); queueSave();
}

/* ---------- bag, crafting and machine screens ---------- */
const ui = $('ui'), bagGrid = $('bagGrid'), ctxEl = $('ctx'), ctxTitle = $('ctxTitle'), hintEl = $('uiHint');
let uiOpen = false, uiCtx = null, carry = null, focusEl = null, uiBars = [], uiStatus = null, uiStatusEl = null, navCd = 0;
const bagBtns = [];
function wireSlot(b) {
  b.addEventListener('click', () => { setFocus(b); slotAct(b); });
  b.addEventListener('contextmenu', e => { e.preventDefault(); setFocus(b); slotQuick(b); });
  return b;
}
for (let i = 0; i < 36; i++) { const b = wireSlot(makeSlot(inv, i)); b.id = 'bag' + (i + 1); bagGrid.appendChild(b); bagBtns.push(b); }
function nearTable() {
  const px = Math.floor(P.x), py = Math.floor(P.y + 1), pz = Math.floor(P.z);
  for (let y = py - 3; y <= py + 3; y++) for (let z = pz - 4; z <= pz + 4; z++) for (let x = px - 4; x <= px + 4; x++) if (getB(x, y, z) === B.table) return true;
  return false;
}
const canCraft = r => r.ins.every(a => invCount(inv, a[0]) >= a[1]);
function craft(r, many) {
  let made = 0;
  while (made < (many ? 64 : 1) && canCraft(r)) {
    for (const a of r.ins) invTake(inv, a[0], a[1]);
    if (invAdd(inv, r.out, r.n)) { toast('Bag is full'); invChanged(); return; }
    made++;
  }
  if (made) SFX.craft(); else SFX.deny();
  toast(made ? 'Crafted ' + DEF[r.out].name + (made * r.n > 1 ? ' ×' + made * r.n : '') : 'Not enough materials');
  invChanged();
}
function openUI(ctx) {
  if (uiOpen) return;
  hideFront();
  uiOpen = true; uiCtx = ctx; carry = null; uiBars = []; uiStatus = null; uiStatusEl = null;
  ctxEl.textContent = '';
  ui.classList.toggle('solo', !!ctx.worlds);
  SFX.open();
  let first = null;
  if (ctx.worlds) { selWorld = worldId; delArmed = 0; first = buildWorlds(); }
  else if (ctx.te) {
    const t = ctx.te, v = teView(t);
    ctxTitle.textContent = v.title;
    for (const g of v.groups) {
      const wrap = document.createElement('div'); wrap.className = 'grp' + (g[1].length > 3 ? ' wide' : '');
      if (g[0]) { const l = document.createElement('label'); l.textContent = g[0]; wrap.appendChild(l); }
      const row = document.createElement('div'); row.className = 'row';
      for (const i of g[1]) { const b = wireSlot(makeSlot(t.s, i, t)); if (!first) first = b; row.appendChild(b); }
      wrap.appendChild(row); ctxEl.appendChild(wrap);
    }
    for (const bar of v.bars) {
      const w = document.createElement('div'); w.className = 'meter';
      const l = document.createElement('label'); l.textContent = bar[0];
      const tr = document.createElement('div'); tr.className = 'track'; const fl = document.createElement('i'); tr.appendChild(fl);
      w.append(l, tr); ctxEl.appendChild(w); uiBars.push([fl, bar[1]]);
    }
    if (v.status) { uiStatusEl = document.createElement('p'); uiStatusEl.className = 'status'; ctxEl.appendChild(uiStatusEl); uiStatus = v.status; }
    if (!first) first = bagBtns[0];
  } else {
    const level = ctx.craft || nearTable() ? 1 : 0;
    ctxTitle.textContent = level ? 'CRAFTING TABLE' : 'CRAFT BY HAND';
    const list = document.createElement('div'); list.id = 'recipes';
    for (const r of RECIPES) {
      if (r.at > level) continue;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rec'; b._rec = r;
      const c = document.createElement('canvas'); c.width = c.height = 32; drawIcon(c, r.out);
      const name = document.createElement('b'); name.textContent = DEF[r.out].name + (r.n > 1 ? ' ×' + r.n : '');
      const need = document.createElement('small'); need.textContent = r.ins.map(a => a[1] + ' ' + DEF[a[0]].name).join(' + ');
      b.append(c, name, need);
      b.addEventListener('click', () => { setFocus(b); craft(r, false); });
      b.addEventListener('contextmenu', e => { e.preventDefault(); setFocus(b); craft(r, true); });
      list.appendChild(b);
      if (!first && canCraft(r)) first = b;
    }
    ctxEl.appendChild(list);
    if (!level) { const p = document.createElement('p'); p.className = 'status'; p.textContent = 'Tools, furnaces, chests and machines need a crafting table: 4 planks.'; ctxEl.appendChild(p); }
    if (!first) first = bagBtns[slot];
  }
  ui.hidden = false; $('bar').style.visibility = 'hidden'; document.body.classList.add('uiopen');
  if (document.pointerLockElement === canvas && document.exitPointerLock) document.exitPointerLock();
  for (const k in keys) keys[k] = false;
  setFocus(first); uiRefresh();
}
function closeUI() {
  if (!uiOpen) return;
  if (carry) { const left = invAdd(inv, carry.id, carry.n); if (left) toast('No room: ' + left + ' ' + DEF[carry.id].name + ' lost'); carry = null; }
  uiOpen = false; uiCtx = null; ui.hidden = true; $('bar').style.visibility = ''; document.body.classList.remove('uiopen');
  setFocus(null); invChanged(); SFX.close();
  if (!started || paused) showMenu(started ? 'pause' : 'title');   // came from a menu, so go back to it
}
ui.addEventListener('click', e => { if (e.target === ui) closeUI(); });
function uiRefresh() {
  for (const b of ui.querySelectorAll('.slot')) { const s = b._arr[b._i]; fillSlot(b, s ? s.id : 0, s ? s.n : 0); }
  for (const b of ui.querySelectorAll('.rec')) if (b._rec) b.classList.toggle('can', canCraft(b._rec));
  for (const m of uiBars) m[0].style.width = (m[1]() * 100).toFixed(1) + '%';
  if (uiStatusEl) uiStatusEl.textContent = uiStatus();
  hintEl.textContent = carry ? 'Holding ' + carry.n + ' × ' + DEF[carry.id].name + '. A puts it down, R1 puts down one.' : 'A picks up a stack or crafts. X sends a stack across or crafts all. R1 takes half.';
}
function setFocus(el) {
  if (focusEl) focusEl.classList.remove('sel');
  focusEl = el;
  if (el) { el.classList.add('sel'); if (!el.classList.contains('slot')) el.scrollIntoView({ block: 'nearest' }); }
}
function uiNav(dx, dy) {
  const els = Array.from((uiOpen ? ui : front).querySelectorAll('.slot,.rec,.foc')).filter(e => !e.hidden && e.offsetParent !== null);
  if (!els.length) return;
  if (!focusEl || !els.includes(focusEl)) { setFocus(els[0]); return; }
  const r = focusEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bs = 1e9;
  for (const e of els) {
    if (e === focusEl) continue;
    const q = e.getBoundingClientRect(), ddx = q.left + q.width / 2 - cx, ddy = q.top + q.height / 2 - cy;
    const along = dx ? ddx * dx : ddy * dy, across = dx ? Math.abs(ddy) : Math.abs(ddx);
    if (along < 4) continue;
    // prefer something in the same row or column; only then fall back to the nearest thing in that direction
    const lined = dx ? !(q.bottom < r.top + 2 || q.top > r.bottom - 2) : !(q.right < r.left + 2 || q.left > r.right - 2);
    const s = along + across * 2.5 + (lined ? 0 : 400);
    if (s < bs) { bs = s; best = e; }
  }
  if (!best && !uiOpen && dy) best = dy > 0 ? els[0] : els[els.length - 1];   // menus wrap top to bottom
  if (best && best !== focusEl) { setFocus(best); SFX.ui(); }
}
const slotOk = (b, id) => !b._te || (!isOutput(b._te, b._i) && slotAllows(b._te, b._i, id));
function slotAct(b) {
  SFX.slot();
  const arr = b._arr, i = b._i, s = arr[i];
  if (!carry) { if (s) { carry = s; arr[i] = null; } }
  else if (!slotOk(b, carry.id)) toast(b._te && isOutput(b._te, i) ? 'That slot is for output' : 'That does not go there');
  else if (!s) { arr[i] = carry; carry = null; }
  else if (s.id === carry.id && s.n < DEF[s.id].stack) { const k = Math.min(carry.n, DEF[s.id].stack - s.n); s.n += k; carry.n -= k; if (!carry.n) carry = null; }
  else { arr[i] = carry; carry = s; }
  invChanged();
}
function slotHalf(b) {
  const arr = b._arr, i = b._i, s = arr[i];
  if (!carry) { if (s) { const k = Math.ceil(s.n / 2); carry = { id: s.id, n: k }; s.n -= k; if (!s.n) arr[i] = null; } }
  else if (slotOk(b, carry.id) && (!s || (s.id === carry.id && s.n < DEF[s.id].stack))) { putInto(arr, i, carry.id, 1); carry.n--; if (!carry.n) carry = null; }
  invChanged();
}
function slotQuick(b) {
  const arr = b._arr, i = b._i, s = arr[i];
  if (!s) return;
  const t = uiCtx && uiCtx.te;
  if (b._te) { const left = invAdd(inv, s.id, s.n); if (left) s.n = left; else arr[i] = null; }
  else if (t && (t.k === 'chest' || t.k === 'quarry')) { const left = invAdd(t.s, s.id, s.n); if (left) s.n = left; else arr[i] = null; }
  else if (t && t.s) {
    const si = teAccept(t, s.id);
    if (si < 0) { toast('That does not go in there'); return; }
    const cur = t.s[si];
    if (cur && cur.id !== s.id) { toast('That slot is busy'); return; }
    const k = Math.min(s.n, DEF[s.id].stack - (cur ? cur.n : 0));
    if (k > 0) { putInto(t.s, si, s.id, k); s.n -= k; if (!s.n) arr[i] = null; }
  } else {
    arr[i] = null;
    const left = i < 9 ? invAdd(inv, s.id, s.n, 9, 36) : invAdd(inv, s.id, s.n, 0, 9);
    if (left) arr[i] = { id: s.id, n: left };
  }
  invChanged();
}
function uiAct() { if (!focusEl) return; if (focusEl._rec) craft(focusEl._rec, false); else if (focusEl._arr) slotAct(focusEl); else focusEl.click(); }
function uiQuick() { if (!focusEl) return; if (focusEl._rec) craft(focusEl._rec, true); else if (focusEl._arr) slotQuick(focusEl); }

/* ---------- saving: several worlds, each kept in this browser ---------- */
const INDEX_KEY = 'voxel-quarry-worlds', WORLD_KEY = 'voxel-quarry-w-', SETTINGS_KEY = 'voxel-quarry-settings';
let worldId = '', worldIndex = { cur: '', list: [] }, lastSaved = 0;
const lsGet = k => { try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* nothing to remove */ } };
const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
const worldMeta = id => worldIndex.list.find(w => w.id === id);
const validSave = d => !!d && d.v === 3 && !!d.seed;
function loadIndex() {
  const ix = lsGet(INDEX_KEY);
  if (ix && Array.isArray(ix.list)) worldIndex = ix;
  const old = lsGet(STORE);                              // the single save from before there were worlds
  if (validSave(old) && !worldIndex.list.length) {
    const id = newId();
    if (lsSet(WORLD_KEY + id, old)) { worldIndex.list.push({ id, name: 'World 1', created: Date.now(), played: Date.now(), mode: old.mode || 'survival' }); worldIndex.cur = id; lsSet(INDEX_KEY, worldIndex); lsDel(STORE); }
  }
}
function saveSettings() { lsSet(SETTINGS_KEY, { view: viewDist, shadows: shadowsPinned ? shadows : null, sound: AU.sound, music: AU.musicMode }); }
function loadSettings() {
  const s = lsGet(SETTINGS_KEY) || {};
  if (VIEWS.includes(s.view)) viewDist = s.view;
  if (typeof s.shadows === 'boolean') { shadowsPinned = true; setShadows(s.shadows); }
  if (s.sound === false) setSound(false);
  if (s.music === false || s.music === 'off') setMusic('off'); else if (s.music === 'gen') setMusic('gen');
}
function snapshot() {
  const ed = [];
  for (const [k, m] of edits) { const flat = []; for (const [i, b] of m) flat.push(i, b); ed.push([k, flat]); }
  return { v: 3, seed, mode, p: [+P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.yaw.toFixed(3), +P.pitch.toFixed(3)], slot, page, fly: P.fly,
    inv: inv.map(s => s ? [s.id, s.n] : 0), hp, food: +food.toFixed(2), tod: +tod.toFixed(4), spawn: spawnPt, edits: ed, te: saveTEs(),
    drops: drops.slice(-80).map(d => [d.id, d.n, +d.x.toFixed(2), +d.y.toFixed(2), +d.z.toFixed(2)]) };
}
let saveTimer = 0, saveFailed = false;
function queueSave() { if (saveTimer) return; saveTimer = setTimeout(saveNow, 1500); }
function saveNow() {
  clearTimeout(saveTimer); saveTimer = 0;
  if (!worldId) return false;
  const ok = lsSet(WORLD_KEY + worldId, snapshot());
  if (ok) {
    const m = worldMeta(worldId); if (m) { m.played = Date.now(); m.mode = mode; }
    worldIndex.cur = worldId; lsSet(INDEX_KEY, worldIndex); lastSaved = Date.now(); saveFailed = false;
  } else if (!saveFailed) { saveFailed = true; toast('Storage is full, so this world did not save. Delete an old world, or copy this one out as a save code.'); }
  return ok;
}
addEventListener('pagehide', saveNow);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });

function findSpawn() {
  for (let r = 0; r < 80; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const x = dx * 12, z = dz * 12;
    columnInfo(x, z);
    if ((colBiome === BIOME.PLAINS || colBiome === BIOME.FOREST) && colH > SEA + 2) return [x + 0.5, colH + 1, z + 0.5];
  }
  return [0.5, WY - 4, 0.5];
}
function settle(e) {                                     // stand a body on the first free ground at or above where it is
  let y = Math.floor(e.y);
  while (y > 2 && !solid(Math.floor(e.x), y - 1, Math.floor(e.z))) y--;
  e.y = y;
  while (hits(e) && e.y < WY) e.y += 1;
}
function clearWorld() { for (const c of chunks.values()) freeChunk(c); chunks.clear(); lastK = -1; lastC = null; mobs.length = 0; }
// put a saved world in play, or start a fresh one when there is nothing saved
function applySave(saved) {
  clearWorld(); edits.clear(); loadTEs([]); inv.fill(null); drops.length = 0; withering.clear();
  hp = 10; food = 10; air = 10; tod = 0.02; slot = 0; page = 0;
  P.vx = P.vy = P.vz = 0; P.yaw = 0.6; P.pitch = -0.2; mine.p = 0; mine.key = ''; target = null; aimMob = null;
  if (!saved) {
    seed = (Math.random() * 2147483647) | 0 || 1;
    spawnPt = findSpawn(); P.x = spawnPt[0]; P.y = spawnPt[1]; P.z = spawnPt[2];
  } else {
    seed = saved.seed | 0;
    if (Array.isArray(saved.edits)) for (const e of saved.edits) {
      if (!Array.isArray(e) || !Array.isArray(e[1])) continue;
      const m = new Map(); for (let i = 0; i + 1 < e[1].length; i += 2) if (e[1][i] >= 0 && e[1][i] < CH && e[1][i + 1] >= 0 && e[1][i + 1] < 64) m.set(e[1][i], e[1][i + 1]);
      edits.set(e[0], m);
    }
    loadTEs(saved.te);
    if (Array.isArray(saved.drops)) for (const d of saved.drops) if (Array.isArray(d) && DEF[d[0]] && d[1] > 0 && d.slice(2, 5).every(Number.isFinite)) dropItem(d[0], Math.min(DEF[d[0]].stack, d[1] | 0), d[2], d[3], d[4], false);
    if (Array.isArray(saved.inv)) for (let i = 0; i < 36; i++) { const s = saved.inv[i]; if (Array.isArray(s) && DEF[s[0]] && s[1] > 0) inv[i] = { id: s[0], n: Math.min(DEF[s[0]].stack, s[1] | 0) }; }
    if (saved.hp > 0 && saved.hp <= 10) hp = saved.hp | 0;
    if (saved.food >= 0 && saved.food <= 10) food = +saved.food;
    if (saved.tod >= 0 && saved.tod < 1) tod = +saved.tod;
    spawnPt = Array.isArray(saved.spawn) && saved.spawn.length === 3 ? saved.spawn.map(Number) : findSpawn();
    const p = Array.isArray(saved.p) && saved.p.length >= 5 ? saved.p.map(Number) : [spawnPt[0], spawnPt[1], spawnPt[2], 0.6, -0.2];
    P.x = p[0]; P.y = p[1]; P.z = p[2]; P.yaw = p[3]; P.pitch = p[4];
    slot = saved.slot >= 0 && saved.slot < 9 ? saved.slot | 0 : 0;
    page = saved.page >= 0 && saved.page < Math.ceil(PALETTE.length / 9) ? saved.page | 0 : 0;
  }
  streamChunks(1e9, 1);                                  // enough ground to stand on before the next frame
  if (!saved) { settle(P); spawnPt[1] = P.y; } else if (hits(P)) settle(P);
  setMode(saved && saved.mode === 'creative' ? 'creative' : 'survival');
  setFly(!!(saved && saved.fly));
  wasNight = dayFactor() < 0.3;
}
function createWorld(name, data) {
  const id = newId();
  worldIndex.list.push({ id, name: name || 'World ' + (worldIndex.list.length + 1), created: Date.now(), played: Date.now(), mode: (data && data.mode) || 'survival' });
  if (data) lsSet(WORLD_KEY + id, data);
  return id;
}
function playWorld(id) {
  if (worldId) saveNow();
  const data = lsGet(WORLD_KEY + id);
  worldId = id; applySave(validSave(data) ? data : null); saveNow();
}
function newWorld() {
  if (worldId) saveNow();
  worldId = createWorld(); applySave(null); saveNow();
  freshWorld = true;
  closeUI(); enterGame();
}
function deleteWorld(id) {
  lsDel(WORLD_KEY + id);
  worldIndex.list = worldIndex.list.filter(w => w.id !== id);
  lsSet(INDEX_KEY, worldIndex);
  if (id !== worldId) return;
  worldId = '';
  if (worldIndex.list.length) playWorld(worldIndex.list[0].id); else { worldId = createWorld(); applySave(null); saveNow(); }
}

/* a world as text, to back it up or carry it to another browser or phone */
const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = str => { const s = atob(str.replace(/\s+/g, '')), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
async function packWorld(id) {
  const m = worldMeta(id), data = id === worldId ? snapshot() : lsGet(WORLD_KEY + id);
  if (!validSave(data)) throw new Error('nothing saved');
  const json = JSON.stringify({ game: 'voxel-quarry', name: m ? m.name : 'World', data });
  if (window.CompressionStream) {
    try { const z = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip')); return 'VQ1:' + b64(new Uint8Array(await new Response(z).arrayBuffer())); } catch (e) { /* fall through to plain */ }
  }
  return 'VQ0:' + b64(new TextEncoder().encode(json));
}
async function unpackWorld(text) {
  text = String(text).trim();
  let obj;
  if (text.startsWith('VQ1:')) { const z = new Blob([unb64(text.slice(4))]).stream().pipeThrough(new DecompressionStream('gzip')); obj = JSON.parse(await new Response(z).text()); }
  else if (text.startsWith('VQ0:')) obj = JSON.parse(new TextDecoder().decode(unb64(text.slice(4))));
  else obj = JSON.parse(text);
  if (!obj || obj.game !== 'voxel-quarry' || !validSave(obj.data)) throw new Error('not a save');
  return obj;
}
async function importWorld(text) {
  const obj = await unpackWorld(text);
  const id = createWorld(String(obj.name || 'Imported world').slice(0, 24), obj.data);
  if (!validSave(lsGet(WORLD_KEY + id))) { worldIndex.list = worldIndex.list.filter(w => w.id !== id); throw new Error('storage full'); }
  lsSet(INDEX_KEY, worldIndex);
  playWorld(id);
}

/* the worlds screen */
const SANDBOXED = window.self !== window.top;            // inside the Claude app a page cannot start a download
let selWorld = '', delArmed = 0;
function buildWorlds() {
  if (!worldMeta(selWorld)) selWorld = worldId;
  ctxTitle.textContent = 'WORLDS'; ctxEl.textContent = '';
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const fmt = ts => new Date(ts).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const list = mk('div'); list.id = 'worldList';
  let first = null;
  for (const w of worldIndex.list) {
    const b = mk('button', 'rec can world' + (w.id === selWorld ? ' cur' : '')); b.type = 'button';
    b.append(mk('b', '', w.name + (w.id === worldId ? ' · playing now' : '')), mk('small', '', (w.mode === 'creative' ? 'Creative' : 'Survival') + ' · last played ' + fmt(w.played)));
    b.addEventListener('click', () => { selWorld = w.id; delArmed = 0; rebuildWorlds(); });
    list.appendChild(b);
    if (w.id === selWorld) first = b;
  }
  ctxEl.appendChild(list);
  const sel = worldMeta(selWorld);
  const nameRow = mk('label', 'field', 'Name ');
  const name = mk('input'); name.id = 'worldName'; name.maxLength = 24; name.value = sel ? sel.name : ''; name.autocomplete = 'off';
  name.addEventListener('change', () => { const m = worldMeta(selWorld); if (m && name.value.trim()) { m.name = name.value.trim().slice(0, 24); lsSet(INDEX_KEY, worldIndex); rebuildWorlds(); } });
  nameRow.appendChild(name); ctxEl.appendChild(nameRow);
  const acts = mk('div', 'acts');
  const act = (label, fn, cls) => { const b = mk('button', 'foc act' + (cls ? ' ' + cls : ''), label); b.type = 'button'; b.addEventListener('click', fn); acts.appendChild(b); return b; };
  if (selWorld !== worldId) act('Play this world', () => { const id = selWorld; closeUI(); playWorld(id); enterGame(); toast('Loaded ' + worldMeta(id).name); }, 'go');
  act('Save now', () => { toast(saveNow() ? 'Saved' : 'Could not save'); rebuildWorlds(); });
  act('New world', () => newWorld());
  act(delArmed === 1 ? 'Press again to delete for good' : 'Delete this world', () => {
    if (delArmed !== 1) { delArmed = 1; rebuildWorlds(); return; }
    delArmed = 0; const gone = worldMeta(selWorld), wasCur = selWorld === worldId; deleteWorld(selWorld); selWorld = worldId;
    toast('Deleted ' + (gone ? gone.name : 'world')); if (wasCur) closeUI(); else rebuildWorlds();
  });
  act('Copy save code', copyCode);
  if (!SANDBOXED) act('Download save file', downloadSave);
  ctxEl.appendChild(acts);
  const box = mk('textarea'); box.id = 'saveCode'; box.rows = 2; box.placeholder = 'Paste a save code here to load it as a new world'; box.spellcheck = false;
  ctxEl.appendChild(box);
  const acts2 = mk('div', 'acts');
  const load = mk('button', 'foc act', 'Load pasted code'); load.type = 'button';
  load.addEventListener('click', () => { if (!box.value.trim()) { toast('Paste a save code into the box first'); return; } loadCode(box.value); });
  const fileLabel = mk('label', 'act', 'Load a save file'); const file = mk('input'); file.type = 'file'; file.id = 'saveFile'; file.accept = '.txt,text/plain'; file.hidden = true;
  file.addEventListener('change', () => { const f = file.files && file.files[0]; if (f) f.text().then(loadCode, () => toast('Could not read that file')); });
  fileLabel.appendChild(file); acts2.append(load, fileLabel); ctxEl.appendChild(acts2);
  let used = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('voxel-quarry')) used += localStorage.getItem(k).length; } } catch (e) { /* storage unavailable */ }
  ctxEl.appendChild(mk('p', 'status', 'The world you are playing saves by itself every few seconds' + (lastSaved ? ', last at ' + new Date(lastSaved).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '') + '. Worlds live in this browser on this device: about ' + Math.max(1, Math.round(used / 1024)) + ' KB used of roughly 5,000. A save code moves a world to another browser or phone.'));
  return first || acts.firstChild;
}
function rebuildWorlds() {
  if (!uiOpen || !uiCtx || !uiCtx.worlds) return;
  const keep = focusEl ? Array.from(ctxEl.querySelectorAll('.rec,.foc')).indexOf(focusEl) : -1;
  const first = buildWorlds(), els = ctxEl.querySelectorAll('.rec,.foc');
  setFocus(keep >= 0 && els[keep] ? els[keep] : first);
}
function loadCode(text) {
  importWorld(text).then(() => { closeUI(); enterGame(); toast('Loaded ' + worldMeta(worldId).name + ' as a new world'); },
    e => toast(e && e.message === 'storage full' ? 'No room to store that world: delete one first' : 'That is not a Voxel quarry save code'));
}
async function copyCode() {
  const box = $('saveCode');
  let p;
  try {
    p = packWorld(selWorld);
    if (navigator.clipboard && window.ClipboardItem) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': p.then(t => new Blob([t], { type: 'text/plain' })) })]);
      if (box) box.value = await p;
      toast('Save code copied'); return;
    }
  } catch (e) { /* try the plain way below */ }
  try {
    const t = await (p || packWorld(selWorld));
    if (box) box.value = t;
    try { await navigator.clipboard.writeText(t); toast('Save code copied'); }
    catch (e) { if (box) { box.focus(); box.select(); } toast('The code is in the box: select all, then copy'); }
  } catch (e) { toast('Nothing saved in that world yet'); }
}
async function downloadSave() {
  try {
    const t = await packWorld(selWorld), m = worldMeta(selWorld);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([t], { type: 'text/plain' }));
    a.download = 'voxel-quarry-' + (m ? m.name : 'world').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast('Save file made');
  } catch (e) { toast('Nothing saved in that world yet'); }
}

/* ---------- input ---------- */
const keys = Object.create(null);
addEventListener('keydown', e => {
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') { if (e.code === 'Escape') e.target.blur(); return; }   // typing a world name or pasting a save code
  if (!uiOpen && frontOpen()) {
    const k = e.code;
    if (splashUp) { if (!e.repeat) leaveSplash(); }
    else if (k === 'ArrowUp' || k === 'KeyW') uiNav(0, -1); else if (k === 'ArrowDown' || k === 'KeyS') uiNav(0, 1);
    else if (k === 'ArrowLeft' || k === 'KeyA') uiNav(-1, 0); else if (k === 'ArrowRight' || k === 'KeyD') uiNav(1, 0);
    else if (k === 'Enter' || k === 'Space') { if (!e.repeat) uiAct(); }
    else if (k === 'Escape') { if (!e.repeat) frontBack(); }
    else return;
    e.preventDefault(); return;
  }
  if (uiOpen) {
    const k = e.code;
    if (k === 'ArrowUp' || k === 'KeyW') uiNav(0, -1); else if (k === 'ArrowDown' || k === 'KeyS') uiNav(0, 1);
    else if (k === 'ArrowLeft' || k === 'KeyA') uiNav(-1, 0); else if (k === 'ArrowRight' || k === 'KeyD') uiNav(1, 0);
    else if (k === 'Enter' || k === 'Space') { if (!e.repeat) uiAct(); }
    else if (k === 'KeyQ') { if (!e.repeat) uiQuick(); }
    else if (k === 'KeyR') { if (!e.repeat && focusEl && focusEl._arr) slotHalf(focusEl); }
    else if (k === 'Escape' || k === 'KeyE') { if (!e.repeat) closeUI(); }
    else return;
    e.preventDefault(); return;
  }
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys[e.code] = true;
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.code === 'KeyF' && mode === 'creative') setFly(!P.fly);
  if (e.code === 'KeyE' && mode === 'survival') openUI({});
  if (e.code === 'KeyH') showMenu('help');
  if (e.code === 'Escape' || e.code === 'KeyP') showMenu('pause');
  if (e.code === 'KeyQ') doPick();
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') turnPage(e.code === 'BracketLeft' ? -1 : 1);
  if (e.code.startsWith('Digit')) { const n = +e.code.slice(5); if (n >= 1 && n <= 9) select(n - 1); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
function turnPage(d) { if (mode !== 'creative') return; const n = Math.ceil(PALETTE.length / 9); page = (page + d + n) % n; drawSlots(); select(slot); toast('Blocks, page ' + (page + 1) + ' of ' + n); }

let noLock = false, mouseBreak = false, mousePlace = false, mouseDrag = false, dragDist = 0, tapHit = false;
const locked = () => document.pointerLockElement === canvas;
canvas.addEventListener('mousedown', e => {
  if (locked()) { if (e.button === 0) mouseBreak = true; if (e.button === 2) mousePlace = true; }
  else if (noLock) { mouseDrag = true; dragDist = 0; if (e.button === 0 && mode === 'survival') mouseBreak = true; }
});
addEventListener('mouseup', e => {
  if (!locked() && noLock && mouseDrag && dragDist < 6) { if (e.button === 0) tapHit = true; if (e.button === 2) useItem(); }
  mouseBreak = mousePlace = mouseDrag = false;
});
canvas.addEventListener('click', () => {
  if (lastPointer !== 'mouse' || locked() || noLock) return;
  try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { noLock = true; }); } catch (e) { noLock = true; }
});
document.addEventListener('pointerlockerror', () => { noLock = true; });
addEventListener('mousemove', e => {
  if (locked() || (noLock && mouseDrag)) { P.yaw += e.movementX * 0.0026; P.pitch -= e.movementY * 0.0026; dragDist += Math.abs(e.movementX) + Math.abs(e.movementY); }
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); select(slot + (e.deltaY > 0 ? 1 : -1)); }, { passive: false });

// touch
let lastPointer = '', usingPad = false, touchJump = false;
const touches = new Map(), touchEl = $('touch');
function showTouch(v) { touchEl.classList.toggle('show', v); }
canvas.addEventListener('pointerdown', e => {
  lastPointer = e.pointerType;
  if (e.pointerType === 'mouse') return;
  usingPad = false; showTouch(true);
  touches.set(e.pointerId, { side: e.clientX < innerWidth / 2 ? 'L' : 'R', sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, t0: performance.now(), moved: 0 });
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
});
canvas.addEventListener('pointermove', e => {
  const t = touches.get(e.pointerId); if (!t) return;
  const dx = e.clientX - t.x, dy = e.clientY - t.y;
  t.x = e.clientX; t.y = e.clientY; t.moved += Math.abs(dx) + Math.abs(dy);
  if (t.side === 'R') { P.yaw += dx * 0.0062; P.pitch -= dy * 0.0062; }
});
function endTouch(e) {
  const t = touches.get(e.pointerId); if (!t) return;
  touches.delete(e.pointerId);
  if (e.type === 'pointerup' && t.side === 'R' && t.moved < 12 && performance.now() - t.t0 < 320) tapHit = true;
}
canvas.addEventListener('pointerup', endTouch);
canvas.addEventListener('pointercancel', endTouch);
$('tPlace').addEventListener('pointerdown', e => { e.preventDefault(); useItem(); });
$('tFly').addEventListener('pointerdown', e => { e.preventDefault(); if (mode === 'survival') openUI({}); else setFly(!P.fly); });
const tj = $('tJump');
tj.addEventListener('pointerdown', e => { e.preventDefault(); touchJump = true; });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) tj.addEventListener(ev, () => { touchJump = false; });

// gamepad
const padEl = $('pad');
let padPrev = [], padState = '', sprint = false;
let padText = '';
function setPad(state, text) { if (state === padState && text === padText) return; padState = state; padText = text; padEl.className = 'chip ' + state; padEl.textContent = text; }
// a Home Screen web app on iPhone gets no controller input until the screen has been touched once
const STANDALONE = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches;
let touchedOnce = false;
for (const ev of ['pointerdown', 'touchend']) addEventListener(ev, () => { touchedOnce = true; }, true);
function readPad() {
  let pads;
  try { pads = navigator.getGamepads ? navigator.getGamepads() : []; }
  catch (e) { setPad('blocked', 'Controllers are blocked in this view. Open the page in Safari.'); return null; }
  const far = typeof remotePadLive === 'function' ? remotePadLive() : null;   // a phone paired as the controller
  if (far) return far;
  let gp = null;
  for (let i = 0; i < pads.length; i++) { const p = pads[i]; if (p && p.connected !== false && (!gp || (p.mapping === 'standard' && gp.mapping !== 'standard'))) gp = p; }
  return gp;
}
const dead0 = v => { const a = Math.abs(v); return a < 0.16 ? 0 : Math.sign(v) * (a - 0.16) / 0.84; };
const down = (gp, i) => { const b = gp.buttons[i]; return !!b && (b.pressed || b.value > 0.4); };
addEventListener('gamepadconnected', () => { });

const mineEl = $('mine'), mineFill = mineEl.firstChild, tintEl = $('tint');
let wasNight = false, mineShown = false, headIn = 0, stepDist = 0, wasInFluid = false;
function update(dt) {
  const now = performance.now();
  let mx = 0, mz = 0, lx = 0, ly = 0, jump = false, sink = false, brk = false, plc = false, fast = false, ax = 0, ay = 0;
  const gp = readPad();
  const hit = i => !!gp && down(gp, i) && !padPrev[i];
  const done = () => { if (gp) for (let i = 0; i < gp.buttons.length; i++) padPrev[i] = down(gp, i); };

  if (gp) {
    setPad('on', gp.remote ? 'Phone controller connected' : 'Controller connected');
    ax = dead0(gp.axes[0] || 0); ay = dead0(gp.axes[1] || 0);
    const rx = dead0(gp.axes[2] || 0), ry = dead0(gp.axes[3] || 0);
    let any = ax || ay || rx || ry;
    for (let i = 0; i < gp.buttons.length && !any; i++) any = down(gp, i);
    if (any && !usingPad) { usingPad = true; showTouch(false); if (started && AU.sound && !audioLive()) toast(gp.remote ? 'Click the game once to switch sound on' : 'Tap the screen once to switch sound on'); }
    const menuUp = !uiOpen && frontOpen();
    if (menuUp) {
      let pressed = false; for (let i = 0; i < gp.buttons.length && !pressed; i++) pressed = hit(i);
      if (splashUp) { if (pressed) leaveSplash(); }
      else {
        if (hit(12)) uiNav(0, -1); if (hit(13)) uiNav(0, 1); if (hit(14)) uiNav(-1, 0); if (hit(15)) uiNav(1, 0);
        const nx = Math.abs(ax) > 0.6 ? Math.sign(ax) : 0, ny = Math.abs(ay) > 0.6 ? Math.sign(ay) : 0;
        if (nx || ny) { navCd -= dt; if (navCd <= 0) { uiNav(nx, nx ? 0 : ny); navCd = 0.22; } } else navCd = 0;
        if (hit(0)) uiAct();
        if (hit(1) || hit(9)) frontBack();
      }
    } else if (hit(9) && !uiOpen) showMenu('pause');
    else if (hit(8)) { if (uiOpen) closeUI(); else openUI({ worlds: true }); }
    if (menuUp) { /* handled above */ } else if (uiOpen) {
      if (hit(12)) uiNav(0, -1); if (hit(13)) uiNav(0, 1); if (hit(14)) uiNav(-1, 0); if (hit(15)) uiNav(1, 0);
      const nx = Math.abs(ax) > 0.6 ? Math.sign(ax) : 0, ny = Math.abs(ay) > 0.6 ? Math.sign(ay) : 0;
      if (nx || ny) { navCd -= dt; if (navCd <= 0) { uiNav(nx, nx ? 0 : ny); navCd = 0.2; } } else navCd = 0;
      if (hit(0)) uiAct();
      if (hit(2)) uiQuick();
      if (hit(5) && focusEl && focusEl._arr) slotHalf(focusEl);
      if (hit(1) || hit(3)) closeUI();
    } else {
      mx += ax; mz -= ay;
      lx += (rx * Math.abs(rx) * 0.6 + rx * 0.4) * 2.9; ly += (ry * Math.abs(ry) * 0.6 + ry * 0.4) * 2.1;
      jump = down(gp, 0); sink = down(gp, 1); brk = down(gp, 7); plc = down(gp, 6);
      if (hit(2)) doPick();
      if (hit(3)) { if (mode === 'survival') openUI({}); else setFly(!P.fly); }
      if (hit(4) || hit(14)) select(slot - 1);
      if (hit(5) || hit(15)) select(slot + 1);
      if (hit(12)) turnPage(-1); if (hit(13)) turnPage(1);
      if (hit(10)) sprint = !sprint;
      if (!ax && !ay) sprint = false;
      fast = sprint;
    }
  } else if (padState !== 'blocked') { setPad('', STANDALONE && !touchedOnce ? 'Tap the screen once, then press a controller button' : 'Press any controller button'); padPrev.length = 0; }

  const survival = mode === 'survival', day = dayFactor();
  if (uiOpen || frontOpen()) { done(); return; }

  if (keys.KeyW || keys.ArrowUp) mz += 1; if (keys.KeyS || keys.ArrowDown) mz -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1; if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.Space) jump = true;
  if (keys.ShiftLeft || keys.ShiftRight) { if (P.fly && !(mx || mz)) sink = true; else fast = true; }
  if (keys.KeyC) sink = true;
  if (mouseBreak) brk = true; if (mousePlace) plc = true;
  for (const t of touches.values()) {
    if (t.side === 'L') { mx += Math.max(-1, Math.min(1, (t.x - t.sx) / 46)); mz -= Math.max(-1, Math.min(1, (t.y - t.sy) / 46)); }
    else if (survival && t.moved < 18 && now - t.t0 > 230) brk = true;
  }
  if (touchJump) jump = true;

  P.yaw += lx * dt; P.pitch -= ly * dt;
  if (P.pitch > 1.55) P.pitch = 1.55; if (P.pitch < -1.55) P.pitch = -1.55;

  const len = Math.hypot(mx, mz); if (len > 1) { mx /= len; mz /= len; }
  const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw);
  const speed = P.fly ? (fast ? 26 : 11) : (fast ? 7 : 4.5);
  const tvx = (sy * mz + cy * mx) * speed, tvz = (-cy * mz + sy * mx) * speed;
  const k = Math.min(1, dt * (P.fly || P.ground ? 13 : 5));
  P.vx += (tvx - P.vx) * k; P.vz += (tvz - P.vz) * k;

  const feet = getB(Math.floor(P.x), Math.floor(P.y + 0.4), Math.floor(P.z)), inFluid = SHAPE[feet] === 1;
  if (P.fly) {
    const tvy = ((jump ? 1 : 0) - (sink ? 1 : 0)) * (fast ? 16 : 8.5);
    P.vy += (tvy - P.vy) * Math.min(1, dt * 12);
  } else if (inFluid) {
    P.vy -= 7 * dt; if (P.vy < -3) P.vy = -3;
    if (jump) P.vy = 3.4;
    P.vx *= 0.82; P.vz *= 0.82;
  } else {
    P.vy -= 27 * dt; if (P.vy < -42) P.vy = -42;
    if (jump && P.ground) P.vy = 8.3;
  }
  P.ground = false; P.landV = 0;
  moveAxis(P, 'x', P.vx * dt); moveAxis(P, 'z', P.vz * dt); moveAxis(P, 'y', P.vy * dt);

  headIn = getB(Math.floor(P.x), Math.floor(P.y + EYE + 0.1), Math.floor(P.z));
  if (P.ground && !P.fly) {
    if (P.landV < -6) SFX.land(-P.landV);
    stepDist += Math.hypot(P.vx, P.vz) * dt;
    if (stepDist > 2) { stepDist = 0; SFX.step(getB(Math.floor(P.x), Math.floor(P.y - 0.5), Math.floor(P.z))); }
  }
  if (inFluid !== wasInFluid) { wasInFluid = inFluid; if (feet === B.water || !inFluid) SFX.splash(); }
  updateDrops(dt); updateLeaves(dt);
  if (survival) {
    if (!inFluid && P.landV < -13.5) hurt(Math.ceil((-P.landV - 13.5) / 3));
    tod = (tod + dt / DAYLEN) % 1;
    const night = day < 0.3;
    if (night !== wasNight) { wasNight = night; toast(night ? 'Night. Creatures come out where it is dark.' : 'Sunrise'); }
    updateMobs(dt, day);
    food = Math.max(0, food - dt / 55 * (fast && len > 0 ? 2.5 : 1));
    regenT += dt;
    if (food >= 7 && hp < 10 && regenT > 4) { hp++; regenT = 0; food -= 0.25; }
    if (food <= 0) { starveT += dt; if (starveT > 5 && hp > 1) { starveT = 0; hurt(1); } } else starveT = 0;
    if (headIn === B.water) { air = Math.max(0, air - dt * 0.8); if (air <= 0) { drownT += dt; if (drownT > 1) { drownT = 0; hurt(1); } } }
    else { air = Math.min(10, air + dt * 5); drownT = 0; }
    if (feet === B.lava || headIn === B.lava) { burnT -= dt; if (burnT <= 0) { burnT = 0.5; hurt(2); } } else burnT = 0;
    drawVitals();
  }

  const cp = Math.cos(P.pitch), o = [P.x, P.y + EYE, P.z], d = [sy * cp, Math.sin(P.pitch), -cy * cp];
  target = raycast(o[0], o[1], o[2], d[0], d[1], d[2], survival ? 5 : 6.5);
  aimMob = null;
  if (survival) { let best = target ? target.t : 99; for (const m of mobs) { const t = rayBox(o, d, m); if (t >= 0 && t < best) { best = t; aimMob = m; } } }

  breakCd -= dt; placeCd -= dt; atkCd -= dt;
  const tap = tapHit; tapHit = false;
  if (!survival) {
    if (brk || tap) { if ((breakCd <= 0 || tap) && target && target.b !== B.bedrock) { breakBlock(target.x, target.y, target.z, target.b, true); breakCd = 0.2; } } else breakCd = 0;
  } else if ((brk || tap) && aimMob) {
    if (atkCd <= 0) { hitMob(aimMob); atkCd = 0.35; }
    mine.p = 0; mine.key = '';
  } else if (brk && target && DEF[target.b].hard >= 0) mineTick(dt);
  else { mine.p = 0; mine.key = ''; }
  if (plc) { if (placeCd <= 0) { placeCd = 0.22; useItem(); } } else if (placeCd < 0) placeCd = 0;

  const show = mine.p > 0;
  if (show !== mineShown) { mineShown = show; mineEl.style.display = show ? 'block' : 'none'; }
  if (show) mineFill.style.width = Math.min(100, mine.p * 100) + '%';
  done();
}

/* ---------- loop ---------- */
let last = 0, hudT = 1, slowT = 0, machT = 0, wasUnder = null, clock = 0, slowAvg = 0.016, ambT = 0;
const amb = { wind: 0, cave: false, under: false, hum: 0, fire: 0, mood: 'day' };
function quarryDug(t, b) { const d = Math.hypot(t.tx - P.x, t.ty - P.y, t.tz - P.z); if (d < 26) { SFX.drill(1 - d / 26); SFX.break(b, 0.5 * (1 - d / 26)); } }
const posEl = $('pos'), modeB = $('mode').firstChild;
function frame(t) {
  const dt = Math.min(0.05, Math.max(0, (t - last) / 1000)); last = t; clock += dt;
  update(dt);
  if (typeof phoneTick === 'function') phoneTick();
  const day = dayFactor();
  machT += dt;
  if (!started || paused) machT = 0;
  while (machT >= 0.1) { machT -= 0.1; tickMachines(0.1, day); }
  streamChunks(7, viewDist);

  // on the title screen the camera hangs above the player and turns slowly
  let camYaw = P.yaw, camPitch = P.pitch;
  camX = P.x; camY = P.y + EYE; camZ = P.z;
  if (!started) { titleYaw += dt * 0.045; camYaw = titleYaw; camPitch = -0.2; camY += 11; }
  if (target && !aimMob && started) {
    const e = 0.006, x = target.x, y = target.y, z = target.z, w = TID.white;
    dynBox(dynGlass, x - e, y - e, z - e, x + 1 + e, y + 1 + e, z + 1 + e, w, w, 2, 0);
    if (mine.p > 0) { const c = TID['crack' + Math.min(3, Math.floor(mine.p * 4))]; dynBox(dynGlass, x - e, y - e, z - e, x + 1 + e, y + 1 + e, z + 1 + e, c, c, 2, 0); }
  }
  for (const m of mobs) {
    const sq = 1 + Math.max(-0.2, Math.min(0.25, m.vy * 0.03)), w = m.hw / Math.sqrt(sq), l = getLight(Math.floor(m.x), Math.floor(m.y + 0.4), Math.floor(m.z));
    dynBox(dynSolid, m.x - w, m.y, m.z - w, m.x + w, m.y + m.h * sq, m.z + w, m.hurtT > 0 ? TID.mob_hurt : TID.mob, m.hurtT > 0 ? TID.mob_hurt : TID.mob_top, (l >> 4) / 15, Math.max(0.45, (l & 15) / 15));
  }
  for (const d of drops) {
    if (Math.abs(d.x - P.x) > 44 || Math.abs(d.z - P.z) > 44) continue;
    const l = getLight(Math.floor(d.x), Math.floor(d.y + 0.2), Math.floor(d.z)), sky = (l >> 4) / 15, blk = Math.max(0.3, (l & 15) / 15);
    const g = Math.min(1, d.age * 7 + 0.15), y = d.y + (d.take ? 0 : 0.07 + Math.sin(d.spin * 1.4) * 0.035);
    if (DEF[d.id].block && SHAPE[d.id] === 0) {            // a small copy of the block, two when it is a pile
      dynSpin(dynSolid, d.x, y, d.z, 0.14 * g, 0.28 * g, 0.14 * g, d.spin, TSD[d.id], TT[d.id], sky, blk);
      if (d.n > 1) dynSpin(dynSolid, d.x + 0.09, y + 0.1, d.z + 0.07, 0.14 * g, 0.28 * g, 0.14 * g, d.spin + 0.9, TSD[d.id], TT[d.id], sky, blk);
    } else {                                                // items and plants stand as a flat card
      const t = iconTile(d.id);
      dynSpin(dynSolid, d.x, y, d.z, 0.2 * g, 0.4 * g, 0.012, d.spin, t, t, sky, blk);
      if (d.n > 1) dynSpin(dynSolid, d.x + 0.05, y + 0.04, d.z + 0.05, 0.2 * g, 0.4 * g, 0.012, d.spin, t, t, sky, blk);
    }
  }
  for (const q of TE.values()) if (q.k === 'quarry' && q.state.startsWith('Digging')) dynBox(dynSolid, q.tx + 0.25, q.ty + 0.2, q.tz + 0.25, q.tx + 0.75, q.ty + 1.4, q.tz + 0.75, TID.drill, TID.drill, 2, 0);

  const under = headIn === B.lava ? 2 : headIn === B.water ? 1 : 0;
  if (under !== wasUnder) { wasUnder = under; tintEl.style.display = under ? 'block' : 'none'; tintEl.style.background = under === 2 ? 'rgba(220,80,10,.5)' : 'rgba(20,70,140,.22)'; }
  renderWorld({ x: camX, y: camY, z: camZ, yaw: camYaw, pitch: camPitch }, { day, tod: mode === 'creative' ? 0.17 : tod, under, viewDist, time: clock, shadows });

  // if the device cannot keep up, drop the sun shadows once rather than stutter
  if (shadows && !shadowsPinned) { slowAvg += (dt - slowAvg) * 0.02; if (clock > 12 && slowAvg > 0.036) { setShadows(false); shadowsPinned = true; saveSettings(); toast('Shadows turned off to keep things smooth'); } }

  if (uiOpen) uiRefresh();
  hudT += dt; slowT += dt;
  if (hudT > 0.3) {
    hudT = 0;
    columnInfo(Math.floor(P.x), Math.floor(P.z));
    modeB.textContent = mode === 'creative' ? (P.fly ? 'CREATIVE · FLY' : 'CREATIVE') : (day < 0.3 ? 'NIGHT' : 'DAY');
    posEl.textContent = BIOME_NAMES[colBiome] + ' · ' + Math.floor(P.x) + ' ' + Math.floor(P.y) + ' ' + Math.floor(P.z);
  }
  if (slowT > 4) { slowT = 0; unloadFar(); queueSave(); }

  // what the world sounds like from where you stand
  ambT += dt;
  if (ambT > 0.25) {
    ambT = 0; amb.hum = 0; amb.fire = 0;
    for (const q of TE.values()) {
      const running = (q.k === 'generator' && q.burn > 0) || ((q.k === 'macerator' || q.k === 'efurnace') && q.on) || (q.k === 'quarry' && q.state.startsWith('Digging'));
      const burning = (q.k === 'furnace' && q.lit) || (q.k === 'generator' && q.burn > 0);
      if (!running && !burning) continue;
      const d = Math.hypot(q.x + 0.5 - P.x, q.y + 0.5 - P.y - 1, q.z + 0.5 - P.z);
      if (running) amb.hum = Math.max(amb.hum, 1 - d / 14);
      if (burning) amb.fire = Math.max(amb.fire, 1 - d / 10);
    }
    const skyHere = (getLight(Math.floor(P.x), Math.floor(P.y + EYE), Math.floor(P.z)) >> 4) / 15;
    amb.under = under !== 0; amb.cave = skyHere === 0 && P.y < SEA + 8 && !amb.under;
    amb.wind = amb.under ? 0 : skyHere * (0.45 + 0.55 * Math.min(1, Math.max(0, (P.y - SEA) / 50)));
    amb.mood = mode === 'creative' ? 'day' : amb.cave ? 'cave' : day < 0.3 ? 'night' : 'day';
  }
  audioFrame(dt, amb);
  requestAnimationFrame(frame);
}
function start(data) {
  loadSettings(); loadIndex(); if (typeof phoneLoad === 'function') phoneLoad();
  let saved = null;
  if (data && validSave(data)) { saved = data; if (worldMeta(data.worldId)) worldId = data.worldId; }   // carried across a page update
  if (!worldId) {
    const cur = worldMeta(worldIndex.cur) ? worldIndex.cur : (worldIndex.list[0] && worldIndex.list[0].id);
    if (cur) { worldId = cur; if (!saved) { const d = lsGet(WORLD_KEY + cur); if (validSave(d)) saved = d; } }
    else worldId = createWorld();
  }
  const fresh = !saved;
  applySave(saved);
  saveNow();
  freshWorld = fresh;
  showSplash();
  if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => Object.assign({ worldId }, snapshot()));
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
}
