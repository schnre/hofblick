// Offline-Cache.
// - Seiten: zuerst Netzwerk (Updates kommen sofort an), sonst Cache.
// - App-Dateien haben Hash-Namen von Vite und ändern sich nie: zuerst Cache.
// - Kartenkacheln von geo.admin.ch (WMTS, Gelände, 3D-Gebäude): Cache mit Obergrenze,
//   damit der Hof auch ohne Netz auf dem Feld sichtbar bleibt.
// - Supabase (Daten, Realtime, Anmeldung, Fotos): nie cachen, immer direkt ans Netz.
const CACHE = 'hofblick-v3';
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

// Kartenkacheln kommen zu Hunderten. Die Obergrenze deshalb nicht bei jeder Kachel prüfen
// (cache.keys() über tausende Einträge), sondern gesammelt, kurz nachdem eine Ladewelle vorbei ist.
let aufraeumenTimer;
function bilderSpaeterAufraeumen() {
  clearTimeout(aufraeumenTimer);
  aufraeumenTimer = setTimeout(async () => {
    const c = await caches.open(BILDER);
    const keys = await c.keys();
    // Ältere Einträge zuerst (Reihenfolge des Einfügens), etwas Luft lassen, damit nicht dauernd gelöscht wird.
    if (keys.length > MAX_BILDER) await Promise.all(keys.slice(0, keys.length - Math.floor(MAX_BILDER * 0.9)).map((k) => c.delete(k)));
  }, 5000);
}

async function cacheZuerst(req, name, event) {
  const treffer = await caches.match(req, { cacheName: name });
  if (treffer) return treffer;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    const kopie = res.clone();
    // Nicht auf das Speichern warten: die Kachel geht sofort an die Karte.
    const speichern = caches.open(name).then((c) => c.put(req, kopie)).then(() => { if (name === BILDER) bilderSpaeterAufraeumen(); }).catch(() => {});
    event?.waitUntil(speichern);
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/\.supabase\.(co|in)$/.test(url.hostname)) return;
  if (/^(wmts\d*|3d)\.geo\.admin\.ch$/.test(url.hostname)) return event.respondWith(cacheZuerst(req, BILDER, event));
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') return event.respondWith(netzZuerst(req));
  event.respondWith(cacheZuerst(req, CACHE, event));
});
