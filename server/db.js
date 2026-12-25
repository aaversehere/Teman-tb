import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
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
      sender TEXT NOT NULL CHECK(sender IN ('user', 'assistant', 'staff')),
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

    CREATE TABLE IF NOT EXISTS tpt_family_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      age INTEGER,
      screening_status TEXT NOT NULL DEFAULT 'belum_diperiksa'
        CHECK(screening_status IN ('belum_diperiksa', 'sudah_diperiksa')),
      screening_date TEXT,
      screening_result TEXT NOT NULL DEFAULT 'belum_ada_hasil'
        CHECK(screening_result IN ('belum_ada_hasil', 'memenuhi_syarat', 'tidak_memenuhi_syarat')),
      tpt_eligibility_status TEXT NOT NULL DEFAULT 'belum_ditentukan'
        CHECK(tpt_eligibility_status IN ('belum_ditentukan', 'mendapatkan_tpt', 'tidak_mendapatkan_tpt')),
      regimen TEXT DEFAULT '',
      schedule_frequency TEXT NOT NULL DEFAULT 'daily'
        CHECK(schedule_frequency IN ('daily', 'weekly')),
      schedule_detail TEXT DEFAULT 'Setiap hari pukul 07:00 WIB',
      treatment_start_date TEXT,
      treatment_target_end_date TEXT,
      treatment_status TEXT NOT NULL DEFAULT 'belum_dimulai'
        CHECK(treatment_status IN ('belum_dimulai', 'sedang_berjalan', 'selesai', 'terhenti')),
      notes TEXT DEFAULT '',
      staff_notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tpt_medication_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id INTEGER NOT NULL REFERENCES tpt_family_members(id) ON DELETE CASCADE,
      patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      taken_at TEXT NOT NULL,
      notes TEXT DEFAULT '',
      UNIQUE(member_id, log_date)
    );
  `);

  ensureUserColumns(db);
  if (!db.prepare('PRAGMA table_info(users)').all().some(c=>c.name==='completed_at')) db.exec('ALTER TABLE users ADD COLUMN completed_at TEXT');
  if (db.prepare("SELECT 1 FROM users WHERE role = 'patient' AND clinic_id IS NULL LIMIT 1").get()) {
    db.exec("UPDATE users SET clinic_id = 1 WHERE role = 'patient' AND clinic_id IS NULL");
  }
  db.exec(`
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS credentials (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      password_hash TEXT, activation_hash TEXT UNIQUE, expires INTEGER
    );
    CREATE TABLE IF NOT EXISTS sessions (
      digest TEXT PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS evidence (
      log_id INTEGER PRIMARY KEY REFERENCES medication_logs(id) ON DELETE CASCADE, jpeg BLOB NOT NULL
    );
    CREATE TABLE IF NOT EXISTS subscriptions (
      endpoint TEXT PRIMARY KEY, patient_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      subscription TEXT NOT NULL, sent_day TEXT
    );
    CREATE TABLE IF NOT EXISTS push_config (id INTEGER PRIMARY KEY, keys_json TEXT NOT NULL);
  `);
  ensureAiConsultationsSchema(db);
  ensureEducationColumns(db);
  seedReferenceCatalogs(db);
  return db;
}

function ensureAiConsultationsSchema(db) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ai_consultations'")
    .get();
  if (!row?.sql || row.sql.includes("'staff'")) {
    return;
  }

  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN TRANSACTION;');
  try {
    db.exec(`
      CREATE TABLE ai_consultations_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        sender TEXT NOT NULL CHECK(sender IN ('user', 'assistant', 'staff')),
        message TEXT NOT NULL,
        urgency TEXT NOT NULL DEFAULT 'normal' CHECK(urgency IN ('normal', 'attention', 'urgent')),
        created_at TEXT NOT NULL
      );
      INSERT INTO ai_consultations_new (id, patient_id, sender, message, urgency, created_at)
      SELECT id, patient_id, sender, message, urgency, created_at FROM ai_consultations;
      DROP TABLE ai_consultations;
      ALTER TABLE ai_consultations_new RENAME TO ai_consultations;
      COMMIT;
    `);
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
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
  const findByTitle = db.prepare(`
    SELECT id, category, title, summary, content, read_minutes,
           video_duration, video_url, video_scenes, sort_order
    FROM education_articles WHERE title = ?
  `);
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
    const videoDuration = item.video_duration || 60;
    const videoUrl = item.video_url || '';
    const sortOrder = index + 1;
    const existing = findByTitle.get(item.title);
    if (existing) {
      const unchanged =
        existing.category === item.category &&
        existing.summary === item.summary &&
        existing.content === item.content &&
        existing.read_minutes === item.read_minutes &&
        existing.video_duration === videoDuration &&
        (existing.video_url || '') === videoUrl &&
        (existing.video_scenes || '[]') === scenesJson &&
        existing.sort_order === sortOrder;
      if (!unchanged) {
        updateEdu.run(
          item.category,
          item.summary,
          item.content,
          item.read_minutes,
          videoDuration,
          videoUrl,
          scenesJson,
          sortOrder,
          existing.id
        );
      }
    } else {
      insertEdu.run(
        item.category,
        item.title,
        item.summary,
        item.content,
        item.read_minutes,
        videoDuration,
        videoUrl,
        scenesJson,
        sortOrder
      );
    }
  });
}

function syncClinicsCatalog(db) {
  const targetClinic = {
    name: 'Puskesmas Karang Setra',
    staff_name: 'Perawat Poli TB Puskesmas Karang Setra',
    whatsapp_number: '6281234567890',
    service_hours: 'Senin - Sabtu, 08:00 - 14:00 WIB',
    address: 'Wilayah Kerja Puskesmas Karang Setra',
  };

  const firstClinic = db.prepare('SELECT * FROM clinics ORDER BY id ASC LIMIT 1').get();
  if (!firstClinic) {
    db.prepare(
      `INSERT INTO clinics (name, staff_name, whatsapp_number, service_hours, address)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      targetClinic.name,
      targetClinic.staff_name,
      targetClinic.whatsapp_number,
      targetClinic.service_hours,
      targetClinic.address
    );
  }
}

function seedReferenceCatalogs(db) {
  syncClinicsCatalog(db);
  syncEducationCatalog(db);
}

const defaultDbPath = path.join(process.cwd(), 'data', 'teman-tb.sqlite');
let sharedDb = null;

export function getDb() {
  if (!sharedDb) {
    sharedDb = createDatabase(process.env.NODE_ENV==='test'?':memory:':defaultDbPath);
  }
  return sharedDb;
}
