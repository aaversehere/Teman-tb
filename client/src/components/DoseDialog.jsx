import { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload } from 'lucide-react';

function stamp() {
  return (
    new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }) + ' WIB'
  );
}

function drawTimemarkedJpeg(source, srcWidth, srcHeight, mirror = false) {
  const maxSide = 720;
  const scale = Math.min(1, maxSide / Math.max(srcWidth, srcHeight));
  const width = Math.max(1, Math.round(srcWidth * scale));
  const height = Math.max(1, Math.round(srcHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.save();
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, width, height);
  ctx.restore();

  const mainFont = Math.max(14, Math.round(width / 24));
  const subFont = Math.max(12, Math.round(width / 30));
  const padX = Math.max(10, Math.round(width * 0.03));
  const barHeight = Math.round(mainFont + subFont + 20);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(0, height - barHeight, width, barHeight);

  ctx.fillStyle = '#5eead4';
  ctx.font = `bold ${subFont}px sans-serif`;
  ctx.fillText('Teman TB • Bukti Minum Obat', padX, height - mainFont - 10, width - padX * 2);

  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${mainFont}px sans-serif`;
  ctx.fillText(stamp(), padX, height - 9, width - padX * 2);

  for (const quality of [0.78, 0.65, 0.5]) {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= 440000) {
      return dataUrl;
    }
  }
  return canvas.toDataURL('image/jpeg', 0.4);
}

export default function DoseDialog({ save, busy, close }) {
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const [camera, setCamera] = useState(true);
  const [facingMode, setFacingMode] = useState('user');
  const [photo, setPhoto] = useState('');
  const [time, setTime] = useState(stamp);
  const [error, setError] = useState('');

  useEffect(() => {
    const timer = setInterval(() => setTime(stamp()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!camera) return undefined;
    let active = true;
    let stream = null;
    const stop = () => stream?.getTracks().forEach((t) => t.stop());

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (active) {
          setError('Kamera langsung tidak didukung di browser ini. Gunakan tombol Kamera Perangkat.');
          setCamera(false);
        }
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        if (!active) {
          stop();
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        if (active) {
          setError(
            'Izin kamera tidak tersedia atau kamera sedang dipakai. Izinkan kamera atau gunakan tombol Kamera Perangkat.',
          );
          setCamera(false);
        }
      }
    }
    start();
    return () => {
      active = false;
      stop();
    };
  }, [camera, facingMode]);

  function capture() {
    const v = videoRef.current;
    if (!v || !v.videoWidth || !v.videoHeight || v.readyState < 2) {
      setError('Tunggu hingga tampilan kamera siap.');
      return;
    }
    setError('');
    const dataUrl = drawTimemarkedJpeg(v, v.videoWidth, v.videoHeight, facingMode === 'user');
    setPhoto(dataUrl);
    setCamera(false);
  }

  function handleFallbackFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const dataUrl = drawTimemarkedJpeg(img, img.naturalWidth, img.naturalHeight, false);
        setPhoto(dataUrl);
        setCamera(false);
      };
      img.onerror = () => {
        setError('Gagal membaca foto dari perangkat. Silakan coba lagi.');
      };
      img.src = String(reader.result || '');
    };
    reader.onerror = () => setError('Gagal membuka foto dari perangkat.');
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function submit() {
    if (!photo) {
      setError('Ambil foto selfie ber-timemark terlebih dahulu sebelum menyimpan.');
      return;
    }
    setCamera(false);
    try {
      await save(photo);
      close();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Konfirmasi minum obat dengan foto selfie"
    >
      <div className="modal-card" style={{ display: 'grid', gap: 12, maxWidth: 460 }}>
        <h2 style={{ margin: 0 }}>Konfirmasi Minum Obat</h2>
        <div className="muted" style={{ fontSize: '0.86rem' }}>
          Wajib mengambil foto selfie dengan timemark tanggal &amp; jam WIB sebagai bukti minum
          obat. Foto hanya dapat dilihat oleh Anda dan petugas puskesmas hingga pengobatan selesai.
        </div>

        {error && (
          <div className="alert-error" role="alert">
            {error}
          </div>
        )}

        {camera && (
          <div
            style={{
              position: 'relative',
              borderRadius: 12,
              overflow: 'hidden',
              background: '#111827',
            }}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              style={{
                width: '100%',
                maxHeight: '46vh',
                display: 'block',
                objectFit: 'cover',
                transform: facingMode === 'user' ? 'scaleX(-1)' : 'none',
              }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                padding: '8px 12px',
                background: 'rgba(0, 0, 0, 0.72)',
                color: '#ffffff',
                lineHeight: 1.3,
              }}
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5eead4' }}>
                Teman TB • Bukti Minum Obat
              </div>
              <div style={{ fontSize: '0.86rem', fontWeight: 800 }}>{time}</div>
            </div>
          </div>
        )}

        {photo && (
          <img
            src={photo}
            alt="Pratinjau foto selfie ber-timemark"
            style={{
              maxHeight: '46vh',
              width: '100%',
              objectFit: 'contain',
              borderRadius: 12,
              background: '#0f172a',
            }}
          />
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="user"
          onChange={handleFallbackFile}
          style={{ display: 'none' }}
        />

        {photo ? (
          <>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={submit}>
              {busy ? 'Mengirim bukti...' : 'Kirim Bukti & Konfirmasi Minum Obat'}
            </button>
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => {
                setError('');
                setPhoto('');
                setCamera(true);
              }}
            >
              <Camera size={16} /> Foto Ulang
            </button>
          </>
        ) : (
          <>
            {camera ? (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                <button type="button" className="btn btn-primary" disabled={busy} onClick={capture}>
                  <Camera size={17} /> Ambil Foto Selfie
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  disabled={busy}
                  onClick={() =>
                    setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))
                  }
                  aria-label="Ganti kamera depan atau belakang"
                  title="Ganti kamera"
                >
                  <RefreshCw size={17} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setCamera(true);
                }}
              >
                <Camera size={17} /> Buka Kamera Selfie
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} /> Gunakan Kamera Perangkat
            </button>
          </>
        )}

        <button type="button" className="btn btn-outline" disabled={busy} onClick={close}>
          Batal
        </button>
      </div>
    </div>
  );
}
