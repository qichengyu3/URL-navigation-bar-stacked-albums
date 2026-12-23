/* TabHub 导航 PWA Service Worker
 * - 页面导航：网络优先，离线回退到缓存的 index.html 应用壳
 * - /assets/ 静态资源：缓存优先（文件名带 hash，可长期缓存）
 * - /uploads/ 图片：缓存优先 + 数量上限，避免缓存无限增长
 * - /api/ 请求不拦截（保持实时，且公开接口响应为加密数据）
 */
const SHELL_VERSION = 'xq-shell-v1'
const SHELL_CACHE = SHELL_VERSION + '-shell'
const ASSET_CACHE = 'xq-assets'
const IMG_CACHE = 'xq-img'
const MAX_IMG = 120
const MAX_ASSETS = 220

// 构建时由 scripts/precompress.mjs 注入当前版本的前台静态资源清单（/assets/...）
const PRECACHE_ASSETS = /*__PRECACHE__*/ []

const SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE)
      await Promise.allSettled(SHELL_URLS.map((u) => shell.add(new Request(u, { cache: 'reload' }))))
      const assets = await caches.open(ASSET_CACHE)
      await Promise.allSettled(PRECACHE_ASSETS.map((u) => assets.add(new Request(u, { cache: 'reload' }))))
      await self.skipWaiting()
    })()
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(
        keys
          .filter((k) => k.startsWith('xq-shell-') && k !== SHELL_CACHE)
          .map((k) => caches.delete(k))
      )
      await self.clients.claim()
    })()
  )
})

async function trimCache(name, max) {
  const cache = await caches.open(name)
  const keys = await cache.keys()
  if (keys.length <= max) return
  for (const req of keys.slice(0, keys.length - max)) await cache.delete(req)
}

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return

  let url
  try {
    url = new URL(req.url)
  } catch {
    return
  }
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/')) return
  if (url.pathname === '/sw.js') return
  if (req.headers.has('range')) return

  // 页面导航：网络优先 → 离线回退应用壳
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req)
          if (res && res.ok) {
            const cache = await caches.open(SHELL_CACHE)
            await cache.put('/index.html', res.clone())
          }
          return res
        } catch {
          const cache = await caches.open(SHELL_CACHE)
          return (await cache.match('/index.html')) || (await cache.match('/')) || Response.error()
        }
      })()
    )
    return
  }

  // 构建产物：缓存优先
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSET_CACHE)
        const cached = await cache.match(req)
        if (cached) return cached
        try {
          const res = await fetch(req)
          if (res && res.ok) {
            await cache.put(req, res.clone())
            trimCache(ASSET_CACHE, MAX_ASSETS)
          }
          return res
        } catch {
          return Response.error()
        }
      })()
    )
    return
  }

  // 上传图片：缓存优先 + 上限
  if (url.pathname.startsWith('/uploads/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(IMG_CACHE)
        const cached = await cache.match(req)
        if (cached) return cached
        try {
          const res = await fetch(req)
          if (res && res.ok) {
            cache.put(req, res.clone()).then(() => trimCache(IMG_CACHE, MAX_IMG))
          }
          return res
        } catch {
          return Response.error()
        }
      })()
    )
    return
  }

  // 其他同源静态资源：stale-while-revalidate
  event.respondWith(
    (async () => {
      const cache = await caches.open(SHELL_CACHE)
      const cached = await cache.match(req)
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone())
          return res
        })
        .catch(() => null)
      return cached || (await network) || Response.error()
    })()
  )
})
