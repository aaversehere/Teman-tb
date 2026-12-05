/**
 * Asisten AI Konsultasi Pasien TB Paru (Teman TB).
 * Memberikan panduan edukatif berbasis pedoman TB Paru & triase tanda bahaya OAT
 * menggunakan konteks pengobatan pasien secara langsung.
 * Jika GEMINI_API_KEY tersedia di environment, mencoba model Gemini terlebih dahulu
 * lalu otomatis fallback ke mesin panduan klinis lokal.
 */

function formatPatientSummary(snapshot) {
  const { patient, adherence, symptomLogs } = snapshot;
  const phaseName = patient.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif';
  const latestSym = symptomLogs?.[0];
  const symptomSummary = latestSym
    ? `Catatan gejala terakhir (${latestSym.log_date}): batuk "${latestSym.cough_status}", demam "${latestSym.fever_status}", efek samping "${latestSym.side_effects}".`
    : 'Belum ada catatan gejala terbaru.';

  return {
    name: patient.full_name,
    phaseName,
    elapsedDays: adherence.elapsedDays,
    totalTargetDays: adherence.totalTargetDays,
    percentage: adherence.percentage,
    takenCount: adherence.takenCount,
    streak: adherence.streak,
    takenToday: adherence.takenToday,
    reminderTime: patient.reminder_time || '07:00',
    clinicName: patient.clinic_name || 'Puskesmas Pendamping',
    clinicStaff: patient.clinic_staff || 'Petugas TB',
    symptomSummary,
  };
}

export function buildWelcomeMessage(snapshot) {
  const ctx = formatPatientSummary(snapshot);
  const todayStatus = ctx.takenToday
    ? 'Hari ini obat Anda sudah tercatat diminum.'
    : `Hari ini obat Anda belum tercatat diminum (jadwal pengingat ${ctx.reminderTime} WIB).`;

  return {
    message:
      `Halo ${ctx.name}, saya Asisten AI Teman TB.\n\n` +
      `Ringkasan Anda saat ini: ${ctx.phaseName} (hari ke-${ctx.elapsedDays} dari ${ctx.totalTargetDays}), kepatuhan ${ctx.percentage}% (${ctx.takenCount} hari minum, streak ${ctx.streak} hari). ${todayStatus}\n\n` +
      `Silakan tanyakan keluhan efek samping obat, lupa minum obat, etika batuk, nutrisi, atau progres pengobatan Anda.`,
    urgency: 'normal',
  };
}

function matchAny(text, keywords) {
  return keywords.some((kw) => text.includes(kw));
}

function buildRuleBasedReply(rawMessage, snapshot) {
  const q = String(rawMessage || '').toLowerCase();
  const ctx = formatPatientSummary(snapshot);

  // 1. Urgent / Red-flag symptoms (tanda bahaya OAT & kegawatan TB)
  if (
    matchAny(q, [
      'kuning',
      'ikterus',
      'mata kuning',
      'kulit kuning',
      'muntah hebat',
      'muntah terus',
      'batuk darah',
      'berdarah',
      'sesak',
      'sulit napas',
      'napas pendek',
      'penglihatan',
      'rabun',
      'kabur',
      'buta warna',
      'ruam hebat',
      'gatal seluruh tubuh',
      'bengkak wajah',
      'pingsan',
    ])
  ) {
    return {
      urgency: 'urgent',
      message:
        `⚠️ PERHATIAN PENTING untuk ${ctx.name}:\n` +
        `Keluhan yang Anda sebutkan (seperti kulit/mata menguning, muntah terus-menerus, batuk darah, sesak napas berat, gangguan penglihatan, atau reaksi alergi berat) termasuk **tanda bahaya** yang perlu segera diperiksa tenaga kesehatan.\n\n` +
        `Saran langkah segera:\n` +
        `1. **Segera hubungi ${ctx.clinicStaff} (${ctx.clinicName})** atau kunjungi Puskesmas/IGD hari ini.\n` +
        `2. Jangan menambah atau mengganti obat sendiri tanpa evaluasi dokter/petugas TB.\n` +
        `3. Catat juga keluhan ini di menu **Pantau** agar petugas bisa melihat riwayatnya.\n\n` +
        `Anda dapat langsung menekan tombol **Lanjut Konsultasi ke WhatsApp Petugas** di bawah agar keluhan ini segera ditangani.`,
    };
  }

  // 2. Urine / sweat / tears turning red/orange (Rifampisin - normal)
  if (
    matchAny(q, [
      'urin',
      'kencing',
      'air seni',
      'pipis',
      'keringat',
      'air mata',
      'merah',
      'oranye',
      'jingga',
      'rifampisin',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `Tenang ${ctx.name}, perubahan warna air seni (urin), keringat, atau air mata menjadi **kemerahan atau oranye** adalah efek samping ringan yang **wajar dan tidak berbahaya** akibat kandungan **Rifampisin** dalam obat TB (OAT).\n\n` +
        `• **Obat TETAP harus dilanjutkan** setiap hari sesuai jadwal (${ctx.reminderTime} WIB).\n` +
        `• Perbanyak minum air putih minimal 8 gelas per hari.\n` +
        `• Yang perlu diwaspadai justru bila **kulit atau bagian putih mata tampak menguning**—jika itu terjadi, segera hubungi ${ctx.clinicStaff}.`,
    };
  }

  // 3. Mild nausea / stomach discomfort
  if (matchAny(q, ['mual', 'perut', 'mulas', 'maag', 'kembung', 'nafsu makan', 'tidak nafsu'])) {
    return {
      urgency: 'attention',
      message:
        `Mual ringan atau nafsu makan menurun cukup sering terjadi di awal pengobatan TB (${ctx.phaseName}).\n\n` +
        `Tips yang dapat membantu:\n` +
        `1. **Jangan menghentikan obat sendiri.**\n` +
        `2. Bila sebelumnya diminum pagi hari saat perut kosong dan terasa mual, konsultasikan dengan ${ctx.clinicStaff} apakah jam minum boleh disesuaikan (misalnya menjelang tidur malam atau setelah makan ringan).\n` +
        `3. Makan dalam porsi kecil tetapi lebih sering dan hindari makanan terlalu pedas/berminyak.\n\n` +
        `⚠️ Jika muncul **muntah hebat terus-menerus** atau mata menguning, segera hubungi petugas Puskesmas.`,
    };
  }

  // 4. Tingling / numbness / joint pain
  if (matchAny(q, ['kesemutan', 'kebas', 'baal', 'nyeri sendi', 'sendi', 'pegal', 'kaki sakit'])) {
    return {
      urgency: 'attention',
      message:
        `Keluhan kesemutan di jari tangan/kaki atau nyeri sendi ringan bisa berkaitan dengan efek samping ringan OAT (misalnya Isoniazid atau Pirazinamid).\n\n` +
        `• **Tetap lanjutkan minum OAT** dan catat keluhan ini di menu **Pantau**.\n` +
        `• Konsultasikan ke ${ctx.clinicStaff} (${ctx.clinicName}) agar petugas dapat menilai apakah Anda memerlukan tambahan **Vitamin B6 (Piridoksin)** atau penyesuaian penanganan.\n` +
        `• Cukupi minum air putih dan istirahat cukup.`,
    };
  }

  // 5. Missed dose / forgot medication / stopped taking meds
  if (matchAny(q, ['lupa', 'terlewat', 'lewat', 'telat', 'bolong', 'putus', 'berhenti'])) {
    const todayNote = ctx.takenToday
      ? 'Untuk hari ini, dosis Anda sudah tercatat aman.'
      : `Untuk hari ini, dosis Anda memang belum tercatat (jadwal ${ctx.reminderTime} WIB).`;

    return {
      urgency: 'attention',
      message:
        `Terima kasih sudah jujur melapor, ${ctx.name}. ${todayNote}\n\n` +
        `Panduan bila lupa minum obat TB:\n` +
        `1. **Terlewat < 24 jam (masih di hari yang sama):** Segera minum dosis hari ini secepatnya setelah ingat, lalu esok kembali ke jam biasa (${ctx.reminderTime} WIB).\n` +
        `2. **Jangan pernah menggandakan dosis** (minum 2 dosis sekaligus) untuk mengganti hari kemarin.\n` +
        `3. **Terlewat beberapa hari / > 1–2 minggu:** Segera hubungi ${ctx.clinicStaff} di ${ctx.clinicName} melalui WhatsApp agar jadwal pengobatan dievaluasi dan tidak memicu TB kebal obat (TB-RO).\n\n` +
        `Saat ini kepatuhan Anda berada di **${ctx.percentage}%**. Terus jaga konsistensi ya!`,
    };
  }

  // 6. Adherence / progress status
  if (
    matchAny(q, [
      'progres',
      'progress',
      'kepatuhan',
      'persen',
      'status',
      'berapa hari',
      'sisa',
      'fase',
      'kapan sembuh',
      'lama pengobatan',
    ])
  ) {
    const remaining = Math.max(0, ctx.totalTargetDays - ctx.elapsedDays);
    return {
      urgency: 'normal',
      message:
        `Berikut ringkasan progres pengobatan Anda, ${ctx.name}:\n` +
        `• **Fase:** ${ctx.phaseName}\n` +
        `• **Hari berjalan:** Hari ke-${ctx.elapsedDays} dari target ${ctx.totalTargetDays} hari (sisa sekitar ${remaining} hari)\n` +
        `• **Kepatuhan:** **${ctx.percentage}%** (${ctx.takenCount} hari sudah minum obat)\n` +
        `• **Streak berturut-turut:** ${ctx.streak} hari\n` +
        `• **Status hari ini:** ${ctx.takenToday ? 'Sudah tercatat minum obat ✅' : `Belum tercatat (ingat pukul ${ctx.reminderTime} WIB) ⏰`}\n\n` +
        `Target optimal untuk sembuh total adalah kepatuhan **≥ 95%** dan menuntaskan obat sampai dinyatakan sembuh oleh dokter/petugas. ${ctx.symptomSummary}`,
    };
  }

  // 7b. TPT (Terapi Pencegahan Tuberkulosis) for household contacts
  if (matchAny(q, ['tpt', 'terapi pencegahan', 'serumah', 'anggota keluarga', 'kontak erat', 'skrining keluarga'])) {
    const tptSum = snapshot.tptSummary || { totalMembers: 0, receivingTptCount: 0 };
    return {
      urgency: 'normal',
      message:
        `TPT (**Terapi Pencegahan Tuberkulosis**) diberikan kepada anggota keluarga yang tinggal serumah dengan pasien TB dan telah dinyatakan memenuhi syarat pemeriksaan (tidak sakit TB aktif).\n\n` +
        `• Saat ini tercatat **${tptSum.totalMembers} anggota keluarga** di akun Anda (${tptSum.receivingTptCount} orang mendapatkan TPT).\n` +
        `• Anda dapat mencatat anggota keluarga serumah, memantau status pemeriksaan, serta mengonfirmasi jadwal minum obat TPT melalui menu **TPT** di aplikasi Teman TB.\n` +
        `• Bawa anggota keluarga serumah ke **${ctx.clinicName}** agar diperiksa oleh ${ctx.clinicStaff}.`,
    };
  }

  // 7. Cough etiquette / transmission prevention / family protection
  if (matchAny(q, ['batuk', 'etika', 'masker', 'menular', 'tular', 'keluarga', 'anak', 'dahak', 'jendela'])) {
    return {
      urgency: 'normal',
      message:
        `Bagus sekali Anda peduli melindungi keluarga, ${ctx.name}! Untuk mencegah penularan TB dan membuang dahak dengan benar:\n\n` +
        `1. **Jangan tutup batuk dengan telapak tangan kosong.**\n` +
        `2. Gunakan **tisu** lalu buang ke tempat sampah tertutup dan cuci tangan pakai sabun, atau arahkan batuk ke **lipatan siku bagian dalam**.\n` +
        `3. Gunakan **masker medis** menutupi hidung dan mulut saat berada di ruangan bersama keluarga/anak/lansia.\n` +
        `4. Buka jendela setiap pagi agar sirkulasi udara dan sinar matahari masuk.\n\n` +
        `💡 Anda juga bisa menonton panduan videonya di menu **Edukasi → Etika Batuk**.`,
    };
  }

  // 8. Nutrition / food / smoking / alcohol
  if (matchAny(q, ['makan', 'gizi', 'nutrisi', 'vitamin', 'berat badan', 'rokok', 'merokok', 'kopi', 'alkohol', 'susu'])) {
    return {
      urgency: 'normal',
      message:
        `Nutrisi yang baik sangat mempercepat pemulihan paru-paru pada pasien TB:\n\n` +
        `• **Perbanyak protein tinggi:** telur, ikan, ayam tanpa kulit, daging, tahu, tempe, dan kacang-kacangan di setiap makan.\n` +
        `• **Sayur & buah kaya vitamin:** bayam, wortel, jeruk, jambu biji untuk daya tahan tubuh.\n` +
        `• **Air putih:** minimal 8 gelas/hari agar dahak lebih encer dan membantu kerja ginjal/hati.\n` +
        `• **Hindari rokok & alkohol sepenuhnya** karena memperberat kerusakan paru dan efek samping obat pada hati.`,
    };
  }

  // 9. When to visit Puskesmas / check-up schedule / sputum test
  if (matchAny(q, ['puskesmas', 'kontrol', 'periksa', 'ambil obat', 'kapan ke', 'jadwal', 'dahak', 'bta', 'tcm'])) {
    return {
      urgency: 'normal',
      message:
        `Jadwal kontrol rutin dan pengambilan obat OAT sangat penting agar pengobatan tidak terputus:\n\n` +
        `• Ambil paket OAT sebelum stok di rumah habis sesuai jadwal dari **${ctx.clinicName}**.\n` +
        `• Ikuti pemeriksaan ulang dahak (akhir Fase Intensif bulan ke-2, bulan ke-5, dan akhir pengobatan bulan ke-6) sesuai arahan ${ctx.clinicStaff}.\n` +
        `• **Segera datang lebih awal** bila mengalami tanda bahaya (mata/kulit kuning, muntah berat, sesak napas, batuk darah, atau gangguan penglihatan).\n\n` +
        `Jika ingin mengatur jadwal pengambilan obat, gunakan tab **WhatsApp Petugas** di halaman ini.`,
    };
  }

  // 10. Friendly greeting or general fallback
  if (matchAny(q, ['halo', 'hai', 'assalam', 'pagi', 'siang', 'sore', 'malam', 'terima kasih', 'makasih'])) {
    return {
      urgency: 'normal',
      message:
        `Halo ${ctx.name}! Senang bisa mendampingi pengobatan Anda di **${ctx.phaseName}**.\n\n` +
        `Saat ini kepatuhan Anda **${ctx.percentage}%** dan ${ctx.takenToday ? 'obat hari ini sudah tercatat diminum' : `jangan lupa minum obat hari ini pukul ${ctx.reminderTime} WIB`}.\n\n` +
        `Ada keluhan atau pertanyaan seputar obat TB, efek samping, etika batuk, atau makanan sehat yang ingin Anda konsultasikan?`,
    };
  }

  return {
    urgency: 'normal',
    message:
      `Terima kasih telah berkonsultasi, ${ctx.name}.\n\n` +
      `Berdasarkan catatan Anda saat ini (**${ctx.phaseName}**, kepatuhan **${ctx.percentage}%**), pastikan tetap minum OAT setiap hari pukul **${ctx.reminderTime} WIB** dan jangan menghentikan obat tanpa persetujuan petugas.\n\n` +
      `Agar saya bisa menjawab lebih tepat, Anda dapat menuliskan pertanyaan lebih spesifik (misalnya tentang *mual*, *urin merah*, *lupa minum obat*, *etika batuk*, *nutrisi*, atau *progres kepatuhan*), atau langsung hubungi **${ctx.clinicStaff} (${ctx.clinicName})** lewat tab **WhatsApp Petugas** jika keluhan terasa berat.`,
  };
}

async function tryGeminiReply({ message, snapshot, history }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const ctx = formatPatientSummary(snapshot);
  const recentHistory = (history || [])
    .slice(-6)
    .map((m) => `${m.sender === 'user' ? 'Pasien' : 'Asisten'}: ${m.message}`)
    .join('\n');

  const systemPrompt =
    `Anda adalah Asisten AI Teman TB (pendamping pasien Tuberkulosis Paru di Indonesia). ` +
    `Jawab dengan bahasa Indonesia yang ramah, empatik, ringkas, mudah dipahami pasien, dan berbasis pedoman pengobatan OAT TB Paru. ` +
    `Jangan pernah menyuruh pasien menghentikan OAT sendiri kecuali menyarankan segera ke Puskesmas/IGD bila ada tanda bahaya (ikterus/mata kuning, muntah hebat, batuk darah, sesak napas berat, gangguan penglihatan, ruam alergi berat). ` +
    `Konteks pasien: Nama=${ctx.name}, Fase=${ctx.phaseName}, Hari ke-${ctx.elapsedDays}/${ctx.totalTargetDays}, Kepatuhan=${ctx.percentage}%, Sudah minum hari ini=${ctx.takenToday ? 'Ya' : 'Belum'}, Faskes=${ctx.clinicName} (${ctx.clinicStaff}). ${ctx.symptomSummary}`;

  const promptText = recentHistory
    ? `Riwayat singkat:\n${recentHistory}\n\nPertanyaan terbaru pasien: ${message}`
    : `Pertanyaan pasien: ${message}`;

  try {
    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: promptText }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 450 },
        }),
      }
    );

    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) return null;

    const ruleAssessment = buildRuleBasedReply(message, snapshot);
    return {
      message: text,
      urgency: ruleAssessment.urgency,
    };
  } catch {
    return null;
  }
}

export async function generateAiConsultationReply({ message, snapshot, history = [] }) {
  const geminiResult = await tryGeminiReply({ message, snapshot, history });
  if (geminiResult) {
    return geminiResult;
  }
  return buildRuleBasedReply(message, snapshot);
}
