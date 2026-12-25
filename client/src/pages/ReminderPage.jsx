import { useEffect, useState } from 'react';
import { Bell, BellRing, Camera, CheckCircle2, Clock, Pill, X } from 'lucide-react';
import { api } from '../api/client.js';
import {
  ensurePushSubscription,
  getNotificationPermission,
  getWibDateStr,
  playGentleChime,
  showLocalNotification,
} from '../utils/notifications.js';

export default function ReminderPage({ dashboard, onTakeMedication, takingMed, onRefresh }) {
  const { patient, adherence, medicationLogs } = dashboard;
  const [time, setTime] = useState(patient.reminder_time || '07:00');
  const [notes, setNotes] = useState('');
  const [savingTime, setSavingTime] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [perm, setPerm] = useState(() => getNotificationPermission());
  const [testingNotif, setTestingNotif] = useState(false);
  const [viewingPhoto, setViewingPhoto] = useState(null);
  const [notifStatus, setNotifStatus] = useState('');

  useEffect(() => {
    setTime(patient.reminder_time || '07:00');
  }, [patient.reminder_time]);

  useEffect(() => {
    if (adherence.takenToday) setNotes('');
  }, [adherence.takenToday]);

  useEffect(() => {
    if (!patient.completed_at && getNotificationPermission() === 'granted') {
      ensurePushSubscription(api)
        .then(() => {
          setPerm('granted');
        })
        .catch(() => {});
    }
  }, [patient.id, patient.completed_at]);

  async function handleSaveTime(e) {
    e.preventDefault();
    setSavingTime(true);
    setSavedNotice('');
    try {
      await api.updateReminder(patient.id, time);
      const todayWib = getWibDateStr();
      const prefix = `ttb_notified_${patient.id}_${todayWib}_`;
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          localStorage.removeItem(k);
        }
      }
      setSavedNotice(`Jam pengingat diperbarui ke ${time} WIB.`);
      await onRefresh();
    } catch (err) {
      setNotifStatus(err.message);
    } finally {
      setSavingTime(false);
    }
  }

  async function handleEnableNotifications() {
    setNotifStatus('');
    try {
      if (!('Notification' in window)) {
        throw new Error('Gunakan peramban yang mendukung notifikasi melalui HTTPS.');
      }
      const nextPerm = await window.Notification.requestPermission();
      setPerm(nextPerm);
      if (nextPerm !== 'granted') {
        throw new Error('Izinkan notifikasi di pengaturan perangkat/browser.');
      }
      let pushMessage = 'Pengingat aktif di perangkat ini.';
      try {
        await ensurePushSubscription(api);
        pushMessage = `Notifikasi push & pengingat harian pukul ${patient.reminder_time} WIB aktif.`;
      } catch {
        pushMessage = `Pengingat aktif saat aplikasi dibuka (pukul ${patient.reminder_time} WIB).`;
      }
      await showLocalNotification({
        title: 'Notifikasi Teman TB Aktif',
        body: `Pengingat minum obat harian pukul ${patient.reminder_time} WIB siap berjalan.`,
        tag: `obat-active-${Date.now()}`,
      });
      playGentleChime();
      setNotifStatus(pushMessage);
    } catch (err) {
      setNotifStatus(err.message);
    }
  }

  async function handleTestNotification() {
    setTestingNotif(true);
    setNotifStatus('');
    try {
      if (getNotificationPermission() === 'default') {
        const nextPerm = await window.Notification.requestPermission();
        setPerm(nextPerm);
        if (nextPerm !== 'granted') {
          throw new Error('Izinkan notifikasi di pengaturan browser terlebih dahulu.');
        }
      } else if (getNotificationPermission() === 'denied') {
        throw new Error(
          'Notifikasi diblokir oleh browser. Aktifkan izin notifikasi di pengaturan situs.',
        );
      }

      let deliveredViaPush = false;
      try {
        const res = await api.testPush();
        deliveredViaPush = Boolean(res?.ok && res.sent > 0);
      } catch {
        deliveredViaPush = false;
      }

      playGentleChime();
      if (!deliveredViaPush) {
        await showLocalNotification({
          title: 'Uji Notifikasi Teman TB',
          body: `Notifikasi pengingat minum obat aktif! Jadwal harian Anda pukul ${patient.reminder_time} WIB.`,
          tag: `obat-test-${Date.now()}`,
        });
      }
      setNotifStatus(
        deliveredViaPush
          ? 'Notifikasi uji berhasil dikirim ke perangkat ini.'
          : 'Notifikasi uji ditampilkan di perangkat ini.',
      );
    } catch (err) {
      setNotifStatus(err.message);
    } finally {
      setTestingNotif(false);
    }
  }

  const permBadge =
    perm === 'granted'
      ? { label: 'Notifikasi Aktif', cls: 'badge-excellent' }
      : perm === 'denied'
        ? { label: 'Diblokir Browser', cls: 'badge-danger' }
        : { label: 'Belum Aktif', cls: 'badge-good' };

  return (
    <div className="content">
      {patient.completed_at ? (
        <div className="card">Pengobatan selesai. Pengingat sudah dihentikan.</div>
      ) : (
        <div className="page-grid-2">
          <div className="card">
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                marginBottom: 8,
              }}
            >
              <h2 className="card-title" style={{ margin: 0 }}>
                <BellRing size={19} color="#167D78" /> Pengingat Minum Obat Harian
              </h2>
              <span className={`badge ${permBadge.cls}`}>{permBadge.label}</span>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>
              Minum OAT (Obat Anti Tuberkulosis) pada jam yang sama setiap hari membantu membunuh
              bakteri TB secara efektif.
            </p>

            <form
              onSubmit={handleSaveTime}
              style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}
            >
              <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                <label htmlFor="reminder-time">Jam Pengingat Harian (WIB)</label>
                <input
                  id="reminder-time"
                  type="time"
                  className="input"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn btn-outline"
                style={{ padding: '11px 16px' }}
                disabled={savingTime}
              >
                {savingTime ? '...' : 'Simpan'}
              </button>
            </form>

            {savedNotice && (
              <div
                style={{ marginTop: 10, fontSize: '0.84rem', color: '#059669', fontWeight: 600 }}
              >
                {savedNotice}
              </div>
            )}

            <div
              style={{
                marginTop: 14,
                paddingTop: 12,
                borderTop: '1px solid #e2e8f0',
                display: 'grid',
                gap: 8,
              }}
            >
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', fontSize: '0.86rem' }}
                onClick={handleEnableNotifications}
              >
                <Bell size={16} />
                {perm === 'granted' ? 'Sinkronkan Notifikasi Harian' : 'Aktifkan Notifikasi Harian'}
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ width: '100%', fontSize: '0.86rem' }}
                disabled={testingNotif}
                onClick={handleTestNotification}
              >
                <BellRing size={16} />
                {testingNotif ? 'Mengirim uji...' : 'Uji Notifikasi Sekarang'}
              </button>
              {notifStatus && (
                <p
                  role="status"
                  style={{ margin: '4px 0 0', fontSize: '0.83rem', color: '#0f766e', fontWeight: 600 }}
                >
                  {notifStatus}
                </p>
              )}
            </div>
          </div>

          {/* Record today's dose */}
          <div className="card">
            <h3 className="card-title">
              <Pill size={18} color="#167D78" /> Konfirmasi Minum Obat Hari Ini
            </h3>

            {adherence.takenToday ? (
              <div
                style={{
                  background: '#DDF3ED',
                  border: '1px solid #42B8A5',
                  borderRadius: 14,
                  padding: 14,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  color: '#167D78',
                  fontWeight: 700,
                }}
              >
                <CheckCircle2 size={22} />
                <div>
                  <div>Dosis hari ini sudah tercatat!</div>
                  <div style={{ fontSize: '0.8rem', fontWeight: 500 }}>
                    Kepatuhan Anda saat ini: {adherence.percentage}%
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="med-notes">Catatan Kondisi Saat Minum Obat (Opsional)</label>
                  <input
                    id="med-notes"
                    className="input"
                    placeholder="Mis. diminum sesudah sarapan, kondisi baik"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={takingMed}
                  onClick={() => onTakeMedication(notes)}
                >
                  <Camera size={18} />
                  {takingMed ? 'Menyimpan...' : 'Ambil Selfie & Konfirmasi Minum Obat'}
                </button>
                <div className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
                  Kamera selfie wajib digunakan untuk mencatat bukti dengan timemark tanggal &amp;
                  jam WIB.
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Recent logs */}
      <div className="card">
        <h3 className="card-title">
          <Clock size={18} color="#167D78" /> Riwayat Minum Obat Terakhir
        </h3>
        {medicationLogs.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>
            Belum ada riwayat minum obat. Catat dosis pertama Anda hari ini!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            {medicationLogs.map((log) => (
              <div
                key={log.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 12px',
                  background: '#f8fafc',
                  borderRadius: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{log.log_date}</div>
                  {log.notes && (
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {log.notes}
                    </div>
                  )}
                </div>
                {log.has_photo ? (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    style={{ width: 'auto' }}
                    onClick={() => setViewingPhoto(log)}
                  >
                    Lihat Foto
                  </button>
                ) : (
                  <span className="badge badge-excellent">Sudah Minum</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {viewingPhoto && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Foto bukti minum obat"
          onClick={() => setViewingPhoto(null)}
        >
          <div className="modal-card" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: '1rem' }}>Bukti Minum Obat</div>
                <div className="muted" style={{ fontSize: '0.8rem' }}>
                  Tanggal: {viewingPhoto.log_date}
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup foto"
                onClick={() => setViewingPhoto(null)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  borderRadius: 10,
                  padding: 6,
                  cursor: 'pointer',
                }}
              >
                <X size={18} />
              </button>
            </div>
            <img
              src={`/api/evidence/${viewingPhoto.id}`}
              alt={`Bukti minum obat ${viewingPhoto.log_date}`}
              style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 12 }}
            />
            {viewingPhoto.notes && (
              <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.84rem' }}>
                Catatan: {viewingPhoto.notes}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
