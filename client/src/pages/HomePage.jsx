import {
  Activity,
  BellRing,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  MessageCircle,
  Pill,
  ShieldPlus,
  Sparkles,
} from 'lucide-react';
import AdherenceRing from '../components/AdherenceRing.jsx';

export default function HomePage({ dashboard, onNavigate, onTakeMedication, takingMed }) {
  const { patient, adherence, dailyQuote, tptSummary } = dashboard;
  const phaseLabel =
    patient.treatment_phase === 'lanjutan' ? 'Fase Lanjutan (4 Bln)' : 'Fase Intensif (2 Bln)';
  const totalTptMembers = tptSummary?.totalMembers || 0;
  const receivingTpt = tptSummary?.receivingTptCount || 0;

  return (
    <div className="content">
      <div className="page-grid-2">
        {/* Today's medication action card */}
        <div
          className="card"
          style={{
            height: '100%',
            background: adherence.takenToday
              ? 'linear-gradient(135deg, #DDF3ED 0%, #ffffff 100%)'
              : 'linear-gradient(135deg, #fffbeb 0%, #ffffff 100%)',
            borderColor: adherence.takenToday ? '#42B8A5' : '#fde68a',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 8,
            }}
          >
            <span className="badge badge-teal">{phaseLabel}</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569' }}>
              Hari ke-{adherence.elapsedDays} / {adherence.totalTargetDays}
            </span>
          </div>

          <h2 style={{ margin: '4px 0 6px', fontSize: '1.12rem' }}>
            {adherence.takenToday
              ? 'Obat Hari Ini Sudah Diminum!'
              : 'Waktunya Minum Obat TB Hari Ini'}
          </h2>
          <p className="muted" style={{ margin: '0 0 14px' }}>
            {adherence.takenToday
              ? 'Terima kasih sudah patuh menjaga jadwal OAT. Teruskan semangat sembuh Anda!'
              : `Jadwal pengingat harian Anda pukul ${patient.reminder_time} WIB. Catat segera setelah minum obat untuk mendapatkan kata motivasi penyemangat.`}
          </p>

          {adherence.takenToday ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                color: '#059669',
                fontWeight: 700,
                fontSize: '0.92rem',
              }}
            >
              <CheckCircle2 size={20} /> Tercatat Patuh Hari Ini
            </div>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={takingMed}
              onClick={() => onTakeMedication('Dicatat dari Beranda Teman TB')}
            >
              <Pill size={18} />
              {takingMed ? 'Menyimpan...' : 'Catat Minum Obat Sekarang'}
            </button>
          )}
        </div>

        {/* Adherence summary card */}
        <div
          className="card"
          style={{ display: 'flex', alignItems: 'center', gap: 16, height: '100%' }}
        >
          <AdherenceRing percentage={adherence.percentage} size={108} stroke={10} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className={`badge badge-${adherence.statusLevel}`}>{adherence.statusLabel}</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 4 }}>
              Kepatuhan Pengobatan Anda
            </div>
            <div className="muted" style={{ fontSize: '0.84rem' }}>
              {adherence.takenCount} dari {adherence.elapsedDays} hari jadwal telah diminum
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 14,
                marginTop: 10,
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#167D78',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Flame size={15} color="#d97706" /> Streak: {adherence.streak} hr
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Clock size={15} /> Sisa: {adherence.remainingDays} hr
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick navigation menu */}
      <div className="quick-grid">
        <button type="button" className="quick-tile" onClick={() => onNavigate('reminder')}>
          <span className="quick-tile-icon">
            <BellRing size={20} />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Pengingat Obat</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Pukul {patient.reminder_time} WIB
            </div>
          </div>
        </button>

        <button type="button" className="quick-tile" onClick={() => onNavigate('tpt')}>
          <span className="quick-tile-icon">
            <ShieldPlus size={20} />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>TPT Keluarga</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              {totalTptMembers > 0
                ? `${totalTptMembers} keluarga · ${receivingTpt} TPT`
                : 'Data & pantau TPT'}
            </div>
          </div>
        </button>

        <button type="button" className="quick-tile" onClick={() => onNavigate('monitoring')}>
          <span className="quick-tile-icon">
            <Activity size={20} />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Pemantauan</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Grafik % & keluhan
            </div>
          </div>
        </button>

        <button type="button" className="quick-tile" onClick={() => onNavigate('education')}>
          <span className="quick-tile-icon">
            <BookOpen size={20} />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Edukasi TB</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              Panduan TB Paru
            </div>
          </div>
        </button>

        <button type="button" className="quick-tile" onClick={() => onNavigate('consultation')}>
          <span className="quick-tile-icon">
            <MessageCircle size={20} />
          </span>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>Konsultasi</div>
            <div className="muted" style={{ fontSize: '0.76rem' }}>
              AI & WhatsApp Faskes
            </div>
          </div>
        </button>
      </div>

      {/* Daily Motivation Quote */}
      <div className="card" style={{ background: '#DDF3ED', borderColor: '#42B8A5' }}>
        <div className="card-title" style={{ color: '#167D78', fontSize: '0.94rem' }}>
          <Sparkles size={17} /> Semangat Hari Ini
        </div>
        <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.55, color: '#167D78' }}>
          “{dailyQuote}”
        </p>
      </div>
    </div>
  );
}
