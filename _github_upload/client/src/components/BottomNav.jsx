import { Activity, BellRing, BookOpen, Home, MessageCircle } from 'lucide-react';

const NAV_ITEMS = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'reminder', label: 'Pengingat', icon: BellRing },
  { id: 'education', label: 'Edukasi', icon: BookOpen },
  { id: 'monitoring', label: 'Pantau', icon: Activity },
  { id: 'consultation', label: 'Konsultasi', icon: MessageCircle },
];

export default function BottomNav({ activeTab, onChange }) {
  return (
    <nav className="bottom-nav" aria-label="Navigasi Pasien">
      {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`nav-item ${activeTab === id ? 'active' : ''}`}
          onClick={() => onChange(id)}
        >
          <span className="nav-dot">
            <Icon size={20} />
          </span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
