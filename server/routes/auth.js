import {
  authenticate,
  cookieOptions,
  hashPassword,
  validPassword,
  verify,
  session,
  digest,
} from '../security.js';
import { validDate } from '../utils/adherence.js';
import { rateLimit } from 'express-rate-limit';
const limit = rateLimit({
  windowMs: 900000,
  limit: 30,
  skipSuccessfulRequests: true,
  message: { error: 'Terlalu banyak percobaan. Coba lagi nanti.' },
});
import express from 'express';

function normalizeName(v) {
  return String(v || '')
    .trim()
    .replace(/\s+/g, ' ');
}

export function createAuthRouter(db) {
  const router = express.Router();

  router.get('/session', authenticate(db), (req, res) => res.json({ user: req.user }));
  router.post('/logout', authenticate(db), (req, res) => {
    db.prepare('DELETE FROM sessions WHERE digest=?').run(req.digest);
    const { secure } = cookieOptions(req);
    res.clearCookie('ttb', { httpOnly: true, sameSite: 'lax', secure }).json({ ok: true });
  });
  router.use((req, res, next) =>
    ['/login-patient', '/login-staff', '/register-patient', '/activate'].includes(req.path)
      ? next()
      : res.sendStatus(404),
  );
  router.use(limit);
  router.use((req, res, next) => {
    if (!validPassword(req.body?.password))
      return res.status(400).json({ error: 'Gunakan kata sandi 8–128 karakter.' });
    next();
  });
  router.post('/register-patient', (req, res) => {
    const {
      full_name,
      birth_date,
      phone = '',
      password,
      treatment_start_date,
      reminder_time = '07:00',
      clinic_id = 1,
    } = req.body || {};

    const cleanName = normalizeName(full_name);
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
    }

    const cleanBirthDate = String(birth_date || '').trim();
    if (!validDate(cleanBirthDate)) {
      return res.status(400).json({ error: 'Tanggal lahir wajib diisi dengan format yang valid.' });
    }

    const existing = db
      .prepare("SELECT id, full_name FROM users WHERE role = 'patient' AND birth_date = ?")
      .all(cleanBirthDate)
      .find((r) => normalizeName(r.full_name).toLowerCase() === cleanName.toLowerCase());

    if (existing) {
      return res.status(409).json({
        error:
          'Akun pasien dengan nama dan tanggal lahir tersebut sudah terdaftar. Silakan langsung masuk.',
      });
    }

    const startDate = treatment_start_date;

    if (
      !validDate(startDate) ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(reminder_time) ||
      !db.prepare('SELECT id FROM clinics WHERE id=?').get(Number(clinic_id))
    )
      return res.status(400).json({ error: 'Periksa tanggal mulai, jam dan puskesmas.' });
    const hash = hashPassword(password);
    const { lastInsertRowid: id } = db
      .prepare(
        "INSERT INTO users(role,full_name,birth_date,phone,clinic_id,treatment_start_date,reminder_time,created_at) VALUES('patient',?,?,?,?,?,?,?)",
      )
      .run(
        cleanName,
        cleanBirthDate,
        String(phone),
        Number(clinic_id),
        startDate,
        reminder_time,
        new Date().toISOString(),
      );
    db.prepare('INSERT INTO credentials(user_id,password_hash) VALUES(?,?)').run(id, hash);
    return session(db, res, id, 201, req);
  });
  router.post('/activate', (req, res) => {
    const { password, code } = req.body;
    const hash = digest(
      String(code || '')
        .trim()
        .toUpperCase(),
    );
    const row = db
      .prepare(
        'SELECT user_id FROM credentials WHERE activation_hash=? AND expires>? AND password_hash IS NULL',
      )
      .get(hash, Date.now());
    if (!row) return res.status(400).json({ error: 'Kode tidak valid atau sudah kedaluwarsa.' });
    db.prepare(
      'UPDATE credentials SET password_hash=?,activation_hash=NULL,expires=NULL WHERE user_id=?',
    ).run(hashPassword(password), row.user_id);
    session(db, res, row.user_id, 200, req);
  });
  router.post('/login-patient', (req, res) => {
    const { full_name, password, birth_date } = req.body;
    const cleanName = normalizeName(full_name);
    const nameMatches = db
      .prepare(
        `SELECT u.id, u.full_name, u.birth_date, c.password_hash
         FROM users u
         LEFT JOIN credentials c ON u.id = c.user_id
         WHERE u.role = 'patient'`,
      )
      .all()
      .filter((r) => normalizeName(r.full_name).toLowerCase() === cleanName.toLowerCase());

    if (nameMatches.length === 0) {
      return res.status(401).json({
        error: 'Akun pasien tidak ditemukan. Silakan klik Daftar sebagai pasien terlebih dahulu.',
      });
    }

    const matches = nameMatches.filter((r) => r.password_hash && verify(password, r.password_hash));
    if (matches.length === 0) {
      if (nameMatches.every((r) => !r.password_hash)) {
        return res.status(401).json({
          error:
            'Akun lama belum memiliki kata sandi. Minta kode aktivasi ke perawat lalu pilih Aktivasi akun lama.',
        });
      }
      return res.status(401).json({ error: 'Nama lengkap atau kata sandi salah.' });
    }
    if (matches.length > 1 && !birth_date) {
      return res
        .status(409)
        .json({ error: 'Masukkan juga tanggal lahir untuk membedakan akun.', needsBirth: true });
    }
    const result = matches.filter((r) => !birth_date || r.birth_date === birth_date);
    if (result.length !== 1) {
      return res
        .status(401)
        .json({ error: 'Nama lengkap, tanggal lahir, atau kata sandi salah.' });
    }
    return session(db, res, result[0].id, 200, req);
  });

  router.post('/login-staff', (req, res) => {
    const { email, password } = req.body;
    const rows = db
      .prepare(
        "SELECT id,password_hash FROM users JOIN credentials ON id=user_id WHERE role='staff' AND lower(trim(email))=lower(?)",
      )
      .all(String(email || '').trim());
    const result = rows.filter((r) => verify(password, r.password_hash));
    if (result.length !== 1) {
      return res.status(401).json({ error: 'Email atau kata sandi petugas salah.' });
    }
    return session(db, res, result[0].id, 200, req);
  });
  return router;
}
