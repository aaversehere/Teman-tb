import { useCallback, useEffect, useState } from 'react';
import { HeartPulse, LogOut } from 'lucide-react';
import { api } from './api/client.js';
import BottomNav from './components/BottomNav.jsx';
import MotivationModal from './components/MotivationModal.jsx';
import AuthPage from './pages/AuthPage.jsx';
import HomePage from './pages/HomePage.jsx';
import ReminderPage from './pages/ReminderPage.jsx';
import EducationPage from './pages/EducationPage.jsx';
import MonitoringPage from './pages/MonitoringPage.jsx';
import ConsultationPage from './pages/ConsultationPage.jsx';
import StaffDashboardPage from './pages/StaffDashboardPage.jsx';

const STORAGE_KEY = 'teman_tb_session_user';

export default function App() {
  const [user, setUser] = useState(() => {
    try {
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

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-row">
          <div className="brand-pill">
            <HeartPulse size={22} />
            <span>Teman TB</span>
          </div>
          <button type="button" className="icon-btn" onClick={handleLogout}>
            <LogOut size={15} /> Keluar
          </button>
        </div>

        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: '0.82rem', opacity: 0.88 }}>Selamat datang,</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>
            {dashboard?.patient?.full_name || user.full_name}
          </div>
          <div style={{ fontSize: '0.78rem', opacity: 0.85 }}>
            Tgl Lahir: {dashboard?.patient?.birth_date || user.birth_date || '-'} · {dashboard?.patient?.clinic_name || 'Puskesmas Pendamping'}
          </div>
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
          {activeTab === 'education' && <EducationPage />}
          {activeTab === 'monitoring' && (
            <MonitoringPage dashboard={dashboard} onRefresh={() => loadDashboard(user.id)} />
          )}
          {activeTab === 'consultation' && <ConsultationPage dashboard={dashboard} />}
        </>
      ) : null}

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
      <MotivationModal data={motivationModal} onClose={() => setMotivationModal(null)} />
    </div>
  );
}
