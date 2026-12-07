import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createDatabase } from '../server/db.js';
import { createApp } from '../server/index.js';
import vercelHandler from '../api/index.js';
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

test('Fresh database starts 100% clean with zero demo accounts and zero history', async () => {
  const { server, db, baseUrl } = await startTestServer();
  try {
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM users').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM medication_logs').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM symptom_logs').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM ai_consultations').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM tpt_family_members').get().c, 0);
    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM tpt_medication_logs').get().c, 0);

    const staffList = await (await fetch(`${baseUrl}/api/staff/patients`)).json();
    assert.equal(staffList.summary.totalPatients, 0);
    assert.equal(staffList.patients.length, 0);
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

test('All patient inputs connect to Nurse Panel, support full nurse control, and export valid .xlsx Excel', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const today = getLocalDateStr();

    // 1. Register patient & nurse
    const regPatient = await fetch(`${baseUrl}/api/auth/register-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Rina Marlina',
        birth_date: '1999-01-01',
        phone: '081299998888',
        treatment_start_date: shiftDateStr(today, -2),
        reminder_time: '07:00',
      }),
    });
    assert.equal(regPatient.status, 201);
    const { user: patient } = await regPatient.json();

    const regNurse = await fetch(`${baseUrl}/api/auth/register-staff`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Ns. Hendra',
        email: 'ners@puskesmas.go.id',
      }),
    });
    assert.equal(regNurse.status, 201);

    // 2. Patient fills OAT log, Symptom, AI Consultation, and TPT Family Member
    await fetch(`${baseUrl}/api/patient/${patient.id}/take-medication`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes: 'Diminum pagi hari' }),
    });

    await fetch(`${baseUrl}/api/patient/${patient.id}/symptoms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cough_status: 'Berkurang',
        fever_status: 'Tidak demam',
        weight_kg: 56.5,
        side_effects: 'Tidak ada',
        notes: 'Nafsu makan membaik',
      }),
    });

    await fetch(`${baseUrl}/api/patient/${patient.id}/ai-consult`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Mata saya menguning dan muntah terus' }),
    });

    const addMemRes = await fetch(`${baseUrl}/api/patient/${patient.id}/tpt/members`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ full_name: 'Anggota 1', relationship: 'Ibu', age: 52 }),
    });
    const { member: ibu } = await addMemRes.json();

    // 3. Nurse sees all connected data & urgent alert in Nurse Panel
    const nurseList = await (await fetch(`${baseUrl}/api/staff/patients`)).json();
    assert.equal(nurseList.summary.totalPatients, 1);
    assert.equal(nurseList.summary.urgentPatientsCount, 1);
    assert.equal(nurseList.patients[0].symptomCount, 1);
    assert.equal(nurseList.patients[0].userConsultCount, 1);
    assert.equal(nurseList.patients[0].tptSummary.totalMembers, 1);

    // 4. Nurse exercises full control: updates patient reminder & phase, adds manual OAT log, updates TPT & TPT log
    const patchPatient = await fetch(`${baseUrl}/api/staff/patients/${patient.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        treatment_phase: 'lanjutan',
        reminder_time: '08:30',
        total_target_days: 180,
      }),
    });
    assert.equal(patchPatient.status, 200);
    const patchedSnap = await patchPatient.json();
    assert.equal(patchedSnap.patient.treatment_phase, 'lanjutan');
    assert.equal(patchedSnap.patient.reminder_time, '08:30');
    assert.ok(patchedSnap.aiConsultations.length >= 2);

    const addOatManual = await fetch(`${baseUrl}/api/staff/patients/${patient.id}/medication-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ log_date: shiftDateStr(today, -1), notes: 'Diverifikasi perawat' }),
    });
    assert.equal(addOatManual.status, 201);

    await fetch(`${baseUrl}/api/staff/tpt/members/${ibu.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        screening_status: 'sudah_diperiksa',
        screening_result: 'memenuhi_syarat',
        tpt_eligibility_status: 'mendapatkan_tpt',
        regimen: '3HR (Harian - 3 Bulan)',
        treatment_status: 'sedang_berjalan',
      }),
    });

    const addTptManual = await fetch(`${baseUrl}/api/staff/tpt/members/${ibu.id}/medication-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ log_date: today, notes: 'Diminum sesuai jadwal' }),
    });
    assert.equal(addTptManual.status, 201);

    // 5. Nurse converts/exports all data to genuine .xlsx Excel workbook
    const excelRes = await fetch(`${baseUrl}/api/staff/export/excel`);
    assert.equal(excelRes.status, 200);
    assert.match(
      excelRes.headers.get('content-type') || '',
      /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/
    );
    const arrayBuf = await excelRes.arrayBuffer();
    const xlsxBytes = Buffer.from(arrayBuf);
    // Verify PKZIP magic header ("PK\x03\x04") of genuine OpenXML .xlsx file
    assert.equal(xlsxBytes[0], 0x50); // 'P'
    assert.equal(xlsxBytes[1], 0x4b); // 'K'
    assert.equal(xlsxBytes[2], 0x03);
    assert.equal(xlsxBytes[3], 0x04);
    assert.ok(xlsxBytes.length > 2000);
  } finally {
    server.close();
  }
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

test('AI Chatbot replaces WhatsApp consultation completely and supports direct nurse guidance messages', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const today = getLocalDateStr();
    const regPatient = await fetch(`${baseUrl}/api/auth/register-patient`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        full_name: 'Budi Santoso',
        birth_date: '1995-05-12',
        phone: '081234567899',
        treatment_start_date: shiftDateStr(today, -5),
        reminder_time: '07:00',
      }),
    });
    assert.equal(regPatient.status, 201);
    const { user: patient } = await regPatient.json();

    // 1. Welcome message initializes cleanly with zero WhatsApp mentions
    const initRes = await fetch(`${baseUrl}/api/patient/${patient.id}/ai-consult`);
    assert.equal(initRes.status, 200);
    const initData = await initRes.json();
    assert.equal(initData.messages.length, 1);
    assert.ok(!/whatsapp/i.test(initData.messages[0].message));

    // 2. Ask normal, attention, and urgent questions -> zero WhatsApp mentions
    const prompts = [
      { text: 'Apa penyebab TB Paru dan apakah menular lewat alat makan?', expectedUrgency: 'normal' },
      { text: 'Saya terlupa minum obat hari ini, harus bagaimana?', expectedUrgency: 'attention' },
      { text: 'Mata saya menguning dan batuk darah', expectedUrgency: 'urgent' },
    ];

    for (const item of prompts) {
      const askRes = await fetch(`${baseUrl}/api/patient/${patient.id}/ai-consult`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: item.text }),
      });
      assert.equal(askRes.status, 201);
      const askData = await askRes.json();
      assert.equal(askData.reply.urgency, item.expectedUrgency);
      assert.ok(
        !/whatsapp|wa\.me/i.test(askData.reply.message),
        `Expected zero WhatsApp references in reply: ${askData.reply.message}`
      );
    }

    // 3. Nurse sends a follow-up guidance message directly into the patient's Chatbot AI room
    const nurseReplyRes = await fetch(`${baseUrl}/api/staff/patients/${patient.id}/consultations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: 'Segera datang ke Poli TB Puskesmas Karang Setra pagi ini untuk evaluasi dokter.',
        staff_name: 'Ns. Siti',
        urgency: 'urgent',
      }),
    });
    assert.equal(nurseReplyRes.status, 201);
    const updatedSnap = await nurseReplyRes.json();
    const staffMessages = updatedSnap.aiConsultations.filter((m) => m.sender === 'staff');
    assert.equal(staffMessages.length, 1);
    assert.match(staffMessages[0].message, /Ns\. Siti/);

    // 4. Patient sees nurse's message in their Chatbot AI conversation
    const finalChat = await (await fetch(`${baseUrl}/api/patient/${patient.id}/ai-consult`)).json();
    assert.ok(finalChat.messages.some((m) => m.sender === 'staff'));
  } finally {
    server.close();
  }
});
