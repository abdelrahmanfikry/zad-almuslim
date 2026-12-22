// زاد المسلم — يجعل الموقع يعمل بدون إنترنت
// كل مواقع المالك على نفس النطاق والكاش مشترك بينها: لا نمسح ولا نقرأ إلا كاش هذا الموقع
const V = 'zad-shell-v11';   // والبيانات في zad-data و zad-audio و zad-adhan لا تُمسح مع التحديث
const SHELL = ['./', './index.html', './style.css?v=11', './prayer-calc.js?v=11', './app.js?v=11', './reading.js?v=11', './cloud.js?v=11', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png',
  './fonts/amiri-400.woff2', './fonts/amiri-700.woff2', './fonts/amiri-quran.woff2', './fonts/noto-kufi.woff2'];
const SCOPE = new URL(self.registration.scope).pathname;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // zad-fonts: خطوط Google القديمة، صارت الخطوط داخل الموقع
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith('zad-shell') && k !== V) || k === 'zad-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const fromCache = async req => { const c = await caches.open(V); return (await c.match(req)) || (await c.match(req, {ignoreSearch: true})) || (req.mode === 'navigate' ? c.match('./index.html') : undefined); };
async function shell(req) {
  const url = new URL(req.url);
  // الخطوط والصور لا تتغيّر: من المحفوظ أولًا
  if (/\.(woff2|png)$/.test(url.pathname)) { const m = await fromCache(req); if (m) return m; }
  const net = fetch(req).then(r => { if (r.ok) { const cp = r.clone(); caches.open(V).then(c => c.put(req, cp)).catch(() => {}); } return r; });
  // من الشبكة أولًا حتى يظهر أي تحديث فورًا، لكن لا ننتظر شبكة ضعيفة أكثر من ٤ ثوانٍ لو عندنا نسخة محفوظة
  const slow = new Promise(res => setTimeout(res, 4000)).then(() => fromCache(req)).then(m => m || net);
  try { return await Promise.race([net, slow]); } catch (e) { return (await fromCache(req)) || Response.error(); }
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) { if (url.pathname.startsWith(SCOPE)) e.respondWith(shell(req)); return; }
  // التلاوات المحفوظة
  if (/\.mp3$/.test(url.pathname)) e.respondWith(caches.open('zad-audio').then(c => c.match(req.url)).then(m => m || fetch(req)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window'}).then(cs => { const c = cs.find(x => new URL(x.url).pathname.startsWith(SCOPE)); return c ? c.focus() : self.clients.openWindow(SCOPE); }));
});
