import express from 'express';
import { calculateAdherence, getLocalDateStr } from '../utils/adherence.js';
import { getDailyQuote, pickMotivationMessage } from '../utils/motivations.js';
import { buildWelcomeMessage, generateAiConsultationReply } from '../utils/tbAiAssistant.js';
import { buildPatientTptData } from '../utils/tpt.js';

export function buildPatientSnapshot(db, patientId, todayStr = getLocalDateStr()) {
  const patient = db
    .prepare(
      `SELECT u.*, c.name AS clinic_name, c.staff_name AS clinic_staff,
              c.whatsapp_number AS clinic_whatsapp, c.service_hours AS clinic_hours
       FROM users u
       LEFT JOIN clinics c ON u.clinic_id = c.id
       WHERE u.id = ? AND u.role = 'patient'`
    )
    .get(Number(patientId));

  if (!patient) return null;

  const medLogs = db
    .prepare(
      `SELECT id, log_date, taken_at, status, motivation_title, motivation_message, notes
       FROM medication_logs
       WHERE patient_id = ?
       ORDER BY log_date DESC`
    )
    .all(patient.id);

  const takenDates = medLogs.filter((l) => l.status === 'taken').map((l) => l.log_date);

  const adherence = calculateAdherence({
    startDate: patient.treatment_start_date,
    totalTargetDays: patient.total_target_days || 180,
    takenDates,
    todayStr,
  });

  const symptomLogs = db
    .prepare(
      `SELECT id, log_date, cough_status, fever_status, weight_kg, side_effects, notes, created_at
       FROM symptom_logs
       WHERE patient_id = ?
       ORDER BY log_date DESC, id DESC
       LIMIT 100`
    )
    .all(patient.id);

  const aiConsultations = db
    .prepare(
      `SELECT id, sender, message, urgency, created_at
       FROM ai_consultations
       WHERE patient_id = ?
       ORDER BY id ASC`
    )
    .all(patient.id);

  const tpt = buildPatientTptData(db, patient.id, todayStr);

  return {
    patient,
    adherence,
    medicationLogs: medLogs,
    symptomLogs,
    aiConsultations,
    tptMembers: tpt.members,
    tptSummary: tpt.summary,
    dailyQuote: getDailyQuote(adherence.elapsedDays),
  };
}

export function createPatientRouter(db) {
  const router = express.Router();

  // Dashboard + compliance + medication history + symptoms + TPT summary
  router.get('/:id/dashboard', (req, res) => {
    const snapshot = buildPatientSnapshot(db, req.params.id);
    if (!snapshot) {
      return res.status(404).json({ error: 'Data pasien tidak ditemukan.' });
    }
    return res.json(snapshot);
  });

  // Log medication taken today and generate contextual motivation
  router.post('/:id/take-medication', (req, res) => {
    const patient = db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.id));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const todayStr = req.body?.log_date || getLocalDateStr();
    const notes = String(req.body?.notes || '').trim();

    const existing = db
      .prepare('SELECT * FROM medication_logs WHERE patient_id = ? AND log_date = ?')
      .get(patient.id, todayStr);

    if (existing) {
      const snapshot = buildPatientSnapshot(db, patient.id, todayStr);
      return res.json({
        alreadyLogged: true,
        log: existing,
        adherence: snapshot.adherence,
        motivation: {
          title: existing.motivation_title || 'Obat Hari Ini Sudah Tercatat',
          message:
            existing.motivation_message ||
            'Hebat! Anda sudah mencatat minum obat untuk hari ini. Tetap jaga kesehatan dan istirahat cukup.',
          phaseNote:
            patient.treatment_phase === 'lanjutan'
              ? 'Anda berada di Fase Lanjutan — selangkah lagi menuju sembuh total!'
              : 'Pertahankan kedisiplinan di Fase Intensif.',
          badge: snapshot.adherence.percentage >= 95 ? 'Pejuang Patuh' : 'Konsisten',
        },
      });
    }

    // Compute updated adherence including today's log
    const prevDates = db
      .prepare("SELECT log_date FROM medication_logs WHERE patient_id = ? AND status = 'taken'")
      .all(patient.id)
      .map((r) => r.log_date);

    const nextAdherence = calculateAdherence({
      startDate: patient.treatment_start_date,
      totalTargetDays: patient.total_target_days || 180,
      takenDates: [...prevDates, todayStr],
      todayStr,
    });

    const motivation = pickMotivationMessage({
      percentage: nextAdherence.percentage,
      streak: nextAdherence.streak,
      takenCount: nextAdherence.takenCount,
      phase: patient.treatment_phase,
    });

    const takenAt = new Date().toISOString();
    const insertRes = db
      .prepare(
        `INSERT INTO medication_logs (
          patient_id, log_date, taken_at, status, motivation_title, motivation_message, notes
        ) VALUES (?, ?, ?, 'taken', ?, ?, ?)`
      )
      .run(patient.id, todayStr, takenAt, motivation.title, motivation.message, notes);

    const createdLog = db
      .prepare('SELECT * FROM medication_logs WHERE id = ?')
      .get(insertRes.lastInsertRowid);

    return res.status(201).json({
      alreadyLogged: false,
      log: createdLog,
      adherence: nextAdherence,
      motivation,
    });
  });

  // Update daily reminder time
  router.put('/:id/reminder', (req, res) => {
    const reminderTime = String(req.body?.reminder_time || '').trim();
    if (!/^\d{2}:\d{2}$/.test(reminderTime)) {
      return res.status(400).json({ error: 'Format jam pengingat harus HH:MM (contoh 07:00).' });
    }

    const result = db
      .prepare("UPDATE users SET reminder_time = ? WHERE id = ? AND role = 'patient'")
      .run(reminderTime, Number(req.params.id));

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(req.params.id));
    return res.json({ user: updated });
  });

  // Record symptom / side-effect monitoring log
  router.post('/:id/symptoms', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.id));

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
    const insertRes = db
      .prepare(
        `INSERT INTO symptom_logs (
          patient_id, log_date, cough_status, fever_status, weight_kg, side_effects, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        patient.id,
        log_date,
        String(cough_status),
        String(fever_status),
        Number.isFinite(parsedWeight) ? parsedWeight : null,
        String(side_effects || 'Tidak ada'),
        String(notes || ''),
        new Date().toISOString()
      );

    const log = db.prepare('SELECT * FROM symptom_logs WHERE id = ?').get(insertRes.lastInsertRowid);
    return res.status(201).json({ symptomLog: log });
  });

  // ==========================================================
  // TPT (Terapi Pencegahan Tuberkulosis) - Patient Endpoints
  // ==========================================================

  // Get all household family members & TPT monitoring data
  router.get('/:id/tpt', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.id));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const data = buildPatientTptData(db, patient.id);
    return res.json(data);
  });

  // Add a household family member (patient side)
  router.post('/:id/tpt/members', (req, res) => {
    const patient = db
      .prepare("SELECT id FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.id));

    if (!patient) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const { full_name, relationship, age = null, notes = '' } = req.body || {};
    const cleanName = String(full_name || '').trim();
    const cleanRelation = String(relationship || '').trim();

    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama anggota keluarga minimal 2 karakter.' });
    }
    if (!cleanRelation) {
      return res.status(400).json({ error: 'Hubungan dengan pasien wajib diisi.' });
    }

    const parsedAge = age !== null && age !== '' ? Number(age) : null;
    const safeAge = Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 130 ? Math.round(parsedAge) : null;
    const nowIso = new Date().toISOString();

    const insertRes = db
      .prepare(
        `INSERT INTO tpt_family_members (
          patient_id, full_name, relationship, age,
          screening_status, screening_result, tpt_eligibility_status,
          treatment_status, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'belum_diperiksa', 'belum_ada_hasil', 'belum_ditentukan', 'belum_dimulai', ?, ?, ?)`
      )
      .run(patient.id, cleanName, cleanRelation, safeAge, String(notes || '').trim(), nowIso, nowIso);

    const tpt = buildPatientTptData(db, patient.id);
    const created = tpt.members.find((m) => m.id === Number(insertRes.lastInsertRowid));
    return res.status(201).json({ member: created, ...tpt });
  });

  // Edit household family member identity/notes (patient side)
  router.put('/:id/tpt/members/:memberId', (req, res) => {
    const patientId = Number(req.params.id);
    const memberId = Number(req.params.memberId);

    const existing = db
      .prepare('SELECT * FROM tpt_family_members WHERE id = ? AND patient_id = ?')
      .get(memberId, patientId);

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
    if (!cleanRelation) {
      return res.status(400).json({ error: 'Hubungan dengan pasien wajib diisi.' });
    }

    let safeAge = existing.age;
    if (req.body?.age !== undefined) {
      if (req.body.age === null || req.body.age === '') {
        safeAge = null;
      } else {
        const parsedAge = Number(req.body.age);
        safeAge = Number.isFinite(parsedAge) && parsedAge >= 0 && parsedAge <= 130 ? Math.round(parsedAge) : existing.age;
      }
    }

    const nextNotes =
      req.body?.notes !== undefined ? String(req.body.notes || '').trim() : existing.notes;

    db.prepare(
      `UPDATE tpt_family_members
       SET full_name = ?, relationship = ?, age = ?, notes = ?, updated_at = ?
       WHERE id = ? AND patient_id = ?`
    ).run(cleanName, cleanRelation, safeAge, nextNotes, new Date().toISOString(), memberId, patientId);

    const tpt = buildPatientTptData(db, patientId);
    const updated = tpt.members.find((m) => m.id === memberId);
    return res.json({ member: updated, ...tpt });
  });

  // Confirm TPT medication intake for an eligible family member
  router.post('/:id/tpt/members/:memberId/confirm-medication', (req, res) => {
    const patientId = Number(req.params.id);
    const memberId = Number(req.params.memberId);

    const member = db
      .prepare('SELECT * FROM tpt_family_members WHERE id = ? AND patient_id = ?')
      .get(memberId, patientId);

    if (!member) {
      return res.status(404).json({ error: 'Data anggota keluarga tidak ditemukan.' });
    }

    if (member.tpt_eligibility_status !== 'mendapatkan_tpt') {
      return res.status(400).json({
        error: 'Konfirmasi minum obat TPT hanya tersedia bagi anggota keluarga yang mendapatkan TPT.',
      });
    }

    if (member.treatment_status === 'selesai' || member.treatment_status === 'terhenti') {
      return res.status(400).json({
        error: `Pengobatan TPT anggota keluarga ini berstatus ${
          member.treatment_status === 'selesai' ? 'selesai' : 'terhenti'
        }.`,
      });
    }

    const todayStr = req.body?.log_date || getLocalDateStr();
    const notes = String(req.body?.notes || '').trim();

    const existingLog = db
      .prepare('SELECT * FROM tpt_medication_logs WHERE member_id = ? AND log_date = ?')
      .get(memberId, todayStr);

    if (existingLog) {
      const tpt = buildPatientTptData(db, patientId, todayStr);
      const currentMember = tpt.members.find((m) => m.id === memberId);
      return res.json({
        alreadyLogged: true,
        log: existingLog,
        member: currentMember,
        ...tpt,
      });
    }

    const nowIso = new Date().toISOString();
    const insertRes = db
      .prepare(
        `INSERT INTO tpt_medication_logs (member_id, patient_id, log_date, taken_at, notes)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(memberId, patientId, todayStr, nowIso, notes);

    // Automatically transition 'belum_dimulai' to 'sedang_berjalan' when first dose is confirmed
    if (member.treatment_status === 'belum_dimulai') {
      const startDate = member.treatment_start_date || todayStr;
      db.prepare(
        `UPDATE tpt_family_members
         SET treatment_status = 'sedang_berjalan',
             treatment_start_date = ?,
             updated_at = ?
         WHERE id = ?`
      ).run(startDate, nowIso, memberId);
    }

    const createdLog = db
      .prepare('SELECT * FROM tpt_medication_logs WHERE id = ?')
      .get(insertRes.lastInsertRowid);

    const tpt = buildPatientTptData(db, patientId, todayStr);
    const updatedMember = tpt.members.find((m) => m.id === memberId);

    return res.status(201).json({
      alreadyLogged: false,
      log: createdLog,
      member: updatedMember,
      ...tpt,
    });
  });

  // Get AI consultation chat history for a patient
  router.get('/:id/ai-consult', (req, res) => {
    const snapshot = buildPatientSnapshot(db, req.params.id);
    if (!snapshot) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    let messages = db
      .prepare(
        `SELECT id, sender, message, urgency, created_at
         FROM ai_consultations
         WHERE patient_id = ?
         ORDER BY id ASC`
      )
      .all(snapshot.patient.id);

    if (messages.length === 0) {
      const welcome = buildWelcomeMessage(snapshot);
      const nowIso = new Date().toISOString();
      db.prepare(
        `INSERT INTO ai_consultations (patient_id, sender, message, urgency, created_at)
         VALUES (?, 'assistant', ?, ?, ?)`
      ).run(snapshot.patient.id, welcome.message, welcome.urgency, nowIso);

      messages = db
        .prepare(
          `SELECT id, sender, message, urgency, created_at
           FROM ai_consultations
           WHERE patient_id = ?
           ORDER BY id ASC`
        )
        .all(snapshot.patient.id);
    }

    return res.json({ messages });
  });

  // Send a patient question to AI consultation assistant
  router.post('/:id/ai-consult', async (req, res) => {
    const snapshot = buildPatientSnapshot(db, req.params.id);
    if (!snapshot) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const userText = String(req.body?.message || '').trim();
    if (!userText) {
      return res.status(400).json({ error: 'Tulis pertanyaan atau keluhan Anda terlebih dahulu.' });
    }

    const history = db
      .prepare(
        `SELECT id, sender, message, urgency, created_at
         FROM ai_consultations
         WHERE patient_id = ?
         ORDER BY id ASC`
      )
      .all(snapshot.patient.id);

    const insertMsg = db.prepare(
      `INSERT INTO ai_consultations (patient_id, sender, message, urgency, created_at)
       VALUES (?, ?, ?, ?, ?)`
    );

    const userIso = new Date().toISOString();
    insertMsg.run(snapshot.patient.id, 'user', userText, 'normal', userIso);

    const aiReply = await generateAiConsultationReply({
      message: userText,
      snapshot,
      history,
    });

    const aiIso = new Date().toISOString();
    const aiRes = insertMsg.run(
      snapshot.patient.id,
      'assistant',
      aiReply.message,
      aiReply.urgency || 'normal',
      aiIso
    );

    const messages = db
      .prepare(
        `SELECT id, sender, message, urgency, created_at
         FROM ai_consultations
         WHERE patient_id = ?
         ORDER BY id ASC`
      )
      .all(snapshot.patient.id);

    const latestReply = db
      .prepare('SELECT id, sender, message, urgency, created_at FROM ai_consultations WHERE id = ?')
      .get(aiRes.lastInsertRowid);

    return res.status(201).json({ reply: latestReply, messages });
  });

  // Reset AI consultation history for a patient
  router.delete('/:id/ai-consult', (req, res) => {
    const snapshot = buildPatientSnapshot(db, req.params.id);
    if (!snapshot) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    db.prepare('DELETE FROM ai_consultations WHERE patient_id = ?').run(snapshot.patient.id);
    const welcome = buildWelcomeMessage(snapshot);
    db.prepare(
      `INSERT INTO ai_consultations (patient_id, sender, message, urgency, created_at)
       VALUES (?, 'assistant', ?, ?, ?)`
    ).run(snapshot.patient.id, welcome.message, welcome.urgency, new Date().toISOString());

    const messages = db
      .prepare(
        `SELECT id, sender, message, urgency, created_at
         FROM ai_consultations
         WHERE patient_id = ?
         ORDER BY id ASC`
      )
      .all(snapshot.patient.id);

    return res.json({ messages });
  });

  return router;
}
