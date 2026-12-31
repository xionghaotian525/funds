// 记账 PWA：按需缓存静态资源，离线时回退到已缓存的页面外壳
const CACHE = 'funds-shell-v2'

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // 页面导航：优先网络，断网时用缓存的外壳
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const fresh = await fetch(request)
          const cache = await caches.open(CACHE)
          cache.put('/index.html', fresh.clone())
          return fresh
        } catch {
          const cache = await caches.open(CACHE)
          return (await cache.match('/index.html')) || Response.error()
        }
      })(),
    )
    return
  }

  // 静态资源：缓存优先，未命中再取网络并写入缓存
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE)
      const hit = await cache.match(request)
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) cache.put(request, response.clone())
      return response
    })(),
  )
})

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { title: '该记账了', body: event.data ? event.data.text() : '' }
  }

  const title = data.title || '该记账了'
  const options = {
    body: data.body || '花 10 秒记一笔吧',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    lang: 'zh-CN',
    tag: data.tag || 'ledger-daily-reminder',
    data: { url: data.url || '/' },
  }

  event.waitUntil(
    (async () => {
      // 应用已在前台可见时，由页面内的提醒负责展示，避免同一条提醒弹两次
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (clients.some((client) => client.visibilityState === 'visible')) return
      await self.registration.showNotification(title, options)
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = new URL(event.notification.data?.url || '/', self.location.origin).href

  event.waitUntil(
    (async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of clients) {
        if (new URL(client.url).origin !== self.location.origin) continue
        if ('focus' in client) await client.focus()
        if ('navigate' in client) await client.navigate(targetUrl)
        return
      }
      if (self.clients.openWindow) await self.clients.openWindow(targetUrl)
    })(),
  )
})
