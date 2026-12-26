// Deployment replaces this marker with a digest of every app-shell file.
const VERSION = 'development-v1';
const ROOT = new URL('./', self.location.href);
const PREFIX = `coffee-cellar:${ROOT.pathname}:`;
const CACHE = PREFIX + VERSION;
const FILES = [
  'index.html', 'style.css', 'app.js', 'db.js', 'dates.js', 'validation.js',
  'backup.js', 'presets.js', 'pwa.js', 'data.js', 'reorder.js', 'recommendations.js', 'manifest.webmanifest',
  'icons/favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/maskable-512.png', 'icons/apple-touch-icon.png'
];
const URLS = new Set(FILES.map(file => new URL(file, ROOT).href));
function fill(cache) {
  return cache.addAll([...URLS].map(url => new Request(url, { cache: 'reload' })));
}
let repair;
async function restore(cache) {
  // Avoid importing a newer release into an active session.
  const response = await fetch(self.location.href, { cache: 'no-store' });
  if (!response.ok) throw new Error('Release unavailable');
  const remoteVersion = (await response.text()).match(/^const VERSION = ['"]([^'"]+)['"];/m)?.[1];
  if (remoteVersion !== VERSION) {
    await self.registration.update();
    throw new Error('Release changed');
  }
  await fill(cache);
}
async function shellResponse(key, navigation) {
  try {
    const cache = await caches.open(CACHE);
    // Check dependencies before serving HTML so a missing module cannot strand startup.
    const cached = await cache.match(key);
    if (cached && !navigation) return cached;
    if (cached) {
      const keys = new Set((await cache.keys()).map(request => request.url));
      if (FILES.every(file => !/\.(js|css)$/.test(file) || keys.has(new URL(file, ROOT).href))) return cached;
    }
    await (repair ??= restore(cache).finally(() => { repair = null; }));
    const restored = await cache.match(key);
    if (restored) return restored;
  } catch {
    // The device may be offline or an update may need all windows to close.
  }
  return new Response(`<!doctype html><html lang="ja"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Coffee Cellar</title><body style="margin:10% 6%;background:#f6f3ee;color:#30271f;font:17px/1.7 system-ui">
    <h2>Coffee Cellar</h2><p>起動に必要なファイルを取得できませんでした。通信を確認して再試行してください。</p>
    <a href="./" onclick="location.reload();return false" style="display:inline-block;padding:10px 24px;background:#704c38;color:white;border-radius:12px">再試行</a>
    <p>開けない場合は、Coffee Cellarの画面をすべて閉じて開き直してください。在庫の記録を守るため、アプリやサイトデータは削除しないでください。</p></body></html>`,
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      await fill(cache);
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
  // No skipWaiting: keep existing windows and unsaved forms on their current version.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  let key;
  if (request.mode === 'navigate' && [ROOT.pathname, ROOT.pathname + 'index.html'].includes(url.pathname)) {
    key = new URL('index.html', ROOT).href;
  } else if (URLS.has(url.href)) key = url.href;
  if (!key) return;
  event.respondWith(shellResponse(key, request.mode === 'navigate'));
});
