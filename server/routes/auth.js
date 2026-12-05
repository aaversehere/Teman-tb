import express from 'express';
import { getLocalDateStr } from '../utils/adherence.js';

function isValidDateStr(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function createAuthRouter(db) {
  const router = express.Router();

  // Register a new TB patient using full name & date of birth
  router.post('/register-patient', (req, res) => {
    const {
      full_name,
      birth_date,
      phone = '',
      treatment_phase = 'intensif',
      treatment_start_date,
      reminder_time = '07:00',
      clinic_id = 1,
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
    }

    const cleanBirthDate = String(birth_date || '').trim();
    if (!isValidDateStr(cleanBirthDate)) {
      return res.status(400).json({ error: 'Tanggal lahir wajib diisi dengan format yang valid.' });
    }

    const existing = db
      .prepare(
        `SELECT id FROM users
         WHERE role = 'patient' AND LOWER(TRIM(full_name)) = LOWER(?) AND birth_date = ?`
      )
      .get(cleanName, cleanBirthDate);

    if (existing) {
      return res.status(409).json({
        error: 'Akun pasien dengan nama dan tanggal lahir tersebut sudah terdaftar. Silakan langsung masuk.',
      });
    }

    const startDate = treatment_start_date || getLocalDateStr();
    const phase = treatment_phase === 'lanjutan' ? 'lanjutan' : 'intensif';
    const clinicExists = db.prepare('SELECT id FROM clinics WHERE id = ?').get(Number(clinic_id));
    const safeClinicId = clinicExists ? clinicExists.id : 1;

    const result = db
      .prepare(
        `INSERT INTO users (
          role, full_name, nik, email, birth_date, phone, nip, clinic_id,
          treatment_phase, treatment_start_date, total_target_days, reminder_time, created_at
        ) VALUES ('patient', ?, NULL, NULL, ?, ?, NULL, ?, ?, ?, 180, ?, ?)`
      )
      .run(
        cleanName,
        cleanBirthDate,
        String(phone).trim(),
        safeClinicId,
        phase,
        startDate,
        reminder_time || '07:00',
        new Date().toISOString()
      );

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ user });
  });

  // Patient login via full name + date of birth
  router.post('/login-patient', (req, res) => {
    const cleanName = String(req.body?.full_name || '').trim();
    const cleanBirthDate = String(req.body?.birth_date || '').trim();

    if (cleanName.length < 2 || !isValidDateStr(cleanBirthDate)) {
      return res.status(400).json({ error: 'Masukkan nama lengkap dan tanggal lahir Anda untuk masuk.' });
    }

    const user = db
      .prepare(
        `SELECT * FROM users
         WHERE role = 'patient' AND LOWER(TRIM(full_name)) = LOWER(?) AND birth_date = ?`
      )
      .get(cleanName, cleanBirthDate);

    if (!user) {
      return res.status(404).json({
        error: 'Akun pasien dengan nama dan tanggal lahir tersebut tidak ditemukan. Silakan daftar terlebih dahulu.',
      });
    }

    return res.json({ user });
  });

  // Register a new healthcare staff account
  router.post('/register-staff', (req, res) => {
    const {
      full_name,
      email,
      phone = '',
      nip = '',
      clinic_id = 1,
    } = req.body || {};

    const cleanName = String(full_name || '').trim();
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap petugas minimal 2 karakter.' });
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      return res.status(400).json({ error: 'Format email petugas tidak valid.' });
    }

    const existingEmail = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)')
      .get(cleanEmail);

    if (existingEmail) {
      return res.status(409).json({
        error: 'Email petugas tersebut sudah terdaftar. Silakan langsung masuk.',
      });
    }

    const cleanNip = String(nip || '').trim() || null;
    if (cleanNip) {
      const existingNip = db.prepare('SELECT id FROM users WHERE nip = ?').get(cleanNip);
      if (existingNip) {
        return res.status(409).json({ error: 'NIP petugas tersebut sudah terdaftar.' });
      }
    }

    const clinicExists = db.prepare('SELECT id FROM clinics WHERE id = ?').get(Number(clinic_id));
    const safeClinicId = clinicExists ? clinicExists.id : 1;
    const todayStr = getLocalDateStr();

    const result = db
      .prepare(
        `INSERT INTO users (
          role, full_name, nik, email, birth_date, phone, nip, clinic_id,
          treatment_phase, treatment_start_date, total_target_days, reminder_time, created_at
        ) VALUES ('staff', ?, NULL, ?, NULL, ?, ?, ?, 'intensif', ?, 180, '07:00', ?)`
      )
      .run(
        cleanName,
        cleanEmail,
        String(phone || '').trim(),
        cleanNip,
        safeClinicId,
        todayStr,
        new Date().toISOString()
      );

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
    return res.status(201).json({ user });
  });

  // Staff login via Email only
  router.post('/login-staff', (req, res) => {
    const email = String(req.body?.email || req.body?.identifier || '').trim();
    if (!email) {
      return res.status(400).json({ error: 'Masukkan Email petugas.' });
    }

    const user = db
      .prepare(
        `SELECT * FROM users
         WHERE role = 'staff' AND LOWER(email) = LOWER(?)`
      )
      .get(email);

    if (!user) {
      return res.status(404).json({
        error: 'Akun petugas tidak ditemukan. Silakan daftar akun petugas terlebih dahulu.',
      });
    }

    return res.json({ user });
  });

  return router;
}
