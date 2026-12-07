/**
 * Chatbot AI Konsultasi Pasien TB Paru & TPT Keluarga (Teman TB).
 * Memberikan panduan edukatif interaktif berbasis pedoman TB Paru & TPT Kemenkes/WHO,
 * membaca konteks pengobatan real-time pasien, serta melakukan triase tanda bahaya OAT
 * yang terhubung langsung ke Panel Perawat Puskesmas (tanpa perantara WhatsApp).
 *
 * Jika GEMINI_API_KEY tersedia di environment, mencoba model Gemini terlebih dahulu
 * lalu otomatis fallback ke mesin pengetahuan klinis TB & TPT lokal yang komprehensif.
 */

function formatPatientSummary(snapshot) {
  const { patient, adherence, symptomLogs, tptSummary } = snapshot;
  const phaseName = patient.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif';
  const latestSym = symptomLogs?.[0];
  const symptomSummary = latestSym
    ? `Catatan gejala terakhir (${latestSym.log_date}): batuk "${latestSym.cough_status}", demam "${latestSym.fever_status}", efek samping "${latestSym.side_effects}".`
    : 'Belum ada catatan gejala terbaru.';

  const tpt = tptSummary || {
    totalMembers: 0,
    screenedCount: 0,
    unscreenedCount: 0,
    receivingTptCount: 0,
  };

  return {
    name: patient.full_name,
    phaseName,
    elapsedDays: adherence.elapsedDays,
    totalTargetDays: adherence.totalTargetDays,
    remainingDays: adherence.remainingDays,
    percentage: adherence.percentage,
    takenCount: adherence.takenCount,
    missedCount: adherence.missedCount,
    streak: adherence.streak,
    takenToday: adherence.takenToday,
    reminderTime: patient.reminder_time || '07:00',
    clinicName: patient.clinic_name || 'Puskesmas Karang Setra',
    clinicStaff: patient.clinic_staff || 'Perawat Poli TB Puskesmas Karang Setra',
    clinicHours: patient.clinic_hours || 'Senin - Sabtu, 08:00 - 14:00 WIB',
    symptomSummary,
    tpt,
  };
}

export function buildWelcomeMessage(snapshot) {
  const ctx = formatPatientSummary(snapshot);
  const todayStatus = ctx.takenToday
    ? 'Hari ini obat OAT Anda sudah tercatat diminum ✅.'
    : `Hari ini obat OAT Anda belum tercatat diminum (jadwal pengingat ${ctx.reminderTime} WIB) ⏰.`;

  return {
    message:
      `Halo **${ctx.name}**, selamat datang di **Chatbot AI Teman TB**! 🤖\n\n` +
      `Saya adalah asisten pintar 24 jam yang terhubung langsung dengan data pengobatan Anda dan **Panel Perawat ${ctx.clinicName}**.\n\n` +
      `**Konteks Pengobatan Anda Saat Ini:**\n` +
      `• Fase: **${ctx.phaseName}** (Hari ke-${ctx.elapsedDays} dari ${ctx.totalTargetDays} hari)\n` +
      `• Kepatuhan OAT: **${ctx.percentage}%** (${ctx.takenCount} hari minum · Streak ${ctx.streak} hari)\n` +
      `• Status Hari Ini: ${todayStatus}\n\n` +
      `Silakan pilih topik di panel samping atau ketik langsung pertanyaan maupun keluhan Anda seputar **obat OAT, efek samping, lupa minum obat, TPT anggota keluarga, gejala, nutrisi, atau jadwal kontrol**!`,
    urgency: 'normal',
  };
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchAny(text, keywords) {
  return keywords.some((kw) => {
    if (!kw.includes(' ') && kw.length <= 5) {
      const re = new RegExp(`(^|[^a-z0-9])${escapeRegex(kw)}([^a-z0-9]|$)`, 'i');
      return re.test(text);
    }
    return text.includes(kw);
  });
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
      'darah segar',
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
      'bengkak bibir',
      'kejang',
      'pingsan',
      'tanda bahaya',
    ])
  ) {
    return {
      urgency: 'urgent',
      message:
        `⚠️ **PERINGATAN TANDA BAHAYA untuk ${ctx.name}:**\n` +
        `Keluhan berat seperti **mata/kulit menguning (ikterus), muntah hebat berulang, batuk berdarah, sesak napas berat, gangguan penglihatan (kabur/buta warna), atau reaksi alergi berat** memerlukan evaluasi medis segera.\n\n` +
        `**Langkah Penanganan Segera:**\n` +
        `1. **Percakapan darurat ini otomatis ditandai sebagai Tanda Bahaya di Panel Perawat ${ctx.clinicName}.**\n` +
        `2. Tekan tombol **Laporkan Keluhan ke Panel Perawat** di bawah pesan ini agar data gejala langsung masuk ke daftar prioritas ${ctx.clinicStaff}.\n` +
        `3. **Segera kunjungi Poli TB ${ctx.clinicName}** (${ctx.clinicHours}) atau **IGD terdekat** hari ini juga untuk pemeriksaan langsung oleh dokter.\n` +
        `4. Jangan menambah atau mengganti dosis obat sendiri tanpa instruksi tenaga medis.`,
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
        `Tenang **${ctx.name}**, perubahan warna air seni (urin), keringat, atau air mata menjadi **kemerahan atau oranye** adalah reaksi yang **wajar dan tidak berbahaya** akibat komponen obat **Rifampisin** dalam paket OAT.\n\n` +
        `**Panduan untuk Anda:**\n` +
        `• **Obat OAT WAJIB tetap diminum rutin** setiap hari pukul **${ctx.reminderTime} WIB**.\n` +
        `• Perbanyak minum air putih minimal 8 gelas sehari.\n` +
        `• Hindari memakai lensa kontak lunak (*softlens*) karena dapat ikut berubah warna.\n` +
        `• Waspadai hanya bila **bagian putih mata atau kulit tampak menguning** disertai mual hebat—jika muncul, segera laporkan ke Panel Perawat atau datang ke **${ctx.clinicName}**.`,
    };
  }

  // 3. Mild nausea / stomach discomfort / loss of appetite
  if (matchAny(q, ['mual', 'perut', 'mulas', 'maag', 'asam lambung', 'kembung', 'nafsu makan', 'tidak nafsu', 'enek'])) {
    return {
      urgency: 'attention',
      message:
        `Keluhan **mual ringan, perut tidak nyaman, atau penurunan nafsu makan** cukup sering dialami terutama di awal pengobatan TB (**${ctx.phaseName}**).\n\n` +
        `**Cara Mengatasi dengan Aman:**\n` +
        `1. **Jangan menghentikan obat OAT sendiri.**\n` +
        `2. Anda dapat mengonsumsi OAT bersama sedikit makanan ringan bebas lemak (seperti biskuit tawar atau pisang) atau menyesuaikan jam minum menjadi **menjelang tidur malam** secara konsisten agar rasa mual berkurang saat tidur.\n` +
        `3. Makan dalam porsi kecil namun sering (5–6 kali sehari) dan kurangi makanan pedas, asam, atau bersantan.\n` +
        `4. Tekan tombol **Laporkan Keluhan ke Panel Perawat** di bawah agar ${ctx.clinicStaff} memantau perkembangan keluhan lambung Anda.\n\n` +
        `⚠️ Bila berubah menjadi **muntah hebat terus-menerus** atau mata menguning, segera periksa langsung ke **${ctx.clinicName}**.`,
    };
  }

  // 4. Tingling / numbness / joint pain (Isoniazid / Pirazinamid)
  if (matchAny(q, ['kesemutan', 'kebas', 'baal', 'nyeri sendi', 'sendi', 'pegal', 'asam urat', 'kaki sakit', 'b6', 'piridoksin'])) {
    return {
      urgency: 'attention',
      message:
        `Keluhan **kesemutan/rasa baal di ujung jari** (umumnya terkait *Isoniazid*) atau **nyeri sendi/pegal** (terkait *Pirazinamid*) termasuk efek samping OAT yang dapat dikendalikan.\n\n` +
        `**Langkah yang Disarankan:**\n` +
        `• **Tetap lanjutkan jadwal minum OAT harian Anda** pukul **${ctx.reminderTime} WIB**.\n` +
        `• Gunakan tombol **Laporkan Keluhan ke Panel Perawat** di bawah agar ${ctx.clinicStaff} dapat mengevaluasi pemberian suplemen **Vitamin B6 (Piridoksin)** untuk mengatasi kesemutan atau pereda nyeri sendi yang aman.\n` +
        `• Cukupi kebutuhan air putih dan lakukan peregangan ringan.`,
    };
  }

  // 5. Mild itchiness / dizziness / drowsiness
  if (matchAny(q, ['gatal ringan', 'gatal', 'pusing', 'mengantuk', 'ngantuk', 'lemas', 'lelah'])) {
    return {
      urgency: 'attention',
      message:
        `Keluhan **pusing ringan, cepat lelah, mengantuk, atau gatal ringan di kulit** dapat muncul saat tubuh beradaptasi dengan OAT.\n\n` +
        `• Pastikan istirahat malam minimal 7–8 jam dan cukupi cairan tubuh serta makanan tinggi protein.\n` +
        `• Jangan menggaruk kulit berlebihan; bila muncul **ruam kemerahan luas di seluruh tubuh, melepuh, atau bengkak di wajah/bibir**, segera datangi **${ctx.clinicName}** karena itu tanda alergi obat yang harus diperiksa dokter.\n` +
        `• Catat keluhan ini melalui tombol **Laporkan Keluhan ke Panel Perawat** agar terekam di dashboard petugas.`,
    };
  }

  // 6. Missed dose / forgot medication / stopped taking meds
  if (
    matchAny(q, [
      'lupa',
      'terlupa',
      'terlewat',
      'melewatkan',
      'kelewatan',
      'telat minum',
      'terlambat minum',
      'bolong',
      'putus obat',
      'berhenti minum',
    ])
  ) {
    const todayNote = ctx.takenToday
      ? 'Untuk hari ini, dosis OAT Anda sudah tercatat diminum ✅.'
      : `Untuk hari ini, dosis OAT Anda memang belum tercatat (jadwal ${ctx.reminderTime} WIB).`;

    return {
      urgency: 'attention',
      message:
        `Terima kasih sudah berkonsultasi dengan jujur, **${ctx.name}**. ${todayNote}\n\n` +
        `**Protokol Resmi Bila Lupa Minum Obat TB (OAT / TPT):**\n` +
        `1. **Terlambat < 24 jam (masih di hari yang sama):** Segera minum dosis hari ini begitu Anda ingat, lalu esok hari kembali ke jadwal normal pukul **${ctx.reminderTime} WIB**.\n` +
        `2. **DILARANG menggandakan dosis** (jangan pernah minum 2 dosis sekaligus untuk menebus hari yang terlewat).\n` +
        `3. **Terlewat ≥ 2 hari berturut-turut atau putus obat > 1–2 minggu:** Laporkan kondisi ini melalui tombol **Laporkan Keluhan ke Panel Perawat** dan kunjungi **${ctx.clinicName}** agar ${ctx.clinicStaff} menyesuaikan ulang regimen pengobatan guna mencegah kuman kebal obat (**TB-RO**).\n\n` +
        `Saat ini kepatuhan Anda berada di **${ctx.percentage}%** (${ctx.takenCount} dari ${ctx.elapsedDays} hari). Mari jaga konsistensi sampai tuntas!`,
    };
  }

  // 7. Adherence / progress status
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
      'evaluasi',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `📊 **Analisis Progres Pengobatan Real-Time — ${ctx.name}:**\n` +
        `• **Fase Pengobatan:** ${ctx.phaseName}\n` +
        `• **Durasi Berjalan:** Hari ke-${ctx.elapsedDays} dari target ${ctx.totalTargetDays} hari (sisa **${ctx.remainingDays} hari**)\n` +
        `• **Persentase Kepatuhan:** **${ctx.percentage}%** (${ctx.takenCount} hari patuh, ${ctx.missedCount} hari terlewat)\n` +
        `• **Streak Berturut-turut:** ${ctx.streak} hari tanpa putus\n` +
        `• **Status Hari Ini:** ${ctx.takenToday ? 'Sudah minum obat ✅' : `Belum tercatat (jadwal ${ctx.reminderTime} WIB) ⏰`}\n` +
        `• **TPT Keluarga Serumah:** ${ctx.tpt.totalMembers} anggota terdaftar (${ctx.tpt.receivingTptCount} menjalani TPT)\n\n` +
        `Target kesembuhan optimal TB Paru adalah mempertahankan kepatuhan **≥ 95%** hingga dinyatakan sembuh tuntas oleh petugas **${ctx.clinicName}**. ${ctx.symptomSummary}`,
    };
  }

  // 8. TPT (Terapi Pencegahan Tuberkulosis) for household contacts
  if (
    matchAny(q, [
      'tpt',
      'terapi pencegahan',
      'serumah',
      'anggota keluarga',
      'kontak erat',
      'skrining keluarga',
      '3hp',
      '3hr',
      '6h',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `🛡️ **Panduan TPT (Terapi Pencegahan Tuberkulosis) Keluarga Serumah:**\n` +
        `TPT diberikan kepada anggota keluarga yang tinggal serumah dengan pasien TB dan setelah diperiksa petugas dinyatakan **tidak sakit TB aktif** (memenuhi syarat).\n\n` +
        `**Status Keluarga Anda di Teman TB:**\n` +
        `• Tercatat **${ctx.tpt.totalMembers} anggota keluarga** (${ctx.tpt.unscreenedCount} belum diperiksa · **${ctx.tpt.receivingTptCount} mendapatkan TPT**).\n\n` +
        `**Pilihan Regimen TPT Resmi:**\n` +
        `• **3HP:** Diminum **1x seminggu** selama 3 bulan (12 dosis).\n` +
        `• **3HR:** Diminum **setiap hari** selama 3 bulan.\n` +
        `• **6H:** Diminum **setiap hari** selama 6 bulan.\n\n` +
        `Anda dapat menambahkan daftar anggota keluarga serumah dan mengonfirmasi jadwal minum obat TPT langsung di menu **TPT Keluarga**, yang otomatis terhubung ke Panel Perawat **${ctx.clinicName}**.`,
    };
  }

  // 9. Definition of TB, transmission vs myths
  if (
    matchAny(q, [
      'apa itu tb',
      'pengertian',
      'penyebab tb',
      'mycobacterium',
      'bakteri',
      'kuman',
      'keturunan',
      'guna-guna',
      'piring',
      'alat makan',
      'mitos',
      'bisa sembuh',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `📘 **Pengertian & Fakta Medis Tuberkulosis (TB Paru):**\n` +
        `• **Penyebab:** TB adalah penyakit infeksi menular yang disebabkan oleh bakteri *Mycobacterium tuberculosis* (bukan penyakit keturunan, kutukan, atau guna-guna).\n` +
        `• **Cara Penularan:** Menular **melalui udara** (*droplet nuclei*) saat pasien TB paru aktif batuk, bersin, atau berbicara keras tanpa masker/etika batuk.\n` +
        `• **Bukan dari Alat Makan:** TB **tidak menular** hanya karena berbagi piring, gelas, pakaian, atau bersalaman, sehingga pasien tidak perlu dikucilkan.\n` +
        `• **TB Bisa Sembuh Total:** Dengan minum OAT secara teratur minimal **6 bulan** tanpa putus dan kontrol dahak sesuai jadwal di **${ctx.clinicName}**, TB dapat sembuh 100%!`,
    };
  }

  // 10. Cough, fever, night sweats, effective cough, cough etiquette & handwashing
  if (
    matchAny(q, [
      'batuk',
      'etika',
      'masker',
      'menular',
      'tular',
      'dahak',
      'jendela',
      'ventilasi',
      'cuci tangan',
      'demam',
      'meriang',
      'keringat malam',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `🫁 **Panduan Mengatasi Batuk, Meriang & Pencegahan Penularan:**\n` +
        `1. **Teknik Batuk Efektif:** Minum air hangat lebih dulu, tarik napas dalam lewat hidung 2–3 kali (tahan 2 detik), lalu batukkan kuat dari dada dalam 1–2 hentakan ke tisu/wadah tertutup agar dahak mudah keluar.\n` +
        `2. **Etika Batuk & Masker:** Tutup mulut dan hidung dengan **tisu** atau **lengan atas bagian dalam** (jangan telapak tangan kosong), dan gunakan masker medis terutama pada fase awal pengobatan.\n` +
        `3. **Cuci Tangan 6 Langkah:** Cuci tangan dengan sabun dan air mengalir minimal 20–40 detik setelah batuk atau membuang tisu.\n` +
        `4. **Ventilasi Rumah:** Buka jendela setiap pagi agar udara berganti dan cahaya matahari masuk (sinar UV alami membantu mematikan kuman TB).\n` +
        `5. **Demam/Keringat Malam:** Umumnya berangsur membaik dalam 2–4 minggu setelah rutin minum OAT. Bila demam tinggi menetap, catat di menu **Pemantauan Gejala**.\n\n` +
        `💡 Anda juga dapat menyimak 3 video praktik & modul lengkapnya di menu **Video & Edukasi TB**.`,
    };
  }

  // 11. Nutrition / food / smoking / alcohol
  if (
    matchAny(q, [
      'makan',
      'gizi',
      'nutrisi',
      'vitamin',
      'berat badan',
      'rokok',
      'merokok',
      'vape',
      'kopi',
      'alkohol',
      'susu',
      'pantangan',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `🥗 **Panduan Nutrisi & Pantangan Selama Pengobatan TB:**\n` +
        `• **Tinggi Kalori & Tinggi Protein (TKTP):** Konsumsi telur, ikan, ayam tanpa kulit, daging, tahu, tempe, dan kacang-kacangan setiap hari untuk memperbaiki jaringan paru dan menaikkan berat badan.\n` +
        `• **Sayur & Buah Segar:** Kaya vitamin A, C, E, dan antioksidan untuk memperkuat sistem imun.\n` +
        `• **Cairan Cukup:** Minum air putih minimal 8 gelas/hari agar dahak encer dan membantu fungsi hati/ginjal.\n` +
        `• **Pantangan Mutlak:** **Berhenti total merokok/vape, paparan asap rokok, dan minuman beralkohol** karena merusak paru-paru, menurunkan efektivitas OAT, dan meningkatkan risiko gangguan hati.`,
    };
  }

  // 12. Special conditions: pregnancy, breastfeeding, diabetes, drug interactions
  if (matchAny(q, ['hamil', 'menyusui', 'asi', 'bayi', 'diabetes', 'gula darah', 'kb', 'kontrasepsi', 'obat lain'])) {
    return {
      urgency: 'attention',
      message:
        `🩺 **Pengobatan TB pada Kondisi Khusus:**\n` +
        `• **Kehamilan & Menyusui:** Paket OAT lini pertama umumnya **aman dan wajib dilanjutkan** pada ibu hamil maupun menyusui (ibu tetap boleh menyusui dengan memakai masker, dan bayi dievaluasi untuk pemberian TPT di Puskesmas).\n` +
        `• **Kontrasepsi Hormonal (Pil/Suntik KB):** Obat *Rifampisin* dapat menurunkan efektivitas KB hormonal; konsultasikan metode KB non-hormonal saat kontrol di **${ctx.clinicName}**.\n` +
        `• **Diabetes / Obat Rutin Lain:** Pengendalian gula darah yang baik sangat mempercepat kesembuhan TB. Selalu informasikan obat rutin yang Anda minum kepada dokter/perawat di **${ctx.clinicName}** agar dosis tidak saling berinteraksi.`,
    };
  }

  // 13. Check-up schedule / sputum test / clinic info
  if (
    matchAny(q, [
      'puskesmas',
      'karang setra',
      'kontrol',
      'periksa',
      'ambil obat',
      'kapan ke',
      'jadwal',
      'cek dahak',
      'bta',
      'tcm',
      'jam layanan',
    ])
  ) {
    return {
      urgency: 'normal',
      message:
        `🏥 **Jadwal Kontrol, Ambil Obat & Pemeriksaan Dahak (${ctx.clinicName}):**\n` +
        `• **Pengambilan Paket OAT:** Datang mengambil stok OAT sebelum obat di rumah habis agar tidak ada hari yang terputus.\n` +
        `• **Jadwal Evaluasi Dahak Resmi:**\n` +
        `  1. Akhir Fase Intensif (**akhir bulan ke-2**)\n` +
        `  2. Bulan ke-5 pengobatan\n` +
        `  3. Akhir Pengobatan (**akhir bulan ke-6**) untuk penentuan sembuh tuntas\n` +
        `• **Jam Layanan Poli TB ${ctx.clinicName}:** ${ctx.clinicHours} bersama **${ctx.clinicStaff}**.\n` +
        `• Seluruh catatan minum obat, gejala, TPT keluarga, dan percakapan Chatbot AI Anda otomatis tersinkron ke **Panel Perawat** untuk memudahkan evaluasi saat kontrol.`,
    };
  }

  // 14. Emotional support / anxiety / stigma
  if (matchAny(q, ['takut', 'sedih', 'stres', 'cemas', 'malu', 'jenuh', 'bosan', 'capek minum obat', 'semangat', 'motivasi'])) {
    return {
      urgency: 'normal',
      message:
        `💚 **Semangat selalu, ${ctx.name}!**\n` +
        `Merasa jenuh atau cemas selama menjalani pengobatan berbulan-bulan adalah hal yang sangat manusiawi. Namun lihat pencapaian Anda: Anda sudah berjalan hingga **hari ke-${ctx.elapsedDays}** di **${ctx.phaseName}** dengan kepatuhan **${ctx.percentage}%**!\n\n` +
        `• TB bukanlah aib—ribuan pasien berhasil sembuh 100% dan kembali beraktivitas normal bersama keluarga.\n` +
        `• Setiap butir obat yang Anda minum hari ini mendekatkan Anda pada kesembuhan total dan melindungi orang-orang tercinta di rumah.\n` +
        `• Saya (Chatbot AI Teman TB) dan **${ctx.clinicStaff}** siap mendampingi perjalanan sehat Anda sampai tuntas!`,
    };
  }

  // 15. Friendly greeting
  if (matchAny(q, ['halo', 'hai', 'assalam', 'pagi', 'siang', 'sore', 'malam', 'terima kasih', 'makasih', 'tes', 'test'])) {
    return {
      urgency: 'normal',
      message:
        `Halo **${ctx.name}**! 👋 Senang mendampingi Anda melalui **Chatbot AI Teman TB**.\n\n` +
        `Saat ini Anda berada di **${ctx.phaseName}** dengan tingkat kepatuhan **${ctx.percentage}%**, dan ${
          ctx.takenToday
            ? 'obat hari ini sudah tercatat diminum ✅'
            : `jangan lupa minum obat hari ini pukul **${ctx.reminderTime} WIB** ⏰`
        }.\n\n` +
        `Apa yang ingin Anda tanyakan hari ini? Anda bisa menanyakan tentang **efek samping OAT, lupa minum obat, TPT anggota keluarga, keluhan batuk/demam, nutrisi, atau jadwal kontrol dahak**.`,
    };
  }

  // 16. Contextual intelligent default fallback (zero WhatsApp references)
  return {
    urgency: 'normal',
    message:
      `Terima kasih atas pertanyaan Anda, **${ctx.name}**.\n\n` +
      `Berdasarkan data Anda saat ini (**${ctx.phaseName}**, hari ke-${ctx.elapsedDays}/${ctx.totalTargetDays}, kepatuhan **${ctx.percentage}%**), prinsip utama keberhasilan terapi adalah tetap meminum OAT secara teratur setiap hari pukul **${ctx.reminderTime} WIB** dan tidak menghentikan obat sendiri.\n\n` +
      `**Topik yang dapat langsung saya bantu analisis secara spesifik:**\n` +
      `• *Efek samping obat* (mis. mual, urin merah, kesemutan, nyeri sendi, gatal)\n` +
      `• *Tanda bahaya darurat* (mata kuning, batuk darah, sesak napas, muntah hebat)\n` +
      `• *Solusi lupa / terlambat minum obat OAT & TPT*\n` +
      `• *Skrining & pemantauan TPT anggota keluarga serumah*\n` +
      `• *Nutrisi, teknik batuk efektif, jadwal cek dahak, & jam kontrol ${ctx.clinicName}*\n\n` +
      `Silakan ketik detail keluhan Anda, dan seluruh riwayat konsultasi ini juga otomatis tersimpan serta terpantau di **Panel Perawat ${ctx.clinicName}**.`,
  };
}

async function tryGeminiReply({ message, snapshot, history }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const ctx = formatPatientSummary(snapshot);
  const recentHistory = (history || [])
    .slice(-8)
    .map((m) => {
      const roleLabel = m.sender === 'user' ? 'Pasien' : m.sender === 'staff' ? 'Perawat' : 'Chatbot AI';
      return `${roleLabel}: ${m.message}`;
    })
    .join('\n');

  const systemPrompt =
    `Anda adalah Chatbot AI Teman TB, asisten kesehatan resmi pendamping pasien Tuberkulosis (TB) Paru dan TPT Keluarga di ${ctx.clinicName}, Indonesia. ` +
    `Jawab dengan bahasa Indonesia yang ramah, empatik, terstruktur, jelas, dan berbasis pedoman nasional TB Kemenkes RI. ` +
    `PENTING: Jangan pernah menyarankan atau menyebut konsultasi via WhatsApp, karena fitur konsultasi di aplikasi ini sepenuhnya menggunakan Chatbot AI yang terintegrasi langsung dengan Panel Perawat ${ctx.clinicName}. ` +
    `Jangan pernah menyuruh pasien menghentikan OAT sendiri; bila ada tanda bahaya (mata/kulit kuning, muntah hebat, batuk darah, sesak napas berat, gangguan penglihatan, alergi berat), arahkan untuk menekan tombol "Laporkan Keluhan ke Panel Perawat" di aplikasi dan segera mengunjungi Poli TB ${ctx.clinicName} (${ctx.clinicHours}) atau IGD terdekat. ` +
    `Konteks real-time pasien: Nama=${ctx.name}, Fase=${ctx.phaseName}, Hari ke-${ctx.elapsedDays}/${ctx.totalTargetDays}, Kepatuhan=${ctx.percentage}%, Sudah minum hari ini=${ctx.takenToday ? 'Ya' : 'Belum'}, Jam pengingat=${ctx.reminderTime} WIB, TPT Keluarga=${ctx.tpt.totalMembers} orang (${ctx.tpt.receivingTptCount} dapat TPT), Faskes=${ctx.clinicName} (${ctx.clinicStaff}). ${ctx.symptomSummary}`;

  const promptText = recentHistory
    ? `Riwayat percakapan:\n${recentHistory}\n\nPertanyaan terbaru pasien: ${message}`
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
          generationConfig: { temperature: 0.35, maxOutputTokens: 520 },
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
