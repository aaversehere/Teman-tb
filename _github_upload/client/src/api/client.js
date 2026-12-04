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
};
