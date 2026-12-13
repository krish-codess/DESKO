/* DESKOS service worker.
 * - App shell: network-first for navigations, falling back to the cached index.html offline.
 * - Hashed build assets: cache-first (immutable).
 * - Fonts: stale-while-revalidate.
 * - /api and /ws are never cached here; the app keeps its own last-known data per resource.
 * - Web Push: shows reminder notifications sent by the backend scheduler.
 */
const VERSION = 'deskos-v1'
const SHELL = ['/', '/manifest.webmanifest', '/icon.svg', '/icon-192.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api') || url.pathname.startsWith('/ws'))) return

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(VERSION).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  if (url.origin === self.location.origin && url.pathname.startsWith('/assets/')) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) caches.open(VERSION).then((c) => c.put(req, res.clone()))
            return res
          }),
      ),
    )
    return
  }

  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            caches.open(VERSION).then((c) => c.put(req, res.clone()))
            return res
          })
          .catch(() => hit)
        return hit || net
      }),
    )
  }
})

self.addEventListener('push', (e) => {
  let data = {}
  try {
    data = e.data ? e.data.json() : {}
  } catch {
    data = { title: e.data && e.data.text() }
  }
  e.waitUntil(
    self.registration.showNotification(data.title || 'DESKOS', {
      body: data.body || '',
      tag: data.id ? `reminder-${data.id}` : undefined,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      silent: !data.sound,
      data,
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c)
      return open ? open.focus() : self.clients.openWindow('/')
    }),
  )
})
