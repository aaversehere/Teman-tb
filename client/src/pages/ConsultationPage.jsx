import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  RotateCcw,
  Send,
  ShieldPlus,
  Sparkles,
  Stethoscope,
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

const AI_CONSULTATION_TOPICS = [
  {
    title: 'Efek Samping Obat OAT',
    desc: 'Urin kemerahan, mual, kesemutan, atau nyeri sendi',
    prompt: 'Urin kemerahan, mual, atau kesemutan saat minum OAT, bagaimana cara mengatasinya?',
  },
  {
    title: 'Lupa / Terlewat Minum Obat',
    desc: 'Panduan aman bila terlambat minum dosis harian',
    prompt: 'Saya terlupa atau terlambat minum obat TB hari ini, apa yang harus saya lakukan?',
  },
  {
    title: 'Pemeriksaan & TPT Keluarga',
    desc: 'Aturan skrining serumah & regimen TPT (3HP/3HR/6H)',
    prompt: 'Bagaimana aturan pemeriksaan dan pemberian TPT untuk anggota keluarga serumah?',
  },
  {
    title: 'Keluhan Batuk, Demam & Tanda Bahaya',
    desc: 'Batuk efektif, demam, dan deteksi gejala darurat',
    prompt: 'Bagaimana mengatasi batuk berdahak serta kapan tanda bahaya harus segera ke Puskesmas?',
  },
  {
    title: 'Jadwal Kontrol & Cek Dahak',
    desc: 'Waktu ambil OAT & evaluasi dahak bulan ke-2, 5, 6',
    prompt: 'Kapan jadwal pengambilan obat dan pemeriksaan ulang dahak di Puskesmas Karang Setra?',
  },
  {
    title: 'Nutrisi & Pantangan TB',
    desc: 'Makanan tinggi protein pemulih paru & larangan rokok',
    prompt: 'Makanan apa yang mempercepat kesembuhan TB Paru dan apa saja pantangannya?',
  },
  {
    title: 'Pengertian & Penularan TB',
    desc: 'Fakta medis bakteri TB, penularan udara vs mitos',
    prompt: 'Apa penyebab TB Paru, bagaimana cara penularannya, dan apakah bisa sembuh total?',
  },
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

function formatChatTime(isoStr) {
  if (!isoStr) return '';
  try {
    return new Date(isoStr).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export default function ConsultationPage({ dashboard, onNavigate, onRefresh }) {
  const { patient, adherence, tptSummary } = dashboard;

  const [aiMessages, setAiMessages] = useState([]);
  const [aiInput, setAiInput] = useState('');
  const [aiLoading, setAiLoading] = useState(true);
  const [aiSending, setAiSending] = useState(false);
  const [aiError, setAiError] = useState('');
  const [reportedMsgIds, setReportedMsgIds] = useState({});
  const [reportingId, setReportingId] = useState(null);
  const chatEndRef = useRef(null);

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
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [aiMessages, aiSending]);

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
      onRefresh?.();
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
      setReportedMsgIds({});
      onRefresh?.();
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiSending(false);
    }
  }

  async function handleReportToNursePanel(msgId, userComplaint, urgency) {
    if (reportingId || reportedMsgIds[msgId]) return;
    setReportingId(msgId);
    setAiError('');
    try {
      const textLower = String(userComplaint || '').toLowerCase();
      let coughStatus = 'Masih batuk';
      if (textLower.includes('darah')) coughStatus = 'Batuk berdarah';
      else if (!textLower.includes('batuk')) coughStatus = 'Berkurang';

      let sideEffect = 'Keluhan dilaporkan via Chatbot AI';
      if (textLower.includes('kuning')) sideEffect = 'Mata/kulit kuning (segera konsul)';
      else if (textLower.includes('mual') || textLower.includes('muntah')) sideEffect = 'Mual ringan';
      else if (textLower.includes('kesemutan')) sideEffect = 'Kesemutan';

      await api.submitSymptom(patient.id, {
        cough_status: coughStatus,
        fever_status: textLower.includes('demam') ? 'Demam tinggi' : 'Tidak demam',
        weight_kg: null,
        side_effects: sideEffect,
        notes: `[Laporan Chatbot AI - ${urgency === 'urgent' ? 'DARURAT' : 'Perlu Perhatian'}] ${
          userComplaint || 'Pasien membutuhkan tindak lanjut keluhan OAT'
        }`,
      });

      setReportedMsgIds((prev) => ({ ...prev, [msgId]: true }));
      onRefresh?.();
    } catch (err) {
      setAiError(err.message);
    } finally {
      setReportingId(null);
    }
  }

  const clinicName = patient.clinic_name || 'Puskesmas Karang Setra';
  const clinicStaff = patient.clinic_staff || 'Perawat Poli TB Puskesmas Karang Setra';
  const clinicHours = patient.clinic_hours || 'Senin - Sabtu, 08:00 - 14:00 WIB';
  const tptTotal = tptSummary?.totalMembers || 0;
  const tptActive = tptSummary?.receivingTptCount || 0;

  return (
    <div className="content">
      <div className="chatbot-grid">
        {/* KOLOM UTAMA: RUANG KONSULTASI CHATBOT AI TEMAN TB */}
        <div className="card chatbot-main-card">
          <div className="chatbot-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
              <div className="chatbot-hero-avatar">
                <Bot size={22} />
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <h2 className="card-title" style={{ margin: 0 }}>
                    Chatbot AI Teman TB
                  </h2>
                  <span className="chatbot-online-pill">
                    <span className="chatbot-online-dot" /> Online 24 Jam
                  </span>
                </div>
                <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                  Asisten klinis pintar TB Paru & TPT · Terhubung otomatis ke Panel Perawat{' '}
                  {clinicName}
                </div>
              </div>
            </div>

            <button
              type="button"
              className="filter-chip"
              onClick={handleResetAi}
              disabled={aiSending || aiLoading}
              title="Mulai percakapan baru"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 12px' }}
            >
              <RotateCcw size={13} /> Percakapan Baru
            </button>
          </div>

          {aiError && <div className="alert-error">{aiError}</div>}

          <div className="ai-chat-list">
            {aiLoading ? (
              <div className="muted" style={{ padding: 12 }}>
                Menyiapkan Chatbot AI Teman TB...
              </div>
            ) : (
              aiMessages.map((msg, idx) => {
                const isUser = msg.sender === 'user';
                const isStaff = msg.sender === 'staff';
                const prevUserMsg =
                  idx > 0 && aiMessages[idx - 1]?.sender === 'user'
                    ? aiMessages[idx - 1].message
                    : '';
                const isReported = Boolean(reportedMsgIds[msg.id]);

                return (
                  <div
                    key={msg.id}
                    className={`ai-bubble-row ${isUser ? 'user' : isStaff ? 'staff' : 'assistant'}`}
                  >
                    {!isUser && (
                      <div className={`ai-avatar ${isStaff ? 'staff' : ''}`}>
                        {isStaff ? <Stethoscope size={15} /> : <Sparkles size={15} />}
                      </div>
                    )}

                    <div
                      className={`ai-bubble ${
                        isUser
                          ? 'user'
                          : isStaff
                          ? 'staff'
                          : `assistant ${msg.urgency || 'normal'}`
                      }`}
                    >
                      {isStaff && (
                        <div className="chatbot-sender-tag staff">
                          <UserCheck size={13} /> Tindak Lanjut Perawat Puskesmas
                        </div>
                      )}

                      {!isUser && !isStaff && msg.urgency === 'urgent' && (
                        <div className="chatbot-sender-tag urgent">
                          <AlertTriangle size={14} /> TANDA BAHAYA · TERPANTAU DI PANEL PERAWAT
                        </div>
                      )}

                      {!isUser && !isStaff && msg.urgency === 'attention' && (
                        <div className="chatbot-sender-tag attention">
                          <Activity size={13} /> Perlu Perhatian & Evaluasi Keluhan
                        </div>
                      )}

                      <div>{renderFormattedText(msg.message)}</div>

                      {!isUser && !isStaff && (msg.urgency === 'urgent' || msg.urgency === 'attention') && (
                        <div
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 8,
                            marginTop: 10,
                          }}
                        >
                          {isReported ? (
                            <span
                              className="badge badge-excellent"
                              style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                            >
                              <CheckCircle2 size={14} /> Keluhan Tercatat di Panel Perawat
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ width: 'auto' }}
                              disabled={reportingId === msg.id}
                              onClick={() =>
                                handleReportToNursePanel(msg.id, prevUserMsg, msg.urgency)
                              }
                            >
                              <ClipboardPlus size={14} />
                              {reportingId === msg.id
                                ? 'Mengirim ke Perawat...'
                                : 'Laporkan Keluhan ke Panel Perawat'}
                            </button>
                          )}

                          {onNavigate && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ width: 'auto' }}
                              onClick={() => onNavigate('monitoring')}
                            >
                              <Activity size={13} /> Buka Pemantauan Gejala
                            </button>
                          )}
                        </div>
                      )}

                      {msg.created_at && (
                        <div className={`ai-bubble-time ${isUser ? 'user' : ''}`}>
                          {isUser ? 'Anda' : isStaff ? 'Perawat' : 'Chatbot AI'} ·{' '}
                          {formatChatTime(msg.created_at)}
                        </div>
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
                <div className="ai-bubble assistant muted">
                  Chatbot AI sedang menganalisis pertanyaan & data pengobatan Anda...
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="muted" style={{ fontSize: '0.75rem', fontWeight: 700, marginBottom: 6 }}>
              Pertanyaan Cepat Chatbot AI:
            </div>
            <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 4 }}>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="filter-chip"
                  disabled={aiSending}
                  style={{ whiteSpace: 'nowrap', fontSize: '0.75rem' }}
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
              placeholder="Ketik pertanyaan atau keluhan Anda ke Chatbot AI..."
              value={aiInput}
              onChange={(e) => setAiInput(e.target.value)}
              disabled={aiSending}
            />
            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: 'auto', padding: '0 18px' }}
              disabled={aiSending || !aiInput.trim()}
              aria-label="Kirim pesan ke Chatbot AI"
            >
              <Send size={17} /> Kirim
            </button>
          </form>
        </div>

        {/* KOLOM PENDAMPING: TOPIK KONSULTASI AI & KONTEKS PENGOBATAN AKTIF */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ marginBottom: 0 }}>
            <h3 className="card-title" style={{ marginBottom: 4 }}>
              <Sparkles size={18} color="#167D78" /> Pilih Topik Konsultasi AI
            </h3>
            <p className="muted" style={{ margin: '0 0 12px', fontSize: '0.8rem' }}>
              Klik salah satu topik di bawah untuk langsung berkonsultasi dengan Chatbot AI sesuai
              kondisi pengobatan Anda:
            </p>

            <div className="ai-topic-list">
              {AI_CONSULTATION_TOPICS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  className="ai-topic-btn"
                  disabled={aiSending}
                  onClick={() => handleSendAi(item.prompt)}
                >
                  <div className="ai-topic-title">{item.title}</div>
                  <div className="ai-topic-desc">{item.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div
            className="card"
            style={{
              marginBottom: 0,
              background: 'linear-gradient(135deg, #DDF3ED 0%, #ffffff 100%)',
              borderColor: '#42B8A5',
            }}
          >
            <div
              style={{
                fontWeight: 800,
                fontSize: '0.92rem',
                color: '#167D78',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 8,
              }}
            >
              <Building2 size={17} color="#167D78" /> Konteks Medis & Faskes Pendamping
            </div>

            <div style={{ fontSize: '0.81rem', lineHeight: 1.6, color: '#0f172a' }}>
              <div>
                <strong>Fase & Kepatuhan:</strong>{' '}
                {patient.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif'} ·{' '}
                <strong>{adherence.percentage}%</strong> ({adherence.takenCount}/
                {adherence.elapsedDays} hari)
              </div>
              <div>
                <strong>Status OAT Hari Ini:</strong>{' '}
                {adherence.takenToday
                  ? 'Sudah diminum ✅'
                  : `Belum tercatat (Jadwal ${patient.reminder_time || '07:00'} WIB)`}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <ShieldPlus size={14} color="#167D78" />
                <span>
                  <strong>TPT Keluarga:</strong> {tptTotal} terdaftar ({tptActive} menjalani TPT)
                </span>
              </div>
              <hr
                style={{
                  border: 'none',
                  borderTop: '1px solid #b6e0d6',
                  margin: '8px 0',
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <UserCheck size={14} color="#167D78" />
                <span>
                  <strong>{clinicName}</strong> ({clinicStaff})
                </span>
              </div>
              <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Clock size={14} /> Jam Poli TB: {clinicHours}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
