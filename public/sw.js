// Offline-Cache.
// - Seiten: zuerst Netzwerk (Updates kommen sofort an), sonst Cache.
// - App-Dateien haben Hash-Namen von Vite und ändern sich nie: zuerst Cache.
// - Kartenkacheln von geo.admin.ch (WMTS, Gelände, 3D-Gebäude): Cache mit Obergrenze,
//   damit der Hof auch ohne Netz auf dem Feld sichtbar bleibt.
// - Supabase (Daten, Realtime, Anmeldung, Fotos): nie cachen, immer direkt ans Netz.
const CACHE = 'hofblick-v2';
const BILDER = 'hofblick-karte-v1';
const MAX_BILDER = 3000;
// Wird beim Build durch die Liste der App-Dateien ersetzt (vite.config.ts, swVorabListe).
const VORAB = [];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './icon.svg', ...VORAB])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== BILDER).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function netzZuerst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  } catch {
    return (await caches.match(req, { ignoreSearch: true })) || caches.match('./');
  }
}

async function cacheZuerst(req, name) {
  const treffer = await caches.match(req);
  if (treffer) return treffer;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    const c = await caches.open(name);
    c.put(req, res.clone());
    if (name === BILDER) {
      const keys = await c.keys();
      if (keys.length > MAX_BILDER) await Promise.all(keys.slice(0, keys.length - MAX_BILDER).map((k) => c.delete(k)));
    }
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/\.supabase\.(co|in)$/.test(url.hostname)) return;
  if (/^(wmts\d*|3d)\.geo\.admin\.ch$/.test(url.hostname)) return event.respondWith(cacheZuerst(req, BILDER));
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') return event.respondWith(netzZuerst(req));
  event.respondWith(cacheZuerst(req, CACHE));
});
