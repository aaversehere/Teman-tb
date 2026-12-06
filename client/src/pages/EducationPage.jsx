import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Film,
  HeartPulse,
  Info,
  Pill,
  Play,
  ShieldPlus,
  Sparkles,
  Stethoscope,
  X,
} from 'lucide-react';
import { api } from '../api/client.js';
import CartoonVideoPlayer from '../components/CartoonVideoPlayer.jsx';

const CATEGORIES = [
  'Semua',
  'Pengertian TB',
  'Penularan & Fakta',
  'Pengobatan OAT',
  'Pencegahan & TPT',
  'Efek Samping',
  'Nutrisi & Pemulihan',
  'Batuk Efektif',
  'Etika Batuk',
  'Cuci Tangan',
];

function formatDurationLabel(seconds) {
  const sec = Math.max(1, Math.round(Number(seconds) || 60));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} dtk`;
  return s > 0 ? `${m} mnt ${s} dtk` : `${m} mnt`;
}

function getArticleVisualMeta(category) {
  switch (category) {
    case 'Pengertian TB':
      return {
        icon: Stethoscope,
        gradient: 'linear-gradient(135deg, #167D78 0%, #42B8A5 100%)',
        subtitle: 'Dasar Medis & Gejala TB Paru',
      };
    case 'Penularan & Fakta':
      return {
        icon: Info,
        gradient: 'linear-gradient(135deg, #0f766e 0%, #2dd4bf 100%)',
        subtitle: 'Mekanisme Droplet & Mitos vs Fakta',
      };
    case 'Pengobatan OAT':
      return {
        icon: Pill,
        gradient: 'linear-gradient(135deg, #115e59 0%, #14b8a6 100%)',
        subtitle: 'Fase Intensif, Lanjutan & Cegah TB-RO',
      };
    case 'Pencegahan & TPT':
      return {
        icon: ShieldPlus,
        gradient: 'linear-gradient(135deg, #0d9488 0%, #34d399 100%)',
        subtitle: 'Lingkungan Sehat & TPT Keluarga',
      };
    case 'Efek Samping':
      return {
        icon: AlertTriangle,
        gradient: 'linear-gradient(135deg, #b45309 0%, #f59e0b 100%)',
        subtitle: 'Reaksi Wajar vs Tanda Bahaya Obat',
      };
    case 'Nutrisi & Pemulihan':
      return {
        icon: HeartPulse,
        gradient: 'linear-gradient(135deg, #15803d 0%, #4ade80 100%)',
        subtitle: 'Gizi TKTP & Pola Hidup Pemulihan',
      };
    default:
      return {
        icon: Sparkles,
        gradient: 'linear-gradient(135deg, #167D78 0%, #42B8A5 100%)',
        subtitle: 'Materi Edukasi Kesehatan TB',
      };
  }
}

export default function EducationPage() {
  const [formatFilter, setFormatFilter] = useState('all'); // all | video | reading
  const [category, setCategory] = useState('Semua');
  const [articles, setArticles] = useState([]);
  const [durations, setDurations] = useState({});
  const [selected, setSelected] = useState(null);
  const [showTextInVideo, setShowTextInVideo] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getEducation(category)
      .then((d) => setArticles(d.articles || []))
      .finally(() => setLoading(false));
  }, [category]);

  const videoItems = useMemo(
    () => articles.filter((a) => Boolean(a.video_url)),
    [articles]
  );
  const readingItems = useMemo(
    () => articles.filter((a) => !a.video_url),
    [articles]
  );

  function openArticle(article) {
    setSelected(article);
    setShowTextInVideo(!article.video_url);
  }

  return (
    <div className="content">
      {/* Header & Filter Card */}
      <div className="card">
        <h2 className="card-title">
          <BookOpen size={19} color="#167D78" /> Pusat Video & Edukasi Lengkap TB Paru
        </h2>
        <p className="muted" style={{ margin: '0 0 12px' }}>
          Pelajari materi lengkap seputar pengertian TB Paru, cara penularan, pengobatan OAT,
          pencegahan & TPT keluarga, efek samping obat, nutrisi pemulihan, serta tonton 3 video
          panduan praktik kesehatan resmi.
        </p>

        {/* Format Switcher */}
        <div
          style={{
            display: 'flex',
            gap: 8,
            flexWrap: 'wrap',
            marginBottom: 12,
          }}
        >
          {[
            { id: 'all', label: 'Semua Materi & Video' },
            { id: 'reading', label: 'Materi Bacaan TB Paru' },
            { id: 'video', label: 'Video Praktik Edukasi (3)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFormatFilter(tab.id)}
              className={`btn btn-sm ${formatFilter === tab.id ? 'btn-primary' : 'btn-outline'}`}
              style={{ width: 'auto' }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Topic Chips */}
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className="filter-chip"
              style={{
                whiteSpace: 'nowrap',
                background: category === cat ? '#167D78' : '#f8fafc',
                color: category === cat ? '#ffffff' : '#0f172a',
                borderColor: category === cat ? '#167D78' : '#cbd5e1',
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card muted">Memuat materi dan video edukasi TB...</div>
      ) : articles.length === 0 ? (
        <div className="card muted">Belum ada materi edukasi pada kategori ini.</div>
      ) : (
        <>
          {/* =================================================================
              BAGIAN 1: VIDEO PANDUAN PRAKTIK KESEHATAN (3 VIDEO RESMI)
              ================================================================= */}
          {(formatFilter === 'all' || formatFilter === 'video') && videoItems.length > 0 && (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10,
                  paddingLeft: 2,
                }}
              >
                <Film size={18} color="#167D78" />
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800 }}>
                  Video Panduan Praktik Kesehatan ({videoItems.length} Video)
                </h3>
              </div>

              <div className="edu-grid">
                {videoItems.map((article) => {
                  const actualSec = durations[article.id] || article.video_duration;
                  return (
                    <article
                      key={article.id}
                      className="card"
                      style={{
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                      onClick={() => openArticle(article)}
                    >
                      <div>
                        <div
                          style={{
                            position: 'relative',
                            borderRadius: 14,
                            overflow: 'hidden',
                            background: '#0f172a',
                            marginBottom: 12,
                            aspectRatio: '16 / 9',
                            border: '1.5px solid #c5e6dd',
                          }}
                        >
                          <video
                            src={`${article.video_url}#t=0.5`}
                            muted
                            playsInline
                            preload="metadata"
                            onLoadedMetadata={(e) => {
                              const dur = e.currentTarget.duration;
                              if (Number.isFinite(dur) && dur > 0) {
                                setDurations((prev) => ({ ...prev, [article.id]: dur }));
                              }
                            }}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block',
                              pointerEvents: 'none',
                            }}
                          />
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background:
                                'linear-gradient(180deg, rgba(15,23,42,0.12) 0%, rgba(15,23,42,0.55) 100%)',
                              display: 'grid',
                              placeItems: 'center',
                            }}
                          >
                            <span
                              style={{
                                width: 48,
                                height: 48,
                                borderRadius: '999px',
                                background: 'rgba(22, 125, 120, 0.92)',
                                border: '2.5px solid #ffffff',
                                color: '#ffffff',
                                display: 'grid',
                                placeItems: 'center',
                                boxShadow: '0 8px 20px rgba(15,23,42,0.35)',
                              }}
                            >
                              <Play size={20} fill="#ffffff" />
                            </span>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 6,
                          }}
                        >
                          <span className="badge badge-teal">{article.category}</span>
                          <span
                            className="muted"
                            style={{
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Clock size={13} /> {formatDurationLabel(actualSec)}
                          </span>
                        </div>
                        <h4 style={{ margin: '0 0 6px', fontSize: '0.98rem' }}>{article.title}</h4>
                        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                          {article.summary}
                        </p>
                      </div>

                      <div className="edu-video-thumb" style={{ marginTop: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Film size={18} color="#167D78" />
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#167D78' }}>
                            Putar Video Edukasi
                          </div>
                        </div>
                        <span className="edu-video-play-pill">
                          <Play size={12} fill="#ffffff" /> Tonton
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* =================================================================
              BAGIAN 2: MATERI BACAAN & PENGETAHUAN LENGKAP TB PARU
              ================================================================= */}
          {(formatFilter === 'all' || formatFilter === 'reading') && readingItems.length > 0 && (
            <div style={{ marginTop: formatFilter === 'all' && videoItems.length > 0 ? 6 : 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 10,
                  paddingLeft: 2,
                }}
              >
                <BookOpen size={18} color="#167D78" />
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800 }}>
                  Materi Edukasi & Panduan Lengkap TB Paru ({readingItems.length} Topik)
                </h3>
              </div>

              <div className="edu-grid">
                {readingItems.map((article) => {
                  const visual = getArticleVisualMeta(article.category);
                  const TopicIcon = visual.icon;
                  return (
                    <article
                      key={article.id}
                      className="card"
                      style={{
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                      onClick={() => openArticle(article)}
                    >
                      <div>
                        {/* Thematic Banner Header */}
                        <div
                          style={{
                            borderRadius: 14,
                            padding: '16px 14px',
                            background: visual.gradient,
                            color: '#ffffff',
                            marginBottom: 12,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 12,
                          }}
                        >
                          <div
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: 12,
                              background: 'rgba(255, 255, 255, 0.2)',
                              display: 'grid',
                              placeItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <TopicIcon size={22} />
                          </div>
                          <div>
                            <div style={{ fontSize: '0.74rem', opacity: 0.9, fontWeight: 700 }}>
                              MATERI EDUKASI TB
                            </div>
                            <div style={{ fontSize: '0.88rem', fontWeight: 800, marginTop: 1 }}>
                              {visual.subtitle}
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            marginBottom: 6,
                          }}
                        >
                          <span className="badge badge-teal">{article.category}</span>
                          <span
                            className="muted"
                            style={{
                              fontSize: '0.76rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Clock size={13} /> {article.read_minutes} mnt baca
                          </span>
                        </div>
                        <h4 style={{ margin: '0 0 6px', fontSize: '0.98rem' }}>{article.title}</h4>
                        <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                          {article.summary}
                        </p>
                      </div>

                      <div className="edu-video-thumb" style={{ marginTop: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <BookOpen size={17} color="#167D78" />
                          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#167D78' }}>
                            Panduan & Penjelasan Lengkap
                          </div>
                        </div>
                        <span className="edu-video-play-pill">Baca Materi</span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* =====================================================================
          MODAL DETAIL VIDEO ATAU MATERI BACAAN TB
          ===================================================================== */}
      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-card" style={{ maxWidth: 680 }} onClick={(e) => e.stopPropagation()}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 10,
              }}
            >
              <span className="badge badge-teal">{selected.category}</span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                style={{
                  border: 'none',
                  background: '#f1f5f9',
                  borderRadius: 10,
                  padding: 6,
                  cursor: 'pointer',
                }}
                aria-label="Tutup materi edukasi"
              >
                <X size={18} />
              </button>
            </div>
            <h2 style={{ margin: '10px 0 12px', fontSize: '1.14rem', lineHeight: 1.35 }}>
              {selected.title}
            </h2>

            {selected.video_url ? (
              <>
                <CartoonVideoPlayer article={selected} />

                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ width: '100%', padding: '9px 12px', fontSize: '0.84rem' }}
                    onClick={() => setShowTextInVideo((v) => !v)}
                  >
                    {showTextInVideo ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    <span>
                      {showTextInVideo
                        ? 'Sembunyikan Panduan Teks'
                        : 'Baca Ringkasan Langkah-Langkah'}
                    </span>
                  </button>

                  {showTextInVideo && (
                    <div
                      style={{
                        marginTop: 10,
                        padding: 14,
                        borderRadius: 12,
                        background: '#f8fafc',
                        border: '1px solid #e2e8f0',
                        whiteSpace: 'pre-line',
                        fontSize: '0.9rem',
                        lineHeight: 1.65,
                        color: '#1e293b',
                      }}
                    >
                      {selected.content}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Full Reading Article View */
              <div>
                <div
                  style={{
                    background: '#DDF3ED',
                    border: '1px solid #42B8A5',
                    borderRadius: 12,
                    padding: '10px 14px',
                    fontSize: '0.84rem',
                    color: '#11625e',
                    fontWeight: 600,
                    marginBottom: 12,
                  }}
                >
                  {selected.summary}
                </div>

                <div
                  style={{
                    padding: '16px 18px',
                    borderRadius: 14,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    whiteSpace: 'pre-line',
                    fontSize: '0.92rem',
                    lineHeight: 1.7,
                    color: '#0f172a',
                  }}
                >
                  {selected.content}
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 14 }}
              onClick={() => setSelected(null)}
            >
              {selected.video_url ? 'Selesai Menonton' : 'Saya Sudah Memahami Materi'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
