// İndirmeden açılan panel: internet varsa en yenisi, yoksa son açılan sürüm. Yalnız program saklanır; kayıtlar tarayıcının kendi deposundadır.
const AD = 'nsr-panel', DOSYA = ['./', 'uygulama.webmanifest', '../ikon-192.png', '../ikon-512.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(AD).then((c) => c.addAll(DOSYA))); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(AD), eski = await c.match(e.request, { ignoreSearch: true });
    const yeni = fetch(e.request).then((y) => { if (y.ok) c.put(e.request, y.clone()); return y; });
    if (!eski) return yeni;
    yeni.catch(() => {});
    return Promise.race([yeni.catch(() => eski), new Promise((r) => setTimeout(r, 4000, eski))]); // ağ yavaşsa bekletme
  })());
});
