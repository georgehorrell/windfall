/* Shapes and pictures live on the graphics card; the copy script holds is only needed by whoever still reads it. Here that copy is dropped once it has been sent.
   Only for lists nobody reads or changes later. Readers that keep theirs: the mirrors (position and index of buildings, ground, bus), hedges and fences that can be knocked over (position and normal), tree girths (position and aux of the plain trees).
   With the copy gone a lost graphics context cannot be refilled, so play/game.js starts the page again and carries on from the same place. */
const empty = a => new a.constructor(0);
/* gives a list's memory back at once instead of at the next large collection, which large lists bring on. Only for a list that has its memory to itself and that nobody will read again: it is empty afterwards */
export const free = (...list) => { for (const a of list) { const b = a?.buffer; if (b?.transfer && b.byteLength && b.byteLength === a.byteLength) try { b.transfer(0); } catch {} } };
function drop() { const a = this.array; if (a.length) { this.array = empty(a); free(a); } }
export const letGo = (...list) => { for (const a of list) if (a) a.onUpload(drop); };
/* a whole shape, or all but the named lists. Its size has to be known first: it cannot be worked out afterwards */
export function letGoOf(g, ...keep) { if (!g.boundingSphere) g.computeBoundingSphere(); for (const k in g.attributes) if (!keep.includes(k) && !g.attributes[k].isInstancedBufferAttribute) letGo(g.attributes[k]); if (g.index && !keep.includes('index')) letGo(g.index); return g; }
/* the same for one that has been on the card for a while and will not change again */
export function letGoNow(g) { if (!g.boundingSphere) g.computeBoundingSphere(); let n = 0; for (const a of [...Object.values(g.attributes), g.index]) if (a && a.array.length) { n += a.array.byteLength; a.clearUpdateRanges(); drop.call(a); } return n; }
export function letGoPicture(t) { if (!t.isCompressedTexture) return; t.userData.bytes = t.mipmaps.reduce((n, m) => n + m.data.byteLength, 0); t.onUpdate = () => { for (const m of t.mipmaps) if (m.data.length) m.data = empty(m.data); }; }
/* a picture made from a plain list of numbers that is never changed afterwards */
export function letGoData(t) { t.onUpdate = () => { const d = t.image.data; if (d?.length) { t.image.data = empty(d); free(d); } }; return t; }
/* the big batches, after everything that arrives while driving has been put in and shown for a second */
export function letGoLater(ctx, all) { ctx.later('let go', () => new Promise(ok => { let n = 0, l; const off = ctx.on('later:frame', () => { if (ctx.hold || ctx.later.open || ++n < 60) return; l ||= all().filter(m => m && m.isBatchedMesh && m.parent && m.visible); const m = l.shift(); if (m) return void letGoNow(m.geometry); off(); ok(); }); /* one a frame */ })); }
