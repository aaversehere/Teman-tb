import { randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export const validPassword = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 128;
export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return (
    salt +
    ':' +
    scryptSync(password, salt, 64, { N: 32768, maxmem: 64 * 1024 * 1024 }).toString('hex')
  );
}
export function verify(password, hash) {
  if (!validPassword(password) || !hash) return false;
  return timingSafeEqual(
    Buffer.from(hash),
    Buffer.from(hashPassword(password, hash.split(':')[0])),
  );
}
export function session(db, res, id, status = 200) {
  const token = randomBytes(32).toString('hex');
  db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token), id, Date.now() + 86400000);
  res.cookie('ttb', token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production',
    maxAge: 86400000,
  });
  res
    .status(status)
    .json({ user: db.prepare('SELECT id,full_name,role,clinic_id FROM users WHERE id=?').get(id) });
}
export function authenticate(db) {
  return (req, res, next) => {
    const token = req.headers.cookie?.match(/(?:^|;\s*)ttb=([a-f0-9]{64})/)?.[1];
    req.digest = digest(token || '');
    req.user = db
      .prepare(
        'SELECT u.id,u.role,u.clinic_id,u.full_name FROM sessions s JOIN users u ON s.user_id=u.id WHERE digest=? AND expires>?',
      )
      .get(req.digest, Date.now());
    if (!req.user) return res.status(401).json({ error: 'Silakan masuk kembali.' });
    next();
  };
}

// Staff accounts are provisioned by the operator through private server configuration.
export function provisionStaff(db, accounts = JSON.parse(process.env.STAFF_ACCOUNTS || '[]')) {
  const allowed = new Set(accounts.map((a) => a.email.toLowerCase()));
  for (const staff of db.prepare("SELECT id,email FROM users WHERE role='staff'").all()) {
    if (!allowed.has(staff.email?.toLowerCase())) {
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(staff.id);
      db.prepare('DELETE FROM credentials WHERE user_id=?').run(staff.id);
    }
  }
  for (const { email, name, clinicId, hash } of accounts) {
    if (
      !name ||
      !email ||
      !Number.isInteger(clinicId) ||
      !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash)
    )
      throw Error('Konfigurasi petugas tidak valid');
    const old = db.prepare('SELECT * FROM users WHERE lower(email)=lower(?)').get(email);
    if (old && old.role !== 'staff') throw Error('Email sudah digunakan');
    const id =
      old?.id ??
      db
        .prepare(
          "INSERT INTO users(role,full_name,email,clinic_id,created_at) VALUES('staff',?,?,?,?)",
        )
        .run(name, email, clinicId, new Date().toISOString()).lastInsertRowid;
    if (old && (old.clinic_id !== clinicId || old.full_name !== name))
      db.prepare('UPDATE users SET clinic_id=?,full_name=? WHERE id=?').run(clinicId, name, id);
    if (
      db.prepare('SELECT password_hash FROM credentials WHERE user_id=?').get(id)?.password_hash !==
        hash ||
      old?.clinic_id !== clinicId
    ) {
      db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
      db.prepare('INSERT OR REPLACE INTO credentials(user_id,password_hash) VALUES(?,?)').run(
        id,
        hash,
      );
    }
  }
}
