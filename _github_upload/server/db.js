import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getLocalDateStr, shiftDateStr } from './utils/adherence.js';
import { EDUCATION_CATALOG } from './data/educationCatalog.js';

export function createDatabase(dbFilePath) {
  if (dbFilePath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  }

  const db = new DatabaseSync(dbFilePath);
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS clinics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      staff_name TEXT NOT NULL,
      whatsapp_number TEXT NOT NULL,
      service_hours TEXT NOT NULL,
      address TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('patient', 'staff')),
      full_name TEXT NOT NULL,
      nik TEXT UNIQUE,
      email TEXT UNIQUE,
      birth_date TEXT,
      phone TEXT,
      nip TEXT UNIQUE,
      clinic_id INTEGER REFERENCES clinics(id),
      treatment_phase TEXT DEFAULT 'intensif' CHECK(treatment_phase IN ('intensif', 'lanjutan')),
      treatment_start_date TEXT,
      total_target_days INTEGER DEFAULT 180,
      reminder_time TEXT DEFAULT '07:00',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medication_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      taken_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'taken' CHECK(status IN ('taken', 'missed')),
      motivation_title TEXT,
      motivation_message TEXT,
      notes TEXT,
      UNIQUE(patient_id, log_date)
    );

    CREATE TABLE IF NOT EXISTS symptom_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      cough_status TEXT NOT NULL,
      fever_status TEXT NOT NULL,
      weight_kg REAL,
      side_effects TEXT,
      notes TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ai_consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender TEXT NOT NULL CHECK(sender IN ('user', 'assistant')),
      message TEXT NOT NULL,
      urgency TEXT NOT NULL DEFAULT 'normal' CHECK(urgency IN ('normal', 'attention', 'urgent')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS education_articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      content TEXT NOT NULL,
      read_minutes INTEGER NOT NULL DEFAULT 3,
      video_duration INTEGER NOT NULL DEFAULT 60,
      video_url TEXT DEFAULT '',
      video_scenes TEXT DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0
    );
  `);

  ensureUserColumns(db);
  ensureEducationColumns(db);
  seedInitialData(db);
  return db;
}

function ensureUserColumns(db) {
  const cols = db.prepare('PRAGMA table_info(users)').all();
  const hasBirthDate = cols.some((c) => c.name === 'birth_date');
  const emailCol = cols.find((c) => c.name === 'email');
  const emailNotNull = emailCol && emailCol.notnull === 1;

  if (!hasBirthDate || emailNotNull) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN TRANSACTION;');
    try {
      db.exec(`
        CREATE TABLE users_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          role TEXT NOT NULL CHECK(role IN ('patient', 'staff')),
          full_name TEXT NOT NULL,
          nik TEXT UNIQUE,
          email TEXT UNIQUE,
          birth_date TEXT,
          phone TEXT,
          nip TEXT UNIQUE,
          clinic_id INTEGER REFERENCES clinics(id),
          treatment_phase TEXT DEFAULT 'intensif' CHECK(treatment_phase IN ('intensif', 'lanjutan')),
          treatment_start_date TEXT,
          total_target_days INTEGER DEFAULT 180,
          reminder_time TEXT DEFAULT '07:00',
          created_at TEXT NOT NULL
        );
      `);
      const birthSelect = hasBirthDate ? 'birth_date' : 'NULL AS birth_date';
      db.exec(`
        INSERT INTO users_new (
          id, role, full_name, nik, email, birth_date, phone, nip, clinic_id,
          treatment_phase, treatment_start_date, total_target_days, reminder_time, created_at
        )
        SELECT
          id, role, full_name, nik, email, ${birthSelect}, phone, nip, clinic_id,
          treatment_phase, treatment_start_date, total_target_days, reminder_time, created_at
        FROM users;
      `);
      db.exec('DROP TABLE users;');
      db.exec('ALTER TABLE users_new RENAME TO users;');
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Backfill birth_date for existing demo patients so they can log in with name + birth date
  const demoBirthDates = [
    ['Budi Santoso', '1990-05-15'],
    ['Siti Aminah', '1992-08-22'],
    ['Ahmad Fauzi', '1988-11-04'],
  ];
  const updateDemoBirth = db.prepare(
    "UPDATE users SET birth_date = ? WHERE role = 'patient' AND full_name = ? AND (birth_date IS NULL OR birth_date = '')"
  );
  for (const [name, bdate] of demoBirthDates) {
    updateDemoBirth.run(bdate, name);
  }
}

function ensureEducationColumns(db) {
  const columns = new Set(
    db
      .prepare('PRAGMA table_info(education_articles)')
      .all()
      .map((col) => col.name)
  );

  if (!columns.has('video_duration')) {
    db.exec('ALTER TABLE education_articles ADD COLUMN video_duration INTEGER NOT NULL DEFAULT 60;');
  }
  if (!columns.has('video_url')) {
    db.exec("ALTER TABLE education_articles ADD COLUMN video_url TEXT DEFAULT '';");
  }
  if (!columns.has('video_scenes')) {
    db.exec("ALTER TABLE education_articles ADD COLUMN video_scenes TEXT DEFAULT '[]';");
  }
  if (!columns.has('sort_order')) {
    db.exec('ALTER TABLE education_articles ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;');
  }
}

function syncEducationCatalog(db) {
  const findByTitle = db.prepare('SELECT id FROM education_articles WHERE title = ?');
  const updateEdu = db.prepare(`
    UPDATE education_articles
    SET category = ?, summary = ?, content = ?, read_minutes = ?,
        video_duration = ?, video_url = ?, video_scenes = ?, sort_order = ?
    WHERE id = ?
  `);
  const insertEdu = db.prepare(`
    INSERT INTO education_articles (
      category, title, summary, content, read_minutes,
      video_duration, video_url, video_scenes, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const validTitles = new Set(EDUCATION_CATALOG.map((item) => item.title));
  const existingRows = db.prepare('SELECT id, title FROM education_articles').all();
  const deleteById = db.prepare('DELETE FROM education_articles WHERE id = ?');
  for (const row of existingRows) {
    if (!validTitles.has(row.title)) {
      deleteById.run(row.id);
    }
  }

  EDUCATION_CATALOG.forEach((item, index) => {
    const scenesJson = JSON.stringify(item.video_scenes || []);
    const existing = findByTitle.get(item.title);
    if (existing) {
      updateEdu.run(
        item.category,
        item.summary,
        item.content,
        item.read_minutes,
        item.video_duration || 60,
        item.video_url || '',
        scenesJson,
        index + 1,
        existing.id
      );
    } else {
      insertEdu.run(
        item.category,
        item.title,
        item.summary,
        item.content,
        item.read_minutes,
        item.video_duration || 60,
        item.video_url || '',
        scenesJson,
        index + 1
      );
    }
  });
}

function seedInitialData(db) {
  const clinicCount = db.prepare('SELECT COUNT(*) AS count FROM clinics').get().count;
  if (clinicCount === 0) {
    const insertClinic = db.prepare(`
      INSERT INTO clinics (name, staff_name, whatsapp_number, service_hours, address)
      VALUES (?, ?, ?, ?, ?)
    `);
    insertClinic.run(
      'Puskesmas Melati Sehat',
      'Ns. Ratna Sari, S.Kep',
      '6281234567890',
      'Senin - Sabtu, 08:00 - 14:00 WIB',
      'Jl. Kesehatan No. 12, Kecamatan Melati'
    );
    insertClinic.run(
      'Klinik Paru Harapan Bunda',
      'dr. Hendra Wijaya',
      '6285678901234',
      'Senin - Jumat, 08:00 - 16:00 WIB',
      'Jl. Sudirman Kav. 45, Kota Harapan'
    );
  }

  syncEducationCatalog(db);

  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount === 0) {
    const todayStr = getLocalDateStr();
    const nowIso = new Date().toISOString();

    const insertUser = db.prepare(`
      INSERT INTO users (
        role, full_name, nik, email, birth_date, phone, nip, clinic_id,
        treatment_phase, treatment_start_date, total_target_days, reminder_time, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Demo Staff
    insertUser.run(
      'staff',
      'Ns. Ratna Sari, S.Kep',
      null,
      'petugas@puskesmas.id',
      null,
      '081234567890',
      '198805122015032001',
      1,
      'intensif',
      todayStr,
      180,
      '07:00',
      nowIso
    );

    // Demo Patient 1: High adherence (Sangat Patuh) - started 14 days ago, took 13 days (not yet today so user can test!)
    const start1 = shiftDateStr(todayStr, -14);
    const p1 = insertUser.run(
      'patient',
      'Budi Santoso',
      '3201011505900001',
      'budi.santoso@email.com',
      '1990-05-15',
      '081311112222',
      null,
      1,
      'intensif',
      start1,
      180,
      '07:00',
      nowIso
    );

    // Demo Patient 2: Moderate adherence (Cukup Patuh) - started 20 days ago, took 17 days including today
    const start2 = shiftDateStr(todayStr, -20);
    const p2 = insertUser.run(
      'patient',
      'Siti Aminah',
      '3201012208920002',
      'siti.aminah@email.com',
      '1992-08-22',
      '081333334444',
      null,
      1,
      'lanjutan',
      start2,
      180,
      '08:00',
      nowIso
    );

    // Demo Patient 3: Needs attention (< 80%) - started 15 days ago, took 10 days, missed recent days
    const start3 = shiftDateStr(todayStr, -15);
    const p3 = insertUser.run(
      'patient',
      'Ahmad Fauzi',
      '3201010411880003',
      'ahmad.fauzi@email.com',
      '1988-11-04',
      '081355556666',
      null,
      2,
      'intensif',
      start3,
      180,
      '07:30',
      nowIso
    );

    const insertMed = db.prepare(`
      INSERT INTO medication_logs (patient_id, log_date, taken_at, status, motivation_title, motivation_message, notes)
      VALUES (?, ?, ?, 'taken', ?, ?, ?)
    `);

    // Seed Budi: days -14 to -1 (14 days taken out of 15 elapsed -> 93%, taking today makes it 100%)
    for (let offset = -14; offset <= -1; offset += 1) {
      const d = shiftDateStr(todayStr, offset);
      insertMed.run(
        p1.lastInsertRowid,
        d,
        `${d}T07:05:00.000Z`,
        'Obat Hari Ini Tercatat!',
        'Konsistensi Anda membawa kesembuhan semakin dekat.',
        'Minum obat tepat waktu'
      );
    }

    // Seed Siti: 17 days out of 21 elapsed
    for (let offset = -20; offset <= 0; offset += 1) {
      if (offset === -16 || offset === -11 || offset === -6 || offset === -3) continue;
      const d = shiftDateStr(todayStr, offset);
      insertMed.run(
        p2.lastInsertRowid,
        d,
        `${d}T08:10:00.000Z`,
        'Terus Semangat!',
        'Pertahankan rutinitas minum OAT Fase Lanjutan.',
        ''
      );
    }

    // Seed Ahmad: 10 days out of 16 elapsed (63%)
    for (let offset = -15; offset <= -6; offset += 1) {
      const d = shiftDateStr(todayStr, offset);
      insertMed.run(
        p3.lastInsertRowid,
        d,
        `${d}T07:45:00.000Z`,
        'Obat Hari Ini Tercatat!',
        'Tetap jaga kedisiplinan demi kesembuhan tuntas.',
        ''
      );
    }

    const insertSymptom = db.prepare(`
      INSERT INTO symptom_logs (patient_id, log_date, cough_status, fever_status, weight_kg, side_effects, notes, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertSymptom.run(
      p1.lastInsertRowid,
      shiftDateStr(todayStr, -1),
      'Berkurang',
      'Tidak demam',
      58.5,
      'Urin kemerahan ringan (wajar)',
      'Nafsu makan mulai membaik',
      nowIso
    );
    insertSymptom.run(
      p3.lastInsertRowid,
      shiftDateStr(todayStr, -2),
      'Masih batuk',
      'Meriang malam hari',
      51.0,
      'Mual setelah minum obat',
      'Perlu konsultasi jam minum obat',
      nowIso
    );
  }
}

const defaultDbPath = path.join(process.cwd(), 'data', 'teman-tb.sqlite');
let sharedDb = null;

export function getDb() {
  if (!sharedDb) {
    sharedDb = createDatabase(defaultDbPath);
  }
  return sharedDb;
}
