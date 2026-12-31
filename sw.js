// Keeps NotePin opening without a connection.
const SHELL = 'notepin-shell-v4';
const PICTURES = 'notepin-pictures-v1';
const PICTURE_LIMIT = 200;
const FILES = ['./', './style.css', './photos.css', './studio.css', './store.js', './pinterest.js', './app.js', './experience.js', './hero-studio.svg', './manifest.webmanifest', './icon.svg', './icon-180.png', './icon-192.png', './icon-512.png', './fonts/young-serif.woff', './fonts/dm-sans.woff', './fonts/handwriting.woff'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('notepin-') && k !== SHELL && k !== PICTURES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Newest version first, but a slow connection never leaves her waiting.
async function shell(request) {
  const cache = await caches.open(SHELL);
  const saved = await cache.match(request, { ignoreSearch: request.mode === 'navigate' }) || (request.mode === 'navigate' ? await cache.match('./') : null);
  const fresh = fetch(request).then(res => { if (res.ok) cache.put(request, res.clone()); return res; });
  if (!saved) return fresh;
  fresh.catch(() => {});
  return Promise.race([fresh.then(res => res.ok ? res : saved).catch(() => saved), new Promise(r => setTimeout(() => r(saved), 2500))]);
}
async function picture(request) {
  const cache = await caches.open(PICTURES);
  const saved = await cache.match(request);
  if (saved) return saved;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    await cache.put(request, res.clone()).catch(() => {});
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - PICTURE_LIMIT)).map(k => cache.delete(k)));
  }
  return res;
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.hostname === 'i.pinimg.com') return event.respondWith(picture(event.request));
  if (url.origin === self.location.origin && !url.pathname.includes('/api/')) event.respondWith(shell(event.request));
});
