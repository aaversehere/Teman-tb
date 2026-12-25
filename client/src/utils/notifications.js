export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function getWibDateStr(date = new Date()) {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

export function getWibTimeStr(date = new Date()) {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(11, 16);
}

export function getNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + idx * 0.18 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.18 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.18);
      osc.stop(ctx.currentTime + idx * 0.18 + 0.28);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Ignore audio errors if blocked by browser autoplay policy
  }
}

export async function showLocalNotification({ title, body, tag = 'teman-tb-reminder' }) {
  if (getNotificationPermission() !== 'granted') return false;
  const options = {
    body,
    tag,
    icon: '/logo-teman-tb.jpg',
    badge: '/logo-teman-tb.jpg',
    vibrate: [200, 100, 200],
    renotify: true,
    requireInteraction: true,
  };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return true;
      }
    }
  } catch {
    // Fall back to direct Notification constructor
  }
  try {
    new window.Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

function keysEqual(a, b) {
  if (!a || !b) return false;
  const bytesA = new Uint8Array(a);
  if (bytesA.length !== b.length) return false;
  for (let i = 0; i < b.length; i += 1) {
    if (bytesA[i] !== b[i]) return false;
  }
  return true;
}

export async function ensurePushSubscription(api) {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !window.PushManager ||
    !window.Notification
  ) {
    throw new Error('Gunakan peramban yang mendukung notifikasi melalui HTTPS.');
  }
  if (window.Notification.permission !== 'granted') {
    throw new Error('Izinkan notifikasi di pengaturan perangkat.');
  }

  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.key();
  const applicationServerKey = urlBase64ToUint8Array(publicKey);

  let subscription = await reg.pushManager.getSubscription();
  if (subscription) {
    const existingKey = subscription.options?.applicationServerKey;
    if (existingKey && !keysEqual(existingKey, applicationServerKey)) {
      await subscription.unsubscribe().catch(() => {});
      subscription = null;
    }
  }

  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey,
    });
  }

  await api.subscribe(subscription.toJSON());
  return subscription;
}
