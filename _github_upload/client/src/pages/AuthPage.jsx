import { useEffect, useState } from 'react';
import { HeartPulse, ShieldCheck, Stethoscope, UserPlus, LogIn } from 'lucide-react';
import { api } from '../api/client.js';

export default function AuthPage({ onLogin }) {
  const [roleMode, setRoleMode] = useState('patient'); // patient | staff
  const [patientMode, setPatientMode] = useState('login'); // login | register
  const [patientLogin, setPatientLogin] = useState({ full_name: '', birth_date: '' });
  const [staffIdentifier, setStaffIdentifier] = useState('');
  const [clinics, setClinics] = useState([]);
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

  useEffect(() => {
    api.getClinics().then((d) => setClinics(d.clinics || [])).catch(() => {});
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

  async function quickPatientLogin(fullName, birthDate) {
    setError('');
    setLoading(true);
    try {
      const data = await api.loginPatient(fullName, birthDate);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function quickStaffLogin(idValue) {
    setError('');
    setLoading(true);
    try {
      const data = await api.loginStaff(idValue);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell" style={{ paddingBottom: 32 }}>
      <div className="topbar" style={{ paddingBottom: 28 }}>
        <div className="brand-pill" style={{ fontSize: '1.25rem', marginBottom: 6 }}>
          <HeartPulse size={24} />
          <span>Teman TB</span>
        </div>
        <p style={{ margin: 0, fontSize: '0.9rem', opacity: 0.92, lineHeight: 1.45 }}>
          Pendamping setia pengobatan TB Paru hingga sembuh tuntas, terhubung dengan petugas Puskesmas.
        </p>
      </div>

      <div className="content" style={{ marginTop: -14 }}>
        <div className="card">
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
              Petugas Kesehatan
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

          {error && <div className="alert-error">{error}</div>}

          {roleMode === 'patient' && patientMode === 'login' && (
            <form onSubmit={handleLoginSubmit}>
              <div className="field">
                <label htmlFor="patient-name">Nama Lengkap</label>
                <input
                  id="patient-name"
                  className="input"
                  placeholder="Contoh: Budi Santoso"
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

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
                <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                  Akun Demo Cepat Pasien:
                </div>
                <div className="demo-chip-row">
                  <button
                    type="button"
                    className="demo-chip"
                    onClick={() => quickPatientLogin('Budi Santoso', '1990-05-15')}
                  >
                    Budi Santoso (15-05-1990)
                  </button>
                  <button
                    type="button"
                    className="demo-chip"
                    onClick={() => quickPatientLogin('Siti Aminah', '1992-08-22')}
                  >
                    Siti Aminah (22-08-1992)
                  </button>
                  <button
                    type="button"
                    className="demo-chip"
                    onClick={() => quickPatientLogin('Ahmad Fauzi', '1988-11-04')}
                  >
                    Ahmad Fauzi (04-11-1988)
                  </button>
                </div>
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
                      {c.name} ({c.staff_name})
                    </option>
                  ))}
                </select>
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Mendaftarkan...' : 'Daftar & Masuk Teman TB'}
              </button>
            </form>
          )}

          {roleMode === 'staff' && (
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
                  Portal Petugas Kesehatan untuk memantau data, persentase kepatuhan, dan keluhan pasien TB.
                </div>
              </div>

              <div className="field">
                <label htmlFor="staff-email">Email Petugas</label>
                <input
                  id="staff-email"
                  type="email"
                  className="input"
                  placeholder="Contoh: petugas@puskesmas.id"
                  value={staffIdentifier}
                  onChange={(e) => setStaffIdentifier(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Memverifikasi...' : 'Masuk Dashboard Petugas'}
              </button>

              <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #e2e8f0' }}>
                <div className="muted" style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                  Akun Demo Petugas:
                </div>
                <div className="demo-chip-row">
                  <button
                    type="button"
                    className="demo-chip"
                    onClick={() => quickStaffLogin('petugas@puskesmas.id')}
                  >
                    <ShieldCheck size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                    Ns. Ratna Sari (petugas@puskesmas.id)
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
