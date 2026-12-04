import express from 'express';
import { buildPatientSnapshot } from './patient.js';
import { calculateAdherence, getLocalDateStr } from '../utils/adherence.js';

export function createStaffRouter(db) {
  const router = express.Router();

  // List all patients with adherence percentage & summary KPIs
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
      'SELECT cough_status, fever_status, side_effects, log_date FROM symptom_logs WHERE patient_id = ? ORDER BY log_date DESC, id DESC LIMIT 1'
    );

    const enriched = rows.map((patient) => {
      const adherence = calculateAdherence({
        startDate: patient.treatment_start_date,
        totalTargetDays: patient.total_target_days || 180,
        takenDates: datesByPatient.get(patient.id) || [],
        todayStr,
      });
      const latestSymptom = latestSymptomStmt.get(patient.id) || null;
      return {
        ...patient,
        adherence,
        latestSymptom,
      };
    });

    const totalPatients = enriched.length;
    const avgAdherence =
      totalPatients > 0
        ? Math.round(enriched.reduce((acc, p) => acc + p.adherence.percentage, 0) / totalPatients)
        : 0;
    const atRiskCount = enriched.filter((p) => p.adherence.percentage < 80).length;
    const missedTodayCount = enriched.filter((p) => !p.adherence.takenToday).length;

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
      return true;
    });

    return res.json({
      summary: {
        totalPatients,
        avgAdherence,
        atRiskCount,
        missedTodayCount,
      },
      patients: filtered,
    });
  });

  // Get full detail of a specific patient for staff inspection
  router.get('/patients/:patientId', (req, res) => {
    const snapshot = buildPatientSnapshot(db, req.params.patientId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }
    return res.json(snapshot);
  });

  // Update patient treatment phase or target days
  router.patch('/patients/:patientId', (req, res) => {
    const { treatment_phase, total_target_days } = req.body || {};
    const existing = db
      .prepare("SELECT * FROM users WHERE id = ? AND role = 'patient'")
      .get(Number(req.params.patientId));

    if (!existing) {
      return res.status(404).json({ error: 'Pasien tidak ditemukan.' });
    }

    const nextPhase =
      treatment_phase === 'lanjutan' || treatment_phase === 'intensif'
        ? treatment_phase
        : existing.treatment_phase;

    const parsedTarget = Number(total_target_days);
    const nextTarget =
      Number.isInteger(parsedTarget) && parsedTarget >= 30 && parsedTarget <= 720
        ? parsedTarget
        : existing.total_target_days;

    db.prepare('UPDATE users SET treatment_phase = ?, total_target_days = ? WHERE id = ?').run(
      nextPhase,
      nextTarget,
      existing.id
    );

    const snapshot = buildPatientSnapshot(db, existing.id);
    return res.json(snapshot);
  });

  return router;
}
