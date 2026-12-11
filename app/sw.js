/* ReadMate 离线缓存与热更新
   缓存优先：命中即返回，未命中再走网络。热更新时由页面把校验过的新文件写进同一个缓存，
   写完刷新即可生效，不需要重新安装 APK。 */

var CACHE = 'readmate-app';
var META = 'readmate-meta';

var PRECACHE = [
  './',
  'index.html',
  'css/app.css',
  'js/core.js',
  'js/data.js',
  'js/export.js',
  'js/services.js',
  'js/views.js',
  'js/views2.js',
  'js/app.js',
  'manifest.webmanifest',
  'icons/icon.svg'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches
      .open(META)
      .then(function (meta) {
        return meta.match('__meta__');
      })
      .then(function (res) {
        return res ? res.json() : null;
      })
      .catch(function () {
        return null;
      })
      .then(function (info) {
        /* 已经装过热更新版本时，不要用随包文件覆盖它 */
        if (info && info.hot) return null;
        return caches.open(CACHE).then(function (cache) {
          return cache.addAll(
            PRECACHE.map(function (path) {
              return new Request(path, { cache: 'reload' });
            })
          );
        });
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        return Promise.all(
          keys
            .filter(function (k) {
              return k !== CACHE && k !== META;
            })
            .map(function (k) {
              return caches.delete(k);
            })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url;
  try {
    url = new URL(req.url);
  } catch (e) {
    return;
  }
  if (url.origin !== self.location.origin) return;

  /* 更新清单与 Service Worker 自身始终走网络，避免拿到旧版本 */
  if (/\/updates\//.test(url.pathname) || /\/sw\.js$/.test(url.pathname)) return;

  event.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req)
          .then(function (res) {
            if (res && res.status === 200 && res.type === 'basic') cache.put(req, res.clone());
            return res;
          })
          .catch(function () {
            if (req.mode === 'navigate') {
              return cache.match('index.html', { ignoreSearch: true }) || cache.match('./');
            }
            return new Response('离线', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
          });
      });
    })
  );
});
