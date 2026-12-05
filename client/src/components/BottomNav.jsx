import { Activity, BellRing, BookOpen, Home, MessageCircle, ShieldPlus } from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'home', label: 'Beranda', fullLabel: 'Beranda Utama', icon: Home },
  { id: 'reminder', label: 'Pengingat', fullLabel: 'Pengingat Obat OAT', icon: BellRing },
  { id: 'tpt', label: 'TPT', fullLabel: 'TPT Keluarga', icon: ShieldPlus },
  { id: 'education', label: 'Edukasi', fullLabel: 'Video & Edukasi TB', icon: BookOpen },
  { id: 'monitoring', label: 'Pantau', fullLabel: 'Pemantauan Gejala', icon: Activity },
  { id: 'consultation', label: 'Konsultasi', fullLabel: 'Konsultasi AI & Faskes', icon: MessageCircle },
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
            <Icon size={19} />
          </span>
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
