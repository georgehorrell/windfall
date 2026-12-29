// ?netdebug : draws lanes, movements, signals, crossings, stops, furniture and parking over the world.
import { CELL } from '../core/geo.js';
const COL = { lane: 0x35c4ff, route: 0xff4040, turn: 0xffc030, drive: 0xffffff, park: 0x9060ff }, SIG = { r: 0xff2020, ra: 0xff8020, a: 0xffb020, g: 0x20ff50, f: 0x206040 };
export function overlay(ctx, net) {
  const { THREE } = ctx, root = new THREE.Group(); ctx.scene.add(root); let at = '', lamps = [];
  const up = (x, y, o = .25) => new THREE.Vector3(x, ctx.data.height(x, y) + o, -y);
  const lines = (list, color, o) => { const v = []; for (const p of list) for (let i = 0; i + 3 < p.length; i += 2) v.push(up(p[i], p[i + 1], o), up(p[i + 2], p[i + 3], o)); if (v.length) root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, fog: false }))); };
  const box = (x, y, h, l, w) => { const c = Math.cos(h), s = Math.sin(h), q = []; for (const [a, b] of [[1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) q.push(x + c * a * l / 2 - s * b * w / 2, y + s * a * l / 2 + c * b * w / 2); return q; };
  const arrow = l => { const e = l.line.at(l.line.length * .6), h = l.line.smoothHeading(e.s, 1); return [e.x - Math.cos(h - .4) * 1.6, e.y - Math.sin(h - .4) * 1.6, e.x, e.y, e.x - Math.cos(h + .4) * 1.6, e.y - Math.sin(h + .4) * 1.6]; };
  async function build(x, y) {
    await net.ensure(x, y, 260); for (const o of [...root.children]) { root.remove(o); o.geometry.dispose(); } lamps = [];
    const L = net.lanesNear(x, y, 260), of = f => L.filter(f).flatMap(l => [l.line.p, arrow(l)]);
    lines(of(l => l.kind === 'road' && !l.route), COL.lane); lines(of(l => l.kind === 'road' && l.route), COL.route); lines(of(l => l.kind === 'turn'), COL.turn);
    for (const r of Object.values(ctx.data.routes)) { const n = r.drive.nearest(x, y); if (Math.abs(n.off) < 250) { const q = []; for (let s = n.s - 260; s < n.s + 260; s += 2) { const p = r.drive.at(s); q.push(p.x, p.y); } lines([q], COL.drive, .4); } }
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const cx = Math.floor(x / CELL) + i, cy = Math.floor(y / CELL) + j; lines((await net.parking(cx, cy)).map(p => box(p.x, p.y, p.h, p.len, 1.8)), COL.park);
      const F = await net.furniture(cx, cy); lines(F.map(f => [f.x, f.y, f.x + Math.cos(f.h) * .9, f.y + Math.sin(f.h) * .9]), 0xff60ff, .5); lines(F.map(f => box(f.x, f.y, f.h, .4, .4)), 0xff60ff, .5);
      lines(net.poles(cx, cy).flatMap(p => [box(p.waitArea.x, p.waitArea.y, p.h, p.waitArea.len, p.waitArea.depth), [p.x, p.y, p.flag.x, p.flag.y]]), 0xffff00, .4);
    }
    lines(net.crossings.filter(c => Math.hypot(c.x - x, c.y - y) < 300).map(c => box(c.x, c.y, c.h, c.width, c.len)), 0xffffff, .3);
    for (const s of net.signals) if (Math.hypot(s.x - x, s.y - y) < 300) for (const n of s.stopLines) { const m = new THREE.Mesh(new THREE.BoxGeometry(.5, .4, n.width), new THREE.MeshBasicMaterial({ fog: false })); m.position.copy(up(n.x, n.y)); m.rotation.y = n.h; root.add(m); lamps.push([m, s, n.group]); }
  }
  return { update() { const b = ctx.state.bus, k = Math.round(b.x / 120) + '_' + Math.round(b.y / 120); if (k !== at) { at = k; build(b.x, b.y).catch(e => ctx.warn('netdebug', e)); } for (const [m, s, g] of lamps) m.material.color.setHex(SIG[s.state(g)]); } };
}
