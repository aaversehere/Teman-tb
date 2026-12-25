import * as webpush from 'web-push';
import { getLocalDateStr } from './utils/adherence.js';

function keys(db) {
  const saved = db.prepare('SELECT keys_json FROM push_config WHERE id=1').get();
  if (saved) return JSON.parse(saved.keys_json);
  const pair = webpush.generateVAPIDKeys();
  db.prepare('INSERT INTO push_config VALUES(1,?)').run(JSON.stringify(pair));
  return pair;
}

export function installPush(app, db, auth) {
  app.get('/api/cron/reminders', async (req, res) => {
    if (
      !process.env.CRON_SECRET ||
      req.headers.authorization !== 'Bearer ' + process.env.CRON_SECRET
    )
      return res.sendStatus(403);
    try {
      res.json(await sendDue(db));
    } catch {
      res.sendStatus(503);
    }
  });
  app.use('/api/push', auth, (req, res, next) => {
    if (req.user.role !== 'patient') return res.sendStatus(403);
    next();
  });
  app.get('/api/push/key', (req, res) => res.json({ publicKey: keys(db).publicKey }));
  app.post('/api/push', (req, res) => {
    const { endpoint, keys: k } = req.body || {};
    let url;
    try {
      url = new URL(endpoint);
    } catch {
      return res.sendStatus(400);
    }
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      !/^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)$/.test(
        url.hostname,
      ) ||
      !/^[\w-]{87}$/.test(k?.p256dh) ||
      !/^[\w-]{22}$/.test(k?.auth)
    )
      return res.status(400).json({ error: 'Langganan push perangkat tidak didukung.' });
    if (db.prepare('SELECT completed_at FROM users WHERE id=?').get(req.user.id).completed_at)
      return res.sendStatus(409);
    db.prepare(
      'INSERT INTO subscriptions(endpoint,patient_id,subscription) VALUES(?,?,?) ON CONFLICT(endpoint) DO UPDATE SET patient_id=excluded.patient_id,subscription=excluded.subscription,sent_day=CASE WHEN patient_id=excluded.patient_id THEN sent_day END',
    ).run(endpoint, req.user.id, JSON.stringify({ endpoint, keys: k }));
    res.json({ ok: true });
  });
  app.post('/api/push/test', async (req, res) => {
    const rows = db
      .prepare('SELECT endpoint, subscription FROM subscriptions WHERE patient_id = ?')
      .all(req.user.id);
    if (!rows.length) {
      return res.status(404).json({
        error:
          'Perangkat belum terdaftar untuk notifikasi push. Klik Aktifkan notifikasi terlebih dahulu.',
      });
    }
    const payload = JSON.stringify({
      day: getLocalDateStr(),
      test: true,
      title: 'Uji Notifikasi Teman TB',
      body: 'Notifikasi pengingat minum obat aktif di perangkat Anda!',
    });
    const vapidDetails = {
      subject: process.env.VAPID_SUBJECT || 'mailto:temantb2026@gmail.com',
      ...keys(db),
    };
    let sent = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        await webpush.sendNotification(JSON.parse(row.subscription), payload, {
          TTL: 300,
          timeout: 7000,
          vapidDetails,
        });
        sent++;
      } catch (e) {
        failed++;
        if ([404, 410].includes(e?.statusCode)) {
          db.prepare('DELETE FROM subscriptions WHERE endpoint = ?').run(row.endpoint);
        }
      }
    }
    res.json({ ok: sent > 0, sent, failed });
  });
}

export async function sendDue(db, now = new Date(), send = webpush.sendNotification.bind(webpush)) {
  const day = getLocalDateStr(now);
  const time = new Date(now.getTime() + 7 * 3600000).toISOString().slice(11, 16);
  const rows = db
    .prepare(
      `SELECT s.* FROM subscriptions s JOIN users u ON s.patient_id=u.id
    WHERE completed_at IS NULL AND reminder_time<=? AND (sent_day IS NULL OR sent_day<>?)
    AND NOT EXISTS(SELECT 1 FROM medication_logs WHERE patient_id=u.id AND log_date=? AND status='taken')`,
    )
    .all(time, day, day);
  let sent = 0,
    failed = 0;
  for (const row of rows) {
    const subscription = JSON.parse(row.subscription);
    if (
      !db
        .prepare(
          'UPDATE subscriptions SET sent_day=? WHERE endpoint=? AND (sent_day IS NULL OR sent_day<>?)',
        )
        .run(day, row.endpoint, day).changes
    )
      continue;
    try {
      await send(
        subscription,
        JSON.stringify({
          day,
          title: 'Pengingat Minum Obat TB',
          body: 'Waktunya minum obat OAT harian Anda. Buka Teman TB untuk konfirmasi dengan foto selfie.',
        }),
        {
          TTL: 1800,
          timeout: 7000,
          vapidDetails: {
            subject: process.env.VAPID_SUBJECT || 'mailto:temantb2026@gmail.com',
            ...keys(db),
          },
        },
      );
      sent++;
    } catch (e) {
      failed++;
      if ([404, 410].includes(e.statusCode))
        db.prepare('DELETE FROM subscriptions WHERE endpoint=?').run(row.endpoint);
      else db.prepare('UPDATE subscriptions SET sent_day=NULL WHERE endpoint=?').run(row.endpoint);
    }
  }
  return { sent, failed };
}
