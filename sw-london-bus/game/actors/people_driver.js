// The driver's own arms on the wheel. The hands go round with the rim, then let go one at a time and take a new grip, the way it is taught.
import * as THREE from 'three';
import { pose, figureMatrix } from './people_pose.js';
import { clamp, damp } from '../core/geo.js';
const DEG = Math.PI / 180, m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), c = new THREE.Vector3();
export class Driver {
  constructor(W) { this.W = W; this.p = null; this.a = [0, 0]; this.off = [0, 0]; this.move = [0, 0]; this.rot = 0; }
  make() { const W = this.W; if (!W.rig.variants.driver) return null; const p = W.make('driver', { cols: { top: 0x232a38, skin: 0xffffff } }); if (!p) return null; W.people.delete(p); p.scale = 1; p.role = 'driver'; p.inside = true; p.grip = [0, 1].map(() => ({ x: 0, y: 0, z: 0, d: [1, 0, 0], n: [0, -1, 0], g: 1.3 })); for (const s of [0, 1]) { p.arms[s].name = p.arms[s].want = 'wheel'; p.arms[s].w = 1; } p.idle = 'idle_a'; p.seat = { y: .44 }; p.sit = 1; return p; }
  update(dt, time) {
    const W = this.W, b = W.ctx.state.bus, bus = W.ctx.mods.bus, A = bus && bus.anchors, ph = W.ctx.phase; const on = !!A && !!A.wheel && b.cam === 'cab' && ph !== 'title' && ph !== 'menu' && !!W.body(); if (!on) { if (this.p) W.rig.hide(this.p.f); return; }
    const p = this.p ||= this.make(); if (!p) return; const D = A.driver || { x: 3.72, y: 1.17, z: .62 }, wh = A.wheel, tilt = (A.wheelTilt ?? 38) * DEG, r = (A.wheelRadius ?? .225) + .002, k = 1.12;
    this.rot = damp(this.rot, (b.steer || 0) * 9.2, 18, dt);            // same as the wheel in bus/model.js
    p.bx = wh[0] - .45; p.bz = wh[2]; p.bh = 0; p.seat.y = .44; p.by = D.y - .70; X.set(0, 0, 1); Z.set(-Math.sin(tilt), Math.cos(tilt), 0); Y.crossVectors(Z, X);
    for (const s of [0, 1]) {
      const home = (s ? 28 : 152) * DEG, lim = 30 * DEG; let a = this.off[s] + this.rot; if (this.move[s] > 0) { this.move[s] -= dt; this.off[s] += (this.goal[s] - this.off[s]) * Math.min(1, dt * 12); a = this.off[s] + this.rot; } else if (Math.abs(a) > lim && this.move[1 - s] <= 0) { this.move[s] = .26; this.goal ||= [0, 0]; this.goal[s] = -this.rot - Math.sign(a) * lim * .75; } a = clamp(a, -95 * DEG, 95 * DEG);
      const t = home + a, lift = Math.sin(Math.PI * clamp(this.move[s] / .26, 0, 1)) * .035, C = Math.cos(t), S = Math.sin(t), g = p.grip[s]; c.set(0, 0, 0).addScaledVector(X, C).addScaledVector(Y, S); const tx = X.clone().multiplyScalar(-S).addScaledVector(Y, C).multiplyScalar(s ? 1 : -1);   // c outwards, tx along the rim, upwards at rest
      // the palm lies on the rim from outside, fingers curl over the front
      const d = c.clone().multiplyScalar(-.42).addScaledVector(tx, .62).addScaledVector(Z, -.52).normalize(), n = c.clone().multiplyScalar(-.75).addScaledVector(Z, -.62).normalize(), o = c.clone().multiplyScalar(r).addScaledVector(d, -.082).addScaledVector(n, -.030 - lift); g.x = (wh[0] + o.x - p.bx) / k; g.y = (wh[1] + o.y - p.by) / k; g.z = (wh[2] + o.z - p.bz) / k; g.d = d.toArray(); g.n = n.toArray(); g.g = 1.5 - lift * 18;
    }
    pose(W.rig, p, dt, time); figureMatrix(p.bx, p.by, p.bz, 0, m); m.scale(c.set(k, k, k)); W.rig.place(p.f, m, 0, true);
  }
}
