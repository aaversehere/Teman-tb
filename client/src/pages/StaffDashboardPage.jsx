import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  LogOut,
  Pill,
  RefreshCw,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api, downloadExcelReport } from '../api/client.js';
import AdherenceRing from '../components/AdherenceRing.jsx';

function getTodayIso() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}
function elapsed(start) {
  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return '';
  return Math.max(1, Math.round((Date.parse(getTodayIso()) - Date.parse(start)) / 86400000) + 1);
}
function startFromDay(day) {
  return Number.isInteger(day) && day > 0 && day <= 100000
    ? new Date(Date.parse(getTodayIso()) - (day - 1) * 86400000).toISOString().slice(0, 10)
    : '';
}

function createProfileControlForm(patient) {
  const startDate = patient?.treatment_start_date || getTodayIso();
  return {
    full_name: patient?.full_name || '',
    birth_date: patient?.birth_date || '',
    phone: patient?.phone || '',
    treatment_start_date: startDate,
    treatment_day: elapsed(startDate),
    total_target_days: patient?.total_target_days || 180,
    reminder_time: patient?.reminder_time || '07:00',
  };
}

export default function StaffDashboardPage({ staffUser, onLogout }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');

  const [summary, setSummary] = useState({});
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [globalError, setGlobalError] = useState('');

  // Active patient full-control modal state
  const [detail, setDetail] = useState(null);
  const [detailTab, setDetailTab] = useState('profile');
  const [modalNotice, setModalNotice] = useState('');
  const [modalError, setModalError] = useState('');

  // Tab 1: Profile & Treatment control form
  const [profileForm, setProfileForm] = useState(() => createProfileControlForm(null));
  const [savingProfile, setSavingProfile] = useState(false);

  // In-app evidence photo modal viewer
  const [viewingPhoto, setViewingPhoto] = useState(null);

  // Tab 2: Manual OAT Medication Log form
  const [newOatDate, setNewOatDate] = useState(() => getTodayIso());
  const [newOatNotes, setNewOatNotes] = useState('');
  const [savingOatLog, setSavingOatLog] = useState(false);

  const loadPatients = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const data = await api.getStaffPatients(search, filter);
        setSummary(data.summary);
        setPatients(data.patients);
      } catch (err) {
        if (!silent) setGlobalError(err.message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [search, filter],
  );

  useEffect(() => {
    loadPatients(false);
  }, [loadPatients]);

  // Auto-sync every 30 seconds while tab is visible so newly submitted patient data appears in Nurse Panel
  useEffect(() => {
    const interval = setInterval(() => {
      if (!document.hidden) loadPatients(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [loadPatients]);

  async function handleExportExcel(patientId = null) {
    setExportingExcel(true);
    setGlobalError('');
    try {
      await downloadExcelReport(patientId);
    } catch (err) {
      setGlobalError(err.message);
    } finally {
      setExportingExcel(false);
    }
  }

  async function openDetail(patientId, initialTab = 'profile') {
    setModalError('');
    setModalNotice('');
    let snap;
    try {
      snap = await api.getStaffPatientDetail(patientId);
    } catch (e) {
      setGlobalError(e.message);
      return;
    }
    setDetail(snap);
    setProfileForm(createProfileControlForm(snap.patient));
    setDetailTab(initialTab);
  }

  async function refreshActiveDetail(patientId) {
    const snap = await api.getStaffPatientDetail(patientId);
    setDetail(snap);
    setProfileForm(createProfileControlForm(snap.patient));
    await loadPatients(true);
  }

  // Tab 1 Handlers: Save Patient Profile & Treatment Parameters / Delete Patient
  async function handleSavePatientProfile(e) {
    e.preventDefault();
    if (!detail) return;
    setSavingProfile(true);
    setModalError('');
    setModalNotice('');
    const parsedDay = Number(profileForm.treatment_day);
    const derivedStart =
      profileForm.treatment_start_date ||
      (Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 100000
        ? startFromDay(parsedDay)
        : '');
    if (!derivedStart) {
      setModalError('Isi hari pengobatan atau tanggal mulai pengobatan yang valid.');
      setSavingProfile(false);
      return;
    }
    try {
      const updated = await api.updateStaffPatient(detail.patient.id, {
        full_name: profileForm.full_name,
        birth_date: profileForm.birth_date,
        phone: profileForm.phone,
        reminder_time: profileForm.reminder_time,
        treatment_start_date: derivedStart,
        total_target_days: Number(profileForm.total_target_days),
      });
      setDetail({ ...updated, needsActivation: detail.needsActivation });
      setProfileForm(createProfileControlForm(updated.patient));
      setModalNotice('Pengaturan profil, target durasi, & jam pengingat pasien berhasil disimpan.');
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleDeletePatient() {
    if (!detail) return;
    const confirmed = window.confirm(
      `Hapus permanen data pasien "${detail.patient.full_name}" beserta seluruh riwayat minum obat dan bukti foto?`,
    );
    if (!confirmed) return;
    try {
      await api.staffDeletePatient(detail.patient.id);
      setDetail(null);
      await loadPatients(false);
    } catch (err) {
      setModalError(err.message);
    }
  }

  // Tab 2 Handlers: Add / Remove OAT Medication Logs
  async function handleAddOatLog(e) {
    e.preventDefault();
    if (!detail) return;
    setSavingOatLog(true);
    setModalError('');
    setModalNotice('');
    try {
      const updated = await api.staffAddMedicationLog(detail.patient.id, {
        log_date: newOatDate,
        notes: newOatNotes || 'Dicatat/diverifikasi oleh Perawat',
      });
      setDetail({ ...updated, needsActivation: detail.needsActivation });
      setNewOatNotes('');
      setModalNotice(`Catatan minum obat OAT tanggal ${newOatDate} berhasil disimpan.`);
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSavingOatLog(false);
    }
  }

  async function handleDeleteOatLog(log) {
    if (!window.confirm(`Hapus catatan beserta foto bukti tanggal ${log.log_date}?`)) return;
    try {
      const updated = await api.staffDeleteMedicationLog(log.id);
      setDetail({ ...updated, needsActivation: detail.needsActivation });
      setModalNotice(`Catatan minum obat tanggal ${log.log_date} telah dihapus.`);
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    }
  }

  async function patientAction(complete) {
    const name = detail.patient.full_name;
    if (
      !window.confirm(
        complete
          ? 'Selesaikan pengobatan ' +
              name +
              '? Semua foto bukti pasien ini akan dihapus permanen. Riwayat minum obat tetap tersimpan.'
          : 'Sudah memverifikasi identitas ' + name + '? Kode sebelumnya akan dibatalkan.',
      )
    )
      return;
    setModalError('');
    setModalNotice('');
    try {
      if (complete) {
        await api.complete(detail.patient.id);
        await refreshActiveDetail(detail.patient.id);
        setModalNotice('Pengobatan selesai. Foto bukti telah dihapus.');
      } else {
        const { code } = await api.activate(detail.patient.id);
        setModalNotice(
          'Kode aktivasi sekali pakai untuk ' + name + ': ' + code + ' (berlaku 15 menit).',
        );
      }
    } catch (err) {
      setModalError(err.message);
    }
  }
  return (
    <div className="staff-shell">
      {/* Header with Official Logo + Excel Export + Sync */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #167D78 0%, #42B8A5 100%)',
          color: '#ffffff',
          marginBottom: 18,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <img
              src="/logo-teman-tb.jpg"
              alt="Logo Teman TB"
              className="brand-logo-img"
              style={{ width: 54, height: 54, borderRadius: 14 }}
            />
            <div>
              <div style={{ fontWeight: 900, fontSize: '1.25rem', lineHeight: 1.2 }}>
                Panel Perawat — Teman TB
              </div>
              <div style={{ fontSize: '0.84rem', opacity: 0.94, marginTop: 3 }}>
                Perawat Aktif: <strong>{staffUser.full_name}</strong>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="icon-btn"
              onClick={() => loadPatients(false)}
              title="Sinkronisasi data terbaru dari Panel Pasien"
            >
              <RefreshCw size={15} /> Sinkronisasi Data
            </button>
            <button
              type="button"
              className="btn"
              style={{
                background: '#ffffff',
                color: '#167D78',
                padding: '8px 14px',
                fontSize: '0.84rem',
                borderRadius: 12,
                boxShadow: '0 4px 12px rgba(15,23,42,0.14)',
              }}
              disabled={exportingExcel}
              onClick={() => handleExportExcel(null)}
            >
              <FileSpreadsheet size={17} />
              {exportingExcel ? 'Menyiapkan Excel...' : 'Convert Semua Data ke Excel (.xlsx)'}
            </button>
            <button type="button" className="icon-btn" onClick={onLogout}>
              <LogOut size={16} /> Keluar
            </button>
          </div>
        </div>
      </div>

      {globalError && <div className="alert-error">{globalError}</div>}

      <div className="kpi-grid" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>
            Total Pasien TB
          </div>
          <div
            style={{
              fontSize: '1.55rem',
              fontWeight: 800,
              marginTop: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Users size={21} color="#167D78" /> {summary.totalPatients}
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>
            Rata-rata Kepatuhan OAT
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: 4, color: '#059669' }}>
            {summary.avgAdherence}%
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>
            Belum Minum OAT Hari Ini
          </div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: 4, color: '#d97706' }}>
            {summary.missedTodayCount}
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>
            Kepatuhan &lt; 80%
          </div>
          <div
            style={{
              fontSize: '1.55rem',
              fontWeight: 800,
              marginTop: 4,
              color: '#e11d48',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <AlertTriangle size={19} /> {summary.atRiskCount}
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div style={{ flex: '1 1 260px', position: 'relative' }}>
            <Search
              size={17}
              color="#64748b"
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 38 }}
              placeholder="Cari nama pasien, tanggal lahir, atau no. HP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="filter-chip-row">
            {[
              { id: 'all', label: 'Semua Pasien' },
              { id: 'missed_today', label: 'Belum Minum OAT' },
              { id: 'risk', label: 'Kepatuhan < 80%' },
              { id: 'completed', label: 'Selesai' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className="filter-chip"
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

      {/* Patient Activity & Control Table */}
      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div>
            <h2 className="card-title" style={{ margin: 0 }}>
              Daftar pasien
            </h2>
            <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
              Jadwal dan kepatuhan pasien di puskesmas Anda.{' '}
            </div>
          </div>
        </div>

        {loading ? (
          <p className="muted">Memuat data aktivitas pasien...</p>
        ) : patients.length === 0 ? (
          <div
            style={{
              background: '#f8fafc',
              border: '1.5px dashed #cbd5e1',
              borderRadius: 16,
              padding: '28px 18px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '0.98rem', marginBottom: 4 }}>
              Belum Ada Pasien Terdaftar
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Saat pasien mendaftar dan mengisi aktivitas di Panel Pasien, seluruh datanya akan
              langsung muncul di sini dan siap dikonversi ke Excel.
            </p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="patient-table">
              <thead>
                <tr>
                  <th>Identitas Pasien</th>
                  <th>Hari, Faskes & Pengingat</th>
                  <th>Kepatuhan OAT</th>
                  <th>Kontrol Perawat</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => {
                  return (
                    <tr key={p.id}>
                      <td>
                        <div
                          style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}
                        >
                          <span>{p.full_name}</span>
                        </div>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          Lahir: {p.birth_date || '-'}
                          {p.phone ? ` · ${p.phone}` : ''}
                        </div>
                      </td>

                      <td>
                        <span className="badge badge-teal">
                          {p.completed_at
                            ? 'Selesai'
                            : 'Hari ke-' +
                              p.adherence.elapsedDays +
                              ' / ' +
                              p.adherence.totalTargetDays}{' '}
                        </span>
                        <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                          {p.clinic_name || 'Puskesmas'} · Pengingat {p.reminder_time || '07:00'}{' '}
                          WIB
                        </div>
                      </td>

                      <td style={{ minWidth: 150 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontWeight: 700,
                            marginBottom: 4,
                          }}
                        >
                          <span>{p.adherence.percentage}%</span>
                          <span className="muted" style={{ fontSize: '0.75rem' }}>
                            {p.adherence.takenCount}/{p.adherence.trackedDays} hr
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
                        <div style={{ marginTop: 5 }}>
                          {p.completed_at ? (
                            'Selesai'
                          ) : p.adherence.takenToday ? (
                            <span className="badge badge-excellent">
                              <CheckCircle2 size={12} /> Hari Ini Sudah Minum
                            </span>
                          ) : (
                            <span className="badge badge-good">Hari Ini Belum Minum</span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ width: 'auto' }}
                            onClick={() => openDetail(p.id, 'profile')}
                          >
                            <Settings size={13} /> Kontrol Penuh
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => handleExportExcel(p.id)}
                            title="Convert data pasien ini ke Excel (.xlsx)"
                          >
                            <FileSpreadsheet size={13} /> Excel
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail && (
        <div className="modal-backdrop" onClick={() => setDetail(null)}>
          <div
            className="modal-card modal-card-wide"
            style={{ maxWidth: 940 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 10,
                marginBottom: 14,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '1.18rem' }}>
                  Kontrol Aktivitas Pasien: {detail.patient.full_name}
                </h2>
                <div className="muted" style={{ fontSize: '0.8rem', marginTop: 2 }}>
                  Tgl Lahir: {detail.patient.birth_date || '-'} · Faskes:{' '}
                  {detail.patient.clinic_name || 'Puskesmas'} · Kepatuhan OAT:{' '}
                  <strong>{detail.adherence.percentage}%</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => refreshActiveDetail(detail.patient.id)}
                  title="Muat ulang data terbaru pasien"
                >
                  <RefreshCw size={14} /> Refresh
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleExportExcel(detail.patient.id)}
                >
                  <FileSpreadsheet size={14} /> Export Excel Pasien (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => setDetail(null)}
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
            </div>

            {modalError && <div className="alert-error">{modalError}</div>}
            {modalNotice && <div className="alert-success">{modalNotice}</div>}

            <div className="segmented" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={detailTab === 'profile' ? 'active' : ''}
                onClick={() => setDetailTab('profile')}
              >
                1. Profil & Pengobatan
              </button>
              <button
                type="button"
                className={detailTab === 'oat_logs' ? 'active' : ''}
                onClick={() => setDetailTab('oat_logs')}
              >
                2. Log Obat OAT ({detail.medicationLogs.length})
              </button>
            </div>

            {/* TAB 1: KONTROL PROFIL, JADWAL PENGINGAT & PENGOBATAN PASIEN */}
            {detailTab === 'profile' && (
              <div>
                <div
                  style={{
                    display: 'flex',
                    gap: 16,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: 16,
                    padding: 14,
                    marginBottom: 16,
                  }}
                >
                  <AdherenceRing percentage={detail.adherence.percentage} size={94} stroke={9} />
                  <div style={{ fontSize: '0.85rem', lineHeight: 1.6 }}>
                    <div>
                      <strong>Status Kepatuhan:</strong>{' '}
                      <span className={`badge badge-${detail.adherence.statusLevel}`}>
                        {detail.adherence.statusLabel}
                      </span>
                    </div>
                    <div>
                      <strong>Hari Pengobatan:</strong> Hari ke-{detail.adherence.elapsedDays} /{' '}
                      {detail.adherence.totalTargetDays} (Mulai:{' '}
                      {detail.patient.treatment_start_date || '-'})
                    </div>
                    <div>
                      <strong>Progres Hari:</strong> {detail.adherence.takenCount} diminum dari{' '}
                      {detail.adherence.trackedDays} hari berjalan (Streak {detail.adherence.streak}{' '}
                      hr)
                    </div>
                    <div>
                      <strong>Status Hari Ini:</strong>{' '}
                      {detail.patient.completed_at
                        ? 'Selesai'
                        : detail.adherence.takenToday
                          ? 'Sudah Minum Obat'
                          : 'Belum Tercatat Minum'}
                    </div>
                  </div>
                </div>
                {detail.needsActivation && (
                  <button className="btn btn-outline" onClick={() => patientAction(false)}>
                    Buat kode aktivasi
                  </button>
                )}
                {!detail.patient.completed_at && (
                  <>
                    {' '}
                    <form onSubmit={handleSavePatientProfile}>
                      <div className="page-grid-2">
                        <div className="field">
                          <label>Nama Lengkap Pasien</label>
                          <input
                            className="input"
                            value={profileForm.full_name}
                            onChange={(e) =>
                              setProfileForm({ ...profileForm, full_name: e.target.value })
                            }
                            required
                          />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                          <div className="field">
                            <label>Tanggal Lahir</label>
                            <input
                              type="date"
                              className="input"
                              value={profileForm.birth_date}
                              onChange={(e) =>
                                setProfileForm({ ...profileForm, birth_date: e.target.value })
                              }
                              required
                            />
                          </div>

                          <div className="field">
                            <label>No. HP / Telepon</label>
                            <input
                              className="input"
                              placeholder="08xxxxxxxxxx"
                              value={profileForm.phone}
                              onChange={(e) =>
                                setProfileForm({ ...profileForm, phone: e.target.value })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      <div className="page-grid-2">
                        <label className="field">
                          Hari pengobatan ke-
                          <input
                            className="input"
                            type="number"
                            min="1"
                            max="100000"
                            required
                            value={profileForm.treatment_day}
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw === '') {
                                setProfileForm((prev) => ({ ...prev, treatment_day: '' }));
                                return;
                              }
                              const n = Number(raw);
                              if (Number.isInteger(n) && n >= 1 && n <= 100000) {
                                setProfileForm((prev) => ({
                                  ...prev,
                                  treatment_day: raw,
                                  treatment_start_date: startFromDay(n),
                                }));
                              } else {
                                setProfileForm((prev) => ({ ...prev, treatment_day: raw }));
                              }
                            }}
                          />
                        </label>
                        <div className="field">
                          <label>Jam Pengingat Pasien</label>
                          <input
                            type="time"
                            className="input"
                            value={profileForm.reminder_time}
                            onChange={(e) =>
                              setProfileForm({ ...profileForm, reminder_time: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="page-grid-2">
                        <div className="field">
                          <label>Tanggal Mulai Pengobatan OAT</label>
                          <input
                            type="date"
                            max={getTodayIso()}
                            className="input"
                            value={profileForm.treatment_start_date}
                            onChange={(e) => {
                              const val = e.target.value;
                              setProfileForm((prev) => ({
                                ...prev,
                                treatment_start_date: val,
                                treatment_day: elapsed(val),
                              }));
                            }}
                          />
                        </div>

                        <div className="field">
                          <label>Total Target Durasi Pengobatan (Hari)</label>
                          <input
                            type="number"
                            min="30"
                            max="720"
                            className="input"
                            value={profileForm.total_target_days}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                total_target_days: e.target.value,
                              })
                            }
                          />
                        </div>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                          marginTop: 8,
                        }}
                      >
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          style={{ borderColor: '#fecdd3', color: '#e11d48' }}
                          onClick={handleDeletePatient}
                        >
                          <Trash2 size={14} /> Hapus Data Pasien Ini
                        </button>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          style={{ width: 'auto' }}
                          disabled={savingProfile}
                        >
                          {savingProfile ? 'Menyimpan...' : 'Simpan Perubahan Kontrol Pasien'}
                        </button>
                      </div>
                    </form>
                    <button
                      className="btn btn-outline"
                      style={{ marginTop: 14 }}
                      onClick={() => patientAction(true)}
                    >
                      Selesaikan Pengobatan
                    </button>
                  </>
                )}{' '}
              </div>
            )}

            {/* TAB 2: KONTROL AKTIVITAS LOG MINUM OBAT OAT */}
            {detailTab === 'oat_logs' && (
              <div>
                {!detail.patient.completed_at && (
                  <form
                    onSubmit={handleAddOatLog}
                    style={{
                      background: '#f8fafc',
                      border: '1px solid #c5e6dd',
                      borderRadius: 14,
                      padding: 14,
                      marginBottom: 16,
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', marginBottom: 10 }}>
                      Tambah / Verifikasi Manual Log Minum Obat OAT
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        gap: 10,
                        flexWrap: 'wrap',
                        alignItems: 'flex-end',
                      }}
                    >
                      <div className="field" style={{ marginBottom: 0, flex: '0 1 180px' }}>
                        <label>Tanggal Minum</label>
                        <input
                          type="date"
                          className="input"
                          style={{ background: '#ffffff' }}
                          value={newOatDate}
                          onChange={(e) => setNewOatDate(e.target.value)}
                          required
                        />
                      </div>
                      <div className="field" style={{ marginBottom: 0, flex: '1 1 240px' }}>
                        <label>Catatan Perawat / Kondisi</label>
                        <input
                          className="input"
                          style={{ background: '#ffffff' }}
                          placeholder="Mis. diverifikasi perawat saat kontrol klinik"
                          value={newOatNotes}
                          onChange={(e) => setNewOatNotes(e.target.value)}
                        />
                      </div>
                      <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ width: 'auto', padding: '11px 16px' }}
                        disabled={savingOatLog}
                      >
                        <Pill size={16} /> {savingOatLog ? '...' : 'Simpan Log OAT'}
                      </button>
                    </div>
                  </form>
                )}
                <h3 style={{ fontSize: '0.96rem', margin: '0 0 10px' }}>
                  Daftar Seluruh Riwayat Minum Obat OAT ({detail.medicationLogs.length} hari)
                </h3>
                {detail.medicationLogs.length === 0 ? (
                  <p className="muted">Belum ada catatan minum obat OAT.</p>
                ) : (
                  <div className="table-responsive">
                    <table className="patient-table">
                      <thead>
                        <tr>
                          <th>Tanggal Minum</th>
                          <th>Waktu Tercatat</th>
                          <th>Catatan</th>
                          <th>Bukti dan aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.medicationLogs.map((log) => (
                          <tr key={log.id}>
                            <td style={{ fontWeight: 700 }}>{log.log_date}</td>
                            <td className="muted" style={{ fontSize: '0.8rem' }}>
                              {log.taken_at
                                ? new Date(log.taken_at).toLocaleString('id-ID', {
                                    timeZone: 'Asia/Jakarta',
                                  }) + ' WIB'
                                : '-'}
                            </td>
                            <td>{log.notes || '-'}</td>
                            <td>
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
                                '—'
                              )}{' '}
                              {!detail.patient.completed_at && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  style={{ borderColor: '#fecdd3', color: '#e11d48' }}
                                  onClick={() => handleDeleteOatLog(log)}
                                >
                                  <Trash2 size={13} /> Hapus
                                </button>
                              )}{' '}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {viewingPhoto && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Foto bukti minum obat pasien"
          onClick={() => setViewingPhoto(null)}
        >
          <div className="modal-card" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 10,
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: '1rem' }}>
                  Bukti Selfie: {detail?.patient?.full_name || 'Pasien'}
                </div>
                <div className="muted" style={{ fontSize: '0.8rem' }}>
                  {viewingPhoto.log_date}
                  {viewingPhoto.taken_at
                    ? ' · ' +
                      new Date(viewingPhoto.taken_at).toLocaleString('id-ID', {
                        timeZone: 'Asia/Jakarta',
                      }) +
                      ' WIB'
                    : ''}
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
              style={{ width: '100%', maxHeight: '62vh', objectFit: 'contain', borderRadius: 12 }}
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
