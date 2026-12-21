import express from 'express';
import { buildPatientSnapshot } from './patient.js';
import { randomBytes } from 'node:crypto';
import { digest } from '../security.js';
import { validDate, getLocalDateStr, shiftDateStr } from '../utils/adherence.js';
import { buildWorkbookXlsxBuffer } from '../utils/excelExport.js';

export function createStaffRouter(db) {
  const router = express.Router();
  router.use((req, res, next) => {
    if (req.user.role !== 'staff' || !req.user.clinic_id) return res.sendStatus(403);
    next();
  });
  function patients(clinic, id = null) {
    return db
      .prepare(
        "SELECT id FROM users WHERE role='patient' AND clinic_id=? AND (? IS NULL OR id=?) ORDER BY id DESC",
      )
      .all(clinic, id, id)
      .map((row) => buildPatientSnapshot(db, row.id));
  }
  router.get('/export/excel', (req, res) => {
    const data = patients(
      req.user.clinic_id,
      req.query.patientId ? Number(req.query.patientId) : null,
    );
    if (!data.length && req.query.patientId) return res.sendStatus(404);
    const file = buildWorkbookXlsxBuffer([
      {
        name: 'Pasien',
        headers: [
          'ID',
          'Nama',
          'Tanggal lahir',
          'Telepon',
          'Mulai',
          'Hari ke',
          'Target',
          'Terdaftar',
          'Kepatuhan (%)',
          'Pengingat WIB',
          'Selesai',
        ],
        rows: data.map(({ patient: p, adherence: a }) => [
          p.id,
          p.full_name,
          p.birth_date,
          p.phone,
          p.treatment_start_date,
          a.elapsedDays,
          a.totalTargetDays,
          a.trackingStart,
          a.percentage,
          p.reminder_time,
          p.completed_at || '',
        ]),
      },
      {
        name: 'Riwayat OAT',
        headers: ['ID pasien', 'Nama', 'Tanggal', 'Waktu pencatatan (UTC)', 'Status', 'Catatan'],
        rows: data.flatMap(({ patient: p, medicationLogs }) =>
          medicationLogs.map((l) => [p.id, p.full_name, l.log_date, l.taken_at, l.status, l.notes]),
        ),
      },
    ]);
    res.attachment('Teman-TB-' + getLocalDateStr() + '.xlsx').send(file);
  });
  router.get('/patients', (req, res) => {
    const all = patients(req.user.clinic_id).map(({ patient, adherence }) => ({
      ...patient,
      adherence,
    }));
    const active = all.filter((p) => !p.completed_at);
    const risk = (p) => p.adherence.percentage < 80,
      missed = (p) => !p.adherence.takenToday;
    const filters = {
      risk,
      missed_today: missed,
      compliant: (p) => !risk(p),
      completed: (p) => p.completed_at,
    };
    const search = String(req.query.search || '')
      .trim()
      .toLowerCase();
    const filter = req.query.filter;
    const list = all.filter(
      (p) =>
        [p.full_name, p.phone, p.birth_date].some((v) =>
          String(v || '')
            .toLowerCase()
            .includes(search),
        ) &&
        (!Object.hasOwn(filters, filter) ||
          ((filter === 'completed' || !p.completed_at) && filters[filter](p))),
    );
    res.json({
      patients: list,
      summary: {
        totalPatients: all.length,
        avgAdherence: Math.round(
          all.reduce((n, p) => n + p.adherence.percentage, 0) / (all.length || 1),
        ),
        missedTodayCount: active.filter(missed).length,
        atRiskCount: active.filter(risk).length,
      },
    });
  });
  router.param('patientId', (req, res, next, id) => {
    req.patient = db
      .prepare("SELECT * FROM users WHERE id=? AND role='patient' AND clinic_id=?")
      .get(Number(id), req.user.clinic_id);
    if (!req.patient) return res.sendStatus(404);
    if (
      req.patient.completed_at &&
      req.method !== 'GET' &&
      !req.path.endsWith('/activation') &&
      req.method !== 'DELETE'
    )
      return res.status(409).json({ error: 'Pengobatan sudah selesai.' });
    next();
  });
  router.get('/patients/:patientId', (req, res) => {
    const data = buildPatientSnapshot(db, req.patient.id);
    data.needsActivation = !db
      .prepare('SELECT password_hash FROM credentials WHERE user_id=?')
      .get(req.patient.id)?.password_hash;
    res.json(data);
  });
  router.post('/patients/:patientId/activation', (req, res) => {
    if (req.body?.verified !== true) return res.sendStatus(400);
    const code = randomBytes(6).toString('hex').toUpperCase();
    const result = db
      .prepare(
        'INSERT INTO credentials(user_id,activation_hash,expires) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET activation_hash=excluded.activation_hash,expires=excluded.expires WHERE password_hash IS NULL',
      )
      .run(req.patient.id, digest(code), Date.now() + 900000);
    if (!result.changes) return res.status(409).json({ error: 'Akun sudah aktif.' });
    res.json({ code });
  });
  router.post('/patients/:patientId/complete', (req, res) => {
    if (req.body?.confirm !== true) return res.sendStatus(400);
    const id = req.patient.id;
    db.exec('BEGIN');
    try {
      db.prepare('UPDATE users SET completed_at=? WHERE id=?').run(new Date().toISOString(), id);
      db.prepare(
        'DELETE FROM evidence WHERE log_id IN (SELECT id FROM medication_logs WHERE patient_id=?)',
      ).run(id);
      db.prepare('DELETE FROM subscriptions WHERE patient_id=?').run(id);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    res.json(buildPatientSnapshot(db, id));
  });
  router.patch('/patients/:patientId', (req, res) => {
    const p = req.patient;
    const {
      full_name = p.full_name,
      birth_date = p.birth_date,
      phone = p.phone,
      reminder_time = p.reminder_time,
      treatment_day,
      total_target_days = p.total_target_days,
    } = req.body;
    let start = req.body.treatment_start_date ?? p.treatment_start_date;
    if (treatment_day !== undefined) {
      if (!Number.isInteger(treatment_day) || treatment_day < 1 || treatment_day > 100000)
        return res.sendStatus(400);
      start = shiftDateStr(getLocalDateStr(), 1 - treatment_day);
      if (req.body.treatment_start_date && req.body.treatment_start_date !== start)
        return res.status(400).json({ error: 'Hari dan tanggal mulai tidak sesuai.' });
    }
    if (
      !validDate(start) ||
      !validDate(birth_date) ||
      typeof full_name !== 'string' ||
      full_name.trim().length < 2 ||
      !Number.isInteger(total_target_days) ||
      total_target_days < 30 ||
      total_target_days > 720 ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder_time)
    )
      return res.status(400).json({ error: 'Periksa tanggal, nama, durasi dan jam.' });
    db.prepare(
      'UPDATE users SET full_name=?,birth_date=?,phone=?,treatment_start_date=?,total_target_days=?,reminder_time=? WHERE id=?',
    ).run(full_name.trim(), birth_date, phone, start, total_target_days, reminder_time, p.id);
    res.json(buildPatientSnapshot(db, p.id));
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
    if (!validDate(logDate)) {
      return res.status(400).json({ error: 'Format tanggal log minum obat tidak valid.' });
    }

    const notes = String(req.body?.notes || 'Dicatat/dikontrol oleh Perawat').trim();
    const existingLog = db
      .prepare('SELECT id FROM medication_logs WHERE patient_id = ? AND log_date = ?')
      .get(patient.id, logDate);

    if (existingLog) {
      db.prepare(
        "UPDATE medication_logs SET status = 'taken', notes = ?, taken_at = ? WHERE id = ?",
      ).run(notes, new Date().toISOString(), existingLog.id);
    } else {
      db.prepare(
        `INSERT INTO medication_logs (
          patient_id, log_date, taken_at, status, motivation_title, motivation_message, notes
        ) VALUES (?, ?, ?, 'taken', ?, ?, ?)`,
      ).run(
        patient.id,
        logDate,
        new Date().toISOString(),
        'Tercatat oleh Perawat',
        'Kepatuhan pengobatan dipantau bersama perawat pendamping.',
        notes,
      );
    }

    const snapshot = buildPatientSnapshot(db, patient.id);
    return res.status(201).json(snapshot);
  });

  // Nurse deletes an OAT medication log entry
  router.delete('/medication-logs/:logId', (req, res) => {
    const existing = db
      .prepare(
        'SELECT l.id,l.patient_id FROM medication_logs l JOIN users u ON l.patient_id=u.id WHERE l.id=? AND u.clinic_id=? AND u.completed_at IS NULL',
      )
      .get(Number(req.params.logId), req.user.clinic_id);

    if (!existing) {
      return res.status(404).json({ error: 'Log minum obat tidak ditemukan.' });
    }

    db.prepare('DELETE FROM medication_logs WHERE id = ?').run(existing.id);
    const snapshot = buildPatientSnapshot(db, existing.patient_id);
    return res.json(snapshot);
  });

  return router;
}
