/* Service worker приложения «Калории и вес».
   Версия берётся из адреса: sw.js?v=1.1 — менять её нужно только в index.html (APP_VERSION).
   Стратегия: сначала сеть (чтобы сразу получать обновления), если сети нет или она очень
   медленная — берётся сохранённая копия. Записи пользователя здесь не хранятся: они лежат
   в localStorage браузера и этого файла не касаются. */
const VERSION = new URL(self.location.href).searchParams.get('v') || '0';
const CACHE = 'calorie-tracker-' + VERSION;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png'];
const SLOW_MS = 4000;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('calorie-tracker-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fromCache(request) {
  return caches.match(request).then(hit => hit || (request.mode === 'navigate' ? caches.match('index.html') : undefined));
}

function networkFirst(request) {
  return new Promise(resolve => {
    let settled = false;
    const finish = response => { if (!settled && response) { settled = true; resolve(response); } };
    const timer = setTimeout(() => fromCache(request).then(finish), SLOW_MS);   // слишком медленная сеть
    fetch(request, { cache: 'no-cache' })
      .then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          const copy2 = response.clone();
          caches.open(CACHE).then(cache => {
            cache.put(request, copy);
            // страница открывается и как «/», и как «/index.html» — держим обе записи свежими
            if (request.mode === 'navigate') cache.put(new URL('index.html', self.location.href).href, copy2);
          });
        }
        clearTimeout(timer);
        finish(response);
      })
      .catch(() => {
        clearTimeout(timer);
        fromCache(request).then(hit => { if (hit) finish(hit); else { settled = true; resolve(Response.error()); } });
      });
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
