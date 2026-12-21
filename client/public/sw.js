self.addEventListener('push', (event) => {
  event.waitUntil(
    self.registration.showNotification('Pengingat harian', {
      body: 'Waktunya minum obat. Buka aplikasi untuk mencatat konfirmasi.',
      tag: 'obat-' + event.data.json().day,
      icon: '/logo-teman-tb.jpg',
    }),
  );
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow('/'));
});
