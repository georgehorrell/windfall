/* Shapes and pictures live on the graphics card; the copy script holds is only needed by whoever still reads it. Here that copy is dropped once it has been sent.
   Only for lists nobody reads or changes later. Readers that keep theirs: the mirrors (position and index of buildings, ground, bus), hedges and fences that can be knocked over (position and normal), tree girths (position and aux of the plain trees).
   With the copy gone a lost graphics context cannot be refilled, so play/game.js starts the page again and carries on from the same place. */
const empty = a => new a.constructor(0);
function drop() { if (this.array.length) this.array = empty(this.array); }
export const letGo = (...list) => { for (const a of list) if (a) a.onUpload(drop); };
/* a whole shape, or all but the named lists. Its size has to be known first: it cannot be worked out afterwards */
export function letGoOf(g, ...keep) { if (!g.boundingSphere) g.computeBoundingSphere(); for (const k in g.attributes) if (!keep.includes(k) && !g.attributes[k].isInstancedBufferAttribute) letGo(g.attributes[k]); if (g.index && !keep.includes('index')) letGo(g.index); return g; }
/* the same for one that has been on the card for a while and will not change again */
export function letGoNow(g) { if (!g.boundingSphere) g.computeBoundingSphere(); let n = 0; for (const a of [...Object.values(g.attributes), g.index]) if (a && a.array.length) { n += a.array.byteLength; a.clearUpdateRanges(); drop.call(a); } return n; }
export function letGoPicture(t) { if (!t.isCompressedTexture) return; t.userData.bytes = t.mipmaps.reduce((n, m) => n + m.data.byteLength, 0); t.onUpdate = () => { for (const m of t.mipmaps) if (m.data.length) m.data = empty(m.data); }; }
/* the big batches, after everything that arrives while driving has been put in and shown for a second */
export function letGoLater(ctx, all) { ctx.later('let go', () => new Promise(ok => { let n = 0, l; const off = ctx.on('later:frame', () => { if (ctx.hold || ++n < 60) return; l ||= all().filter(m => m && m.isBatchedMesh && m.parent && m.visible); const m = l.shift(); if (m) return void letGoNow(m.geometry); off(); ok(); }); /* one a frame */ })); }
