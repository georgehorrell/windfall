/* Offline copy of Riverside Buses. The build replaces __VERSION__ (a number) and __SHELL__ (a JSON array of paths). Optional: __HASHES__, a JSON object
   {path: hash} of everything published; with it, unchanged files move across from the last version instead of being downloaded again.
   One version is served whole: pages, code and data all come from the same cache, so an old page never meets new data. Other games share this origin: only caches with our prefix are touched. */
const PREFIX = 'riverside-bus-v', CACHE = PREFIX + '__VERSION__';
const SHELL = typeof __SHELL__ === 'undefined' ? ['./', 'index.html'] : __SHELL__;
const HASHES = typeof __HASHES__ === 'undefined' ? null : __HASHES__;
const BASE = new URL('./', self.location).href, NOTE = BASE + '__hashes';
const key = u => { const x = new URL(u, BASE); x.search = ''; x.hash = ''; return x.href === BASE + 'index.html' ? BASE : x.href; };

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE), old = await kept();
  await Promise.all([...new Set(['./', ...SHELL].map(key))].map(async u => {
    const o = old && await old(u); if (o) return c.put(u, o);
    const r = await fetch(new Request(u, { cache: 'no-cache' })); if (!r.ok) throw new Error(u + ' ' + r.status); await c.put(u, r);
  }));
  if (HASHES) await c.put(NOTE, new Response(JSON.stringify(HASHES)));
})()));

/* a reader for files that have not changed since the newest version already on this device */
async function kept() {
  if (!HASHES) return null;
  const names = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE).sort((a, b) => b.slice(PREFIX.length) - a.slice(PREFIX.length));
  for (const n of names) { const c = await caches.open(n), h = await c.match(NOTE); if (!h) continue; const was = await h.json(); return u => { const p = u.slice(BASE.length) || 'index.html'; return HASHES[p] && HASHES[p] === was[p] ? c.match(u) : undefined; }; }
  return null;
}

self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  const names = (await caches.keys()).filter(k => k.startsWith(PREFIX) && k !== CACHE), old = await kept().catch(() => null), c = await caches.open(CACHE);
  if (old) for (const n of names) for (const q of await (await caches.open(n)).keys()) try { if (q.url !== NOTE && !await c.match(q.url)) { const r = await old(q.url); if (r) await c.put(q.url, r); } } catch { break; }
  await Promise.all(names.map(k => caches.delete(k))); await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const q = e.request; if (q.method !== 'GET' || !q.url.startsWith(BASE) || q.headers.has('range')) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), u = key(q.url), hit = await c.match(u); if (hit) return hit;
    try { const r = await fetch(q.mode === 'navigate' ? q : new Request(q.url, { cache: 'no-cache' })); if (r.status === 200 && r.type === 'basic') { const copy = r.clone(); e.waitUntil(c.put(u, copy).catch(() => {})); } return r; }   // a full disk must not stop the game
    catch (err) { if (q.mode === 'navigate') { const home = await c.match(BASE); if (home) return home; } throw err; }
  })());
});
