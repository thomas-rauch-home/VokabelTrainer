// Service Worker: hält die App offline verfügbar.
// Bei jeder Änderung an den Dateien die Versionsnummer erhöhen, damit das iPad die neue Version lädt.
const CACHE = 'vokabeltrainer-v11';
const FILES = [
  './', 'index.html', 'style.css', 'config.js', 'storage.js', 'scheduler.js',
  'speech.js', 'translate.js', 'ocr.js', 'whisper.js', 'whisper-worker.js', 'app.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // Nur eigene alte Caches löschen, nicht den Cache der Spracherkennung (transformers-cache)
    .then(keys => Promise.all(keys.filter(k => k.startsWith('vokabeltrainer-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Eigene Dateien: erst Netz (damit Updates ankommen), bei Offline aus dem Cache.
// Fremde Anfragen (Übersetzungsdienst) gehen direkt ins Netz.
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
