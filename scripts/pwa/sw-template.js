/* 離線用的 service worker（打包時由 vite.config.ts 產生 dist/sw.js，填入版本與檔案清單）。
 * - 網頁本身、時刻表資料：先向網路要最新版本，拿不到（離線）才用存下來的版本。
 * - 有雜湊檔名的程式與樣式、圖示：內容不會變，直接用存下來的版本。
 */
const VERSION = '__VERSION__'
const PRECACHE = __PRECACHE__
const CACHE = `mrt-${VERSION}`
const NETWORK_TIMEOUT_MS = 5000
// 伺服器常回 Vary 標頭（例如 Vary: Origin），比對快取時忽略，否則離線時會找不到存好的檔案
const MATCH = { ignoreVary: true }

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE.map((p) => new Request(p, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mrt-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

function networkFirst(request, cacheKey) {
  return caches.open(CACHE).then((cache) => {
    const network = fetch(request, { cache: 'no-cache' }).then((res) => {
      if (res.ok) cache.put(cacheKey, res.clone())
      return res
    })
    const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS))
    const fallback = () => cache.match(cacheKey, MATCH).then((hit) => hit || network)
    return Promise.race([network, timeout.then(() => cache.match(cacheKey, MATCH).then((hit) => hit || network))]).catch(fallback)
  })
}

function cacheFirst(request) {
  return caches.match(request, MATCH).then(
    (hit) =>
      hit ||
      fetch(request).then((res) => {
        if (res.ok) caches.open(CACHE).then((cache) => cache.put(request, res.clone()))
        return res
      }),
  )
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  const scope = new URL(self.registration.scope)
  if (req.mode === 'navigate') {
    // 不論網址帶什麼參數（例如 ?s=車站），離線時都用同一份 index.html
    event.respondWith(networkFirst(req, new URL('index.html', scope).href))
  } else if (url.pathname.endsWith('.json') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(networkFirst(req, url.origin + url.pathname))
  } else {
    event.respondWith(cacheFirst(req))
  }
})
