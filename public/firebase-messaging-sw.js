/* عامل الخدمة الوحيد: تخزين الواجهة للعمل دون اتصال + إشعارات الخلفية. */
const CACHE = 'madar-2.5.0';
const SHELL = ['/', '/css/app.css', '/css/themes.css', '/js/theme.js', '/js/looks.js', '/js/app.js', '/js/fb.js', '/js/config.js', '/js/native.js', '/js/econ.js', '/js/ops.js', '/js/store.js', '/js/features.js', '/js/guard.js', '/js/ui.js', '/js/parts.js', '/js/notify.js', '/js/hubs.js', '/js/photo.js', '/js/focus.js', '/js/help.js', '/js/views/home.js', '/js/views/timer.js', '/js/views/tasks.js', '/js/views/auth.js', '/icons/icon-192.png', '/manifest.webmanifest'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const own = u.origin === location.origin && !u.pathname.startsWith('/__/');
  const lib = u.href.startsWith('https://www.gstatic.com/firebasejs/') || u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com' || (own && (u.pathname.startsWith('/vendor/') || u.pathname.startsWith('/fonts/')));
  if (lib) { // ملفات بإصدار ثابت (ومكتبات vendor والخطوط المثبتة): المخزن أولاً
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(x => keep(e.request, x))));
  } else if (own) { // ملفاتنا: الشبكة أولاً ليصل التحديث فوراً
    e.respondWith(fetch(e.request).then(x => keep(e.request, x)).catch(() =>
      caches.match(e.request, { ignoreSearch: true }).then(r => r || (e.request.mode === 'navigate' ? caches.match('/') : Response.error()))));
  }
});
function keep(req, res) {
  if (res.ok || res.type === 'opaque') { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); }
  return res;
}

// رسائل البوت بصيغة data فقط، فنعرضها نحن مرة واحدة بالشكل المطلوب
self.addEventListener('push', e => {
  let d = {};
  try { const p = e.data.json(); d = { ...(p.notification || {}), ...(p.data || {}) }; } catch { /* حمولة غير متوقعة */ }
  const ring = d.type === 'challenge_completed';
  e.waitUntil(self.registration.showNotification(d.title || 'مدار للدراسة', {
    body: d.body || '', icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', dir: 'rtl', lang: 'ar',
    tag: d.tag || d.type || 'madar', renotify: true, requireInteraction: ring,
    vibrate: ring ? [500, 150, 500, 150, 800] : [200], data: { url: d.url || '/#/' },
    actions: ring ? [{ action: 'open', title: 'تأكيد الإنجاز' }] : [],
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', location.origin);
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(c => new URL(c.url).origin === location.origin);
    if (w && url.origin === location.origin) return w.navigate(url.href).then(c => (c || w).focus()).catch(() => w.focus());
    return clients.openWindow(url.href);
  }));
});
