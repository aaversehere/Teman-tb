import zlib from 'node:zlib';
import { calculateAdherence, getLocalDateStr } from './adherence.js';
import { buildPatientTptData } from './tpt.js';

// Precomputed IEEE 802.3 CRC-32 lookup table for ZIP archive creation
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Pack an array of { name: string, data: Buffer | string } into a valid PKZIP buffer (.xlsx).
 */
function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(String(entry.data), 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf);
    const crc = crc32(rawBuf);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // compression method: deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x21, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressedBuf);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x21, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk start
    centralHeader.writeUInt16LE(0, 36); // internal attr
    centralHeader.writeUInt32LE(0, 38); // external attr
    centralHeader.writeUInt32LE(offset, 42); // relative offset of local header

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function escapeXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // Strip invalid XML control chars except \t, \n, \r
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
}

function colIndexToLetter(index) {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function sanitizeSheetName(name, idx) {
  const cleaned = String(name || `Sheet${idx + 1}`)
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .slice(0, 31);
  return cleaned || `Sheet${idx + 1}`;
}

function buildWorksheetXml(headers, rows) {
  const colWidths = headers.map((h) => Math.max(12, String(h).length + 4));
  for (const row of rows) {
    for (let c = 0; c < headers.length; c += 1) {
      const cellStr = row[c] === null || row[c] === undefined ? '' : String(row[c]);
      const firstLineLen = cellStr.split('\n')[0].length;
      if (firstLineLen + 3 > colWidths[c]) {
        colWidths[c] = Math.min(48, firstLineLen + 3);
      }
    }
  }

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const xmlRows = [];

  // Header row (row 1, style s="1")
  const headerCells = headers
    .map((h, cIdx) => {
      const ref = `${colIndexToLetter(cIdx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t xml:space="preserve">${escapeXml(h)}</t></is></c>`;
    })
    .join('');
  xmlRows.push(`<row r="1" ht="24" customHeight="1">${headerCells}</row>`);

  // Data rows (style s="2")
  rows.forEach((row, rIdx) => {
    const rowNum = rIdx + 2;
    const cells = headers
      .map((_, cIdx) => {
        const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
        const val = row[cIdx];
        if (typeof val === 'number' && Number.isFinite(val)) {
          return `<c r="${ref}" s="2"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="2"><is><t xml:space="preserve">${escapeXml(
          val ?? ''
        )}</t></is></c>`;
      })
      .join('');
    xmlRows.push(`<row r="${rowNum}">${cells}</row>`);
  });

  return (
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<cols>${colsXml}</cols>` +
    `<sheetData>${xmlRows.join('')}</sheetData>` +
    `</worksheet>`
  );
}

/**
 * Create a multi-sheet .xlsx Buffer from [{ name, headers, rows }].
 */
export function buildWorkbookXlsxBuffer(sheets) {
  const safeSheets = sheets.map((s, idx) => ({
    name: sanitizeSheetName(s.name, idx),
    xml: buildWorksheetXml(s.headers || [], s.rows || []),
  }));

  const contentTypesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>` +
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
    safeSheets
      .map(
        (_, i) =>
          `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join('') +
    `</Types>`;

  const rootRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
    `</Relationships>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets>` +
    safeSheets
      .map(
        (s, i) =>
          `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join('') +
    `</sheets>` +
    `</workbook>`;

  const wbRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    safeSheets
      .map(
        (_, i) =>
          `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
      )
      .join('') +
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
    `</Relationships>`;

  // Styles: s=0 default, s=1 Teal Header (#167D78) bold white, s=2 Data cell with thin border
  const stylesXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<fonts count="2">` +
    `<font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>` +
    `<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>` +
    `</fonts>` +
    `<fills count="3">` +
    `<fill><patternFill patternType="none"/></fill>` +
    `<fill><patternFill patternType="gray125"/></fill>` +
    `<fill><patternFill patternType="solid"><fgColor rgb="FF167D78"/><bgColor indexed="64"/></patternFill></fill>` +
    `</fills>` +
    `<borders count="2">` +
    `<border><left/><right/><top/><bottom/><diagonal/></border>` +
    `<border>` +
    `<left style="thin"><color rgb="FFCBD5E1"/></left>` +
    `<right style="thin"><color rgb="FFCBD5E1"/></right>` +
    `<top style="thin"><color rgb="FFCBD5E1"/></top>` +
    `<bottom style="thin"><color rgb="FFCBD5E1"/></bottom>` +
    `<diagonal/>` +
    `</border>` +
    `</borders>` +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
    `<cellXfs count="3">` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>` +
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>` +
    `</cellXfs>` +
    `</styleSheet>`;

  const entries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'xl/workbook.xml', data: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', data: wbRelsXml },
    { name: 'xl/styles.xml', data: stylesXml },
    ...safeSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: s.xml,
    })),
  ];

  return createZipBuffer(entries);
}

function labelScreening(v) {
  return v === 'sudah_diperiksa' ? 'Sudah diperiksa' : 'Belum diperiksa';
}

function labelResult(v) {
  if (v === 'memenuhi_syarat') return 'Memenuhi syarat';
  if (v === 'tidak_memenuhi_syarat') return 'Tidak memenuhi syarat';
  return 'Belum ada hasil';
}

function labelEligibility(v) {
  if (v === 'mendapatkan_tpt') return 'Mendapatkan TPT';
  if (v === 'tidak_mendapatkan_tpt') return 'Tidak mendapatkan TPT';
  return 'Belum ditentukan';
}

function labelTreatmentStatus(v) {
  if (v === 'sedang_berjalan') return 'Sedang berjalan';
  if (v === 'selesai') return 'Selesai';
  if (v === 'terhenti') return 'Terhenti';
  return 'Belum dimulai';
}

/**
 * Export full Teman TB database activity (all patients or a single patientId) to .xlsx Buffer.
 */
export function generateTemanTbExcelBuffer(db, patientId = null) {
  const todayStr = getLocalDateStr();
  const filterPatientId = patientId ? Number(patientId) : null;

  const patients = filterPatientId
    ? db
        .prepare(
          `SELECT u.*, c.name AS clinic_name
           FROM users u
           LEFT JOIN clinics c ON u.clinic_id = c.id
           WHERE u.role = 'patient' AND u.id = ?`
        )
        .all(filterPatientId)
    : db
        .prepare(
          `SELECT u.*, c.name AS clinic_name
           FROM users u
           LEFT JOIN clinics c ON u.clinic_id = c.id
           WHERE u.role = 'patient'
           ORDER BY u.id ASC`
        )
        .all();

  const patientMap = new Map(patients.map((p) => [p.id, p]));

  const medLogs = filterPatientId
    ? db
        .prepare(
          'SELECT * FROM medication_logs WHERE patient_id = ? ORDER BY log_date DESC, id DESC'
        )
        .all(filterPatientId)
    : db
        .prepare('SELECT * FROM medication_logs ORDER BY patient_id ASC, log_date DESC')
        .all();

  const symptomLogs = filterPatientId
    ? db
        .prepare('SELECT * FROM symptom_logs WHERE patient_id = ? ORDER BY log_date DESC, id DESC')
        .all(filterPatientId)
    : db
        .prepare('SELECT * FROM symptom_logs ORDER BY patient_id ASC, log_date DESC, id DESC')
        .all();

  const consultations = filterPatientId
    ? db
        .prepare('SELECT * FROM ai_consultations WHERE patient_id = ? ORDER BY id ASC')
        .all(filterPatientId)
    : db
        .prepare('SELECT * FROM ai_consultations ORDER BY patient_id ASC, id ASC')
        .all();

  // Group taken dates per patient
  const takenDatesByPatient = new Map();
  for (const m of medLogs) {
    if (m.status !== 'taken') continue;
    if (!takenDatesByPatient.has(m.patient_id)) {
      takenDatesByPatient.set(m.patient_id, []);
    }
    takenDatesByPatient.get(m.patient_id).push(m.log_date);
  }

  // Sheet 1: Data Pasien & Kepatuhan OAT
  const sheet1Rows = [];
  // Sheet 4 & 5: TPT Family & TPT Logs
  const sheet4Rows = [];
  const sheet5Rows = [];

  for (const p of patients) {
    const adh = calculateAdherence({
      startDate: p.treatment_start_date,
      totalTargetDays: p.total_target_days || 180,
      takenDates: takenDatesByPatient.get(p.id) || [],
      todayStr,
    });
    const tpt = buildPatientTptData(db, p.id, todayStr);
    const pSymptoms = symptomLogs.filter((s) => s.patient_id === p.id);
    const latestSym = pSymptoms[0];

    sheet1Rows.push([
      p.id,
      p.full_name,
      p.birth_date || '-',
      p.phone || '-',
      p.clinic_name || 'Puskesmas',
      p.treatment_phase === 'lanjutan' ? 'Fase Lanjutan' : 'Fase Intensif',
      p.treatment_start_date || '-',
      p.total_target_days || 180,
      p.reminder_time || '07:00',
      adh.elapsedDays,
      adh.takenCount,
      adh.missedCount,
      adh.streak,
      adh.percentage,
      adh.statusLabel,
      adh.takenToday ? 'Sudah Minum' : 'Belum Minum',
      latestSym
        ? `${latestSym.log_date}: Batuk ${latestSym.cough_status}, Demam ${latestSym.fever_status}, Efek: ${latestSym.side_effects}`
        : 'Belum ada keluhan',
      tpt.summary.totalMembers,
      tpt.summary.receivingTptCount,
    ]);

    for (const member of tpt.members) {
      sheet4Rows.push([
        p.full_name,
        member.full_name,
        member.relationship,
        member.age !== null && member.age !== undefined ? member.age : '-',
        labelScreening(member.screening_status),
        member.screening_date || '-',
        labelResult(member.screening_result),
        labelEligibility(member.tpt_eligibility_status),
        member.regimen || '-',
        member.schedule_frequency === 'weekly' ? 'Mingguan' : 'Harian',
        member.schedule_detail || '-',
        member.treatment_start_date || '-',
        member.treatment_target_end_date || '-',
        labelTreatmentStatus(member.treatment_status),
        member.progress?.durationPercentage || 0,
        member.progress?.confirmedDosesCount || 0,
        member.notes || '-',
        member.staff_notes || '-',
      ]);

      for (const tlog of member.medicationLogs || []) {
        sheet5Rows.push([
          p.full_name,
          member.full_name,
          member.relationship,
          member.regimen || '-',
          tlog.log_date,
          tlog.taken_at,
          tlog.notes || '-',
        ]);
      }
    }
  }

  // Sheet 2: Riwayat Minum Obat OAT
  const sheet2Rows = medLogs
    .filter((m) => patientMap.has(m.patient_id))
    .map((m) => {
      const p = patientMap.get(m.patient_id);
      return [
        p.full_name,
        p.birth_date || '-',
        m.log_date,
        m.taken_at,
        m.status === 'taken' ? 'Sudah Minum' : 'Terlewat',
        m.notes || '-',
      ];
    });

  // Sheet 3: Pemantauan Gejala & Efek Samping
  const sheet3Rows = symptomLogs
    .filter((s) => patientMap.has(s.patient_id))
    .map((s) => {
      const p = patientMap.get(s.patient_id);
      return [
        p.full_name,
        s.log_date,
        s.cough_status,
        s.fever_status,
        s.weight_kg !== null && s.weight_kg !== undefined ? s.weight_kg : '-',
        s.side_effects || '-',
        s.notes || '-',
      ];
    });

  // Sheet 6: Riwayat Konsultasi Chatbot AI Pasien
  const sheet6Rows = consultations
    .filter((c) => patientMap.has(c.patient_id))
    .map((c) => {
      const p = patientMap.get(c.patient_id);
      const urgencyLabel =
        c.urgency === 'urgent'
          ? 'DARURAT / SEGERA'
          : c.urgency === 'attention'
          ? 'Perlu Perhatian'
          : 'Normal';
      const senderLabel =
        c.sender === 'user'
          ? 'Pasien'
          : c.sender === 'staff'
          ? 'Perawat Pendamping'
          : 'Chatbot AI';
      return [
        p.full_name,
        c.created_at,
        senderLabel,
        urgencyLabel,
        c.message,
      ];
    });

  return buildWorkbookXlsxBuffer([
    {
      name: 'Data Pasien & Kepatuhan',
      headers: [
        'ID Pasien',
        'Nama Lengkap Pasien',
        'Tanggal Lahir',
        'No. HP / Telepon',
        'Fasilitas Kesehatan',
        'Fase Pengobatan',
        'Tgl Mulai OAT',
        'Target Hari OAT',
        'Jam Pengingat',
        'Hari Berjalan',
        'Hari Sudah Minum',
        'Hari Terlewat',
        'Streak (Hari)',
        'Kepatuhan (%)',
        'Kategori Kepatuhan',
        'Status OAT Hari Ini',
        'Keluhan Gejala Terakhir',
        'Jml Kontak Keluarga',
        'Keluarga Penerima TPT',
      ],
      rows: sheet1Rows,
    },
    {
      name: 'Log Minum Obat OAT',
      headers: [
        'Nama Pasien',
        'Tanggal Lahir',
        'Tanggal Minum Obat',
        'Waktu Konfirmasi',
        'Status',
        'Catatan Pasien / Perawat',
      ],
      rows: sheet2Rows,
    },
    {
      name: 'Pemantauan Gejala',
      headers: [
        'Nama Pasien',
        'Tanggal Lapor',
        'Kondisi Batuk',
        'Kondisi Demam',
        'Berat Badan (kg)',
        'Efek Samping Obat',
        'Catatan Keluhan',
      ],
      rows: sheet3Rows,
    },
    {
      name: 'Data TPT Keluarga',
      headers: [
        'Nama Pasien TB',
        'Nama Anggota Keluarga',
        'Hubungan',
        'Usia (Thn)',
        'Status Pemeriksaan',
        'Tanggal Periksa',
        'Hasil Pemeriksaan',
        'Status Pemberian TPT',
        'Regimen TPT',
        'Frekuensi Jadwal',
        'Ketentuan Jadwal Minum',
        'Tgl Mulai TPT',
        'Target Selesai TPT',
        'Status Pengobatan TPT',
        'Progres Durasi (%)',
        'Dosis Terkonfirmasi',
        'Catatan Keluarga',
        'Catatan Perawat',
      ],
      rows: sheet4Rows,
    },
    {
      name: 'Log Minum Obat TPT',
      headers: [
        'Nama Pasien TB',
        'Nama Anggota Keluarga',
        'Hubungan',
        'Regimen TPT',
        'Tanggal Minum TPT',
        'Waktu Konfirmasi',
        'Catatan Konfirmasi',
      ],
      rows: sheet5Rows,
    },
    {
      name: 'Riwayat Konsultasi Pasien',
      headers: [
        'Nama Pasien',
        'Waktu Pesan',
        'Pengirim',
        'Tingkat Urgensi',
        'Isi Pertanyaan / Jawaban',
      ],
      rows: sheet6Rows,
    },
  ]);
}
