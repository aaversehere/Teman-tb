import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Clock,
  Copy,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { api } from '../api/client.js';

const QUICK_PROMPTS = [
  'Urin saya merah, apakah aman?',
  'Saya lupa minum obat, harus bagaimana?',
  'Apa itu TPT untuk anggota keluarga?',
  'Mual setelah minum obat TB',
  'Bagaimana progres kepatuhan saya?',
  'Kapan tanda bahaya harus ke Puskesmas?',
];

function renderFormattedText(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function ConsultationPage({ dashboard }) {
  const { patient, adherence } = dashboard;
  const [mode, setMode] = useState('ai'); // ai | whatsapp

  // AI chat state
  const [aiMessages, setAiMessages] = useState([]);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(true);
  const [aiSending, setAiSending] = useState(false);
  const [aiError, setAiError] = useState('');
  const chatEndRef = useRef(null);

  // WhatsApp clinic state
  const [clinics, setClinics] = useState([]);
  const [selectedClinicId, setSelectedClinicId] = useState(patient.clinic_id || 1);
  const [topic, setTopic] = useState('Konsultasi Efek Samping Obat');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.getClinics().then((d) => setClinics(d.clinics || [])).catch(() => {});
  }, []);

  useEffect(() => {
    setAiLoading(true);
    setAiError('');
    api
      .getAiConsultMessages(patient.id)
      .then((d) => setAiMessages(d.messages || []))
      .catch((err) => setAiError(err.message))
      .finally(() => setAiLoading(false));
  }, [patient.id]);

  useEffect(() => {
    if (mode === 'ai') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiMessages, mode]);

  async function handleSendAi(textToSend) {
    const clean = String(textToSend ?? aiInput).trim();
    if (!clean || aiSending) return;

    setAiError('');
    setAiSending(true);
    if (textToSend === undefined) {
      setAiInput('');
    }
    try {
      const data = await api.sendAiConsultMessage(patient.id, clean);
      setAiMessages(data.messages || []);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiSending(false);
    }
  }

  async function handleResetAi() {
    setAiError('');
    setAiSending(true);
    try {
      const data = await api.resetAiConsultMessages(patient.id);
      setAiMessages(data.messages || []);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiSending(false);
    }
  }

  function escalateToWhatsapp(prefillNote = '') {
    if (prefillNote) {
      setTopic('Konsultasi Efek Samping Obat');
      setMessage(prefillNote);
    }
    setMode('whatsapp');
  }

  const activeClinic =
    clinics.find((c) => c.id === Number(selectedClinicId)) ||
    clinics[0] || {
      name: patient.clinic_name || 'Puskesmas Karang Setra',
      staff_name: patient.clinic_staff || 'Perawat Poli TB Puskesmas Karang Setra',
      whatsapp_number: patient.clinic_whatsapp || '6281234567890',
      service_hours: patient.clinic_hours || 'Senin - Sabtu, 08:00 - 14:00 WIB',
      address: '',
    };

  const formattedText = [
    `Halo ${activeClinic.staff_name} (${activeClinic.name}),`,
    `Saya pasien Teman TB:`,
    `• Nama: ${patient.full_name}`,
    `• Tanggal Lahir: ${patient.birth_date || '-'}`,
    `• Fase: ${patient.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif'}`,
    `• Kepatuhan saat ini: ${adherence.percentage}% (${adherence.takenCount}/${adherence.elapsedDays} hari)`,
    `• Topik: ${topic}`,
    message ? `• Keluhan/Pertanyaan: ${message}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const waUrl = `https://wa.me/${activeClinic.whatsapp_number}?text=${encodeURIComponent(formattedText)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(formattedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors in restricted browsers
    }
  }

  return (
    <div className="content">
      <div className="card" style={{ padding: 12 }}>
        <div className="segmented">
          <button
            type="button"
            className={mode === 'ai' ? 'active' : ''}
            onClick={() => setMode('ai')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Bot size={16} /> Asisten AI
          </button>
          <button
            type="button"
            className={mode === 'whatsapp' ? 'active' : ''}
            onClick={() => setMode('whatsapp')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <MessageCircle size={16} /> WhatsApp Petugas
          </button>
        </div>
      </div>

      {mode === 'ai' ? (
        <div className="card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: 8,
              marginBottom: 6,
            }}
          >
            <h2 className="card-title" style={{ margin: 0 }}>
              <Bot size={19} color="#167D78" /> Konsultasi Asisten AI
            </h2>
            <button
              type="button"
              className="filter-chip"
              onClick={handleResetAi}
              disabled={aiSending || aiLoading}
              title="Mulai percakapan baru"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '4px 10px' }}
            >
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <p className="muted" style={{ margin: '0 0 10px', fontSize: '0.82rem' }}>
            Tanyakan seputar efek samping obat OAT, lupa minum obat, TPT keluarga, etika batuk,
            atau progres pengobatan Anda. Untuk tanda bahaya berat, segera hubungi petugas
            Puskesmas.
          </p>

          {aiError && <div className="alert-error">{aiError}</div>}

          <div className="ai-chat-list">
            {aiLoading ? (
              <div className="muted">Menyiapkan Asisten AI Teman TB...</div>
            ) : (
              aiMessages.map((msg, idx) => {
                const isUser = msg.sender === 'user';
                const prevUserMsg =
                  idx > 0 && aiMessages[idx - 1]?.sender === 'user'
                    ? aiMessages[idx - 1].message
                    : '';
                return (
                  <div key={msg.id} className={`ai-bubble-row ${isUser ? 'user' : 'assistant'}`}>
                    {!isUser && (
                      <div className="ai-avatar">
                        <Sparkles size={15} />
                      </div>
                    )}
                    <div
                      className={`ai-bubble ${
                        isUser ? 'user' : `assistant ${msg.urgency || 'normal'}`
                      }`}
                    >
                      {!isUser && msg.urgency === 'urgent' && (
                        <div
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            color: '#be123c',
                            fontWeight: 800,
                            fontSize: '0.76rem',
                            marginBottom: 6,
                          }}
                        >
                          <AlertTriangle size={14} /> PERLU PENANGANAN PETUGAS SEGERA
                        </div>
                      )}
                      <div>{renderFormattedText(msg.message)}</div>
                      {!isUser && (msg.urgency === 'urgent' || msg.urgency === 'attention') && (
                        <button
                          type="button"
                          className="btn btn-whatsapp"
                          style={{ marginTop: 10, padding: '8px 12px', fontSize: '0.8rem' }}
                          onClick={() => escalateToWhatsapp(prevUserMsg)}
                        >
                          <MessageCircle size={15} /> Lanjut Konsultasi ke WhatsApp Petugas
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            {aiSending && (
              <div className="ai-bubble-row assistant">
                <div className="ai-avatar">
                  <Sparkles size={15} />
                </div>
                <div className="ai-bubble assistant muted">Asisten AI sedang mengetik jawaban...</div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="muted" style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: 6 }}>
              Pertanyaan Cepat:
            </div>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="filter-chip"
                  disabled={aiSending}
                  style={{ whiteSpace: 'nowrap', fontSize: '0.74rem' }}
                  onClick={() => handleSendAi(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>

          <form
            className="ai-input-row"
            onSubmit={(e) => {
              e.preventDefault();
              handleSendAi();
            }}
          >
            <input
              className="input"
              placeholder="Tulis keluhan atau pertanyaan Anda..."
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              disabled={aiSending}
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: 'auto', padding: '0 16px' }}
              disabled={aiSending || !aiInput.trim()}
              aria-label="Kirim pertanyaan ke AI"
            >
              <Send size={17} />
            </button>
          </form>
        </div>
      ) : (
        <div className="page-grid-2">
          <div className="card">
            <h2 className="card-title">
              <MessageCircle size={19} color="#16a34a" /> Konsultasi Petugas & Puskesmas
            </h2>
            <p className="muted" style={{ marginTop: 0 }}>
              Terhubung langsung dengan petugas TB di Puskesmas/Faskes melalui WhatsApp dengan
              ringkasan data pengobatan Anda otomatis terlampir.
            </p>

            {clinics.length > 0 && (
              <div className="field">
                <label htmlFor="clinic-select">Pilih Fasilitas Kesehatan</label>
                <select
                  id="clinic-select"
                  className="select"
                  value={selectedClinicId}
                  onChange={(e) => setSelectedClinicId(Number(e.target.value))}
                >
                  {clinics.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              style={{
                background: '#DDF3ED',
                border: '1px solid #42B8A5',
                borderRadius: 14,
                padding: 14,
              }}
            >
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#167D78',
                }}
              >
                <Building2 size={17} color="#167D78" /> {activeClinic.name}
              </div>
              <div
                className="muted"
                style={{
                  fontSize: '0.84rem',
                  marginTop: 6,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <UserCheck size={14} /> Petugas: {activeClinic.staff_name}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} /> Jam layanan: {activeClinic.service_hours}
                </span>
                {activeClinic.address && <span>Alamat: {activeClinic.address}</span>}
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">Buat Pesan Konsultasi WhatsApp</h3>

            <div className="field">
              <label htmlFor="consult-topic">Topik Konsultasi</label>
              <select
                id="consult-topic"
                className="select"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                <option value="Konsultasi Efek Samping Obat">Konsultasi Efek Samping Obat</option>
                <option value="Pemeriksaan & TPT Anggota Keluarga">
                  Pemeriksaan & TPT Anggota Keluarga
                </option>
                <option value="Jadwal Pengambilan Obat OAT">Jadwal Pengambilan Obat OAT</option>
                <option value="Keluhan Batuk / Demam / Sesak">Keluhan Batuk / Demam / Sesak</option>
                <option value="Terlewat Minum Obat">Terlewat Minum Obat</option>
                <option value="Pertanyaan Umum Pengobatan TB">Pertanyaan Umum Pengobatan TB</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="consult-msg">Pesan / Keluhan Tambahan</label>
              <textarea
                id="consult-msg"
                rows={3}
                className="textarea"
                placeholder="Tulis pertanyaan atau keluhan yang ingin disampaikan ke petugas..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>

            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 12,
                padding: 12,
                fontSize: '0.8rem',
                whiteSpace: 'pre-line',
                color: '#334155',
                marginBottom: 14,
              }}
            >
              {formattedText}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <a href={waUrl} target="_blank" rel="noreferrer" className="btn btn-whatsapp">
                <MessageCircle size={18} /> Kirim Konsultasi via WhatsApp <ExternalLink size={15} />
              </a>
              <button type="button" className="btn btn-outline" onClick={handleCopy}>
                <Copy size={16} /> {copied ? 'Teks Pesan Tersalin!' : 'Salin Template Pesan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
