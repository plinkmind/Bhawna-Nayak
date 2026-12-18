/* Offline support: cache the app shell, never cache API calls. Bump VERSION on every release. */
const VERSION = 'pm-field-v26';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'ambulance.js', 'i18n-auto.js', 'i18n-extra.js', 'i18n-voice.js', 'i18n.js', 'voice.js', 'manifest.webmanifest', 'icon.svg', '../lib/risk.js', '../lib/acoustic.js', '../lib/synth.js', '../lib/hospitals.js', '../lib/speech-parse.js', '../lib/batch.js', '../brand/plinkmind-logo.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.startsWith('/api/')) return;
  // network first (so updates arrive), fall back to cache when offline
  e.respondWith(fetch(e.request).then(res => {
    const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
