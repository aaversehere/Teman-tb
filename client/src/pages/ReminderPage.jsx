import { useState } from 'react';
import { Bell, BellRing, CheckCircle2, Clock, Pill } from 'lucide-react';
import { api } from '../api/client.js';

export default function ReminderPage({ dashboard, onTakeMedication, takingMed, onRefresh }) {
  const { patient, adherence, medicationLogs } = dashboard;
  const [time, setTime] = useState(patient.reminder_time || '07:00');
  const [notes, setNotes] = useState('');
  const [savingTime, setSavingTime] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [notifStatus, setNotifStatus] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  async function handleSaveTime(e) {
    e.preventDefault();
    setSavingTime(true);
    setSavedNotice('');
    try {
      await api.updateReminder(patient.id, time);
      setSavedNotice(`Jam pengingat diperbarui ke ${time} WIB.`);
      await onRefresh();
    } finally {
      setSavingTime(false);
    }
  }

  async function handleEnableNotifications() {
    if (typeof Notification === 'undefined') {
      setNotifStatus('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
    if (perm === 'granted') {
      new Notification('Pengingat Teman TB Aktif', {
        body: `Kami akan mengingatkan Anda minum obat TB setiap pukul ${time} WIB.`,
      });
    }
  }

  return (
    <div className="content">
      <div className="page-grid-2">
        <div className="card">
          <h2 className="card-title">
            <BellRing size={19} color="#167D78" /> Pengingat Minum Obat Harian
          </h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Minum OAT (Obat Anti Tuberkulosis) pada jam yang sama setiap hari membantu membunuh
            bakteri TB secara efektif.
          </p>

          <form
            onSubmit={handleSaveTime}
            style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}
          >
            <div className="field" style={{ flex: 1, marginBottom: 0 }}>
              <label htmlFor="reminder-time">Jam Pengingat Harian</label>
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
            <div style={{ marginTop: 10, fontSize: '0.84rem', color: '#059669', fontWeight: 600 }}>
              {savedNotice}
            </div>
          )}

          <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0' }}>
            <button
              type="button"
              className="btn btn-outline"
              style={{ width: '100%', fontSize: '0.86rem' }}
              onClick={handleEnableNotifications}
            >
              <Bell size={16} />
              {notifStatus === 'granted'
                ? 'Notifikasi Browser Aktif (Klik untuk Uji)'
                : 'Aktifkan Notifikasi Pengingat Browser'}
            </button>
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
                onClick={async () => {
                  await onTakeMedication(notes);
                  setNotes('');
                }}
              >
                <CheckCircle2 size={18} />
                {takingMed ? 'Menyimpan...' : 'Tandai Sudah Minum Obat'}
              </button>
            </>
          )}
        </div>
      </div>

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
            {medicationLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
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
                <span className="badge badge-excellent">Sudah Minum</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
