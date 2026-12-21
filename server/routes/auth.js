import { authenticate, hashPassword, validPassword, verify, session, digest } from '../security.js';
import { validDate } from '../utils/adherence.js';
import { rateLimit } from 'express-rate-limit';
const limit = rateLimit({
  windowMs: 900000,
  limit: 30,
  skipSuccessfulRequests: true,
  message: { error: 'Terlalu banyak percobaan. Coba lagi nanti.' },
});
import express from 'express';

export function createAuthRouter(db) {
  const router = express.Router();

  router.get('/session', authenticate(db), (req, res) => res.json({ user: req.user }));
  router.post('/logout', authenticate(db), (req, res) => {
    db.prepare('DELETE FROM sessions WHERE digest=?').run(req.digest);
    res.clearCookie('ttb').json({ ok: true });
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

    const cleanName = String(full_name || '').trim();
    if (cleanName.length < 2) {
      return res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
    }

    const cleanBirthDate = String(birth_date || '').trim();
    if (!validDate(cleanBirthDate)) {
      return res.status(400).json({ error: 'Tanggal lahir wajib diisi dengan format yang valid.' });
    }

    const existing = db
      .prepare(
        `SELECT id FROM users
         WHERE role = 'patient' AND LOWER(TRIM(full_name)) = LOWER(?) AND birth_date = ?`,
      )
      .get(cleanName, cleanBirthDate);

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
    return session(db, res, id, 201);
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
    session(db, res, row.user_id);
  });
  for (const role of ['patient', 'staff']) {
    router.post('/login-' + role, (req, res) => {
      const { full_name, email, password, birth_date } = req.body;
      const staff = role === 'staff';
      const rows = db
        .prepare(
          'SELECT id,password_hash,birth_date FROM users JOIN credentials ON id=user_id WHERE role=? AND lower(trim(' +
            (staff ? 'email' : 'full_name') +
            '))=lower(?)',
        )
        .all(role, String((staff ? email : full_name) || '').trim());
      const matches = rows.filter((r) => verify(password, r.password_hash));
      if (matches.length > 1 && !birth_date)
        return res
          .status(409)
          .json({ error: 'Masukkan juga tanggal lahir untuk membedakan akun.', needsBirth: true });
      const result = matches.filter((r) => !birth_date || r.birth_date === birth_date);
      if (result.length !== 1)
        return res.status(401).json({ error: 'Identitas atau kata sandi salah.' });
      session(db, res, result[0].id);
    });
  }
  return router;
}
