import { useMemo, useState } from 'react';
import { Activity, CalendarDays, CheckCircle2, ClipboardPlus } from 'lucide-react';
import { api } from '../api/client.js';
import AdherenceRing from '../components/AdherenceRing.jsx';

function buildCalendarDays(startDate, todayStr, takenDatesSet) {
  const [ty, tm] = todayStr.split('-').map(Number);
  const daysInMonth = new Date(ty, tm, 0).getDate();
  const list = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateStr = `${ty}-${String(tm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    let state = 'future';
    if (dateStr < startDate || dateStr > todayStr) {
      state = 'future';
    } else if (takenDatesSet.has(dateStr)) {
      state = 'taken';
    } else {
      state = 'missed';
    }
    list.push({ day, dateStr, state, isToday: dateStr === todayStr });
  }
  return list;
}

export default function MonitoringPage({ dashboard, onRefresh }) {
  const { patient, adherence, medicationLogs, symptomLogs } = dashboard;
  const [cough, setCough] = useState('Berkurang');
  const [fever, setFever] = useState('Tidak demam');
  const [weight, setWeight] = useState('');
  const [sideEffects, setSideEffects] = useState('Tidak ada');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const takenSet = useMemo(
    () => new Set(medicationLogs.filter((m) => m.status === 'taken').map((m) => m.log_date)),
    [medicationLogs]
  );

  const calendarDays = useMemo(
    () => buildCalendarDays(adherence.startDate, adherence.todayStr, takenSet),
    [adherence.startDate, adherence.todayStr, takenSet]
  );

  async function handleSymptomSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setSavedMsg('');
    try {
      await api.submitSymptom(patient.id, {
        cough_status: cough,
        fever_status: fever,
        weight_kg: weight,
        side_effects: sideEffects,
        notes,
      });
      setWeight('');
      setNotes('');
      setSavedMsg('Catatan pemantauan gejala berhasil disimpan.');
      await onRefresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="content">
      <div className="page-grid-2">
        {/* Compliance Percentage Card */}
        <div className="card" style={{ height: '100%' }}>
          <h2 className="card-title">
            <Activity size={19} color="#167D78" /> Pemantauan Kepatuhan Pengobatan
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, margin: '10px 0 14px' }}>
            <AdherenceRing percentage={adherence.percentage} size={112} stroke={11} />
            <div style={{ flex: 1 }}>
              <span className={`badge badge-${adherence.statusLevel}`} style={{ marginBottom: 6 }}>
                {adherence.statusLabel}
              </span>
              <div style={{ fontSize: '0.88rem', lineHeight: 1.5 }}>
                <div>
                  <strong>{adherence.takenCount}</strong> hari sudah minum obat
                </div>
                <div>
                  <strong>{adherence.missedCount}</strong> hari terlewat
                </div>
                <div>
                  <strong>{adherence.elapsedDays}</strong> hari jadwal berjalan (target{' '}
                  {adherence.totalTargetDays} hr)
                </div>
              </div>
            </div>
          </div>

          <div className="progress-track">
            <div
              className="progress-fill"
              style={{
                width: `${adherence.percentage}%`,
                background:
                  adherence.percentage >= 95
                    ? '#059669'
                    : adherence.percentage >= 80
                    ? '#d97706'
                    : '#e11d48',
              }}
            />
          </div>
          <div className="muted" style={{ fontSize: '0.78rem', marginTop: 8 }}>
            Target kesembuhan optimal: pertahankan kepatuhan minimal 95% selama masa pengobatan.
          </div>
        </div>

        {/* Monthly Adherence Calendar */}
        <div className="card" style={{ height: '100%' }}>
          <h3 className="card-title">
            <CalendarDays size={18} color="#167D78" /> Kalender Minum Obat Bulan Ini
          </h3>
          <div className="calendar-grid" style={{ marginTop: 10 }}>
            {calendarDays.map((item) => (
              <div
                key={item.dateStr}
                title={item.dateStr}
                className={`cal-cell cal-${item.state} ${item.isToday ? 'cal-today' : ''}`}
              >
                <span>{item.day}</span>
              </div>
            ))}
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 12,
              marginTop: 12,
              fontSize: '0.76rem',
              color: '#475569',
            }}
          >
            <span>🟢 Hijau: Sudah minum</span>
            <span>🔴 Merah: Terlewat</span>
            <span>⚪ Abu: Belum jadwal</span>
          </div>
        </div>
      </div>

      <div className="page-grid-2">
        {/* Symptom Monitoring Form */}
        <div className="card">
          <h3 className="card-title">
            <ClipboardPlus size={18} color="#167D78" /> Catat Pemantauan Gejala & Efek Samping
          </h3>
          <form onSubmit={handleSymptomSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label htmlFor="sym-cough">Kondisi Batuk</label>
                <select
                  id="sym-cough"
                  className="select"
                  value={cough}
                  onChange={(e) => setCough(e.target.value)}
                >
                  <option value="Tidak batuk">Tidak batuk</option>
                  <option value="Berkurang">Berkurang</option>
                  <option value="Masih batuk">Masih batuk</option>
                  <option value="Batuk berdarah">Batuk berdarah</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="sym-fever">Demam / Meriang</label>
                <select
                  id="sym-fever"
                  className="select"
                  value={fever}
                  onChange={(e) => setFever(e.target.value)}
                >
                  <option value="Tidak demam">Tidak demam</option>
                  <option value="Meriang malam hari">Meriang malam hari</option>
                  <option value="Demam tinggi">Demam tinggi</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div className="field">
                <label htmlFor="sym-weight">Berat Badan (kg)</label>
                <input
                  id="sym-weight"
                  type="number"
                  step="0.1"
                  className="input"
                  placeholder="Mis. 56.5"
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                />
              </div>

              <div className="field">
                <label htmlFor="sym-side">Efek Samping Obat</label>
                <select
                  id="sym-side"
                  className="select"
                  value={sideEffects}
                  onChange={(e) => setSideEffects(e.target.value)}
                >
                  <option value="Tidak ada">Tidak ada</option>
                  <option value="Urin kemerahan ringan (wajar)">Urin kemerahan (wajar)</option>
                  <option value="Mual ringan">Mual ringan</option>
                  <option value="Kesemutan">Kesemutan</option>
                  <option value="Mata/kulit kuning (segera konsul)">Mata/kulit kuning</option>
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="sym-notes">Catatan Tambahan untuk Petugas</label>
              <textarea
                id="sym-notes"
                rows={2}
                className="textarea"
                placeholder="Ceritakan kondisi nafsu makan atau keluhan lain..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {savedMsg && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#059669',
                  fontWeight: 600,
                  fontSize: '0.84rem',
                  marginBottom: 10,
                }}
              >
                <CheckCircle2 size={16} /> {savedMsg}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Menyimpan...' : 'Simpan Catatan Pemantauan'}
            </button>
          </form>
        </div>

        {/* Symptom History */}
        <div className="card">
          <h3 className="card-title">Riwayat Pemantauan Gejala</h3>
          {symptomLogs.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>
              Belum ada catatan gejala atau efek samping yang dilaporkan.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {symptomLogs.slice(0, 6).map((s) => (
                <div key={s.id} style={{ background: '#f8fafc', padding: 12, borderRadius: 12 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontWeight: 700,
                      fontSize: '0.84rem',
                    }}
                  >
                    <span>{s.log_date}</span>
                    {s.weight_kg ? <span>BB: {s.weight_kg} kg</span> : null}
                  </div>
                  <div className="muted" style={{ fontSize: '0.82rem', marginTop: 4 }}>
                    Batuk: {s.cough_status} · Demam: {s.fever_status} · Efek samping:{' '}
                    {s.side_effects}
                  </div>
                  {s.notes && (
                    <div style={{ fontSize: '0.82rem', marginTop: 4, color: '#0f172a' }}>
                      “{s.notes}”
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
