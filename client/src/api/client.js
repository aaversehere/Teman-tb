async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Terjadi kesalahan saat menghubungi server.');
  }
  return data;
}

export async function downloadExcelReport(patientId = null) {
  const query = patientId ? `?patientId=${encodeURIComponent(patientId)}` : '';
  const res = await fetch(`/api/staff/export/excel${query}`);
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Gagal mengunduh file Excel.');
  }

  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const todayIso = new Date().toISOString().slice(0, 10);
  const filename = match ? match[1] : `Laporan_Teman_TB_${todayIso}.xlsx`;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export const api = {
  registerPatient: (payload) =>
    apiFetch('/api/auth/register-patient', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginPatient: (full_name, birth_date) =>
    apiFetch('/api/auth/login-patient', {
      method: 'POST',
      body: JSON.stringify({ full_name, birth_date }),
    }),

  registerStaff: (payload) =>
    apiFetch('/api/auth/register-staff', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  loginStaff: (email) =>
    apiFetch('/api/auth/login-staff', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  getPatientDashboard: (patientId) => apiFetch(`/api/patient/${patientId}/dashboard`),

  takeMedication: (patientId, notes = '') =>
    apiFetch(`/api/patient/${patientId}/take-medication`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  updateReminder: (patientId, reminderTime) =>
    apiFetch(`/api/patient/${patientId}/reminder`, {
      method: 'PUT',
      body: JSON.stringify({ reminder_time: reminderTime }),
    }),

  submitSymptom: (patientId, payload) =>
    apiFetch(`/api/patient/${patientId}/symptoms`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Patient TPT endpoints
  getPatientTpt: (patientId) => apiFetch(`/api/patient/${patientId}/tpt`),

  addPatientTptMember: (patientId, payload) =>
    apiFetch(`/api/patient/${patientId}/tpt/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePatientTptMember: (patientId, memberId, payload) =>
    apiFetch(`/api/patient/${patientId}/tpt/members/${memberId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  confirmTptMedication: (patientId, memberId, notes = '') =>
    apiFetch(`/api/patient/${patientId}/tpt/members/${memberId}/confirm-medication`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    }),

  // AI Consultation endpoints
  getAiConsultMessages: (patientId) => apiFetch(`/api/patient/${patientId}/ai-consult`),

  sendAiConsultMessage: (patientId, message) =>
    apiFetch(`/api/patient/${patientId}/ai-consult`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),

  resetAiConsultMessages: (patientId) =>
    apiFetch(`/api/patient/${patientId}/ai-consult`, {
      method: 'DELETE',
    }),

  getEducation: (category = '') => {
    const query = category && category !== 'Semua' ? `?category=${encodeURIComponent(category)}` : '';
    return apiFetch(`/api/education${query}`);
  },

  getClinics: () => apiFetch('/api/clinics'),

  // Nurse / Staff full control endpoints
  getStaffPatients: (search = '', filter = 'all') => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (filter) params.set('filter', filter);
    return apiFetch(`/api/staff/patients?${params.toString()}`);
  },

  getStaffPatientDetail: (patientId) => apiFetch(`/api/staff/patients/${patientId}`),

  updateStaffPatient: (patientId, payload) =>
    apiFetch(`/api/staff/patients/${patientId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  staffDeletePatient: (patientId) =>
    apiFetch(`/api/staff/patients/${patientId}`, {
      method: 'DELETE',
    }),

  staffAddMedicationLog: (patientId, payload) =>
    apiFetch(`/api/staff/patients/${patientId}/medication-logs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  staffDeleteMedicationLog: (logId) =>
    apiFetch(`/api/staff/medication-logs/${logId}`, {
      method: 'DELETE',
    }),

  staffAddSymptomLog: (patientId, payload) =>
    apiFetch(`/api/staff/patients/${patientId}/symptoms`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  staffDeleteSymptomLog: (symptomId) =>
    apiFetch(`/api/staff/symptoms/${symptomId}`, {
      method: 'DELETE',
    }),

  staffSendConsultationNote: (patientId, payload) =>
    apiFetch(`/api/staff/patients/${patientId}/consultations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  staffClearConsultations: (patientId) =>
    apiFetch(`/api/staff/patients/${patientId}/consultations`, {
      method: 'DELETE',
    }),

  staffAddTptMember: (patientId, payload) =>
    apiFetch(`/api/staff/patients/${patientId}/tpt/members`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  staffUpdateTptMember: (memberId, payload) =>
    apiFetch(`/api/staff/tpt/members/${memberId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  staffDeleteTptMember: (memberId) =>
    apiFetch(`/api/staff/tpt/members/${memberId}`, {
      method: 'DELETE',
    }),

  staffAddTptMedicationLog: (memberId, payload) =>
    apiFetch(`/api/staff/tpt/members/${memberId}/medication-logs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  staffDeleteTptMedicationLog: (logId) =>
    apiFetch(`/api/staff/tpt/medication-logs/${logId}`, {
      method: 'DELETE',
    }),
};
