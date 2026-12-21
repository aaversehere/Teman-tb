import { useEffect, useRef, useState } from 'react';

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

export default function DoseDialog({ save, busy, close }) {
  const video = useRef(null);
  const [camera, setCamera] = useState(false);
  const [photo, setPhoto] = useState('');
  const [time, setTime] = useState(stamp);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!camera) return;
    let active = true,
      stream;
    const timer = setInterval(() => setTime(stamp()), 1000);
    const stop = () => stream?.getTracks().forEach((t) => t.stop());
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
        if (!active) {
          stop();
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
      } catch {
        if (active) {
          setError('Kamera tidak tersedia. Periksa izin atau lanjutkan tanpa foto.');
          setCamera(false);
        }
      }
    }
    start();
    return () => {
      active = false;
      clearInterval(timer);
      stop();
    };
  }, [camera]);
  function capture() {
    const v = video.current;
    if (!v.videoWidth || !v.videoHeight || v.readyState < 2) {
      setError('Tunggu hingga kamera siap.');
      return;
    }
    setError('');
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = v.videoWidth * scale;
    canvas.height = v.videoHeight * scale;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const font = Math.round(canvas.width / 22);
    ctx.fillStyle = 'rgba(0,0,0,.7)';
    ctx.fillRect(0, canvas.height - 2 * font, canvas.width, 2 * font);
    ctx.fillStyle = 'white';
    ctx.font = 'bold ' + font + 'px sans-serif';
    ctx.fillText(stamp(), font / 2, canvas.height - font * 0.65, canvas.width - font);
    setPhoto(canvas.toDataURL('image/jpeg', 0.78));
    setCamera(false);
  }
  async function submit(image) {
    setCamera(false);
    try {
      await save(image);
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
      aria-label="Konfirmasi minum obat"
    >
      <div className="modal-card" style={{ display: 'grid', gap: 12 }}>
        <h2 style={{ margin: 0 }}>Konfirmasi minum obat</h2>
        <div className="muted">
          Selfie opsional. Anda dan petugas puskesmas Anda dapat melihat foto sampai pengobatan
          dinyatakan selesai.
        </div>
        {error && <div className="alert-error">{error}</div>}
        {camera && (
          <div style={{ position: 'relative' }}>
            <video
              ref={video}
              playsInline
              muted
              autoPlay
              style={{ width: '100%', maxHeight: '46vh', background: '#111' }}
            />
            <div
              style={{
                position: 'absolute',
                bottom: 5,
                left: 0,
                right: 0,
                padding: 8,
                background: '#000b',
                color: 'white',
              }}
            >
              {time}
            </div>
          </div>
        )}
        {photo && (
          <img
            src={photo}
            alt="Pratinjau selfie"
            style={{ maxHeight: '46vh', width: '100%', objectFit: 'contain' }}
          />
        )}
        {photo && (
          <button className="btn btn-primary" disabled={busy} onClick={() => submit(photo)}>
            Kirim dengan foto
          </button>
        )}
        <button
          className="btn btn-outline"
          disabled={busy}
          onClick={() => {
            if (camera) capture();
            else {
              setError('');
              setPhoto('');
              setCamera(true);
            }
          }}
        >
          {camera ? 'Ambil foto' : photo ? 'Foto ulang' : 'Buka kamera selfie'}
        </button>
        <button
          className={photo ? 'btn btn-outline' : 'btn btn-primary'}
          disabled={busy}
          onClick={() => submit(null)}
        >
          Konfirmasi tanpa foto
        </button>
        <button className="btn btn-outline" disabled={busy} onClick={close}>
          Batal
        </button>
      </div>
    </div>
  );
}
