import { useState } from 'react';
import { Download, Film, Volume2 } from 'lucide-react';

function formatDurationText(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function CartoonVideoPlayer({ article }) {
  const [detectedDuration, setDetectedDuration] = useState(0);
  const videoUrl = article?.video_url || '';
  const safeFilename = `${String(article?.title || 'edukasi-teman-tb')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')}.mp4`;

  return (
    <div className="cartoon-player">
      <div className="cartoon-stage" style={{ background: '#0f172a' }}>
        <div className="cartoon-stage-top">
          <span className="cartoon-live-pill">
            <Film size={12} /> VIDEO EDUKASI RESMI
          </span>
          <span className="cartoon-counter">
            {article?.category || 'Edukasi TB'}
            {detectedDuration > 0 ? ` • ${formatDurationText(detectedDuration)}` : ''}
          </span>
        </div>

        <video
          key={videoUrl}
          controls
          autoPlay
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDetectedDuration(e.currentTarget.duration);
            }
          }}
          style={{
            display: 'block',
            width: '100%',
            maxHeight: 460,
            background: '#0f172a',
          }}
        >
          <source src={videoUrl} type="video/mp4" />
          Browser Anda tidak mendukung pemutaran video MP4 secara langsung.
        </video>

        <div
          className="cartoon-caption-box"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div
            style={{
              fontSize: '0.8rem',
              color: '#e2e8f0',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Volume2 size={15} /> Nyalakan suara dan gunakan layar penuh untuk pengalaman belajar
            terbaik.
          </div>
          <a
            href={videoUrl}
            download={safeFilename}
            className="cartoon-ctrl-btn"
            style={{ textDecoration: 'none', flexShrink: 0 }}
          >
            <Download size={14} /> Unduh Video (.mp4)
          </a>
        </div>
      </div>
    </div>
  );
}
