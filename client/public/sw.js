self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      try {
        payload = { body: event.data.text() };
      } catch {
        payload = {};
      }
    }
  }
  const title = payload.title || 'Pengingat Minum Obat TB';
  const body =
    payload.body ||
    'Waktunya minum obat OAT harian Anda. Buka aplikasi untuk konfirmasi dengan foto selfie.';
  const tag = payload.test ? 'obat-test-' + Date.now() : 'obat-' + (payload.day || 'harian');

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      icon: '/logo-teman-tb.jpg',
      badge: '/logo-teman-tb.jpg',
      vibrate: [200, 100, 200],
      renotify: true,
      requireInteraction: true,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (new URL(client.url).origin === self.location.origin && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
      return undefined;
    }),
  );
});
