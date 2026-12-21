import { Award, Flame, HeartHandshake, Sparkles } from 'lucide-react';

export default function MotivationModal({ data, onClose }) {
  if (!data) return null;
  const { motivation, adherence } = data;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card" style={{ textAlign: 'center' }}>
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #42B8A5, #167D78)',
            color: '#ffffff',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 14px',
            boxShadow: '0 10px 24px rgba(22, 125, 120, 0.3)',
          }}
        >
          <HeartHandshake size={34} />
        </div>

        <span className="badge badge-teal" style={{ marginBottom: 10 }}>
          <Award size={14} /> {motivation.badge}
        </span>

        <h2 style={{ margin: '4px 0 8px', fontSize: '1.22rem', color: '#0f172a' }}>
          {motivation.title}
        </h2>

        <p
          style={{
            margin: '0 0 14px',
            fontSize: '0.96rem',
            lineHeight: 1.55,
            color: '#1e293b',
            background: '#DDF3ED',
            padding: '14px',
            borderRadius: 14,
            border: '1px solid #42B8A5',
          }}
        >
          “{motivation.message}”
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div style={{ background: '#f8fafc', padding: 10, borderRadius: 12 }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Kepatuhan Saat Ini</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
              {adherence.percentage}%
            </div>
          </div>
          <div style={{ background: '#f8fafc', padding: 10, borderRadius: 12 }}>
            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Streak Berturut</div>
            <div
              style={{
                fontSize: '1.25rem',
                fontWeight: 800,
                color: '#d97706',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Flame size={18} /> {adherence.streak} hari
            </div>
          </div>
        </div>

        <p className="muted" style={{ margin: '0 0 16px', fontSize: '0.82rem' }}>
          <Sparkles size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
          Konfirmasi minum obat berhasil disimpan.
        </p>

        <button className="btn btn-primary" onClick={onClose}>
          Terima Kasih, Lanjutkan!
        </button>
      </div>
    </div>
  );
}
