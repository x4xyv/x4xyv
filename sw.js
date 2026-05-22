const CACHE_NAME = "darb-al-noor-v1";
const URLS = [
    "/",
    "/index.html",
    "/manifest.json",
    // أضف أيقونات إذا وجدت
    "/icon-192.png",
    "/icon-512.png"
];

// تثبيت وتخزين الموارد
self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_NAME).then(cache => {
            return cache.addAll(URLS).catch(err => {
                console.error("❌ فشل تخزين بعض الموارد:", err);
            });
        })
    );
});

// اعتراض الطلبات وإرجاع المخزن أو جلبها من الشبكة
self.addEventListener("fetch", event => {
    event.respondWith(
        caches.match(event.request).then(response => {
            return response || fetch(event.request).catch(() => {
                // إذا فشل الجلب (لا إنترنت) ارجع صفحة خطأ بسيطة
                return new Response("لا يوجد اتصال بالإنترنت", { status: 503 });
            });
        })
    );
});

// تحديث الكاش عند تغيير الملفات (اختياري)
self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames.map(cacheName => {
                    if (cacheName !== CACHE_NAME) {
                        return caches.delete(cacheName);
                    }
                })
            );
        })
    );
});