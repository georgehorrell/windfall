// Marks for the way the bus is driven. Pure logic: no DOM, no three.js, so tools can run it.
import { clamp } from '../core/geo.js';
export const CATS = [['stops', 'Stops', .25], ['smooth', 'Smoothness', .2], ['time', 'Punctuality', .2], ['road', 'Road sense', .2], ['care', 'Passenger care', .15]];
const GRADES = [[93, 'A+', 'Exemplary'], [83, 'A', 'Excellent'], [66, 'B', 'Good, dependable driving'], [50, 'C', 'Fair, with room to improve'], [34, 'D', 'A rough ride'], [-1, 'E', 'Please see the depot manager']];
export const kerbMark = g => g === null ? .8 : g <= .35 ? 1 : g <= .7 ? .9 : g <= 1.1 ? .72 : g <= 1.8 ? .45 : .2;
export const alignMark = a => { a = Math.abs(a); return a <= 1.2 ? 1 : a <= 3 ? .88 : a <= 6 ? .65 : .35; };
export const lateMark = t => t > 420 ? .15 : t > 270 ? .4 : t > 150 ? .7 : t > 75 ? .9 : t >= -75 ? 1 : t >= -150 ? .8 : .5;

export class Score {
  constructor(stops) { this.points = 0; this.mood = 70; this.stops = Math.max(3, stops); this.q = { stops: [], smooth: [], time: [], care: [] }; this.pen = { stops: 0, smooth: 0, time: 0, road: 0, care: 0 }; this.log = {}; this.moodSum = 0; this.moodT = 0; }
  note(k, n = 1) { this.log[k] = (this.log[k] || 0) + n; }
  add(d) { this.points = Math.max(0, this.points + d); }
  feel(d) { this.mood = clamp(this.mood + d, 0, 100); }
  mark(cat, v) { this.q[cat].push(clamp(v, 0, 1)); }
  /* faults weigh less on a longer shift; the root keeps a long run honest */
  fault(cat, n) { this.pen[cat] += n * Math.sqrt(8 / Math.max(5, this.stops)); }
  tick(dt) { this.moodSum += this.mood * dt; this.moodT += dt; }
  result() {
    const avg = (a, d) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : d, mood = this.moodT ? this.moodSum / this.moodT : this.mood;
    const base = { stops: avg(this.q.stops, .6), smooth: avg(this.q.smooth, .7), time: avg(this.q.time, .7), road: 1, care: clamp((mood * .55 + this.mood * .45) / 78, 0, 1) * .85 + avg(this.q.care, .8) * .15 };
    const cats = CATS.map(([id, name, w]) => ({ id, name, w, pct: Math.round(clamp(base[id] * 100 - this.pen[id], 0, 100)) }));
    const total = cats.reduce((s, c) => s + c.pct * c.w, 0), g = GRADES.find(x => total >= x[0]);
    return { cats, total: Math.round(total), grade: g[1], verdict: g[2] };
  }
}
