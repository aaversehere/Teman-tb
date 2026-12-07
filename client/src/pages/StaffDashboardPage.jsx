import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  LogOut,
  Pencil,
  Pill,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  ShieldPlus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api, downloadExcelReport } from '../api/client.js';
import AdherenceRing from '../components/AdherenceRing.jsx';
import {
  formatEligibilityStatus,
  formatScreeningResult,
  formatScreeningStatus,
  formatTreatmentStatus,
} from './TptPage.jsx';

const RELATION_OPTIONS = [
  'Ibu',
  'Ayah',
  'Suami',
  'Istri',
  'Anak',
  'Adik',
  'Kakak',
  'Kakek / Nenek',
  'Kerabat Serumah',
];

const REGIMEN_PRESETS = [
  {
    value: '3HR (Harian - 3 Bulan)',
    frequency: 'daily',
    schedule: 'Setiap hari pukul 07:00 WIB',
    days: 89,
  },
  {
    value: '3HP (Mingguan - 3 Bulan)',
    frequency: 'weekly',
    schedule: '1x seminggu setiap Senin pukul 07:00 WIB',
    days: 89,
  },
  {
    value: '6H (Harian - 6 Bulan)',
    frequency: 'daily',
    schedule: 'Setiap hari pukul 07:00 WIB',
    days: 179,
  },
];

function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIso(dateStr, days) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  const ry = dt.getFullYear();
  const rm = String(dt.getMonth() + 1).padStart(2, '0');
  const rd = String(dt.getDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

function createInitialTptForm(member = null) {
  const today = getTodayIso();
  if (!member) {
    return {
      full_name: '',
      relationship: 'Ibu',
      age: '',
      screening_status: 'sudah_diperiksa',
      screening_date: today,
      screening_result: 'memenuhi_syarat',
      tpt_eligibility_status: 'mendapatkan_tpt',
      regimen: '3HR (Harian - 3 Bulan)',
      schedule_frequency: 'daily',
      schedule_detail: 'Setiap hari pukul 07:00 WIB',
      treatment_start_date: today,
      treatment_target_end_date: addDaysIso(today, 89),
      treatment_status: 'sedang_berjalan',
      staff_notes: '',
    };
  }

  const start = member.treatment_start_date || today;
  return {
    full_name: member.full_name || '',
    relationship: member.relationship || 'Ibu',
    age: member.age !== null && member.age !== undefined ? String(member.age) : '',
    screening_status: member.screening_status || 'belum_diperiksa',
    screening_date: member.screening_date || today,
    screening_result: member.screening_result || 'belum_ada_hasil',
    tpt_eligibility_status: member.tpt_eligibility_status || 'belum_ditentukan',
    regimen: member.regimen || '3HR (Harian - 3 Bulan)',
    schedule_frequency: member.schedule_frequency || 'daily',
    schedule_detail: member.schedule_detail || 'Setiap hari pukul 07:00 WIB',
    treatment_start_date: start,
    treatment_target_end_date: member.treatment_target_end_date || addDaysIso(start, 89),
    treatment_status: member.treatment_status || 'belum_dimulai',
    staff_notes: member.staff_notes || '',
  };
}

function createProfileControlForm(patient) {
  return {
    full_name: patient?.full_name || '',
    birth_date: patient?.birth_date || '',
    phone: patient?.phone || '',
    clinic_id: patient?.clinic_id || 1,
    treatment_phase: patient?.treatment_phase || 'intensif',
    treatment_start_date: patient?.treatment_start_date || getTodayIso(),
    total_target_days: patient?.total_target_days || 180,
    reminder_time: patient?.reminder_time || '07:00',
  };
}

export default function StaffDashboardPage({ staffUser, onLogout }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [clinics, setClinics] = useState([]);
  const [summary, setSummary] = useState({
    totalPatients: 0,
    avgAdherence: 0,
    atRiskCount: 0,
    missedTodayCount: 0,
    totalFamilyContacts: 0,
    unscreenedContacts: 0,
    activeTptMembers: 0,
    urgentPatientsCount: 0,
  });
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [globalError, setGlobalError] = useState('');

  // Active patient full-control modal state
  const [detail, setDetail] = useState(null);
  const [detailTab, setDetailTab] = useState('profile'); // profile | oat_logs | symptoms_consult | tpt
  const [modalNotice, setModalNotice] = useState('');
  const [modalError, setModalError] = useState('');

  // Tab 1: Profile & Treatment control form
  const [profileForm, setProfileForm] = useState(() => createProfileControlForm(null));
  const [savingProfile, setSavingProfile] = useState(false);

  // Tab 2: Manual OAT Medication Log form
  const [newOatDate, setNewOatDate] = useState(() => getTodayIso());
  const [newOatNotes, setNewOatNotes] = useState('');
  const [savingOatLog, setSavingOatLog] = useState(false);

  // Tab 3: Nurse Symptom Observation form
  const [showNurseSymptomForm, setShowNurseSymptomForm] = useState(false);
  const [nurseSym, setNurseSym] = useState({
    log_date: getTodayIso(),
    cough_status: 'Berkurang',
    fever_status: 'Tidak demam',
    weight_kg: '',
    side_effects: 'Tidak ada',
    notes: '',
  });
  const [savingSymptom, setSavingSymptom] = useState(false);
  const [nurseReplyText, setNurseReplyText] = useState('');
  const [sendingNurseReply, setSendingNurseReply] = useState(false);

  // Tab 4: Staff TPT management form
  const [tptEditor, setTptEditor] = useState(null); // { mode: 'add' | 'edit', memberId?: number }
  const [tptForm, setTptForm] = useState(() => createInitialTptForm());
  const [savingTpt, setSavingTpt] = useState(false);
  const [tptDoseDateByMember, setTptDoseDateByMember] = useState({});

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
    [search, filter]
  );

  useEffect(() => {
    api
      .getClinics()
      .then((d) => setClinics(d.clinics || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPatients(false);
  }, [loadPatients]);

  // Auto-sync every 15 seconds so newly submitted patient data appears automatically in Nurse Panel
  useEffect(() => {
    const interval = setInterval(() => {
      loadPatients(true);
    }, 15000);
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
    const snap = await api.getStaffPatientDetail(patientId);
    setDetail(snap);
    setProfileForm(createProfileControlForm(snap.patient));
    setDetailTab(initialTab);
    setTptEditor(null);
    setShowNurseSymptomForm(false);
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
    try {
      const updated = await api.updateStaffPatient(detail.patient.id, {
        ...profileForm,
        clinic_id: Number(profileForm.clinic_id),
        total_target_days: Number(profileForm.total_target_days),
      });
      setDetail(updated);
      setProfileForm(createProfileControlForm(updated.patient));
      setModalNotice('Pengaturan profil, fase, target durasi, & jam pengingat pasien berhasil disimpan.');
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
      `Hapus permanen data pasien "${detail.patient.full_name}" beserta seluruh riwayat minum obat, gejala, konsultasi, dan TPT keluarga?`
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
      setDetail(updated);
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
    if (!window.confirm(`Hapus catatan minum obat tanggal ${log.log_date}?`)) return;
    try {
      const updated = await api.staffDeleteMedicationLog(log.id);
      setDetail(updated);
      setModalNotice(`Catatan minum obat tanggal ${log.log_date} telah dihapus.`);
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    }
  }

  // Tab 3 Handlers: Symptoms & AI Consultations
  async function handleAddNurseSymptom(e) {
    e.preventDefault();
    if (!detail) return;
    setSavingSymptom(true);
    setModalError('');
    setModalNotice('');
    try {
      const updated = await api.staffAddSymptomLog(detail.patient.id, nurseSym);
      setDetail(updated);
      setShowNurseSymptomForm(false);
      setNurseSym({
        log_date: getTodayIso(),
        cough_status: 'Berkurang',
        fever_status: 'Tidak demam',
        weight_kg: '',
        side_effects: 'Tidak ada',
        notes: '',
      });
      setModalNotice('Catatan pemantauan klinis gejala berhasil ditambahkan.');
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSavingSymptom(false);
    }
  }

  async function handleDeleteSymptom(sym) {
    if (!window.confirm(`Hapus catatan gejala tanggal ${sym.log_date}?`)) return;
    try {
      const updated = await api.staffDeleteSymptomLog(sym.id);
      setDetail(updated);
      setModalNotice('Catatan gejala berhasil dihapus.');
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    }
  }

  async function handleSendNurseReply(e) {
    e.preventDefault();
    if (!detail || !nurseReplyText.trim()) return;
    setSendingNurseReply(true);
    setModalError('');
    setModalNotice('');
    try {
      const updated = await api.staffSendConsultationNote(detail.patient.id, {
        message: nurseReplyText.trim(),
        staff_name: staffUser.full_name,
        urgency: 'normal',
      });
      setDetail(updated);
      setNurseReplyText('');
      setModalNotice('Arahan tindak lanjut perawat berhasil dikirim ke ruang Chatbot AI pasien.');
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSendingNurseReply(false);
    }
  }

  async function handleClearConsultations() {
    if (!detail) return;
    if (!window.confirm('Bersihkan seluruh riwayat percakapan Chatbot AI pasien ini?')) return;
    try {
      const updated = await api.staffClearConsultations(detail.patient.id);
      setDetail(updated);
      setModalNotice('Riwayat percakapan Chatbot AI pasien telah dibersihkan.');
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    }
  }

  // Tab 4 Handlers: TPT Family Members & TPT Medication Logs
  function startAddTptMember() {
    setModalError('');
    setModalNotice('');
    setTptForm(createInitialTptForm(null));
    setTptEditor({ mode: 'add' });
  }

  function startEditTptMember(member) {
    setModalError('');
    setModalNotice('');
    setTptForm(createInitialTptForm(member));
    setTptEditor({ mode: 'edit', memberId: member.id });
  }

  function handleScreeningStatusChange(nextStatus) {
    if (nextStatus === 'belum_diperiksa') {
      setTptForm((prev) => ({
        ...prev,
        screening_status: 'belum_diperiksa',
        screening_result: 'belum_ada_hasil',
        tpt_eligibility_status: 'belum_ditentukan',
        treatment_status: 'belum_dimulai',
      }));
    } else {
      setTptForm((prev) => ({
        ...prev,
        screening_status: 'sudah_diperiksa',
        screening_date: prev.screening_date || getTodayIso(),
        screening_result:
          prev.screening_result === 'belum_ada_hasil' ? 'memenuhi_syarat' : prev.screening_result,
      }));
    }
  }

  function handleScreeningResultChange(nextResult) {
    if (nextResult === 'tidak_memenuhi_syarat') {
      setTptForm((prev) => ({
        ...prev,
        screening_result: nextResult,
        tpt_eligibility_status: 'tidak_mendapatkan_tpt',
        treatment_status: 'belum_dimulai',
      }));
    } else if (nextResult === 'memenuhi_syarat') {
      setTptForm((prev) => ({
        ...prev,
        screening_result: nextResult,
        tpt_eligibility_status:
          prev.tpt_eligibility_status === 'belum_ditentukan'
            ? 'mendapatkan_tpt'
            : prev.tpt_eligibility_status,
      }));
    } else {
      setTptForm((prev) => ({
        ...prev,
        screening_result: nextResult,
        tpt_eligibility_status: 'belum_ditentukan',
      }));
    }
  }

  function handleRegimenPresetChange(regimenValue) {
    const preset = REGIMEN_PRESETS.find((r) => r.value === regimenValue);
    if (preset) {
      const start = tptForm.treatment_start_date || getTodayIso();
      setTptForm((prev) => ({
        ...prev,
        regimen: preset.value,
        schedule_frequency: preset.frequency,
        schedule_detail: preset.schedule,
        treatment_start_date: start,
        treatment_target_end_date: addDaysIso(start, preset.days),
      }));
    } else {
      setTptForm((prev) => ({ ...prev, regimen: regimenValue }));
    }
  }

  async function handleSaveStaffTpt(e) {
    e.preventDefault();
    if (!detail) return;
    setSavingTpt(true);
    setModalError('');
    setModalNotice('');
    try {
      const payload = {
        ...tptForm,
        age: tptForm.age !== '' ? Number(tptForm.age) : null,
      };
      let updatedSnapshot;
      if (tptEditor.mode === 'edit' && tptEditor.memberId) {
        updatedSnapshot = await api.staffUpdateTptMember(tptEditor.memberId, payload);
        setModalNotice('Hasil pemeriksaan & pengaturan TPT anggota keluarga berhasil diperbarui.');
      } else {
        updatedSnapshot = await api.staffAddTptMember(detail.patient.id, payload);
        setModalNotice('Data anggota keluarga & pemeriksaan TPT berhasil ditambahkan.');
      }
      setDetail(updatedSnapshot);
      setTptEditor(null);
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSavingTpt(false);
    }
  }

  async function handleDeleteStaffTpt(member) {
    if (!window.confirm(`Hapus data anggota keluarga "${member.full_name}"?`)) return;
    try {
      const updatedSnapshot = await api.staffDeleteTptMember(member.id);
      setDetail(updatedSnapshot);
      if (tptEditor?.memberId === member.id) {
        setTptEditor(null);
      }
      setModalNotice(`Data "${member.full_name}" telah dihapus.`);
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    }
  }

  async function handleNurseAddTptLog(member) {
    const chosenDate = tptDoseDateByMember[member.id] || getTodayIso();
    try {
      const updated = await api.staffAddTptMedicationLog(member.id, {
        log_date: chosenDate,
        notes: 'Diverifikasi oleh Perawat',
      });
      setDetail(updated);
      setModalNotice(
        `Konfirmasi minum TPT untuk ${member.full_name} tanggal ${chosenDate} dicatat.`
      );
      await loadPatients(true);
    } catch (err) {
      setModalError(err.message);
    }
  }

  async function handleNurseDeleteTptLog(logId) {
    try {
      const updated = await api.staffDeleteTptMedicationLog(logId);
      setDetail(updated);
      setModalNotice('Log minum obat TPT berhasil dihapus.');
      await loadPatients(true);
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
                Perawat Aktif: <strong>{staffUser.full_name}</strong> · {staffUser.email}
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

      {/* KPI Summary (All Patient & TPT Activities) */}
      <div className="kpi-grid" style={{ marginBottom: 18 }}>
        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>Total Pasien TB</div>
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
          <div className="muted" style={{ fontSize: '0.78rem' }}>Rata-rata Kepatuhan OAT</div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: 4, color: '#059669' }}>
            {summary.avgAdherence}%
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>Belum Minum OAT Hari Ini</div>
          <div style={{ fontSize: '1.55rem', fontWeight: 800, marginTop: 4, color: '#d97706' }}>
            {summary.missedTodayCount}
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>Kepatuhan &lt; 80% / Tanda Bahaya</div>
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
            {summary.urgentPatientsCount > 0 && (
              <span className="badge badge-danger" style={{ marginLeft: 4 }}>
                {summary.urgentPatientsCount} Darurat
              </span>
            )}
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>Kontak Keluarga Serumah</div>
          <div
            style={{
              fontSize: '1.55rem',
              fontWeight: 800,
              marginTop: 4,
              color: '#0f172a',
              display: 'flex',
              alignItems: 'baseline',
              gap: 6,
            }}
          >
            <span>{summary.totalFamilyContacts}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#d97706' }}>
              ({summary.unscreenedContacts} blm periksa)
            </span>
          </div>
        </div>

        <div className="card">
          <div className="muted" style={{ fontSize: '0.78rem' }}>Keluarga Penerima TPT</div>
          <div
            style={{
              fontSize: '1.55rem',
              fontWeight: 800,
              marginTop: 4,
              color: '#167D78',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <ShieldPlus size={20} /> {summary.activeTptMembers}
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
              { id: 'urgent_alert', label: 'Keluhan Darurat' },
              { id: 'tpt_pending', label: 'Keluarga Belum Diperiksa' },
              { id: 'tpt_active', label: 'Keluarga Penerima TPT' },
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
              Monitoring & Kontrol Penuh Aktivitas Pasien
            </h2>
            <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
              Seluruh aktivitas yang diisi pasien pada Panel Pasien (pengingat, minum obat OAT,
              gejala, konsultasi AI, dan TPT keluarga) otomatis terhubung ke tabel ini.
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
                  <th>Fase, Faskes & Pengingat</th>
                  <th>Kepatuhan OAT</th>
                  <th>Gejala & Konsultasi</th>
                  <th>TPT Keluarga</th>
                  <th>Kontrol Perawat</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => {
                  const tptSum = p.tptSummary || {
                    totalMembers: 0,
                    unscreenedCount: 0,
                    receivingTptCount: 0,
                  };
                  return (
                    <tr key={p.id}>
                      <td>
                        <div style={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span>{p.full_name}</span>
                          {p.urgentAlert && (
                            <span className="badge badge-danger">Tanda Bahaya</span>
                          )}
                        </div>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          Lahir: {p.birth_date || '-'}
                          {p.phone ? ` · ${p.phone}` : ''}
                        </div>
                      </td>

                      <td>
                        <span className="badge badge-teal">
                          {p.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif'}
                        </span>
                        <div className="muted" style={{ fontSize: '0.76rem', marginTop: 4 }}>
                          {p.clinic_name || 'Puskesmas'} · Pengingat {p.reminder_time || '07:00'} WIB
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
                        <div style={{ marginTop: 5 }}>
                          {p.adherence.takenToday ? (
                            <span className="badge badge-excellent">
                              <CheckCircle2 size={12} /> Hari Ini Sudah Minum
                            </span>
                          ) : (
                            <span className="badge badge-good">Hari Ini Belum Minum</span>
                          )}
                        </div>
                      </td>

                      <td>
                        <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                          {p.symptomCount || 0} gejala · {p.userConsultCount || 0} chat AI
                        </div>
                        {p.latestSymptom ? (
                          <div className="muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>
                            Terakhir ({p.latestSymptom.log_date}): {p.latestSymptom.cough_status},{' '}
                            {p.latestSymptom.side_effects}
                          </div>
                        ) : (
                          <div className="muted" style={{ fontSize: '0.75rem', marginTop: 2 }}>
                            Belum ada keluhan
                          </div>
                        )}
                      </td>

                      <td>
                        {tptSum.totalMembers === 0 ? (
                          <span className="badge badge-neutral">0 anggota</span>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                              {tptSum.totalMembers} keluarga serumah
                            </span>
                            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                              {tptSum.unscreenedCount > 0 && (
                                <span className="badge badge-good">
                                  {tptSum.unscreenedCount} blm periksa
                                </span>
                              )}
                              {tptSum.receivingTptCount > 0 && (
                                <span className="badge badge-teal">
                                  {tptSum.receivingTptCount} dapat TPT
                                </span>
                              )}
                            </div>
                          </div>
                        )}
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
                            onClick={() => openDetail(p.id, 'tpt')}
                          >
                            <ShieldPlus size={13} /> TPT
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => openDetail(p.id, 'symptoms_consult')}
                            title="Pantau & balas percakapan Chatbot AI pasien"
                          >
                            <Bot size={13} /> Chat AI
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

      {/* =====================================================================
          MODAL KONTROL PENUH PERAWAT (4 TAB AKTIVITAS PASIEN)
          ===================================================================== */}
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

            <div className="segmented-4" style={{ marginBottom: 16 }}>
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
              <button
                type="button"
                className={detailTab === 'symptoms_consult' ? 'active' : ''}
                onClick={() => setDetailTab('symptoms_consult')}
              >
                3. Gejala & Chatbot AI ({detail.symptomLogs.length})
              </button>
              <button
                type="button"
                className={detailTab === 'tpt' ? 'active' : ''}
                onClick={() => setDetailTab('tpt')}
              >
                4. TPT Keluarga ({(detail.tptMembers || []).length})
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
                      <strong>Progres Hari:</strong> {detail.adherence.takenCount} diminum dari{' '}
                      {detail.adherence.elapsedDays} hari berjalan (Target{' '}
                      {detail.adherence.totalTargetDays} hari · Streak {detail.adherence.streak} hr)
                    </div>
                    <div>
                      <strong>Status Hari Ini:</strong>{' '}
                      {detail.adherence.takenToday ? 'Sudah Minum Obat' : 'Belum Tercatat Minum'}
                    </div>
                  </div>
                </div>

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
                    <div className="field">
                      <label>Fasilitas Kesehatan Pendamping</label>
                      <select
                        className="select"
                        value={profileForm.clinic_id}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, clinic_id: Number(e.target.value) })
                        }
                      >
                        {clinics.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div className="field">
                        <label>Fase Pengobatan OAT</label>
                        <select
                          className="select"
                          value={profileForm.treatment_phase}
                          onChange={(e) =>
                            setProfileForm({ ...profileForm, treatment_phase: e.target.value })
                          }
                        >
                          <option value="intensif">Fase Intensif (2 Bulan)</option>
                          <option value="lanjutan">Fase Lanjutan (4 Bulan)</option>
                        </select>
                      </div>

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
                  </div>

                  <div className="page-grid-2">
                    <div className="field">
                      <label>Tanggal Mulai Pengobatan OAT</label>
                      <input
                        type="date"
                        className="input"
                        value={profileForm.treatment_start_date}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            treatment_start_date: e.target.value,
                          })
                        }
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
              </div>
            )}

            {/* TAB 2: KONTROL AKTIVITAS LOG MINUM OBAT OAT */}
            {detailTab === 'oat_logs' && (
              <div>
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
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.medicationLogs.map((log) => (
                          <tr key={log.id}>
                            <td style={{ fontWeight: 700 }}>{log.log_date}</td>
                            <td className="muted" style={{ fontSize: '0.8rem' }}>
                              {log.taken_at ? new Date(log.taken_at).toLocaleString('id-ID') : '-'}
                            </td>
                            <td>{log.notes || '-'}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ borderColor: '#fecdd3', color: '#e11d48' }}
                                onClick={() => handleDeleteOatLog(log)}
                              >
                                <Trash2 size={13} /> Hapus
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: KONTROL GEJALA KLINIS & RIWAYAT KONSULTASI AI PASIEN */}
            {detailTab === 'symptoms_consult' && (
              <div className="page-grid-2">
                {/* Left: Symptoms */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                    }}
                  >
                    <h3 style={{ margin: 0, fontSize: '0.96rem' }}>
                      Laporan Gejala & Berat Badan ({detail.symptomLogs.length})
                    </h3>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setShowNurseSymptomForm((v) => !v)}
                    >
                      <Plus size={14} /> {showNurseSymptomForm ? 'Tutup' : 'Input Observasi'}
                    </button>
                  </div>

                  {showNurseSymptomForm && (
                    <form
                      onSubmit={handleAddNurseSymptom}
                      style={{
                        background: '#f8fafc',
                        border: '1px solid #c5e6dd',
                        borderRadius: 14,
                        padding: 12,
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div className="field">
                          <label>Tanggal</label>
                          <input
                            type="date"
                            className="input"
                            value={nurseSym.log_date}
                            onChange={(e) =>
                              setNurseSym({ ...nurseSym, log_date: e.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label>Berat Badan (kg)</label>
                          <input
                            type="number"
                            step="0.1"
                            className="input"
                            placeholder="55.0"
                            value={nurseSym.weight_kg}
                            onChange={(e) =>
                              setNurseSym({ ...nurseSym, weight_kg: e.target.value })
                            }
                          />
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <div className="field">
                          <label>Batuk</label>
                          <select
                            className="select"
                            value={nurseSym.cough_status}
                            onChange={(e) =>
                              setNurseSym({ ...nurseSym, cough_status: e.target.value })
                            }
                          >
                            <option value="Tidak batuk">Tidak batuk</option>
                            <option value="Berkurang">Berkurang</option>
                            <option value="Masih batuk">Masih batuk</option>
                            <option value="Batuk berdarah">Batuk berdarah</option>
                          </select>
                        </div>
                        <div className="field">
                          <label>Demam</label>
                          <select
                            className="select"
                            value={nurseSym.fever_status}
                            onChange={(e) =>
                              setNurseSym({ ...nurseSym, fever_status: e.target.value })
                            }
                          >
                            <option value="Tidak demam">Tidak demam</option>
                            <option value="Meriang malam hari">Meriang malam hari</option>
                            <option value="Demam tinggi">Demam tinggi</option>
                          </select>
                        </div>
                      </div>
                      <div className="field">
                        <label>Efek Samping & Catatan Perawat</label>
                        <input
                          className="input"
                          placeholder="Catatan hasil kontrol klinis..."
                          value={nurseSym.notes}
                          onChange={(e) => setNurseSym({ ...nurseSym, notes: e.target.value })}
                        />
                      </div>
                      <button type="submit" className="btn btn-primary btn-sm" disabled={savingSymptom}>
                        Simpan Observasi
                      </button>
                    </form>
                  )}

                  {detail.symptomLogs.length === 0 ? (
                    <p className="muted">Belum ada catatan gejala dari pasien ini.</p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 380, overflowY: 'auto' }}>
                      {detail.symptomLogs.map((s) => (
                        <div
                          key={s.id}
                          style={{
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            padding: 10,
                            borderRadius: 12,
                            fontSize: '0.82rem',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong>
                              {s.log_date}
                              {s.weight_kg ? ` · BB: ${s.weight_kg} kg` : ''}
                            </strong>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ padding: '3px 7px', borderColor: '#fecdd3', color: '#e11d48' }}
                              onClick={() => handleDeleteSymptom(s)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                          <div style={{ marginTop: 4 }}>
                            Batuk: <strong>{s.cough_status}</strong> · Demam:{' '}
                            <strong>{s.fever_status}</strong>
                          </div>
                          <div>Efek samping: {s.side_effects}</div>
                          {s.notes && <div className="muted" style={{ marginTop: 2 }}>“{s.notes}”</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Right: Patient AI Chatbot History & Nurse Follow-up Note */}
                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginBottom: 10,
                    }}
                  >
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '0.96rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <Bot size={17} color="#167D78" /> Riwayat Konsultasi Chatbot AI (
                      {(detail.aiConsultations || []).length})
                    </h3>
                    {(detail.aiConsultations || []).length > 0 && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ borderColor: '#fecdd3', color: '#e11d48' }}
                        onClick={handleClearConsultations}
                      >
                        Bersihkan Chat
                      </button>
                    )}
                  </div>

                  {!detail.aiConsultations || detail.aiConsultations.length === 0 ? (
                    <p className="muted">
                      Pasien belum mengajukan pertanyaan di menu Konsultasi Chatbot AI.
                    </p>
                  ) : (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        maxHeight: 330,
                        overflowY: 'auto',
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        borderRadius: 12,
                        padding: 10,
                      }}
                    >
                      {detail.aiConsultations.map((msg) => {
                        const senderTitle =
                          msg.sender === 'user'
                            ? 'Pasien'
                            : msg.sender === 'staff'
                            ? 'Arahan Perawat'
                            : 'Chatbot AI Teman TB';
                        return (
                          <div
                            key={msg.id}
                            style={{
                              padding: '8px 10px',
                              borderRadius: 10,
                              background:
                                msg.sender === 'user'
                                  ? '#DDF3ED'
                                  : msg.sender === 'staff'
                                  ? '#eff6ff'
                                  : msg.urgency === 'urgent'
                                  ? '#fff1f2'
                                  : '#ffffff',
                              border:
                                msg.urgency === 'urgent'
                                  ? '1px solid #e11d48'
                                  : msg.sender === 'staff'
                                  ? '1px solid #93c5fd'
                                  : '1px solid #e2e8f0',
                              fontSize: '0.8rem',
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                fontWeight: 700,
                                marginBottom: 3,
                              }}
                            >
                              <span>{senderTitle}</span>
                              {msg.urgency === 'urgent' && (
                                <span className="badge badge-danger">DARURAT</span>
                              )}
                            </div>
                            <div style={{ whiteSpace: 'pre-line', lineHeight: 1.45 }}>
                              {msg.message}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <form
                    onSubmit={handleSendNurseReply}
                    style={{
                      display: 'flex',
                      gap: 8,
                      marginTop: 10,
                    }}
                  >
                    <input
                      className="input"
                      style={{ fontSize: '0.82rem', padding: '9px 11px' }}
                      placeholder="Kirim arahan tindak lanjut ke ruang Chatbot AI pasien..."
                      value={nurseReplyText}
                      onChange={(e) => setNurseReplyText(e.target.value)}
                      disabled={sendingNurseReply}
                    />
                    <button
                      type="submit"
                      className="btn btn-primary btn-sm"
                      style={{ width: 'auto', padding: '0 14px' }}
                      disabled={sendingNurseReply || !nurseReplyText.trim()}
                    >
                      <Send size={14} /> {sendingNurseReply ? '...' : 'Kirim'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* TAB 4: KONTROL PEMERIKSAAN & PENGOBATAN TPT ANGGOTA KELUARGA */}
            {detailTab === 'tpt' && (
              <div>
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
                    <h3 style={{ margin: 0, fontSize: '1rem' }}>
                      Kontrol Pemeriksaan & Pengobatan TPT Anggota Keluarga
                    </h3>
                    <div className="muted" style={{ fontSize: '0.8rem' }}>
                      Kelola anggota keluarga yang diinput pasien, tentukan hasil pemeriksaan,
                      pemberian TPT, jadwal regimen, serta kontrol riwayat minum obat TPT.
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ width: 'auto' }}
                    onClick={startAddTptMember}
                  >
                    <Plus size={15} /> Input Anggota Keluarga
                  </button>
                </div>

                {tptEditor && (
                  <form
                    onSubmit={handleSaveStaffTpt}
                    style={{
                      background: '#f8fafc',
                      border: '1.5px solid #42B8A5',
                      borderRadius: 16,
                      padding: 16,
                      marginBottom: 16,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 12,
                      }}
                    >
                      <strong style={{ color: '#167D78', fontSize: '0.95rem' }}>
                        {tptEditor.mode === 'edit'
                          ? 'Perbarui Pemeriksaan & Pengobatan TPT'
                          : 'Input Anggota Keluarga & Pemeriksaan TPT'}
                      </strong>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setTptEditor(null)}
                      >
                        Tutup Form
                      </button>
                    </div>

                    <div className="page-grid-2">
                      <div className="field">
                        <label>Nama Anggota Keluarga</label>
                        <input
                          className="input"
                          style={{ background: '#ffffff' }}
                          placeholder="Nama lengkap anggota keluarga"
                          value={tptForm.full_name}
                          onChange={(e) => setTptForm({ ...tptForm, full_name: e.target.value })}
                          required
                        />
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: 10 }}>
                        <div className="field">
                          <label>Hubungan dengan Pasien</label>
                          <select
                            className="select"
                            style={{ background: '#ffffff' }}
                            value={tptForm.relationship}
                            onChange={(e) =>
                              setTptForm({ ...tptForm, relationship: e.target.value })
                            }
                          >
                            {RELATION_OPTIONS.map((rel) => (
                              <option key={rel} value={rel}>
                                {rel}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="field">
                          <label>Usia (Thn)</label>
                          <input
                            type="number"
                            min="0"
                            max="130"
                            className="input"
                            style={{ background: '#ffffff' }}
                            placeholder="Usia"
                            value={tptForm.age}
                            onChange={(e) => setTptForm({ ...tptForm, age: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="page-grid-2">
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div className="field">
                          <label>Status Pemeriksaan TPT</label>
                          <select
                            className="select"
                            style={{ background: '#ffffff' }}
                            value={tptForm.screening_status}
                            onChange={(e) => handleScreeningStatusChange(e.target.value)}
                          >
                            <option value="belum_diperiksa">Belum diperiksa</option>
                            <option value="sudah_diperiksa">Sudah diperiksa</option>
                          </select>
                        </div>

                        <div className="field">
                          <label>Tanggal Pemeriksaan</label>
                          <input
                            type="date"
                            className="input"
                            style={{ background: '#ffffff' }}
                            disabled={tptForm.screening_status === 'belum_diperiksa'}
                            value={tptForm.screening_date || ''}
                            onChange={(e) =>
                              setTptForm({ ...tptForm, screening_date: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                        <div className="field">
                          <label>Hasil Pemeriksaan</label>
                          <select
                            className="select"
                            style={{ background: '#ffffff' }}
                            disabled={tptForm.screening_status === 'belum_diperiksa'}
                            value={tptForm.screening_result}
                            onChange={(e) => handleScreeningResultChange(e.target.value)}
                          >
                            <option value="belum_ada_hasil">Belum ada hasil</option>
                            <option value="memenuhi_syarat">Memenuhi syarat</option>
                            <option value="tidak_memenuhi_syarat">Tidak memenuhi syarat</option>
                          </select>
                        </div>

                        <div className="field">
                          <label>Status Pemberian TPT</label>
                          <select
                            className="select"
                            style={{ background: '#ffffff' }}
                            disabled={
                              tptForm.screening_status === 'belum_diperiksa' ||
                              tptForm.screening_result === 'tidak_memenuhi_syarat'
                            }
                            value={tptForm.tpt_eligibility_status}
                            onChange={(e) =>
                              setTptForm({ ...tptForm, tpt_eligibility_status: e.target.value })
                            }
                          >
                            <option value="belum_ditentukan">Belum ditentukan</option>
                            <option value="mendapatkan_tpt">Mendapatkan TPT</option>
                            <option value="tidak_mendapatkan_tpt">Tidak mendapatkan TPT</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    {tptForm.tpt_eligibility_status === 'mendapatkan_tpt' && (
                      <div
                        style={{
                          background: '#ffffff',
                          border: '1px solid #c5e6dd',
                          borderRadius: 14,
                          padding: 14,
                          marginBottom: 12,
                        }}
                      >
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: '0.86rem',
                            color: '#167D78',
                            marginBottom: 10,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                          }}
                        >
                          <ClipboardCheck size={16} /> Pengaturan Regimen, Jadwal & Pemantauan TPT
                        </div>

                        <div className="page-grid-2">
                          <div className="field">
                            <label>Regimen Obat TPT</label>
                            <select
                              className="select"
                              value={tptForm.regimen}
                              onChange={(e) => handleRegimenPresetChange(e.target.value)}
                            >
                              {REGIMEN_PRESETS.map((r) => (
                                <option key={r.value} value={r.value}>
                                  {r.value}
                                </option>
                              ))}
                              {!REGIMEN_PRESETS.some((r) => r.value === tptForm.regimen) &&
                                tptForm.regimen && (
                                  <option value={tptForm.regimen}>{tptForm.regimen}</option>
                                )}
                            </select>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: 10 }}>
                            <div className="field">
                              <label>Frekuensi Jadwal</label>
                              <select
                                className="select"
                                value={tptForm.schedule_frequency}
                                onChange={(e) =>
                                  setTptForm({ ...tptForm, schedule_frequency: e.target.value })
                                }
                              >
                                <option value="daily">Harian</option>
                                <option value="weekly">Mingguan</option>
                              </select>
                            </div>

                            <div className="field">
                              <label>Status Pengobatan TPT</label>
                              <select
                                className="select"
                                value={tptForm.treatment_status}
                                onChange={(e) =>
                                  setTptForm({ ...tptForm, treatment_status: e.target.value })
                                }
                              >
                                <option value="belum_dimulai">Belum dimulai</option>
                                <option value="sedang_berjalan">Sedang berjalan</option>
                                <option value="selesai">Selesai</option>
                                <option value="terhenti">Terhenti</option>
                              </select>
                            </div>
                          </div>
                        </div>

                        <div className="page-grid-2">
                          <div className="field">
                            <label>Ketentuan Jadwal Minum Obat</label>
                            <input
                              className="input"
                              placeholder="Mis. Setiap hari pukul 07:00 WIB"
                              value={tptForm.schedule_detail}
                              onChange={(e) =>
                                setTptForm({ ...tptForm, schedule_detail: e.target.value })
                              }
                            />
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                            <div className="field">
                              <label>Tanggal Mulai TPT</label>
                              <input
                                type="date"
                                className="input"
                                value={tptForm.treatment_start_date || ''}
                                onChange={(e) =>
                                  setTptForm({
                                    ...tptForm,
                                    treatment_start_date: e.target.value,
                                  })
                                }
                              />
                            </div>

                            <div className="field">
                              <label>Target Selesai TPT</label>
                              <input
                                type="date"
                                className="input"
                                value={tptForm.treatment_target_end_date || ''}
                                onChange={(e) =>
                                  setTptForm({
                                    ...tptForm,
                                    treatment_target_end_date: e.target.value,
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="field">
                      <label>Catatan Perawat (Opsional)</label>
                      <input
                        className="input"
                        style={{ background: '#ffffff' }}
                        placeholder="Catatan hasil pemeriksaan atau instruksi khusus..."
                        value={tptForm.staff_notes}
                        onChange={(e) => setTptForm({ ...tptForm, staff_notes: e.target.value })}
                      />
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => setTptEditor(null)}
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        className="btn btn-primary"
                        style={{ width: 'auto' }}
                        disabled={savingTpt}
                      >
                        {savingTpt ? 'Menyimpan...' : 'Simpan Data Pemeriksaan & TPT'}
                      </button>
                    </div>
                  </form>
                )}

                {(detail.tptMembers || []).length === 0 ? (
                  <div
                    style={{
                      background: '#f8fafc',
                      border: '1px dashed #cbd5e1',
                      borderRadius: 14,
                      padding: 18,
                      textAlign: 'center',
                    }}
                  >
                    <p className="muted" style={{ margin: 0 }}>
                      Belum ada anggota keluarga serumah yang tercatat untuk pasien ini.
                    </p>
                  </div>
                ) : (
                  <div className="table-responsive">
                    <table className="patient-table">
                      <thead>
                        <tr>
                          <th>Anggota Keluarga</th>
                          <th>Pemeriksaan & Hasil</th>
                          <th>Pemberian TPT</th>
                          <th>Progres & Kontrol Log TPT</th>
                          <th>Aksi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.tptMembers.map((m) => {
                          const scr = formatScreeningStatus(m.screening_status);
                          const res = formatScreeningResult(m.screening_result);
                          const elig = formatEligibilityStatus(m.tpt_eligibility_status);
                          const trt = formatTreatmentStatus(m.treatment_status);

                          return (
                            <tr key={m.id}>
                              <td>
                                <div style={{ fontWeight: 700 }}>
                                  {m.full_name} ({m.relationship})
                                </div>
                                <div className="muted" style={{ fontSize: '0.75rem' }}>
                                  {m.age !== null && m.age !== undefined
                                    ? `${m.age} thn`
                                    : 'Usia -'}
                                  {m.notes ? ` · “${m.notes}”` : ''}
                                </div>
                              </td>
                              <td>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <span className={`badge ${scr.badge}`}>{scr.label}</span>
                                  <span className={`badge ${res.badge}`}>{res.label}</span>
                                </div>
                              </td>
                              <td>
                                <span className={`badge ${elig.badge}`}>{elig.label}</span>
                              </td>
                              <td style={{ minWidth: 230 }}>
                                {m.tpt_eligibility_status === 'mendapatkan_tpt' ? (
                                  <div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 6,
                                        marginBottom: 4,
                                      }}
                                    >
                                      <span className={`badge ${trt.badge}`}>{trt.label}</span>
                                      <span style={{ fontSize: '0.76rem', fontWeight: 700 }}>
                                        {m.progress?.durationPercentage || 0}%
                                      </span>
                                    </div>
                                    <div className="progress-track" style={{ height: 6 }}>
                                      <div
                                        className="progress-fill"
                                        style={{
                                          width: `${m.progress?.durationPercentage || 0}%`,
                                          background: '#167D78',
                                        }}
                                      />
                                    </div>
                                    <div
                                      style={{
                                        display: 'flex',
                                        gap: 4,
                                        alignItems: 'center',
                                        marginTop: 6,
                                      }}
                                    >
                                      <input
                                        type="date"
                                        className="input"
                                        style={{ padding: '4px 6px', fontSize: '0.75rem', width: 126 }}
                                        value={tptDoseDateByMember[m.id] || getTodayIso()}
                                        onChange={(e) =>
                                          setTptDoseDateByMember((prev) => ({
                                            ...prev,
                                            [m.id]: e.target.value,
                                          }))
                                        }
                                      />
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        style={{ padding: '4px 8px' }}
                                        onClick={() => handleNurseAddTptLog(m)}
                                      >
                                        + Log TPT
                                      </button>
                                    </div>
                                    {m.medicationLogs && m.medicationLogs.length > 0 && (
                                      <div
                                        style={{
                                          display: 'flex',
                                          flexWrap: 'wrap',
                                          gap: 4,
                                          marginTop: 6,
                                        }}
                                      >
                                        {m.medicationLogs.slice(0, 5).map((tl) => (
                                          <span
                                            key={tl.id}
                                            className="badge badge-excellent"
                                            style={{ cursor: 'pointer' }}
                                            title="Klik untuk hapus tanggal ini"
                                            onClick={() => handleNurseDeleteTptLog(tl.id)}
                                          >
                                            {tl.log_date} ×
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="muted" style={{ fontSize: '0.78rem' }}>-</span>
                                )}
                              </td>
                              <td>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => startEditTptMember(m)}
                                  >
                                    <Pencil size={13} /> Kelola
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    style={{ borderColor: '#fecdd3', color: '#e11d48' }}
                                    onClick={() => handleDeleteStaffTpt(m)}
                                    title="Hapus anggota keluarga"
                                  >
                                    <Trash2 size={13} />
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
            )}
          </div>
        </div>
      )}
    </div>
  );
}
