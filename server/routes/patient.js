import express from 'express';
import { patientProgress, getLocalDateStr } from '../utils/adherence.js';
import { getDailyQuote, pickMotivationMessage } from '../utils/motivations.js';

export function buildPatientSnapshot(db, patientId) {
  const patient = db
    .prepare(
      `SELECT u.*, c.name AS clinic_name, c.staff_name AS clinic_staff,
              c.whatsapp_number AS clinic_whatsapp, c.service_hours AS clinic_hours
       FROM users u
       LEFT JOIN clinics c ON u.clinic_id = c.id
       WHERE u.id = ? AND u.role = 'patient'`,
    )
    .get(Number(patientId));

  if (!patient) return null;

  delete patient.treatment_phase;
  const medLogs = db
    .prepare(
      `SELECT id, log_date, taken_at, status, motivation_title, motivation_message, notes, EXISTS(SELECT 1 FROM evidence WHERE log_id=medication_logs.id) AS has_photo
       FROM medication_logs
       WHERE patient_id = ?
       ORDER BY log_date DESC`,
    )
    .all(patient.id);

  const takenDates = medLogs.filter((l) => l.status === 'taken').map((l) => l.log_date);

  const adherence = patientProgress(patient, takenDates);
  return {
    patient,
    adherence,
    medicationLogs: medLogs,
    dailyQuote: getDailyQuote(adherence.elapsedDays),
  };
}

export function createPatientRouter(db) {
  const router = express.Router();
  router.use('/:id', (req, res, next) => {
    if (req.user.role !== 'patient' || req.user.id !== Number(req.params.id))
      return res.sendStatus(403);
    next();
  });
  router.get('/:id/dashboard', (req, res) => res.json(buildPatientSnapshot(db, req.user.id)));
  router.post('/:id/take-medication', (req, res) => {
    const id = req.user.id;
    const { patient, medicationLogs } = buildPatientSnapshot(db, id);
    if (patient.completed_at) return res.status(409).json({ error: 'Pengobatan sudah selesai.' });
    const today = getLocalDateStr();
    const existing = medicationLogs.find((l) => l.log_date === today);
    if (existing)
      return res.json({
        alreadyLogged: true,
        adherence: patientProgress(
          patient,
          medicationLogs.map((l) => l.log_date),
        ),
        log: existing,
        motivation: { title: 'Sudah tercatat', message: 'Konfirmasi hari ini sudah tersimpan.' },
      });
    const { photo, notes } = req.body || {};
    if (!photo || typeof photo !== 'string' || !photo.startsWith('data:image/jpeg;base64,')) {
      return res.status(400).json({
        error: 'Foto selfie dengan timemark tanggal dan jam wajib diambil sebagai bukti minum obat.',
      });
    }
    const jpeg = Buffer.from(photo.slice(23), 'base64');
    if (
      jpeg.length > 350000 ||
      jpeg.length < 100 ||
      jpeg.readUIntBE(0, 3) !== 0xffd8ff ||
      jpeg.readUInt16BE(jpeg.length - 2) !== 0xffd9
    ) {
      return res.status(400).json({
        error: 'Foto selfie tidak valid atau terlalu besar. Silakan ambil ulang foto.',
      });
    }
    const adherence = patientProgress(patient, [
      ...medicationLogs.filter((l) => l.status === 'taken').map((l) => l.log_date),
      today,
    ]);
    const motivation = pickMotivationMessage(adherence);
    db.exec('BEGIN');
    let logId;
    try {
      logId = db
        .prepare(
          "INSERT INTO medication_logs(patient_id,log_date,taken_at,status,motivation_title,motivation_message,notes) VALUES(?,?,?,'taken',?,?,?)",
        )
        .run(
          id,
          today,
          new Date().toISOString(),
          motivation.title,
          motivation.message,
          String(notes || ''),
        ).lastInsertRowid;
      db.prepare('INSERT INTO evidence VALUES(?,?)').run(logId, jpeg);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res
      .status(201)
      .json({
        alreadyLogged: false,
        log: db.prepare('SELECT * FROM medication_logs WHERE id=?').get(logId),
        adherence,
        motivation,
      });
  });
  router.put('/:id/reminder', (req, res) => {
    const reminderTime = String(req.body?.reminder_time || '').trim();
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTime)) {
      return res.status(400).json({ error: 'Format jam pengingat harus HH:MM (contoh 07:00).' });
    }

    const result = db
      .prepare("UPDATE users SET reminder_time = ? WHERE id = ? AND role = 'patient'")
      .run(reminderTime, Number(req.params.id));

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    db.prepare('UPDATE subscriptions SET sent_day = NULL WHERE patient_id = ?').run(
      Number(req.params.id),
    );

    res.json({ ok: true });
  });
  return router;
}
