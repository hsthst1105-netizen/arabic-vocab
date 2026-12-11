// 오프라인에서도 열리도록 앱 파일을 캐시. 온라인이면 항상 최신 파일을 먼저 받음.
const CACHE = 'arabic-vocab-v11';
const FILES = ['./', 'index.html', 'app.css?v=11', 'app.js?v=11', 'words.js?v=11', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const same = new URL(req.url).origin === location.origin;
  // 다른 사이트(인터넷 발음 등)는 서비스워커가 건드리지 않고 브라우저에 맡김
  if (!same && !req.url.startsWith('https://fonts.')) return;
  e.respondWith(
    // 같은 사이트 파일은 브라우저 캐시를 건너뛰고 서버에 새 버전이 있는지 확인
    fetch(req, same ? { cache: 'no-cache' } : undefined).then((res) => {
      if (res.ok && (same || req.url.startsWith('https://fonts.'))) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
