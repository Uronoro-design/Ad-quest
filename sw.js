// ADクエスト：オフラインで遊べるようにするサービスワーカー
// ・index.html は「ネット優先」（更新をすぐ反映し、オフラインなら保存済みを使う）
// ・画像・音・フォントは「保存済み優先」（一度読んだものは次からオフラインでも出る）
// ・VERSION を変えると古い保存データを消す（build_release.py が配布時に日付へ書き換える）
const VERSION = '20261214-0157';
const CACHE = 'adq3-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './assets/app/icon-192.png', './assets/app/icon-512.png', './assets/fonts/DotGothic16-Regular.ttf'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('adq3-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 初回訪問では、SW が動き出す前に読み込んだ画像・音が保存されない。ページから一覧を受け取って、まとめて保存する
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'cache-urls') return;
  const urls = (e.data.urls || []).filter(u => { try { const x = new URL(u); return x.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(x.hostname); } catch (_) { return false; } });
  e.waitUntil(caches.open(CACHE).then(async c => { for (const u of urls) { if (!(await c.match(u))) { try { const r = await fetch(u, { mode: new URL(u).origin === location.origin ? 'same-origin' : 'no-cors' }); if (r.ok || r.type === 'opaque') await c.put(u, r); } catch (_) {} } } }));
});
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET' || req.headers.has('range')) return;   // 音声の部分読み込みはそのまま通す
  const url = new URL(req.url);
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (url.origin !== location.origin && !font) return;
  const page = req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/');
  if (page) {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); return r; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
    if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
    return r;
  })));
});
