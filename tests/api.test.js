import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../server/db.js';
import { createApp } from '../server/index.js';
import vercelHandler from '../api/index.js';
import { calculateAdherence, getLocalDateStr, shiftDateStr } from '../server/utils/adherence.js';

import { provisionStaff, hashPassword } from '../server/security.js';
import { sendDue } from '../server/push.js';
import {
  buildPgPoolConfig,
  downloadLatestDbFromPostgres,
  uploadDbToPostgres,
} from '../server/cloudDb.js';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
process.env.NODE_ENV = 'test';
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.POSTGRES_URL;
delete process.env.POSTGRES_PRISMA_URL;
delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL_NON_POOLING;
delete process.env.STAFF_ACCOUNTS;
function startTestServer() {
  const db = createDatabase(':memory:');
  const app = createApp(db);
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, db, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('Fresh database starts clean with 1 default nurse account and zero patient data', async () => {
  const { server, db, baseUrl } = await startTestServer();
  try {
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role='patient'").get().c, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM users WHERE role='staff'").get().c, 1);
    const defaultStaff = db
      .prepare("SELECT email, clinic_id FROM users WHERE role='staff'")
      .get();
    assert.equal(defaultStaff.email, 'temantb2026@gmail.com');
    assert.equal(defaultStaff.clinic_id, 1);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM medication_logs').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM symptom_logs').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM ai_consultations').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM tpt_family_members').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM tpt_medication_logs').get().c, 0);

    assert.equal((await fetch(baseUrl + '/api/staff/patients')).status, 401);

    const badLogin = await fetch(baseUrl + '/api/auth/login-staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'other@example.org', password: 'WrongPassword123' }),
    });
    assert.equal(badLogin.status, 401);

    const okLogin = await fetch(baseUrl + '/api/auth/login-staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'temantb2026@gmail.com', password: 'Temantb123@' }),
    });
    assert.equal(okLogin.status, 200);
    const staffData = await okLogin.json();
    assert.equal(staffData.user.role, 'staff');

    // Verify idempotency: recreating app preserves staff row & existing session
    const cookie = okLogin.headers.get('set-cookie').split(';')[0];
    const eduBefore = db.prepare('SELECT * FROM education_articles ORDER BY id').all();
    const staffBefore = db.prepare("SELECT id, email FROM users WHERE role='staff'").get();
    createApp(db);
    assert.deepEqual(db.prepare('SELECT * FROM education_articles ORDER BY id').all(), eduBefore);
    assert.deepEqual(db.prepare("SELECT id, email FROM users WHERE role='staff'").get(), staffBefore);
    const sessionCheck = await fetch(baseUrl + '/api/auth/session', { headers: { cookie } });
    assert.equal(sessionCheck.status, 200);
  } finally {
    server.close();
  }
});

test('Education catalog contains 3 official MP4 videos plus 6 comprehensive TB reading modules', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const res = await fetch(`${baseUrl}/api/education`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.articles.length, 9);

    const videoItems = data.articles.filter((a) => Boolean(a.video_url));
    const readingItems = data.articles.filter((a) => !a.video_url);
    assert.equal(videoItems.length, 3);
    assert.equal(readingItems.length, 6);
    assert.equal(videoItems[0].video_url, '/videos/edukasi-batuk-efektif.mp4');
    assert.equal(videoItems[1].video_url, '/videos/edukasi-kesehatan-batuk-efektif.mp4');
    assert.equal(videoItems[2].video_url, '/videos/edukasi-cuci-tangan.mp4');
  } finally {
    server.close();
  }
});

test('calculateAdherence computes partial, 100%, and streak accurately', () => {
  const today = '2026-12-02';
  const start = '2026-11-28';
  const res = calculateAdherence({
    startDate: start,
    totalTargetDays: 180,
    takenDates: ['2026-11-28', '2026-11-30', '2026-12-01', '2026-12-02'],
    todayStr: today,
  });

  assert.equal(res.elapsedDays, 5);
  assert.equal(res.takenCount, 4);
  assert.equal(res.percentage, 80);
  assert.equal(res.streak, 3);
  assert.equal(res.takenToday, true);
});
test('Vercel serverless handler (api/index.js) serves /api/clinics and normalizes rewritten URLs', async () => {
  const srv = http.createServer((req, res) => vercelHandler(req, res));
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = srv.address();
    const res1 = await fetch(`http://127.0.0.1:${port}/api/clinics`);
    assert.equal(res1.status, 200);
    const data1 = await res1.json();
    assert.equal(data1.clinics.length, 1);
    assert.equal(data1.clinics[0].name, 'Puskesmas Karang Setra');

    // Also test path without /api prefix (in case of rewrite stripping)
    const res2 = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(res2.status, 200);
    const data2 = await res2.json();
    assert.equal(data2.status, 'ok');
  } finally {
    srv.close();
  }
});

test('Migration retains the patient, clinic and logs after restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teman-test-'));
  const file = path.join(dir, 'qa.sqlite');
  let db = createDatabase(file);
  db.exec(
    "INSERT INTO clinics VALUES(2,'B','','','',''); INSERT INTO users(role,full_name,clinic_id,created_at) VALUES('patient','Legacy',2,'2026-01-01'); INSERT INTO medication_logs(patient_id,log_date,taken_at) VALUES(1,'2026-01-01','2026-01-01'); ALTER TABLE users DROP COLUMN completed_at; DROP TABLE credentials;",
  );
  db.close();
  db = createDatabase(file);
  assert.equal(db.prepare('SELECT clinic_id FROM users WHERE id=1').get().clinic_id, 2);
  assert.equal(db.prepare('SELECT count(*) n FROM medication_logs').get().n, 1);
  db.close();
  fs.unlinkSync(file);
  fs.rmdirSync(dir);
});

test('Patient, staff, activation, reports, optional photos and clinic boundaries', async (t) => {
  const { db, baseUrl, server } = await startTestServer();
  t.after(() => {
    server.close();
    db.close();
  });
  const password = 'secret123';
  db.exec("INSERT INTO clinics VALUES(2,'Klinik lain','','','','')");
  provisionStaff(
    db,
    [1, 2].map((i) => ({
      name: 'Staff ' + i,
      email: i + '@example.org',
      clinicId: i,
      hash: hashPassword(password),
    })),
  );
  async function request(route, cookie = '', body, status = 200, method = body ? 'POST' : 'GET') {
    const response = await fetch(baseUrl + '/api/' + route, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = response.headers.get('content-type')?.includes('json')
      ? await response.json()
      : Buffer.from(await response.arrayBuffer());
    assert.equal(response.status, status, route + ' ' + response.status + ' ' + (data.error || ''));
    return { data, cookie: response.headers.get('set-cookie')?.split(';')[0] };
  }
  await request('auth/register-staff', '', { password }, 404);
  await request('auth/login-staff', '', { email: '1@example.org' }, 400);
  const login = (i) => request('auth/login-staff', '', { email: i + '@example.org', password });
  const staff = (await login(1)).cookie,
    other = (await login(2)).cookie;
  const today = getLocalDateStr();
  const payload = {
    full_name: 'Nama Tes',
    birth_date: '2001-02-03',
    password,
    treatment_start_date: shiftDateStr(today, -10),
  };
  const {
    cookie: patient,
    data: { user },
  } = await request('auth/register-patient', '', payload, 201);
  const { data: key } = await request('push/key', patient);
  assert.equal(key.publicKey.length, 87);
  assert.deepEqual(Object.keys(key), ['publicKey']);
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/test',
    keys: { auth: 'a'.repeat(22), p256dh: key.publicKey },
  };
  await request('push', patient, subscription);
  await request(
    'push',
    patient,
    { ...subscription, endpoint: 'https://example.org/not-push' },
    400,
  );
  await request('cron/reminders', '', undefined, 403);
  const root = 'patient/' + user.id,
    profile = 'staff/patients/' + user.id;
  await request(root + '/dashboard', other, undefined, 403);
  await request(profile, other, undefined, 404);
  await request('staff/export/excel?patientId=' + user.id, other, undefined, 404);
  assert.equal((await request('staff/patients', other)).data.patients.length, 0);
  for (const feature of ['tpt', 'ai-consult', 'symptoms'])
    await request(root + '/' + feature, patient, undefined, 404);
  const photo =
    'data:image/jpeg;base64,' +
    fs.readFileSync('client/public/logo-teman-tb.jpg').toString('base64');
  // Patient login normalizes extra spaces and case
  await request('auth/login-patient', '', { full_name: '  nama   tes  ', password });
  // Reminder update resets sent_day so new time can trigger today
  db.prepare("UPDATE subscriptions SET sent_day=? WHERE patient_id=?").run(today, user.id);
  await request(root + '/reminder', patient, { reminder_time: '08:30' }, 200, 'PUT');
  assert.equal(
    db.prepare('SELECT sent_day FROM subscriptions WHERE patient_id=?').get(user.id).sent_day,
    null,
  );
  // Selfie photo is mandatory
  await request(root + '/take-medication', patient, {}, 400);
  await request(root + '/take-medication', patient, { photo: 'bad' }, 400);
  const {
    data: { adherence, log },
  } = await request(root + '/take-medication', patient, { photo }, 201);
  assert.deepEqual(
    [adherence.elapsedDays, adherence.percentage, adherence.trackedDays],
    [11, 100, 1],
  );
  assert.equal((await request(root + '/take-medication', patient, {})).data.alreadyLogged, true);
  const proof = 'evidence/' + log.id;
  await request(proof, other, undefined, 404);
  await request(proof, staff);
  await request(proof, patient);
  const edited = (await request(profile, staff, { treatment_day: 9 }, 200, 'PATCH')).data;
  assert.equal(edited.patient.treatment_start_date, shiftDateStr(today, -8));
  assert.equal(edited.adherence.percentage, 100);
  assert.equal(
    (
      await request(
        profile,
        staff,
        { treatment_start_date: shiftDateStr(today, -179) },
        200,
        'PATCH',
      )
    ).data.adherence.elapsedDays,
    180,
  );
  await request(proof, patient);
  assert.equal((await request('staff/export/excel', staff)).data.subarray(0, 2).toString(), 'PK');
  await request(profile + '/complete', staff, {}, 400);
  await request(profile + '/complete', staff, { confirm: true });
  assert.equal(db.prepare('SELECT count(*) n FROM subscriptions').get().n, 0);
  await request(proof, patient, undefined, 404);
  assert.equal((await request(profile, staff)).data.medicationLogs.length, 1);
  await request(root + '/take-medication', patient, { photo }, 409);
  const id = db
    .prepare("INSERT INTO users(role,full_name,clinic_id,created_at) VALUES('patient','Lama',1,?)")
    .run(new Date().toISOString()).lastInsertRowid;
  const path = 'staff/patients/' + id + '/activation';
  await request(path, other, { verified: true }, 404);
  const {
    data: { code },
  } = await request(path, staff, { verified: true });
  const { cookie } = await request('auth/activate', '', { code, password });
  await request('auth/activate', '', { code, password }, 400);
  await request(proof, cookie, undefined, 404);
  await request('patient/' + id + '/take-medication', cookie, { photo }, 201);
  await request('auth/logout', cookie, {});
  await request('patient/' + id + '/dashboard', cookie, undefined, 401);
  await request('auth/login-patient', '', { full_name: 'Lama', password });
});

test('Push reminders use WIB, retry failure, avoid duplicates and stop on completion', async () => {
  const db = createDatabase(':memory:');
  db.exec(
    "INSERT INTO users(role,full_name,created_at,reminder_time) VALUES('patient','Tes','2026-01-01','07:00'); INSERT INTO subscriptions VALUES('mock',1,'{}',NULL)",
  );
  const send = async () => {};
  const due = (iso, fn = send) => sendDue(db, new Date(iso), fn);
  assert.equal((await due('2026-03-01T23:59Z')).sent, 0);
  assert.equal(
    (
      await due('2026-03-02T00:00Z', async () => {
        throw Error();
      })
    ).failed,
    1,
  );
  assert.equal((await due('2026-03-02T00:01Z')).sent, 1);
  assert.equal((await due('2026-03-02T00:02Z')).sent, 0);
  assert.equal((await due('2026-03-03T00:00Z')).sent, 1);
  db.exec("UPDATE users SET completed_at='2026-03-03'");
  assert.equal((await due('2026-03-04T00:00Z')).sent, 0);
  db.close();
});

test('Supabase Postgres cloudDb helpers normalize URL and enforce optimistic versioning', async () => {
  const remoteCfg = buildPgPoolConfig(
    'postgres://user:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require&pgbouncer=true&supa=base-pooler.x',
  );
  assert.equal(remoteCfg.connectionString.includes('sslmode'), false);
  assert.equal(remoteCfg.connectionString.includes('pgbouncer'), false);
  assert.equal(remoteCfg.connectionString.includes('supa='), false);
  assert.deepEqual(remoteCfg.ssl, { rejectUnauthorized: false });

  const localCfg = buildPgPoolConfig('postgres://user:pass@localhost:5432/postgres?sslmode=disable');
  assert.equal(localCfg.ssl, false);

  let row = null;
  const mockPool = {
    async query(sql, params = []) {
      const q = String(sql);
      if (q.includes('CREATE TABLE')) return { rows: [], rowCount: 0 };
      if (q.startsWith('SELECT db_data, version')) {
        return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
      }
      if (q.includes('INSERT INTO teman_tb_sqlite_store')) {
        if (row) return { rows: [], rowCount: 0 };
        row = { db_data: Buffer.from(params[0]), version: 1 };
        return { rows: [{ version: 1 }], rowCount: 1 };
      }
      if (q.includes('UPDATE teman_tb_sqlite_store')) {
        if (!row || row.version !== params[1]) return { rows: [], rowCount: 0 };
        row = { db_data: Buffer.from(params[0]), version: row.version + 1 };
        return { rows: [{ version: row.version }], rowCount: 1 };
      }
      throw new Error('Unexpected SQL: ' + q);
    },
  };

  assert.equal(await downloadLatestDbFromPostgres(mockPool), null);
  const tmpFile = path.join(os.tmpdir(), 'teman-tb-pg-test-' + Date.now() + '.sqlite');
  try {
    fs.writeFileSync(tmpFile, Buffer.from('sqlite-v1'));
    assert.equal(await uploadDbToPostgres(mockPool, tmpFile, null), 1);
    await assert.rejects(() => uploadDbToPostgres(mockPool, tmpFile, null));

    const snap1 = await downloadLatestDbFromPostgres(mockPool);
    assert.equal(snap1.version, 1);
    assert.equal(snap1.buf.toString(), 'sqlite-v1');

    fs.writeFileSync(tmpFile, Buffer.from('sqlite-v2'));
    assert.equal(await uploadDbToPostgres(mockPool, tmpFile, 1), 2);
    await assert.rejects(() => uploadDbToPostgres(mockPool, tmpFile, 1));

    const snap2 = await downloadLatestDbFromPostgres(mockPool);
    assert.equal(snap2.version, 2);
    assert.equal(snap2.buf.toString(), 'sqlite-v2');
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
});
