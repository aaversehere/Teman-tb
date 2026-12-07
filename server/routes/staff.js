import express from 'express';
import { buildPatientSnapshot } from './patient.js';
import { calculateAdherence, getLocalDateStr, shiftDateStr } from '../utils/adherence.js';
import {
  VALID_SCHEDULE_FREQUENCY,
  buildPatientTptData,
  isValidIsoDate,
  normalizeTptMedicalState,
} from '../utils/tpt.js';
import { generateTemanTbExcelBuffer } from '../utils/excelExport.js';

export function createStaffRouter(db) {
  const router = express.Router();

  // Export all patient & TPT data (or single patient via ?patientId=) to .xlsx Excel
  router.get('/export/excel', (req, res) => {
    const patientId = req.query.patientId ? Number(req.query.patientId) : null;
    if (patientId) {
      const exists = db
        .prepare("SELECT id, full_name FROM users WHERE id = ? AND role = 'patient'")
        .get(patientId);
      if (!exists) {
        return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
      }
      const xlsxBuf = generateTemanTbExcelBuffer(db, patientId);
      const safeName = String(exists.full_name || 'Pasien')
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 36);
      const filename = `Data_Pasien_${safeName}_${getLocalDateStr()}.xlsx`;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.send(xlsxBuf);
    }

    const xlsxBuf = generateTemanTbExcelBuffer(db, null);
    const filename = `Laporan_Lengkap_Teman_TB_${getLocalDateStr()}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(xlsxBuf);
  });

  // List all patients with adherence percentage, symptoms, consultations, TPT summary & KPIs
  router.get('/patients', (req, res) => {
    const search = String(req.query.search || '').trim().toLowerCase();
    const filter = String(req.query.filter || 'all').trim();
    const todayStr = getLocalDateStr();

    const rows = db
      .prepare(
        `SELECT u.*, c.name AS clinic_name
         FROM users u
         LEFT JOIN clinics c ON u.clinic_id = c.id
         WHERE u.role = 'patient'
         ORDER BY u.created_at DESC, u.id DESC`
      )
      .all();

    const medRows = db
      .prepare("SELECT patient_id, log_date FROM medication_logs WHERE status = 'taken'")
      .all();

    const datesByPatient = new Map();
    for (const row of medRows) {
      if (!datesByPatient.has(row.patient_id)) {
        datesByPatient.set(row.patient_id, []);
      }
      datesByPatient.get(row.patient_id).push(row.log_date);
    }

    const latestSymptomStmt = db.prepare(
      'SELECT cough_status, fever_status, weight_kg, side_effects, notes, log_date FROM symptom_logs WHERE patient_id = ? ORDER BY log_date DESC, id DESC LIMIT 1'
    );
    const symptomCountStmt = db.prepare(
      'SELECT COUNT(*) AS count FROM symptom_logs WHERE patient_id = ?'
    );
    const consultStatsStmt = db.prepare(
      `SELECT
         SUM(CASE WHEN sender = 'user' THEN 1 ELSE 0 END) AS user_questions,
         SUM(CASE WHEN sender = 'assistant' AND urgency = 'urgent' THEN 1 ELSE 0 END) AS urgent_flags
       FROM ai_consultations
       WHERE patient_id = ?`
    );

    const enriched = rows.map((patient) => {
      const adherence = calculateAdherence({
        startDate: patient.treatment_start_date,
        totalTargetDays: patient.total_target_days || 180,
        takenDates: datesByPatient.get(patient.id) || [],
        todayStr,
      });
      const latestSymptom = latestSymptomStmt.get(patient.id) || null;
      const symptomCount = symptomCountStmt.get(patient.id)?.count || 0;
      const consultStats = consultStatsStmt.get(patient.id) || {};
      const tpt = buildPatientTptData(db, patient.id, todayStr);

      const hasDangerSymptom =
        latestSymptom &&
        (String(latestSymptom.cough_status).toLowerCase().includes('berdarah') ||
          String(latestSymptom.side_effects).toLowerCase().includes('kuning'));

      return {
        ...patient,
        adherence,
        latestSymptom,
        symptomCount,
        userConsultCount: Number(consultStats.user_questions || 0),
        urgentAlert: Number(consultStats.urgent_flags || 0) > 0 || Boolean(hasDangerSymptom),
        tptSummary: tpt.summary,
      };
    });

    const totalPatients = enriched.length;
    const avgAdherence =
      totalPatients > 0
        ? Math.round(enriched.reduce((acc, p) => acc + p.adherence.percentage, 0) / totalPatients)
        : 0;
    const atRiskCount = enriched.filter((p) => p.adherence.percentage < 80).length;
    const missedTodayCount = enriched.filter((p) => !p.adherence.takenToday).length;
    const totalFamilyContacts = enriched.reduce((acc, p) => acc + p.tptSummary.totalMembers, 0);
    const unscreenedContacts = enriched.reduce((acc, p) => acc + p.tptSummary.unscreenedCount, 0);
    const activeTptMembers = enriched.reduce((acc, p) => acc + p.tptSummary.receivingTptCount, 0);
    const urgentPatientsCount = enriched.filter((p) => p.urgentAlert).length;

    const filtered = enriched.filter((p) => {
      if (search) {
        const matchName = p.full_name.toLowerCase().includes(search);
        const matchBirthDate = (p.birth_date || '').toLowerCase().includes(search);
        const matchPhone = (p.phone || '').toLowerCase().includes(search);
        if (!matchName && !matchBirthDate && !matchPhone) return false;
      }
      if (filter === 'risk') return p.adherence.percentage < 80;
      if (filter === 'missed_today') return !p.adherence.takenToday;
      if (filter === 'compliant') return p.adherence.percentage >= 80;
      if (filter === 'tpt_pending') return p.tptSummary.unscreenedCount > 0;
      if (filter === 'tpt_active') return p.tptSummary.receivingTptCount > 0;
      if (filter === 'urgent_alert') return p.urgentAlert;
      return true;
    });

    return res.json({
      summary: {
        totalPatients,
        avgAdherence,
        atRiskCount,
        missedTodayCount,
        totalFamilyContacts,
        unscreenedContacts,
        activeTptMembers,
        urgentPatientsCount,
      },
      patients: filtered,
    });
  });

  // Get full detail of a specific patient for nurse control (OAT + Symptoms + Consultations + TPT)
  router.get('/patients/:patientId', (req, res) => {
    const snapshot = buildPatientSnapshot(db, req.params.patientId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }
    return res.json(snapshot);
  });

  // Full nurse control over patient profile & treatment parameters
  router.patch('/patients/:patientId', (req, res) => {
    const existing = db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!existing) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const {
      full_name,
      birth_date,
      phone,
      clinic_id,
      treatment_phase,
      treatment_start_date,
      total_target_days,
      reminder_time,
    } = req.body || {};

    const nextName =
      full_name !== undefined && String(full_name).trim().length >= 2
        ? String(full_name).trim()
        : existing.full_name;

    const nextBirth =
      birth_date !== undefined && isValidIsoDate(String(birth_date).trim())
        ? String(birth_date).trim()
        : existing.birth_date;

    const nextPhone = phone !== undefined ? String(phone || '').trim() : existing.phone;

    let nextClinicId = existing.clinic_id;
    if (clinic_id !== undefined) {
      const foundClinic = db.prepare('SELECT id FROM clinics WHERE id = ?').get(Number(clinic_id));
      if (foundClinic) nextClinicId = foundClinic.id;
    }

    const nextPhase =
      treatment_phase === 'lanjutan' || treatment_phase === 'intensif'
        ? treatment_phase
        : existing.treatment_phase;

    const nextStart =
      treatment_start_date !== undefined && isValidIsoDate(String(treatment_start_date).trim())
        ? String(treatment_start_date).trim()
        : existing.treatment_start_date;

    const parsedTarget = Number(total_target_days);
    const nextTarget =
      Number.isInteger(parsedTarget) && parsedTarget >= 30 && parsedTarget <= 720
        ? parsedTarget
        : existing.total_target_days;

    const nextReminder =
      reminder_time !== undefined && /^\d{2}:\d{2}$/.test(String(reminder_time).trim())
        ? String(reminder_time).trim()
        : existing.reminder_time;

    db.prepare(
      `UPDATE users
       SET full_name = ?, birth_date = ?, phone = ?, clinic_id = ?,
           treatment_phase = ?, treatment_start_date = ?, total_target_days = ?, reminder_time = ?
       WHERE id = ?`
    ).run(
      nextName,
      nextBirth,
      nextPhone,
      nextClinicId,
      nextPhase,
      nextStart,
      nextTarget,
      nextReminder,
      existing.id
    );

    const snapshot = buildPatientSnapshot(db, existing.id);
    return res.json(snapshot);
  });

  // Delete a patient record and all associated logs
  router.delete('/patients/:patientId', (req, res) => {
    const existing = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!existing) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
    return res.json({ deleted: true, patientId: existing.id });
  });

  // Nurse adds or updates an OAT medication log on a specific date
  router.post('/patients/:patientId/medication-logs', (req, res) => {
    const patient = db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const logDate = String(req.body?.log_date || getLocalDateStr()).trim();
    if (!isValidIsoDate(logDate)) {
      return res.status(400).json({ error: 'Format tanggal log minum obat tidak valid.' });
    }

    const notes = String(req.body?.notes || 'Dicatat/dikontrol oleh Perawat').trim();
    const existingLog = db
      .prepare('SELECT id FROM medication_logs WHERE patient_id = ? AND log_date = ?')
      .get(patient.id, logDate);

    if (existingLog) {
      db.prepare(
        "UPDATE medication_logs SET status = 'taken', notes = ?, taken_at = ? WHERE id = ?"
      ).run(notes, new Date().toISOString(), existingLog.id);
    } else {
      db.prepare(
        `INSERT INTO medication_logs (
          patient_id, log_date, taken_at, status, motivation_title, motivation_message, notes
        ) VALUES (?, ?, ?, 'taken', ?, ?, ?)`
      ).run(
        patient.id,
        logDate,
        new Date().toISOString(),
        'Tercatat oleh Perawat',
        'Kepatuhan pengobatan dipantau bersama perawat pendamping.',
        notes
      );
    }

    const snapshot = buildPatientSnapshot(db, patient.id);
    return res.status(201).json(snapshot);
  });

  // Nurse deletes an OAT medication log entry
  router.delete('/medication-logs/:logId', (req, res) => {
    const existing = db
      .prepare('SELECT id, patient_id FROM medication_logs WHERE id = ?')
      .get(Number(req.params.logId));

    if (!existing) {
      return res.status(404).json({ error: 'Log minum obat tidak ditemukan.' });
    }

    db.prepare('DELETE FROM medication_logs WHERE id = ?').run(existing.id);
    const snapshot = buildPatientSnapshot(db, existing.patient_id);
    return res.json(snapshot);
  });

  // Nurse adds a clinical symptom observation note for a patient
  router.post('/patients/:patientId/symptoms', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const {
      log_date = getLocalDateStr(),
      cough_status = 'Berkurang',
      fever_status = 'Tidak demam',
      weight_kg = null,
      side_effects = 'Tidak ada',
      notes = '',
    } = req.body || {};

    const parsedWeight = weight_kg !== null && weight_kg !== '' ? Number(weight_kg) : null;
    db.prepare(
      `INSERT INTO symptom_logs (
        patient_id, log_date, cough_status, fever_status, weight_kg, side_effects, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      patient.id,
      isValidIsoDate(log_date) ? log_date : getLocalDateStr(),
      String(cough_status),
      String(fever_status),
      Number.isFinite(parsedWeight) ? parsedWeight : null,
      String(side_effects || 'Tidak ada'),
      String(notes || ''),
      new Date().toISOString()
    );

    const snapshot = buildPatientSnapshot(db, patient.id);
    return res.status(201).json(snapshot);
  });

  // Nurse deletes an erroneous symptom log
  router.delete('/symptoms/:symptomId', (req, res) => {
    const existing = db
      .prepare('SELECT id, patient_id FROM symptom_logs WHERE id = ?')
      .get(Number(req.params.symptomId));

    if (!existing) {
      return res.status(404).json({ error: 'Catatan gejala tidak ditemukan.' });
    }

    db.prepare('DELETE FROM symptom_logs WHERE id = ?').run(existing.id);
    const snapshot = buildPatientSnapshot(db, existing.patient_id);
    return res.json(snapshot);
  });

  // Nurse sends a clinical guidance / follow-up message directly into patient's AI Chatbot room
  router.post('/patients/:patientId/consultations', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const messageText = String(req.body?.message || '').trim();
    const staffName = String(req.body?.staff_name || 'Perawat Pendamping').trim();
    const urgencyRaw = String(req.body?.urgency || 'normal').trim();
    const urgency = ['normal', 'attention', 'urgent'].includes(urgencyRaw) ? urgencyRaw : 'normal';

    if (!messageText) {
      return res.status(400).json({ error: 'Isi pesan arahan perawat tidak boleh kosong.' });
    }

    const formatted = `**Arahan ${staffName}:**\n${messageText}`;
    db.prepare(
      `INSERT INTO ai_consultations (patient_id, sender, message, urgency, created_at)
       VALUES (?, 'staff', ?, ?, ?)`
    ).run(patient.id, formatted, urgency, new Date().toISOString());

    const snapshot = buildPatientSnapshot(db, patient.id);
    return res.status(201).json(snapshot);
  });

  // Nurse clears consultation history for a patient if needed
  router.delete('/patients/:patientId/consultations', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    db.prepare('DELETE FROM ai_consultations WHERE patient_id = ?').run(patient.id);
    const snapshot = buildPatientSnapshot(db, patient.id);
    return res.json(snapshot);
  });

  // Nurse adds a household family contact & screening/TPT setup for a patient
  router.post('/patients/:patientId/tpt/members', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const {
      full_name,
      relationship,
      age = null,
      screening_status = 'belum_diperiksa',
      screening_date = null,
      screening_result = 'belum_ada_hasil',
      tpt_eligibility_status = 'belum_ditentukan',
      regimen = '',
      schedule_frequency = 'daily',
      schedule_detail = 'Setiap hari pukul 07:00 WIB',
      treatment_start_date = null,
      treatment_target_end_date = null,
      treatment_status = 'belum_dimulai',
      notes = '',
      staff_notes = '',
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    const cleanRelation = String(relationship || '').trim();

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama anggota keluarga minimal 2 karakter.' });
    }
    if (!cleanRelation) {
      return res.status(400).json({ error: 'Hubungan dengan pasien wajib diisi.' });
    }

    const parsedAge = age !== null && age !== '' ? Number(age) : null;
    const safeAge =
      Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 130
        ? Math.round(parsedAge)
        : null;

    const normalized = normalizeTptMedicalState({
      screening_status,
      screening_date,
      screening_result,
      tpt_eligibility_status,
      treatment_status,
    });

    const isReceiving = normalized.tpt_eligibility_status === 'mendapatkan_tpt';
    const todayStr = getLocalDateStr();
    const safeFreq = VALID_SCHEDULE_FREQUENCY.includes(schedule_frequency)
      ? schedule_frequency
      : 'daily';
    const safeStart = isReceiving
      ? isValidIsoDate(treatment_start_date)
        ? treatment_start_date
        : todayStr
      : null;
    const defaultDays = String(regimen).includes('6') ? 179 : 89;
    const safeEnd = isReceiving
      ? isValidIsoDate(treatment_target_end_date)
        ? treatment_target_end_date
        : shiftDateStr(safeStart, defaultDays)
      : null;

    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO tpt_family_members (
        patient_id, full_name, relationship, age,
        screening_status, screening_date, screening_result, tpt_eligibility_status,
        regimen, schedule_frequency, schedule_detail,
        treatment_start_date, treatment_target_end_date, treatment_status,
        notes, staff_notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      patient.id,
      cleanName,
      cleanRelation,
      safeAge,
      normalized.screening_status,
      normalized.screening_date,
      normalized.screening_result,
      normalized.tpt_eligibility_status,
      isReceiving ? String(regimen || '3HR (Harian - 3 Bulan)').trim() : '',
      safeFreq,
      isReceiving ? String(schedule_detail || 'Setiap hari pukul 07:00 WIB').trim() : '',
      safeStart,
      safeEnd,
      normalized.treatment_status,
      String(notes || '').trim(),
      String(staff_notes || '').trim(),
      nowIso,
      nowIso
    );

    const snapshot = buildPatientSnapshot(db, patient.id);
    return res.status(201).json(snapshot);
  });

  // Nurse updates screening status, examination result, TPT eligibility, regimen, schedule & status
  router.patch('/tpt/members/:memberId', (req, res) => {
    const memberId = Number(req.params.memberId);
    const existing = db
      .prepare('SELECT * FROM tpt_family_members WHERE id = ?')
      .get(memberId);

    if (!existing) {
      return res.status(404).json({ error: 'Data anggota keluarga tidak ditemukan.' });
    }

    const cleanName =
      req.body?.full_name !== undefined
        ? String(req.body.full_name || '').trim()
        : existing.full_name;
    const cleanRelation =
      req.body?.relationship !== undefined
        ? String(req.body.relationship || '').trim()
        : existing.relationship;

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama anggota keluarga minimal 2 karakter.' });
    }

    let safeAge = existing.age;
    if (req.body?.age !== undefined) {
      if (req.body.age === null || req.body.age === '') {
        safeAge = null;
      } else {
        const parsedAge = Number(req.body.age);
        safeAge =
          Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 130
            ? Math.round(parsedAge)
            : existing.age;
      }
    }

    const normalized = normalizeTptMedicalState({
      screening_status: req.body?.screening_status ?? existing.screening_status,
      screening_date: req.body?.screening_date ?? existing.screening_date,
      screening_result: req.body?.screening_result ?? existing.screening_result,
      tpt_eligibility_status: req.body?.tpt_eligibility_status ?? existing.tpt_eligibility_status,
      treatment_status: req.body?.treatment_status ?? existing.treatment_status,
    });

    const isReceiving = normalized.tpt_eligibility_status === 'mendapatkan_tpt';
    const todayStr = getLocalDateStr();

    const rawRegimen =
      req.body?.regimen !== undefined ? String(req.body.regimen || '').trim() : existing.regimen;
    const safeRegimen = isReceiving ? rawRegimen || '3HR (Harian - 3 Bulan)' : '';

    const reqFreq = req.body?.schedule_frequency ?? existing.schedule_frequency;
    const safeFreq = VALID_SCHEDULE_FREQUENCY.includes(reqFreq) ? reqFreq : 'daily';

    const rawScheduleDetail =
      req.body?.schedule_detail !== undefined
        ? String(req.body.schedule_detail || '').trim()
        : existing.schedule_detail;
    const safeScheduleDetail = isReceiving
      ? rawScheduleDetail ||
        (safeFreq === 'weekly'
          ? '1x seminggu setiap Senin pukul 07:00 WIB'
          : 'Setiap hari pukul 07:00 WIB')
      : '';

    let safeStart = null;
    let safeEnd = null;
    if (isReceiving) {
      const candidateStart =
        req.body?.treatment_start_date !== undefined
          ? req.body.treatment_start_date
          : existing.treatment_start_date;
      safeStart = isValidIsoDate(candidateStart) ? candidateStart : todayStr;

      const candidateEnd =
        req.body?.treatment_target_end_date !== undefined
          ? req.body.treatment_target_end_date
          : existing.treatment_target_end_date;
      const defaultSpanDays = safeRegimen.includes('6') ? 179 : 89;
      safeEnd =
        isValidIsoDate(candidateEnd) && candidateEnd >= safeStart
          ? candidateEnd
          : shiftDateStr(safeStart, defaultSpanDays);
    }

    const nextNotes =
      req.body?.notes !== undefined ? String(req.body.notes || '').trim() : existing.notes;
    const nextStaffNotes =
      req.body?.staff_notes !== undefined
        ? String(req.body.staff_notes || '').trim()
        : existing.staff_notes;

    db.prepare(
      `UPDATE tpt_family_members
       SET full_name = ?, relationship = ?, age = ?,
           screening_status = ?, screening_date = ?, screening_result = ?, tpt_eligibility_status = ?,
           regimen = ?, schedule_frequency = ?, schedule_detail = ?,
           treatment_start_date = ?, treatment_target_end_date = ?, treatment_status = ?,
           notes = ?, staff_notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      cleanName,
      cleanRelation,
      safeAge,
      normalized.screening_status,
      normalized.screening_date,
      normalized.screening_result,
      normalized.tpt_eligibility_status,
      safeRegimen,
      safeFreq,
      safeScheduleDetail,
      safeStart,
      safeEnd,
      normalized.treatment_status,
      nextNotes,
      nextStaffNotes,
      new Date().toISOString(),
      memberId
    );

    const snapshot = buildPatientSnapshot(db, existing.patient_id);
    return res.json(snapshot);
  });

  // Nurse deletes a family member entry
  router.delete('/tpt/members/:memberId', (req, res) => {
    const memberId = Number(req.params.memberId);
    const existing = db
      .prepare('SELECT id, patient_id FROM tpt_family_members WHERE id = ?')
      .get(memberId);

    if (!existing) {
      return res.status(404).json({ error: 'Data anggota keluarga tidak ditemukan.' });
    }

    db.prepare('DELETE FROM tpt_family_members WHERE id = ?').run(memberId);
    const snapshot = buildPatientSnapshot(db, existing.patient_id);
    return res.json(snapshot);
  });

  // Nurse adds/confirms TPT medication log on a specific date for an eligible family member
  router.post('/tpt/members/:memberId/medication-logs', (req, res) => {
    const memberId = Number(req.params.memberId);
    const member = db
      .prepare('SELECT * FROM tpt_family_members WHERE id = ?')
      .get(memberId);

    if (!member) {
      return res.status(404).json({ error: 'Data anggota keluarga tidak ditemukan.' });
    }
    if (member.tpt_eligibility_status !== 'mendapatkan_tpt') {
      return res.status(400).json({ error: 'Anggota keluarga ini tidak berstatus mendapatkan TPT.' });
    }

    const logDate = String(req.body?.log_date || getLocalDateStr()).trim();
    if (!isValidIsoDate(logDate)) {
      return res.status(400).json({ error: 'Format tanggal log TPT tidak valid.' });
    }
    const notes = String(req.body?.notes || 'Dikonfirmasi oleh Perawat').trim();

    const existingLog = db
      .prepare('SELECT id FROM tpt_medication_logs WHERE member_id = ? AND log_date = ?')
      .get(memberId, logDate);

    if (existingLog) {
      db.prepare('UPDATE tpt_medication_logs SET notes = ?, taken_at = ? WHERE id = ?').run(
        notes,
        new Date().toISOString(),
        existingLog.id
      );
    } else {
      db.prepare(
        `INSERT INTO tpt_medication_logs (member_id, patient_id, log_date, taken_at, notes)
         VALUES (?, ?, ?, ?, ?)`
      ).run(memberId, member.patient_id, logDate, new Date().toISOString(), notes);
    }

    if (member.treatment_status === 'belum_dimulai') {
      db.prepare(
        "UPDATE tpt_family_members SET treatment_status = 'sedang_berjalan', updated_at = ? WHERE id = ?"
      ).run(new Date().toISOString(), memberId);
    }

    const snapshot = buildPatientSnapshot(db, member.patient_id);
    return res.status(201).json(snapshot);
  });

  // Nurse removes a TPT medication log entry
  router.delete('/tpt/medication-logs/:logId', (req, res) => {
    const existing = db
      .prepare('SELECT id, patient_id FROM tpt_medication_logs WHERE id = ?')
      .get(Number(req.params.logId));

    if (!existing) {
      return res.status(404).json({ error: 'Log minum obat TPT tidak ditemukan.' });
    }

    db.prepare('DELETE FROM tpt_medication_logs WHERE id = ?').run(existing.id);
    const snapshot = buildPatientSnapshot(db, existing.patient_id);
    return res.json(snapshot);
  });

  return router;
}
