import { useCallback, useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { api } from './api/client.js';
import BottomNav, { NAV_ITEMS } from './components/BottomNav.jsx';
import MotivationModal from './components/MotivationModal.jsx';
import AuthPage from './pages/AuthPage.jsx';
import HomePage from './pages/HomePage.jsx';
import ReminderPage from './pages/ReminderPage.jsx';
import TptPage from './pages/TptPage.jsx';
import EducationPage from './pages/EducationPage.jsx';
import MonitoringPage from './pages/MonitoringPage.jsx';
import ConsultationPage from './pages/ConsultationPage.jsx';
import StaffDashboardPage from './pages/StaffDashboardPage.jsx';

const LEGACY_STORAGE_KEYS = ['teman_tb_session_user', 'teman_tb_session_v2'];
const STORAGE_KEY = 'teman_tb_session_v3';

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      LEGACY_STORAGE_KEYS.forEach((k) => localStorage.removeItem(k));
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState('home');
  const [dashboard, setDashboard] = useState(null);
  const [loadingDash, setLoadingDash] = useState(false);
  const [takingMed, setTakingMed] = useState(false);
  const [motivationModal, setMotivationModal] = useState(null);

  const loadDashboard = useCallback(async (patientId) => {
    setLoadingDash(true);
    try {
      const data = await api.getPatientDashboard(patientId);
      setDashboard(data);
    } catch {
      // Session invalid or DB reset
      localStorage.removeItem(STORAGE_KEY);
      setUser(null);
      setDashboard(null);
    } finally {
      setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'patient') {
      loadDashboard(user.id);
    }
  }, [user, loadDashboard]);

  function handleLogin(loggedInUser) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(loggedInUser));
    setUser(loggedInUser);
    setActiveTab('home');
  }

  function handleLogout() {
    localStorage.removeItem(STORAGE_KEY);
    setUser(null);
    setDashboard(null);
    setMotivationModal(null);
  }

  async function handleTakeMedication(notes = '') {
    if (!user || user.role !== 'patient') return;
    setTakingMed(true);
    try {
      const result = await api.takeMedication(user.id, notes);
      setMotivationModal(result);
      await loadDashboard(user.id);
    } finally {
      setTakingMed(false);
    }
  }

  if (!user) {
    return <AuthPage onLogin={handleLogin} />;
  }

  if (user.role === 'staff') {
    return <StaffDashboardPage staffUser={user} onLogout={handleLogout} />;
  }

  const activeNavMeta = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
  const patientName = dashboard?.patient?.full_name || user.full_name;
  const patientBirthDate = dashboard?.patient?.birth_date || user.birth_date || '-';
  const clinicName = dashboard?.patient?.clinic_name || 'Puskesmas Pendamping';

  return (
    <div className="app-shell">
      {/* Desktop / Laptop Left Sidebar */}
      <aside className="desktop-sidebar" aria-label="Navigasi Utama Desktop">
        <div>
          <div className="sidebar-brand">
            <img
              src="/logo-teman-tb.jpg"
              alt="Logo Teman TB"
              className="brand-logo-img"
              style={{ width: 44, height: 44 }}
            />
            <div>
              <div style={{ fontSize: '1.2rem', fontWeight: 800, lineHeight: 1.15 }}>Teman TB</div>
              <div style={{ fontSize: '0.7rem', fontWeight: 600, opacity: 0.88 }}>
                Sahabat dalam perjalanan sehat
              </div>
            </div>
          </div>

          <div className="sidebar-patient-box">
            <div style={{ fontSize: '0.74rem', opacity: 0.85 }}>Pasien Aktif</div>
            <div style={{ fontWeight: 800, fontSize: '0.98rem', marginTop: 2 }}>{patientName}</div>
            <div style={{ fontSize: '0.75rem', opacity: 0.88, marginTop: 4 }}>
              Lahir: {patientBirthDate}
            </div>
            <div style={{ fontSize: '0.75rem', opacity: 0.88, marginTop: 2 }}>{clinicName}</div>
          </div>

          <nav className="sidebar-nav-list">
            {NAV_ITEMS.map(({ id, fullLabel, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`sidebar-nav-btn ${activeTab === id ? 'active' : ''}`}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={19} />
                <span>{fullLabel}</span>
              </button>
            ))}
          </nav>
        </div>

        <button
          type="button"
          className="icon-btn"
          style={{ width: '100%', justifyContent: 'center', padding: '10px 14px', marginTop: 18 }}
          onClick={handleLogout}
        >
          <LogOut size={16} /> Keluar Akun
        </button>
      </aside>

      {/* Main Viewport Content */}
      <div className="app-main">
        <header className="topbar">
          {/* Mobile Header */}
          <div className="mobile-only-header">
            <div className="topbar-row">
              <div className="brand-pill">
                <img src="/logo-teman-tb.jpg" alt="Logo Teman TB" className="brand-logo-img" />
                <div>
                  <div style={{ lineHeight: 1.1 }}>Teman TB</div>
                  <div style={{ fontSize: '0.68rem', fontWeight: 500, opacity: 0.9 }}>
                    Sahabat dalam perjalanan sehat
                  </div>
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={handleLogout}>
                <LogOut size={15} /> Keluar
              </button>
            </div>

            <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: '0.82rem', opacity: 0.88 }}>Selamat datang,</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>{patientName}</div>
              <div style={{ fontSize: '0.78rem', opacity: 0.85 }}>
                Tgl Lahir: {patientBirthDate} · {clinicName}
              </div>
            </div>
          </div>

          {/* Desktop Topbar Summary */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
            className="desktop-only-header"
          >
            <div>
              <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                {activeNavMeta.fullLabel}
              </h1>
              <div className="muted" style={{ fontSize: '0.83rem', marginTop: 2 }}>
                Halo, <strong>{patientName}</strong> · Pendamping Faskes: {clinicName}
              </div>
            </div>
            {dashboard?.adherence && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="badge badge-teal">
                  {dashboard.patient.treatment_phase === 'lanjutan'
                    ? 'Fase Lanjutan'
                    : 'Fase Intensif'}
                </span>
                <span className={`badge badge-${dashboard.adherence.statusLevel}`}>
                  Kepatuhan OAT: {dashboard.adherence.percentage}%
                </span>
              </div>
            )}
          </div>
        </header>

        {loadingDash && !dashboard ? (
          <div className="content">
            <div className="card muted">Memuat data pengobatan Teman TB...</div>
          </div>
        ) : dashboard ? (
          <>
            {activeTab === 'home' && (
              <HomePage
                dashboard={dashboard}
                onNavigate={setActiveTab}
                onTakeMedication={handleTakeMedication}
                takingMed={takingMed}
              />
            )}
            {activeTab === 'reminder' && (
              <ReminderPage
                dashboard={dashboard}
                onTakeMedication={handleTakeMedication}
                takingMed={takingMed}
                onRefresh={() => loadDashboard(user.id)}
              />
            )}
            {activeTab === 'tpt' && (
              <TptPage
                dashboard={dashboard}
                onRefresh={() => loadDashboard(user.id)}
              />
            )}
            {activeTab === 'education' && <EducationPage />}
            {activeTab === 'monitoring' && (
              <MonitoringPage dashboard={dashboard} onRefresh={() => loadDashboard(user.id)} />
            )}
            {activeTab === 'consultation' && (
              <ConsultationPage
                dashboard={dashboard}
                onNavigate={setActiveTab}
                onRefresh={() => loadDashboard(user.id)}
              />
            )}
          </>
        ) : null}
      </div>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
      <MotivationModal data={motivationModal} onClose={() => setMotivationModal(null)} />
    </div>
  );
}
