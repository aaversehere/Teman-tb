import { useEffect, useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Clock, Film, Play, X } from 'lucide-react';
import { api } from '../api/client.js';
import CartoonVideoPlayer from '../components/CartoonVideoPlayer.jsx';

const CATEGORIES = ['Semua', 'Batuk Efektif', 'Etika Batuk', 'Cuci Tangan'];

function formatDurationLabel(seconds) {
  const sec = Math.max(1, Math.round(Number(seconds) || 60));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s} dtk`;
  return s > 0 ? `${m} mnt ${s} dtk` : `${m} mnt`;
}

export default function EducationPage() {
  const [category, setCategory] = useState('Semua');
  const [articles, setArticles] = useState([]);
  const [durations, setDurations] = useState({});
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
          Simak 3 video panduan edukasi kesehatan resmi seputar teknik batuk efektif, etika batuk,
          dan langkah mencuci tangan yang benar untuk mendukung kesembuhan serta melindungi keluarga.
        </p>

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
        <div className="card muted">Memuat video edukasi...</div>
      ) : articles.length === 0 ? (
        <div className="card muted">Belum ada video edukasi pada kategori ini.</div>
      ) : (
        <div className="edu-grid">
          {articles.map((article) => {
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
                  {/* Live MP4 Preview Frame */}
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
                  <h3 style={{ margin: '0 0 6px', fontSize: '1rem' }}>{article.title}</h3>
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
      )}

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
                aria-label="Tutup video edukasi"
              >
                <X size={18} />
              </button>
            </div>
            <h2 style={{ margin: '10px 0 12px', fontSize: '1.1rem', lineHeight: 1.35 }}>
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
                <span>
                  {showText ? 'Sembunyikan Panduan Teks' : 'Baca Ringkasan Langkah-Langkah'}
                </span>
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
              Selesai Menonton
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
