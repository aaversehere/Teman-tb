import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Clock, Film, Play, X } from 'lucide-react';
import { api } from '../api/client.js';
import CartoonVideoPlayer from '../components/CartoonVideoPlayer.jsx';

const CATEGORIES = [
  'Semua',
  'Etika Batuk',
  'Batuk Efektif',
  'Dasar TB Paru',
  'Pengobatan OAT',
  'Pencegahan',
  'Efek Samping',
  'Nutrisi',
];

function formatDurationBadge(seconds) {
  const sec = Number(seconds) || 60;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} dtk`;
  return s > 0 ? `${m} mnt ${s} dtk` : `${m} mnt`;
}

export default function EducationPage() {
  const [category, setCategory] = useState('Semua');
  const [articles, setArticles] = useState([]);
  const [selected, setSelected] = useState(null);
  const [showText, setShowText] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getEducation(category)
      .then((d) => setArticles(d.articles || []))
      .finally(() => setLoading(false));
  }, [category]);

  function openArticle(article) {
    setSelected(article);
    setShowText(false);
  }

  return (
    <div className="content">
      <div className="card">
        <h2 className="card-title">
          <BookOpen size={19} color="#167D78" /> Video & Edukasi TB Paru
        </h2>
        <p className="muted" style={{ margin: '0 0 12px' }}>
          Tonton video edukasi & animasi kartun seputar etika batuk, pengobatan OAT, pencegahan penularan, dan nutrisi pemulihan.
        </p>

        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className="demo-chip"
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
        <div className="card muted">Memuat video edukasi...</div>
      ) : (
        articles.map((article) => {
          const sceneCount = Array.isArray(article.video_scenes) ? article.video_scenes.length : 0;
          const hasRealVideo = Boolean(article.video_url);
          return (
            <article
              key={article.id}
              className="card"
              style={{ cursor: 'pointer' }}
              onClick={() => openArticle(article)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="badge badge-teal">{article.category}</span>
                <span className="muted" style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Clock size={13} /> {article.read_minutes} mnt baca
                </span>
              </div>
              <h3 style={{ margin: '0 0 6px', fontSize: '0.98rem' }}>{article.title}</h3>
              <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                {article.summary}
              </p>

              <div className="edu-video-thumb">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Film size={18} color="#167D78" />
                  <div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#167D78' }}>
                      {hasRealVideo
                        ? 'Video Edukasi Resmi + Kartun'
                        : `Video Kartun Animasi (${sceneCount || 1} adegan)`}
                    </div>
                    <div className="muted" style={{ fontSize: '0.74rem' }}>
                      Durasi {formatDurationBadge(article.video_duration)} • Ketuk untuk menonton
                    </div>
                  </div>
                </div>
                <span className="edu-video-play-pill">
                  <Play size={12} fill="#ffffff" /> Tonton
                </span>
              </div>
            </article>
          );
        })
      )}

      {selected && (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
              <span className="badge badge-teal">{selected.category}</span>
              <button
                type="button"
                onClick={() => setSelected(null)}
                style={{ border: 'none', background: '#f1f5f9', borderRadius: 10, padding: 6, cursor: 'pointer' }}
                aria-label="Tutup video edukasi"
              >
                <X size={18} />
              </button>
            </div>
            <h2 style={{ margin: '10px 0 12px', fontSize: '1.08rem', lineHeight: 1.35 }}>
              {selected.title}
            </h2>

            <CartoonVideoPlayer article={selected} />

            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ width: '100%', padding: '9px 12px', fontSize: '0.84rem' }}
                onClick={() => setShowText((v) => !v)}
              >
                {showText ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                <span>{showText ? 'Sembunyikan Ringkasan Teks' : 'Baca Ringkasan Materi Lengkap'}</span>
              </button>

              {showText && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 12,
                    borderRadius: 12,
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    whiteSpace: 'pre-line',
                    fontSize: '0.88rem',
                    lineHeight: 1.6,
                    color: '#1e293b',
                  }}
                >
                  {selected.content}
                </div>
              )}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ marginTop: 14 }}
              onClick={() => setSelected(null)}
            >
              Saya Mengerti
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
