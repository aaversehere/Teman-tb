import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../server/db.js';
import { createApp } from '../server/index.js';
import { calculateAdherence, getLocalDateStr, shiftDateStr } from '../server/utils/adherence.js';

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

test('calculateAdherence computes partial, 100%, and streak accurately', () => {
  const today = '2026-12-02';
  const start = '2026-11-28'; // 5 days elapsed: Nov 28, 29, 30, Dec 1, Dec 2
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
  assert.equal(res.statusLabel, 'Cukup Patuh');

  const dayOne = calculateAdherence({
    startDate: today,
    takenDates: [],
    todayStr: today,
  });
  assert.equal(dayOne.elapsedDays, 1);
  assert.equal(dayOne.percentage, 0);
  assert.equal(dayOne.statusLabel, 'Perlu Perhatian');
});

test('Patient registration validates name & birth date and supports login via name & birth date', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Missing birth_date
    const badRes = await fetch(`${baseUrl}/api/auth/register-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Rina Marlina',
        birth_date: '',
      }),
    });
    assert.equal(badRes.status, 400);

    // Valid registration
    const today = getLocalDateStr();
    const okRes = await fetch(`${baseUrl}/api/auth/register-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Rina Marlina',
        birth_date: '1999-01-01',
        phone: '081299998888',
        treatment_start_date: shiftDateStr(today, -1),
      }),
    });
    assert.equal(okRes.status, 201);
    const created = await okRes.json();
    assert.equal(created.user.full_name, 'Rina Marlina');
    assert.equal(created.user.birth_date, '1999-01-01');

    // Duplicate name + birth_date rejected
    const dupRes = await fetch(`${baseUrl}/api/auth/register-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'rina marlina',
        birth_date: '1999-01-01',
      }),
    });
    assert.equal(dupRes.status, 409);

    // Login using full_name + birth_date (case-insensitive name)
    const loginRes = await fetch(`${baseUrl}/api/auth/login-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'rina marlina', birth_date: '1999-01-01' }),
    });
    assert.equal(loginRes.status, 200);
  } finally {
    server.close();
  }
});

test('Logging medication updates adherence percentage, returns motivation, and shows in staff dashboard', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    // Login seeded patient Budi (started 14 days ago, 14 logs before today -> 93% before taking today)
    const loginRes = await fetch(`${baseUrl}/api/auth/login-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'Budi Santoso', birth_date: '1990-05-15' }),
    });
    const { user } = await loginRes.json();

    const beforeDash = await (await fetch(`${baseUrl}/api/patient/${user.id}/dashboard`)).json();
    assert.equal(beforeDash.adherence.takenToday, false);
    assert.equal(beforeDash.adherence.percentage, 93);

    // Take medication today
    const takeRes = await fetch(`${baseUrl}/api/patient/${user.id}/take-medication`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Diminum pagi hari' }),
    });
    assert.equal(takeRes.status, 201);
    const takeData = await takeRes.json();
    assert.equal(takeData.adherence.takenToday, true);
    assert.equal(takeData.adherence.percentage, 100);
    assert.ok(takeData.motivation.message.length > 10);

    // Repeat call on same day is idempotent
    const repeatRes = await fetch(`${baseUrl}/api/patient/${user.id}/take-medication`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(repeatRes.status, 200);
    const repeatData = await repeatRes.json();
    assert.equal(repeatData.alreadyLogged, true);

    // Submit symptom monitoring log
    const symRes = await fetch(`${baseUrl}/api/patient/${user.id}/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cough_status: 'Tidak batuk',
        fever_status: 'Tidak demam',
        weight_kg: 59,
        side_effects: 'Tidak ada',
        notes: 'Merasa jauh lebih bugar',
      }),
    });
    assert.equal(symRes.status, 201);

    // Staff login via email only
    const staffLogin = await fetch(`${baseUrl}/api/auth/login-staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'petugas@puskesmas.id' }),
    });
    assert.equal(staffLogin.status, 200);

    const staffNipRejected = await fetch(`${baseUrl}/api/auth/login-staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: '198805122015032001' }),
    });
    assert.equal(staffNipRejected.status, 404);

    const staffListRes = await (await fetch(`${baseUrl}/api/staff/patients`)).json();
    assert.equal(staffListRes.summary.totalPatients, 3);
    const budiInList = staffListRes.patients.find((p) => p.id === user.id);
    assert.equal(budiInList.adherence.percentage, 100);

    const detailRes = await (await fetch(`${baseUrl}/api/staff/patients/${user.id}`)).json();
    assert.equal(detailRes.symptomLogs[0].notes, 'Merasa jauh lebih bugar');
  } finally {
    server.close();
  }
});

test('Education endpoint returns cartoon video scenes and supports category filtering', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const allRes = await fetch(`${baseUrl}/api/education`);
    assert.equal(allRes.status, 200);
    const allData = await allRes.json();
    assert.equal(allData.articles.length, 7);
    assert.equal(allData.articles[0].category, 'Etika Batuk');
    assert.ok(Array.isArray(allData.articles[0].video_scenes));
    assert.equal(allData.articles[0].video_scenes.length, 6);

    const catRes = await fetch(`${baseUrl}/api/education?category=${encodeURIComponent('Batuk Efektif')}`);
    assert.equal(catRes.status, 200);
    const catData = await catRes.json();
    assert.equal(catData.articles.length, 1);
    assert.equal(catData.articles[0].title, 'Batuk Efektif');
    assert.equal(catData.articles[0].video_url, '/videos/teknik-batuk-efektif.mov');
  } finally {
    server.close();
  }
});

test('AI consultation answers patient questions, flags urgent symptoms, and resets history', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const loginRes = await fetch(`${baseUrl}/api/auth/login-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'Budi Santoso', birth_date: '1990-05-15' }),
    });
    const { user } = await loginRes.json();

    const initRes = await fetch(`${baseUrl}/api/patient/${user.id}/ai-consult`);
    assert.equal(initRes.status, 200);
    const initData = await initRes.json();
    assert.equal(initData.messages.length, 1);
    assert.equal(initData.messages[0].sender, 'assistant');

    const urinRes = await fetch(`${baseUrl}/api/patient/${user.id}/ai-consult`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Urin saya merah setelah minum obat' }),
    });
    assert.equal(urinRes.status, 201);
    const urinData = await urinRes.json();
    assert.equal(urinData.reply.urgency, 'normal');
    assert.match(urinData.reply.message, /Rifampisin/i);

    const urgentRes = await fetch(`${baseUrl}/api/patient/${user.id}/ai-consult`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Mata saya menguning dan muntah terus' }),
    });
    assert.equal(urgentRes.status, 201);
    const urgentData = await urgentRes.json();
    assert.equal(urgentData.reply.urgency, 'urgent');
    assert.equal(urgentData.messages.length, 5);

    const resetRes = await fetch(`${baseUrl}/api/patient/${user.id}/ai-consult`, {
      method: 'DELETE',
    });
    assert.equal(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.equal(resetData.messages.length, 1);
  } finally {
    server.close();
  }
});
