import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogOut,
  MessageCircle,
  Search,
  Stethoscope,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import AdherenceRing from '../components/AdherenceRing.jsx';

export default function StaffDashboardPage({ staffUser, onLogout }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [summary, setSummary] = useState({
    totalPatients: 0,
    avgAdherence: 0,
    atRiskCount: 0,
    missedTodayCount: 0,
  });
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState(null);
  const [updatingPhase, setUpdatingPhase] = useState(false);

  async function loadPatients() {
    setLoading(true);
    try {
      const data = await api.getStaffPatients(search, filter);
      setSummary(data.summary);
      setPatients(data.patients);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPatients();
  }, [search, filter]);

  async function openDetail(patientId) {
    const snap = await api.getStaffPatientDetail(patientId);
    setDetail(snap);
  }

  async function handlePhaseChange(patientId, nextPhase) {
    setUpdatingPhase(true);
    try {
      const updated = await api.updateStaffPatient(patientId, { treatment_phase: nextPhase });
      setDetail(updated);
      await loadPatients();
    } finally {
      setUpdatingPhase(false);
    }
  }

  function buildStaffWhatsApp(p) {
    const digits = (p.phone || '').replace(/\D/g, '');
    const intl = digits.startsWith('0') ? `62${digits.slice(1)}` : digits || '6281234567890';
    const text = `Halo ${p.full_name}, saya ${staffUser.full_name} dari Puskesmas ingin mengingatkan jadwal minum obat TB hari ini. Kepatuhan Anda saat ini ${p.adherence.percentage}%. Jika ada keluhan atau kendala minum obat, silakan balas pesan ini ya.`;
    return `https://wa.me/${intl}?text=${encodeURIComponent(text)}`;
  }

  return (
    <div className="staff-shell">
      {/* Header */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #167D78 0%, #42B8A5 100%)',
          color: '#ffffff',
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '1.2rem' }}>
              <Stethoscope size={22} /> Dashboard Petugas Teman TB
            </div>
            <div style={{ fontSize: '0.88rem', opacity: 0.9, marginTop: 4 }}>
              Petugas: {staffUser.full_name} · {staffUser.email}
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onLogout}>
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="kpi-grid" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.8rem' }}>Total Pasien TB</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Users size={22} color="#167D78" /> {summary.totalPatients}
          </div>
        </div>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.8rem' }}>Rata-rata Kepatuhan</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4, color: '#059669' }}>
            {summary.avgAdherence}%
          </div>
        </div>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.8rem' }}>Belum Minum Hari Ini</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4, color: '#d97706' }}>
            {summary.missedTodayCount}
          </div>
        </div>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.8rem' }}>Perlu Perhatian (&lt; 80%)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: 4, color: '#e11d48', display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={20} /> {summary.atRiskCount}
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div style={{ flex: '1 1 240px', position: 'relative' }}>
            <Search
              size={17}
              color="#64748b"
              style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              className="input"
              style={{ paddingLeft: 38 }}
              placeholder="Cari nama pasien, tanggal lahir, atau no. HP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'Semua' },
              { id: 'missed_today', label: 'Belum Minum Hari Ini' },
              { id: 'risk', label: 'Kepatuhan < 80%' },
              { id: 'compliant', label: 'Patuh ≥ 80%' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="demo-chip"
                style={{
                  background: filter === tab.id ? '#167D78' : '#f8fafc',
                  color: filter === tab.id ? '#ffffff' : '#0f172a',
                  borderColor: filter === tab.id ? '#167D78' : '#cbd5e1',
                }}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Patient List */}
      <div className="card" style={{ overflowX: 'auto' }}>
        <h2 className="card-title" style={{ marginBottom: 12 }}>
          Data Kepatuhan Pasien TB Paru
        </h2>
        {loading ? (
          <p className="muted">Memuat data pasien...</p>
        ) : patients.length === 0 ? (
          <p className="muted">Tidak ada data pasien yang cocok dengan pencarian/filter.</p>
        ) : (
          <table className="patient-table">
            <thead>
              <tr>
                <th>Pasien</th>
                <th>Fase & Faskes</th>
                <th>Kepatuhan (%)</th>
                <th>Status Hari Ini</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{p.full_name}</div>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      Tgl Lahir: {p.birth_date || '-'}{p.phone ? ` · ${p.phone}` : ''}
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-teal">
                      {p.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif'}
                    </span>
                    <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                      {p.clinic_name || 'Puskesmas'}
                    </div>
                  </td>
                  <td style={{ minWidth: 145 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 4 }}>
                      <span>{p.adherence.percentage}%</span>
                      <span className="muted" style={{ fontSize: '0.76rem' }}>
                        {p.adherence.takenCount}/{p.adherence.elapsedDays} hr
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{
                          width: `${p.adherence.percentage}%`,
                          background:
                            p.adherence.percentage >= 95
                              ? '#059669'
                              : p.adherence.percentage >= 80
                              ? '#d97706'
                              : '#e11d48',
                        }}
                      />
                    </div>
                  </td>
                  <td>
                    {p.adherence.takenToday ? (
                      <span className="badge badge-excellent">
                        <CheckCircle2 size={13} /> Sudah Minum
                      </span>
                    ) : (
                      <span className="badge badge-good">Belum Minum</span>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '6px 10px', fontSize: '0.8rem' }}
                        onClick={() => openDetail(p.id)}
                      >
                        Detail Data
                      </button>
                      <a
                        href={buildStaffWhatsApp(p)}
                        target="_blank"
                        rel="noreferrer"
                        className="btn btn-whatsapp"
                        style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }}
                        title="Hubungi pasien via WhatsApp"
                      >
                        <MessageCircle size={14} /> WA
                      </a>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Patient Detail Modal */}
      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div className="modal-card" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: '1.14rem' }}>Detail Pasien: {detail.patient.full_name}</h2>
              <button
                type="button"
                onClick={() => setDetail(null)}
                style={{ border: 'none', background: '#f1f5f9', borderRadius: 10, padding: 6, cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 14 }}>
              <AdherenceRing percentage={detail.adherence.percentage} size={96} stroke={9} />
              <div style={{ fontSize: '0.84rem', lineHeight: 1.55 }}>
                <div><strong>Tanggal Lahir:</strong> {detail.patient.birth_date || '-'}</div>
                <div><strong>No. HP:</strong> {detail.patient.phone || '-'}</div>
                <div><strong>Mulai Obat:</strong> {detail.patient.treatment_start_date}</div>
                <div><strong>Minum:</strong> {detail.adherence.takenCount} dari {detail.adherence.elapsedDays} hari (Streak {detail.adherence.streak} hr)</div>
              </div>
            </div>

            <div className="field">
              <label htmlFor="staff-phase-select">Ubah Fase Pengobatan Pasien</label>
              <select
                id="staff-phase-select"
                className="select"
                disabled={updatingPhase}
                value={detail.patient.treatment_phase}
                onChange={(e) => handlePhaseChange(detail.patient.id, e.target.value)}
              >
                <option value="intensif">Fase Intensif (2 Bulan)</option>
                <option value="lanjutan">Fase Lanjutan (4 Bulan)</option>
              </select>
            </div>

            <h3 style={{ fontSize: '0.94rem', margin: '14px 0 8px' }}>Catatan Gejala & Efek Samping</h3>
            {detail.symptomLogs.length === 0 ? (
              <p className="muted" style={{ marginTop: 0 }}>Belum ada laporan gejala dari pasien ini.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {detail.symptomLogs.slice(0, 4).map((s) => (
                  <div key={s.id} style={{ background: '#f8fafc', padding: 10, borderRadius: 10, fontSize: '0.82rem' }}>
                    <strong>{s.log_date}</strong> · Batuk: {s.cough_status} · Demam: {s.fever_status}
                    <div>Efek samping: {s.side_effects}{s.weight_kg ? ` · BB: ${s.weight_kg} kg` : ''}</div>
                    {s.notes && <div className="muted">“{s.notes}”</div>}
                  </div>
                ))}
              </div>
            )}

            <h3 style={{ fontSize: '0.94rem', margin: '14px 0 8px' }}>Log Minum Obat Terakhir</h3>
            {detail.medicationLogs.length === 0 ? (
              <p className="muted">Belum ada catatan minum obat.</p>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {detail.medicationLogs.slice(0, 14).map((m) => (
                  <span key={m.id} className="badge badge-excellent">
                    {m.log_date}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
