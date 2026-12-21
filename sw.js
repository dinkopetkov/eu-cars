// Service worker: офлайн работа на интерфейса и дневно напомняне.
const CACHE = 'autotarsach-v13';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'sites.js', 'i18n.js', 'catalog.js', 'variants.js', 'olxmodels.js', 'whmodels.js', 'kamodels.js', 'olxbgmodels.js', 'gpmodels.js', 'mdmodels.js', 'manifest.webmanifest', 'img/hero-720.webp', 'img/hero-1280.webp',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Първо мрежата, при липса – кешът (така обновленията идват веднага).
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok && new URL(e.request.url).origin === location.origin) {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy));
    }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener('periodicsync', e => {
  if (e.tag !== 'reminder') return;
  e.waitUntil(self.registration.showNotification('Автотърсач', {
    body: 'Проверете запазените търсения за нови обяви.',
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'reminder', data: './#saved'
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => {
    const c = cs[0];
    return c ? c.navigate(e.notification.data).then(w => w && w.focus()) : self.clients.openWindow(e.notification.data);
  }));
});
