// زاد المسلم — يجعل الموقع يعمل بدون إنترنت
const V = 'zad-shell-v10';
const SHELL = ['./', './index.html', './style.css?v=10', './app.js?v=10', './cloud.js?v=10', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const SCOPE = new URL(self.registration.scope).pathname;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('zad-shell') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // ملفات الموقع نفسه فقط: من الشبكة أولًا حتى يظهر أي تحديث فورًا، ومن المحفوظ عند انقطاع النت
  if (url.origin === location.origin) {
    if (!url.pathname.startsWith(SCOPE)) return;
    e.respondWith(fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.match(req, {ignoreSearch: true}).then(m => m || caches.match(SCOPE + 'index.html'))));
    return;
  }
  // الخطوط
  if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.open('zad-fonts').then(async c => {
      const m = await c.match(req);
      const net = fetch(req).then(r => { c.put(req, r.clone()); return r; }).catch(() => m);
      return m || net;
    }));
    return;
  }
  // التلاوات المحفوظة
  if (/\.mp3$/.test(url.pathname)) {
    e.respondWith(caches.open('zad-audio').then(c => c.match(req.url)).then(m => m || fetch(req)));
  }
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(cs => cs.length ? cs[0].focus() : self.clients.openWindow(SCOPE)));
});
