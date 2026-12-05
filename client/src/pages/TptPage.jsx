import { useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Pencil,
  Pill,
  Plus,
  ShieldPlus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';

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

export function formatScreeningStatus(status) {
  if (status === 'sudah_diperiksa') {
    return { label: 'Sudah diperiksa', badge: 'badge-excellent' };
  }
  return { label: 'Belum diperiksa', badge: 'badge-good' };
}

export function formatScreeningResult(result) {
  if (result === 'memenuhi_syarat') {
    return { label: 'Memenuhi syarat', badge: 'badge-excellent' };
  }
  if (result === 'tidak_memenuhi_syarat') {
    return { label: 'Tidak memenuhi syarat', badge: 'badge-danger' };
  }
  return { label: 'Belum ada hasil', badge: 'badge-neutral' };
}

export function formatEligibilityStatus(status) {
  if (status === 'mendapatkan_tpt') {
    return { label: 'Mendapatkan TPT', badge: 'badge-teal' };
  }
  if (status === 'tidak_mendapatkan_tpt') {
    return { label: 'Tidak mendapatkan TPT', badge: 'badge-neutral' };
  }
  return { label: 'Belum ditentukan', badge: 'badge-good' };
}

export function formatTreatmentStatus(status) {
  switch (status) {
    case 'sedang_berjalan':
      return { label: 'Sedang berjalan', badge: 'badge-teal' };
    case 'selesai':
      return { label: 'Selesai', badge: 'badge-excellent' };
    case 'terhenti':
      return { label: 'Terhenti', badge: 'badge-danger' };
    default:
      return { label: 'Belum dimulai', badge: 'badge-good' };
  }
}

export default function TptPage({ dashboard, onRefresh }) {
  const { patient } = dashboard;
  const members = dashboard.tptMembers || [];
  const summary = dashboard.tptSummary || {
    totalMembers: 0,
    screenedCount: 0,
    unscreenedCount: 0,
    receivingTptCount: 0,
  };

  const [sectionView, setSectionView] = useState('all'); // all | family | monitoring
  const [formModal, setFormModal] = useState(null); // { mode: 'add' | 'edit', member?: obj }
  const [viewMember, setViewMember] = useState(null);
  const [formState, setFormState] = useState({
    full_name: '',
    relationship: 'Ibu',
    age: '',
    notes: '',
  });
  const [savingMember, setSavingMember] = useState(false);
  const [formError, setFormError] = useState('');

  // Dose confirmation state per member id
  const [doseNotes, setDoseNotes] = useState({});
  const [confirmingId, setConfirmingId] = useState(null);
  const [feedbackBanner, setFeedbackBanner] = useState('');

  const eligibleMembers = members.filter((m) => m.tpt_eligibility_status === 'mendapatkan_tpt');

  function openAddModal() {
    setFormError('');
    setFormState({
      full_name: '',
      relationship: 'Ibu',
      age: '',
      notes: '',
    });
    setFormModal({ mode: 'add' });
  }

  function openEditModal(member) {
    setFormError('');
    setFormState({
      full_name: member.full_name || '',
      relationship: member.relationship || 'Ibu',
      age: member.age !== null && member.age !== undefined ? String(member.age) : '',
      notes: member.notes || '',
    });
    setFormModal({ mode: 'edit', member });
  }

  async function handleSaveMember(e) {
    e.preventDefault();
    setFormError('');
    setSavingMember(true);
    try {
      const payload = {
        full_name: formState.full_name.trim(),
        relationship: formState.relationship,
        age: formState.age !== '' ? Number(formState.age) : null,
        notes: formState.notes.trim(),
      };

      if (formModal.mode === 'edit' && formModal.member) {
        await api.updatePatientTptMember(patient.id, formModal.member.id, payload);
        setFeedbackBanner(`Data anggota keluarga "${payload.full_name}" berhasil diperbarui.`);
      } else {
        await api.addPatientTptMember(patient.id, payload);
        setFeedbackBanner(`Anggota keluarga "${payload.full_name}" berhasil ditambahkan.`);
      }

      setFormModal(null);
      await onRefresh();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSavingMember(false);
    }
  }

  async function handleConfirmMedication(member) {
    setConfirmingId(member.id);
    setFeedbackBanner('');
    try {
      const noteText = String(doseNotes[member.id] || '').trim();
      await api.confirmTptMedication(patient.id, member.id, noteText);
      setDoseNotes((prev) => ({ ...prev, [member.id]: '' }));
      setFeedbackBanner(`Konfirmasi minum obat TPT untuk ${member.full_name} (${member.relationship}) berhasil dicatat.`);
      await onRefresh();
    } catch (err) {
      setFeedbackBanner(err.message);
    } finally {
      setConfirmingId(null);
    }
  }

  return (
    <div className="content">
      {/* Intro & Summary Card */}
      <div
        className="card"
        style={{
          background: 'linear-gradient(135deg, #DDF3ED 0%, #ffffff 100%)',
          borderColor: '#42B8A5',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div>
            <h2 className="card-title" style={{ fontSize: '1.08rem' }}>
              <ShieldPlus size={21} color="#167D78" /> Terapi Pencegahan Tuberkulosis (TPT) Keluarga
            </h2>
            <p className="muted" style={{ margin: '4px 0 0', maxWidth: 740 }}>
              Catat anggota keluarga yang tinggal serumah untuk skrining kontak erat di Puskesmas,
              serta pantau jadwal dan progres pengobatan bagi anggota keluarga yang mendapatkan TPT.
            </p>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: 'auto', padding: '10px 16px' }}
            onClick={openAddModal}
          >
            <UserPlus size={17} /> Tambah Anggota Keluarga
          </button>
        </div>

        <div className="tpt-stats-grid" style={{ marginTop: 14 }}>
          <div className="tpt-stat-box">
            <div className="muted" style={{ fontSize: '0.76rem' }}>Anggota Serumah</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', marginTop: 2 }}>
              {summary.totalMembers}
            </div>
          </div>
          <div className="tpt-stat-box">
            <div className="muted" style={{ fontSize: '0.76rem' }}>Sudah Diperiksa</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#167D78', marginTop: 2 }}>
              {summary.screenedCount}
            </div>
          </div>
          <div className="tpt-stat-box">
            <div className="muted" style={{ fontSize: '0.76rem' }}>Belum Diperiksa</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#d97706', marginTop: 2 }}>
              {summary.unscreenedCount}
            </div>
          </div>
          <div className="tpt-stat-box">
            <div className="muted" style={{ fontSize: '0.76rem' }}>Mendapatkan TPT</div>
            <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#059669', marginTop: 2 }}>
              {summary.receivingTptCount}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
          {[
            { id: 'all', label: 'Semua Fitur TPT' },
            { id: 'family', label: '1. Data & Status Keluarga' },
            { id: 'monitoring', label: `2. Pemantauan Pengobatan TPT (${eligibleMembers.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="filter-chip"
              style={{
                background: sectionView === tab.id ? '#167D78' : '#ffffff',
                color: sectionView === tab.id ? '#ffffff' : '#0f172a',
                borderColor: sectionView === tab.id ? '#167D78' : '#cbd5e1',
              }}
              onClick={() => setSectionView(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {feedbackBanner && <div className="alert-success">{feedbackBanner}</div>}

      {/* =====================================================================
          BAGIAN 1: DATA DAN STATUS TPT ANGGOTA KELUARGA
          ===================================================================== */}
      {(sectionView === 'all' || sectionView === 'family') && (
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
              <h3 className="card-title" style={{ margin: 0 }}>
                <Users size={19} color="#167D78" /> 1. Data dan Status TPT Anggota Keluarga
              </h3>
              <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
                Daftar anggota keluarga yang tinggal serumah beserta status pemeriksaan dan pemberian
                obat TPT oleh petugas kesehatan.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={openAddModal}
            >
              <Plus size={15} /> Tambah Data
            </button>
          </div>

          {members.length === 0 ? (
            <div
              style={{
                background: '#f8fafc',
                border: '1.5px dashed #cbd5e1',
                borderRadius: 16,
                padding: '24px 18px',
                textAlign: 'center',
              }}
            >
              <Users size={32} color="#167D78" style={{ marginBottom: 8, opacity: 0.85 }} />
              <div style={{ fontWeight: 700, fontSize: '0.96rem', marginBottom: 4 }}>
                Belum Ada Data Anggota Keluarga Serumah
              </div>
              <p className="muted" style={{ margin: '0 auto 14px', maxWidth: 460 }}>
                Tambahkan anggota keluarga yang tinggal satu rumah dengan Anda (misalnya Ibu, Ayah,
                Pasangan, Anak, atau Adik) untuk pemantauan pemeriksaan TPT bersama petugas Puskesmas.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: 'auto' }}
                onClick={openAddModal}
              >
                <UserPlus size={16} /> Catat Anggota Keluarga Pertama
              </button>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="patient-table">
                <thead>
                  <tr>
                    <th>Anggota Keluarga</th>
                    <th>Status Pemeriksaan</th>
                    <th>Hasil Pemeriksaan</th>
                    <th>Pemberian TPT</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => {
                    const scrStatus = formatScreeningStatus(m.screening_status);
                    const scrResult = formatScreeningResult(m.screening_result);
                    const eligStatus = formatEligibilityStatus(m.tpt_eligibility_status);

                    return (
                      <tr key={m.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>
                            {m.full_name}{' '}
                            <span style={{ color: '#167D78', fontWeight: 700 }}>
                              ({m.relationship})
                            </span>
                          </div>
                          <div className="muted" style={{ fontSize: '0.76rem' }}>
                            {m.age !== null && m.age !== undefined ? `Usia: ${m.age} thn` : 'Usia belum diisi'}
                            {m.notes ? ` · ${m.notes}` : ''}
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${scrStatus.badge}`}>{scrStatus.label}</span>
                          {m.screening_date && (
                            <div className="muted" style={{ fontSize: '0.73rem', marginTop: 3 }}>
                              Tgl: {m.screening_date}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${scrResult.badge}`}>{scrResult.label}</span>
                        </td>
                        <td>
                          <span className={`badge ${eligStatus.badge}`}>{eligStatus.label}</span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => setViewMember(m)}
                              title="Lihat detail anggota keluarga"
                            >
                              <Eye size={14} /> Lihat
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              onClick={() => openEditModal(m)}
                              title="Edit data anggota keluarga"
                            >
                              <Pencil size={14} /> Edit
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

      {/* =====================================================================
          BAGIAN 2: PEMANTAUAN PENGOBATAN TPT (KHUSUS PENERIMA TPT)
          ===================================================================== */}
      {(sectionView === 'all' || sectionView === 'monitoring') && (
        <div className="card">
          <div style={{ marginBottom: 14 }}>
            <h3 className="card-title" style={{ margin: 0 }}>
              <ClipboardCheck size={19} color="#167D78" /> 2. Pemantauan Pengobatan TPT
            </h3>
            <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
              Khusus bagi anggota keluarga yang dinyatakan memenuhi syarat dan mendapatkan obat TPT
              oleh petugas kesehatan.
            </div>
          </div>

          {eligibleMembers.length === 0 ? (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 16,
                padding: '20px 18px',
              }}
            >
              <div style={{ fontWeight: 700, fontSize: '0.92rem', marginBottom: 4 }}>
                Belum Ada Anggota Keluarga dengan Pengobatan TPT Aktif
              </div>
              <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                Setelah anggota keluarga serumah diperiksa oleh petugas Puskesmas dan ditetapkan{' '}
                <strong>Mendapatkan TPT</strong>, jadwal minum obat, progres durasi, dan tombol
                konfirmasi minum obat TPT akan muncul di bagian ini.
              </p>
            </div>
          ) : (
            <div className="tpt-monitor-grid">
              {eligibleMembers.map((member) => {
                const trtBadge = formatTreatmentStatus(member.treatment_status);
                const prog = member.progress || {
                  durationPercentage: 0,
                  elapsedDays: 0,
                  totalDurationDays: 90,
                  remainingDays: 90,
                  confirmedDosesCount: 0,
                  confirmedToday: false,
                  confirmedCurrentPeriod: false,
                };
                const isFinishedOrStopped =
                  member.treatment_status === 'selesai' || member.treatment_status === 'terhenti';
                const alreadyConfirmedSchedule =
                  member.schedule_frequency === 'weekly'
                    ? prog.confirmedCurrentPeriod
                    : prog.confirmedToday;

                return (
                  <div
                    key={member.id}
                    style={{
                      background: '#f8fafc',
                      border: '1.5px solid #c5e6dd',
                      borderRadius: 18,
                      padding: 16,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                    }}
                  >
                    {/* Header Name & Treatment Status */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '1rem', color: '#0f172a' }}>
                          {member.full_name} ({member.relationship})
                        </div>
                        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                          Regimen: <strong>{member.regimen || 'Sesuai ketentuan petugas'}</strong>
                        </div>
                      </div>
                      <span className={`badge ${trtBadge.badge}`}>{trtBadge.label}</span>
                    </div>

                    {/* Schedule & Start - End Dates */}
                    <div
                      style={{
                        background: '#ffffff',
                        borderRadius: 12,
                        border: '1px solid #e2e8f0',
                        padding: '10px 12px',
                        fontSize: '0.82rem',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Clock size={15} color="#167D78" />
                        <span>
                          <strong>Jadwal Minum Obat:</strong>{' '}
                          {member.schedule_detail || 'Setiap hari pukul 07:00 WIB'}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                        <CalendarRange size={15} color="#167D78" />
                        <span>
                          <strong>Mulai:</strong> {member.treatment_start_date || '-'} ·{' '}
                          <strong>Target Selesai:</strong> {member.treatment_target_end_date || '-'}
                        </span>
                      </div>
                      {member.staff_notes && (
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          Catatan Petugas: “{member.staff_notes}”
                        </div>
                      )}
                    </div>

                    {/* Duration Progress Bar */}
                    <div>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          fontSize: '0.82rem',
                          fontWeight: 700,
                          marginBottom: 6,
                        }}
                      >
                        <span>Progres Durasi Pengobatan</span>
                        <span style={{ color: '#167D78' }}>
                          {prog.durationPercentage}% ({prog.elapsedDays}/{prog.totalDurationDays} hari)
                        </span>
                      </div>
                      <div className="progress-track">
                        <div
                          className="progress-fill"
                          style={{
                            width: `${prog.durationPercentage}%`,
                            background:
                              member.treatment_status === 'terhenti' ? '#e11d48' : '#167D78',
                          }}
                        />
                      </div>
                      <div
                        className="muted"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.76rem',
                          marginTop: 5,
                        }}
                      >
                        <span>Dosis terkonfirmasi: {prog.confirmedDosesCount} kali</span>
                        <span>Sisa durasi: {prog.remainingDays} hari</span>
                      </div>
                    </div>

                    {/* Medication Confirmation Action */}
                    {isFinishedOrStopped ? (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 12,
                          background:
                            member.treatment_status === 'selesai' ? '#DDF3ED' : '#fff1f2',
                          color:
                            member.treatment_status === 'selesai' ? '#11625e' : '#be123c',
                          fontSize: '0.83rem',
                          fontWeight: 700,
                        }}
                      >
                        {member.treatment_status === 'selesai'
                          ? 'Pengobatan TPT telah selesai tuntas.'
                          : 'Pengobatan TPT terhenti. Silakan konsultasikan dengan petugas Puskesmas.'}
                      </div>
                    ) : alreadyConfirmedSchedule ? (
                      <div
                        style={{
                          padding: '11px 12px',
                          borderRadius: 12,
                          background: '#DDF3ED',
                          border: '1px solid #42B8A5',
                          color: '#11625e',
                          fontSize: '0.85rem',
                          fontWeight: 700,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <CheckCircle2 size={18} />
                        <span>
                          {member.schedule_frequency === 'weekly'
                            ? 'Obat TPT jadwal minggu ini sudah dikonfirmasi!'
                            : 'Obat TPT hari ini sudah dikonfirmasi!'}
                        </span>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <input
                          className="input"
                          style={{ background: '#ffffff', fontSize: '0.85rem', padding: '9px 12px' }}
                          placeholder="Catatan konfirmasi minum obat (opsional)..."
                          value={doseNotes[member.id] || ''}
                          onChange={(e) =>
                            setDoseNotes((prev) => ({ ...prev, [member.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={confirmingId === member.id}
                          onClick={() => handleConfirmMedication(member)}
                        >
                          <Pill size={17} />
                          {confirmingId === member.id
                            ? 'Menyimpan Konfirmasi...'
                            : 'Konfirmasi Sudah Minum Obat TPT'}
                        </button>
                      </div>
                    )}

                    {/* Recent TPT Medication Logs */}
                    {member.medicationLogs && member.medicationLogs.length > 0 && (
                      <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 10 }}>
                        <div
                          className="muted"
                          style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: 6 }}
                        >
                          Riwayat Konfirmasi Minum TPT Terakhir:
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {member.medicationLogs.slice(0, 6).map((log) => (
                            <span
                              key={log.id}
                              className="badge badge-excellent"
                              title={log.notes || 'Sudah minum TPT'}
                            >
                              <CheckCircle2 size={12} /> {log.log_date}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          MODAL TAMBAH / EDIT ANGGOTA KELUARGA
          ===================================================================== */}
      {formModal && (
        <div className="modal-backdrop" onClick={() => setFormModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                {formModal.mode === 'edit'
                  ? 'Edit Data Anggota Keluarga'
                  : 'Tambah Anggota Keluarga Serumah'}
              </h2>
              <button
                type="button"
                onClick={() => setFormModal(null)}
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

            {formError && <div className="alert-error">{formError}</div>}

            <form onSubmit={handleSaveMember}>
              <div className="field">
                <label htmlFor="tpt-member-name">Nama Anggota Keluarga</label>
                <input
                  id="tpt-member-name"
                  className="input"
                  placeholder="Masukkan nama lengkap anggota keluarga"
                  value={formState.full_name}
                  onChange={(e) => setFormState({ ...formState, full_name: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label htmlFor="tpt-member-rel">Hubungan dengan Pasien</label>
                  <select
                    id="tpt-member-rel"
                    className="select"
                    value={formState.relationship}
                    onChange={(e) => setFormState({ ...formState, relationship: e.target.value })}
                  >
                    {RELATION_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="tpt-member-age">Usia (Tahun - Opsional)</label>
                  <input
                    id="tpt-member-age"
                    type="number"
                    min="0"
                    max="130"
                    className="input"
                    placeholder="Mis. 35"
                    value={formState.age}
                    onChange={(e) => setFormState({ ...formState, age: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="tpt-member-notes">Catatan Kondisi / Keterangan (Opsional)</label>
                <textarea
                  id="tpt-member-notes"
                  rows={2}
                  className="textarea"
                  placeholder="Mis. tidak ada keluhan batuk, tinggal satu kamar/rumah..."
                  value={formState.notes}
                  onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                />
              </div>

              <div
                className="muted"
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: '0.8rem',
                  marginBottom: 14,
                }}
              >
                Hasil pemeriksaan kelayakan dan status pemberian obat TPT akan diperbarui secara
                terintegrasi oleh Petugas Kesehatan setelah pemeriksaan di Puskesmas/Faskes.
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ flex: 1 }}
                  onClick={() => setFormModal(null)}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={savingMember}
                >
                  {savingMember ? 'Menyimpan...' : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL LIHAT DETAIL ANGGOTA KELUARGA
          ===================================================================== */}
      {viewMember && (
        <div className="modal-backdrop" onClick={() => setViewMember(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 12,
              }}
            >
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                Detail Anggota Keluarga: {viewMember.full_name}
              </h2>
              <button
                type="button"
                onClick={() => setViewMember(null)}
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

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 14,
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                fontSize: '0.88rem',
              }}
            >
              <div>
                <strong>Nama & Hubungan:</strong> {viewMember.full_name} ({viewMember.relationship})
              </div>
              <div>
                <strong>Usia:</strong>{' '}
                {viewMember.age !== null && viewMember.age !== undefined
                  ? `${viewMember.age} tahun`
                  : '-'}
              </div>
              <div>
                <strong>Status Pemeriksaan:</strong>{' '}
                <span className={`badge ${formatScreeningStatus(viewMember.screening_status).badge}`}>
                  {formatScreeningStatus(viewMember.screening_status).label}
                </span>
                {viewMember.screening_date ? ` (${viewMember.screening_date})` : ''}
              </div>
              <div>
                <strong>Hasil Pemeriksaan:</strong>{' '}
                <span className={`badge ${formatScreeningResult(viewMember.screening_result).badge}`}>
                  {formatScreeningResult(viewMember.screening_result).label}
                </span>
              </div>
              <div>
                <strong>Status Pemberian Obat:</strong>{' '}
                <span
                  className={`badge ${
                    formatEligibilityStatus(viewMember.tpt_eligibility_status).badge
                  }`}
                >
                  {formatEligibilityStatus(viewMember.tpt_eligibility_status).label}
                </span>
              </div>
              {viewMember.tpt_eligibility_status === 'mendapatkan_tpt' && (
                <>
                  <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 8, marginTop: 2 }}>
                    <strong>Status Pengobatan TPT:</strong>{' '}
                    <span
                      className={`badge ${
                        formatTreatmentStatus(viewMember.treatment_status).badge
                      }`}
                    >
                      {formatTreatmentStatus(viewMember.treatment_status).label}
                    </span>
                  </div>
                  <div>
                    <strong>Regimen & Jadwal:</strong> {viewMember.regimen || '-'} ·{' '}
                    {viewMember.schedule_detail || '-'}
                  </div>
                  <div>
                    <strong>Periode Pengobatan:</strong> {viewMember.treatment_start_date || '-'} s/d{' '}
                    {viewMember.treatment_target_end_date || '-'}
                  </div>
                  <div>
                    <strong>Progres Durasi:</strong> {viewMember.progress?.durationPercentage || 0}% (
                    {viewMember.progress?.confirmedDosesCount || 0} konfirmasi minum obat)
                  </div>
                </>
              )}
              {viewMember.notes && (
                <div>
                  <strong>Catatan Keluarga:</strong> “{viewMember.notes}”
                </div>
              )}
              {viewMember.staff_notes && (
                <div>
                  <strong>Catatan Petugas:</strong> “{viewMember.staff_notes}”
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ flex: 1 }}
                onClick={() => {
                  const target = viewMember;
                  setViewMember(null);
                  openEditModal(target);
                }}
              >
                <Pencil size={15} /> Edit Data
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ flex: 1 }}
                onClick={() => setViewMember(null)}
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
