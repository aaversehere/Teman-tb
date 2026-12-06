import { useEffect, useState } from 'react';
import {
  Activity,
  BellRing,
  BookOpen,
  LogIn,
  ShieldPlus,
  Stethoscope,
  UserPlus,
} from 'lucide-react';
import { api } from '../api/client.js';

const DEFAULT_CLINICS = [
  { id: 1, name: 'Puskesmas Melati Sehat' },
  { id: 2, name: 'Klinik Paru Harapan Bunda' },
];

export default function AuthPage({ onLogin }) {
  const [roleMode, setRoleMode] = useState('patient'); // patient | staff
  const [patientMode, setPatientMode] = useState('login'); // login | register
  const [staffMode, setStaffMode] = useState('login'); // login | register

  const [patientLogin, setPatientLogin] = useState({ full_name: '', birth_date: '' });
  const [staffIdentifier, setStaffIdentifier] = useState('');
  const [clinics, setClinics] = useState(DEFAULT_CLINICS);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    full_name: '',
    birth_date: '',
    phone: '',
    treatment_phase: 'intensif',
    treatment_start_date: new Date().toISOString().slice(0, 10),
    reminder_time: '07:00',
    clinic_id: 1,
  });

  const [staffForm, setStaffForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    nip: '',
    clinic_id: 1,
  });

  useEffect(() => {
    api
      .getClinics()
      .then((d) => {
        const list = d.clinics || [];
        setClinics(list);
        if (list.length > 0) {
          setForm((prev) => ({ ...prev, clinic_id: list[0].id }));
          setStaffForm((prev) => ({ ...prev, clinic_id: list[0].id }));
        }
      })
      .catch(() => {});
  }, []);

  async function handleLoginSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data =
        roleMode === 'staff'
          ? await api.loginStaff(staffIdentifier)
          : await api.loginPatient(patientLogin.full_name, patientLogin.birth_date);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.registerPatient(form);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleStaffRegisterSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.registerStaff(staffForm);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-shell">
      {/* Left Hero Panel (Full-Height on Laptop, Compact Header on Mobile) */}
      <div className="auth-hero">
        <div className="auth-logo-badge">
          <img
            src="/logo-teman-tb.jpg"
            alt="Logo Teman TB"
            className="auth-logo-img"
          />
          <div>
            <div style={{ fontSize: '1.45rem', fontWeight: 900, letterSpacing: '-0.02em' }}>
              Teman TB
            </div>
            <div style={{ fontSize: '0.86rem', opacity: 0.92, fontWeight: 600 }}>
              Sahabat dalam perjalanan sehat
            </div>
          </div>
        </div>
        <h1
          style={{
            margin: '0 0 10px',
            fontSize: 'clamp(1.25rem, 2.4vw, 2rem)',
            fontWeight: 800,
            lineHeight: 1.25,
          }}
        >
          Pendamping Kepatuhan Pengobatan TB Paru & Pencegahan TPT Keluarga
        </h1>
        <p style={{ margin: 0, fontSize: '0.94rem', opacity: 0.93, lineHeight: 1.55, maxWidth: 540 }}>
          Pantau jadwal minum obat harian, progres kesembuhan, skrining serta pemantauan Terapi
          Pencegahan Tuberkulosis (TPT) anggota keluarga serumah, terintegrasi langsung dengan
          petugas kesehatan Puskesmas.
        </p>

        <div className="auth-hero-features">
          <div className="auth-feature-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 4 }}>
              <BellRing size={18} /> Pengingat & Kepatuhan OAT
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Konfirmasi minum obat harian dengan kalender kepatuhan dan motivasi otomatis.
            </div>
          </div>

          <div className="auth-feature-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 4 }}>
              <ShieldPlus size={18} /> Fitur TPT Keluarga Serumah
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Catat status pemeriksaan anggota keluarga dan pantau progres pengobatan TPT.
            </div>
          </div>

          <div className="auth-feature-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 4 }}>
              <BookOpen size={18} /> Video Edukasi Interaktif
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Panduan visual etika batuk, batuk efektif, nutrisi, dan pencegahan penularan.
            </div>
          </div>

          <div className="auth-feature-item">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, marginBottom: 4 }}>
              <Activity size={18} /> Integrasi Petugas Faskes
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Pemantauan gejala, konsultasi AI/WhatsApp, dan evaluasi pemeriksaan oleh petugas.
            </div>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="auth-panel">
        <div className="auth-card">
          <div className="segmented" style={{ marginBottom: 16 }}>
            <button
              type="button"
              className={roleMode === 'patient' ? 'active' : ''}
              onClick={() => {
                setRoleMode('patient');
                setError('');
              }}
            >
              Pasien TB
            </button>
            <button
              type="button"
              className={roleMode === 'staff' ? 'active' : ''}
              onClick={() => {
                setRoleMode('staff');
                setError('');
              }}
            >
              Panel Perawat
            </button>
          </div>

          {roleMode === 'patient' && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                type="button"
                className={`btn ${patientMode === 'login' ? 'btn-primary' : 'btn-outline'}`}
                style={{ flex: 1, padding: '9px 12px', fontSize: '0.86rem' }}
                onClick={() => {
                  setPatientMode('login');
                  setError('');
                }}
              >
                <LogIn size={16} /> Masuk Akun
              </button>
              <button
                type="button"
                className={`btn ${patientMode === 'register' ? 'btn-primary' : 'btn-outline'}`}
                style={{ flex: 1, padding: '9px 12px', fontSize: '0.86rem' }}
                onClick={() => {
                  setPatientMode('register');
                  setError('');
                }}
              >
                <UserPlus size={16} /> Daftar Baru
              </button>
            </div>
          )}

          {roleMode === 'staff' && (
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                type="button"
                className={`btn ${staffMode === 'login' ? 'btn-primary' : 'btn-outline'}`}
                style={{ flex: 1, padding: '9px 12px', fontSize: '0.86rem' }}
                onClick={() => {
                  setStaffMode('login');
                  setError('');
                }}
              >
                <LogIn size={16} /> Masuk Perawat
              </button>
              <button
                type="button"
                className={`btn ${staffMode === 'register' ? 'btn-primary' : 'btn-outline'}`}
                style={{ flex: 1, padding: '9px 12px', fontSize: '0.86rem' }}
                onClick={() => {
                  setStaffMode('register');
                  setError('');
                }}
              >
                <UserPlus size={16} /> Daftar Perawat
              </button>
            </div>
          )}

          {error && <div className="alert-error">{error}</div>}

          {roleMode === 'patient' && patientMode === 'login' && (
            <form onSubmit={handleLoginSubmit}>
              <div className="field">
                <label htmlFor="patient-name">Nama Lengkap</label>
                <input
                  id="patient-name"
                  className="input"
                  placeholder="Masukkan nama lengkap sesuai pendaftaran"
                  value={patientLogin.full_name}
                  onChange={(e) =>
                    setPatientLogin({ ...patientLogin, full_name: e.target.value })
                  }
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="patient-birth-date">Tanggal Lahir</label>
                <input
                  id="patient-birth-date"
                  type="date"
                  className="input"
                  value={patientLogin.birth_date}
                  onChange={(e) =>
                    setPatientLogin({ ...patientLogin, birth_date: e.target.value })
                  }
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Memproses...' : 'Masuk ke Beranda Teman TB'}
              </button>

              <div className="muted" style={{ fontSize: '0.78rem', textAlign: 'center', marginTop: 12 }}>
                Belum memiliki akun pasien? Klik tombol <strong>Daftar Baru</strong> di atas terlebih dahulu.
              </div>
            </form>
          )}

          {roleMode === 'patient' && patientMode === 'register' && (
            <form onSubmit={handleRegisterSubmit}>
              <div className="field">
                <label htmlFor="reg-name">Nama Lengkap</label>
                <input
                  id="reg-name"
                  className="input"
                  placeholder="Masukkan nama lengkap Anda"
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="reg-birth-date">Tanggal Lahir</label>
                <input
                  id="reg-birth-date"
                  type="date"
                  className="input"
                  value={form.birth_date}
                  onChange={(e) => setForm({ ...form, birth_date: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="reg-phone">Nomor WhatsApp / HP</label>
                <input
                  id="reg-phone"
                  className="input"
                  placeholder="08xxxxxxxxxx"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label htmlFor="reg-phase">Fase Pengobatan</label>
                  <select
                    id="reg-phase"
                    className="select"
                    value={form.treatment_phase}
                    onChange={(e) => setForm({ ...form, treatment_phase: e.target.value })}
                  >
                    <option value="intensif">Fase Intensif</option>
                    <option value="lanjutan">Fase Lanjutan</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="reg-time">Jam Pengingat</label>
                  <input
                    id="reg-time"
                    type="time"
                    className="input"
                    value={form.reminder_time}
                    onChange={(e) => setForm({ ...form, reminder_time: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="reg-start">Tanggal Mulai Pengobatan</label>
                <input
                  id="reg-start"
                  type="date"
                  className="input"
                  value={form.treatment_start_date}
                  onChange={(e) => setForm({ ...form, treatment_start_date: e.target.value })}
                />
              </div>

              <div className="field">
                <label htmlFor="reg-clinic">Puskesmas / Faskes Pendamping</label>
                <select
                  id="reg-clinic"
                  className="select"
                  value={form.clinic_id}
                  onChange={(e) => setForm({ ...form, clinic_id: Number(e.target.value) })}
                >
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Mendaftarkan...' : 'Daftar & Masuk Teman TB'}
              </button>
            </form>
          )}

          {roleMode === 'staff' && staffMode === 'login' && (
            <form onSubmit={handleLoginSubmit}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  background: '#DDF3ED',
                  padding: 12,
                  borderRadius: 12,
                  marginBottom: 14,
                }}
              >
                <Stethoscope size={22} color="#167D78" />
                <div style={{ fontSize: '0.84rem', color: '#167D78', fontWeight: 600 }}>
                  Portal Petugas Kesehatan untuk memantau kepatuhan pasien TB serta mengelola
                  pemeriksaan dan pemberian TPT anggota keluarga.
                </div>
              </div>

              <div className="field">
                <label htmlFor="staff-email">Email Petugas</label>
                <input
                  id="staff-email"
                  type="email"
                  className="input"
                  placeholder="Masukkan email petugas terdaftar"
                  value={staffIdentifier}
                  onChange={(e) => setStaffIdentifier(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Memverifikasi...' : 'Masuk Dashboard Perawat'}
              </button>

              <div className="muted" style={{ fontSize: '0.78rem', textAlign: 'center', marginTop: 12 }}>
                Belum memiliki akun perawat terdaftar? Klik tombol <strong>Daftar Perawat</strong> di atas terlebih dahulu.
              </div>
            </form>
          )}

          {roleMode === 'staff' && staffMode === 'register' && (
            <form onSubmit={handleStaffRegisterSubmit}>
              <div className="field">
                <label htmlFor="staff-reg-name">Nama Lengkap & Gelar Petugas</label>
                <input
                  id="staff-reg-name"
                  className="input"
                  placeholder="Masukkan nama lengkap petugas kesehatan"
                  value={staffForm.full_name}
                  onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })}
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="staff-reg-email">Email Resmi Petugas</label>
                <input
                  id="staff-reg-email"
                  type="email"
                  className="input"
                  placeholder="nama@faskes.go.id"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="field">
                  <label htmlFor="staff-reg-phone">Nomor WhatsApp</label>
                  <input
                    id="staff-reg-phone"
                    className="input"
                    placeholder="08xxxxxxxxxx"
                    value={staffForm.phone}
                    onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })}
                  />
                </div>

                <div className="field">
                  <label htmlFor="staff-reg-nip">NIP / NRP (Opsional)</label>
                  <input
                    id="staff-reg-nip"
                    className="input"
                    placeholder="Nomor induk petugas"
                    value={staffForm.nip}
                    onChange={(e) => setStaffForm({ ...staffForm, nip: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="staff-reg-clinic">Fasilitas Kesehatan</label>
                <select
                  id="staff-reg-clinic"
                  className="select"
                  value={staffForm.clinic_id}
                  onChange={(e) =>
                    setStaffForm({ ...staffForm, clinic_id: Number(e.target.value) })
                  }
                >
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Mendaftarkan...' : 'Daftar & Masuk Portal Petugas'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
