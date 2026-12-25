import { useEffect, useState } from 'react';
import { Activity, BellRing, BookOpen, Eye, EyeOff, ShieldPlus } from 'lucide-react';
import { api } from '../api/client.js';

const DEFAULT_CLINICS = [{ id: 1, name: 'Puskesmas Karang Setra' }];

export default function AuthPage({ onLogin }) {
  const [role, setRole] = useState('patient');
  const [mode, setMode] = useState('login');
  const [clinics, setClinics] = useState(DEFAULT_CLINICS);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [needsBirth, setNeedsBirth] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const staff = role === 'staff',
    register = mode === 'register',
    activate = mode === 'activate';
  const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  useEffect(() => {
    api
      .getClinics()
      .then((r) => setClinics(r.clinics))
      .catch(() => setError('Gagal memuat puskesmas.'));
  }, []);
  function change(next, type = role) {
    setRole(type);
    setMode(next);
    setError('');
    setNeedsBirth(false);
  }
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await api.auth(activate ? 'activate' : mode + '-' + role, data);
      onLogin(result.user);
    } catch (err) {
      setError(err.message);
      if (err.needsBirth) setNeedsBirth(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-shell">
      {/* Left Hero Panel (Full-Height on Laptop, Compact Header on Mobile) */}
      <div className="auth-hero">
        <div className="auth-logo-badge">
          <img src="/logo-teman-tb.jpg" alt="Logo Teman TB" className="auth-logo-img" />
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
          Pendamping Kepatuhan Pengobatan TB Paru
        </h1>
        <p
          style={{ margin: 0, fontSize: '0.94rem', opacity: 0.93, lineHeight: 1.55, maxWidth: 540 }}
        >
          Atur pengingat, catat minum obat, dan lihat perkembangan pengobatan bersama petugas
          puskesmas.
        </p>

        <div className="auth-hero-features">
          <div className="auth-feature-item">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 800,
                marginBottom: 4,
              }}
            >
              <BellRing size={18} /> Pengingat & Kepatuhan OAT
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Konfirmasi minum obat harian dengan riwayat kepatuhan dan motivasi otomatis.
            </div>
          </div>

          <div className="auth-feature-item">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 800,
                marginBottom: 4,
              }}
            >
              <ShieldPlus size={18} /> Bukti Foto Selfie Ber-Timemark
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Konfirmasi minum obat dilengkapi kamera selfie dengan stempel tanggal dan jam WIB.
            </div>
          </div>

          <div className="auth-feature-item">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 800,
                marginBottom: 4,
              }}
            >
              <BookOpen size={18} /> Video Edukasi Interaktif
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Panduan visual etika batuk, batuk efektif, nutrisi, dan pencegahan penularan.
            </div>
          </div>

          <div className="auth-feature-item">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 800,
                marginBottom: 4,
              }}
            >
              <Activity size={18} /> Integrasi Petugas Faskes
            </div>
            <div style={{ fontSize: '0.82rem', opacity: 0.9, lineHeight: 1.45 }}>
              Petugas puskesmas Anda dapat meninjau catatan minum obat.
            </div>
          </div>
        </div>
      </div>

      {/* Right Form Panel */}
      <div className="auth-panel">
        <div className="auth-card">
          <div className="segmented">
            {['patient', 'staff'].map((r) => (
              <button
                key={r}
                type="button"
                className={role === r ? 'active' : ''}
                onClick={() => change('login', r)}
              >
                {r === 'patient' ? 'Pasien TB' : 'Panel Perawat'}
              </button>
            ))}
          </div>
          <h2>
            {staff
              ? 'Masuk sebagai petugas'
              : register
                ? 'Daftar pasien'
                : activate
                  ? 'Aktivasi akun lama'
                  : 'Masuk sebagai pasien'}
          </h2>
          <form key={role + mode} onSubmit={submit}>
            {activate ? (
              <label className="field">
                Kode dari petugas (berlaku 15 menit)
                <input className="input" name="code" required autoComplete="one-time-code" />
              </label>
            ) : staff ? (
              <label className="field">
                Email petugas
                <input
                  className="input"
                  type="email"
                  name="email"
                  required
                  autoComplete="username"
                />
              </label>
            ) : (
              <label className="field">
                Nama lengkap
                <input className="input" name="full_name" required autoComplete="username" />
              </label>
            )}
            {(register || needsBirth) && (
              <label className="field">
                Tanggal lahir
                <input className="input" type="date" name="birth_date" max={today} required />
              </label>
            )}
            {register && (
              <>
                <label className="field">
                  Nomor HP (opsional)
                  <input className="input" type="tel" name="phone" />
                </label>
                <label className="field">
                  Puskesmas
                  <select className="input" name="clinic_id" required>
                    {clinics.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Tanggal mulai pengobatan
                  <input
                    className="input"
                    type="date"
                    name="treatment_start_date"
                    max={today}
                    required
                  />
                </label>
                <label className="field">
                  Jam pengingat (WIB)
                  <input
                    className="input"
                    type="time"
                    name="reminder_time"
                    defaultValue="07:00"
                    required
                  />
                </label>
              </>
            )}
            <label className="field">
              Kata sandi {mode !== 'login' && '(minimal 8 karakter)'}
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  style={{ paddingRight: 44 }}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  name="password"
                  required
                  minLength={8}
                  maxLength={128}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    color: '#64748b',
                    cursor: 'pointer',
                    padding: 4,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>
            {error && (
              <p className="alert-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy
                ? 'Memproses…'
                : register
                  ? 'Daftar pasien'
                  : activate
                    ? 'Buat kata sandi'
                    : 'Masuk'}
            </button>
          </form>
          {!staff && (
            <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
              {mode === 'login' ? (
                <>
                  <button type="button" className="btn btn-outline" onClick={() => change('register')}>
                    Daftar sebagai pasien
                  </button>
                  <button type="button" className="btn btn-outline" onClick={() => change('activate')}>
                    Aktivasi akun lama
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-outline" onClick={() => change('login')}>
                  Kembali ke login
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
