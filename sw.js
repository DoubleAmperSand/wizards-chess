/*
 * Wizard's Chess — offline service worker.
 *
 * The whole game is a handful of static files, so everything is precached on
 * install and served from the cache first. Once installed the game runs with
 * no network at all — including the search worker, so the opponent still
 * thinks off the main thread on a plane.
 *
 * Bump CACHE whenever a file below changes.
 */
var CACHE = 'wizards-chess-v2';

var ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/style.css',
  './vendor/three.js',
  './js/engine.js',
  './js/ai.js',
  './js/worker.js',
  './js/score.js',
  './js/models.js',
  './js/stage.js',
  './js/world.js',
  './js/statues.js',
  './js/fx.js',
  './js/sound.js',
  './js/cinema.js',
  './js/main.js',
  './fonts/fell.woff2',
  './fonts/fell-italic.woff2',
  './fonts/alegreya-400.woff2',
  './fonts/alegreya-700.woff2',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        // other games on the same address keep their own caches: only clear ours
        return key === CACHE || key.indexOf('wizards-chess-') !== 0 ? null : caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigations may carry a ?fen=... deep link; always answer from the shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html').then(function (hit) { return hit || fetch(request); })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(function (hit) {
      if (hit) return hit;
      return fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});
