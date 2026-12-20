/* Offline support for the Home Screen copy: fetch from the network when there is one, and keep a copy for when there is not. */
const CACHE = 'voxel-quarry-v7';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png',
  'js/defs.js', 'js/pack.js', 'js/textures.js', 'js/world.js', 'js/mesh.js', 'js/render.js', 'js/machines.js', 'js/audio.js', 'js/game.js', 'js/link.js', 'js/phone.js', 'js/menu.js', 'pad.html', 'js/padpage.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('voxel-quarry-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('.mp3')) return;              // music streams straight from the network; offline, the game generates its own
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
