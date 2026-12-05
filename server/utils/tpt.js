import { getLocalDateStr, shiftDateStr } from './adherence.js';

export const VALID_SCREENING_STATUS = ['belum_diperiksa', 'sudah_diperiksa'];
export const VALID_SCREENING_RESULT = [
  'belum_ada_hasil',
  'memenuhi_syarat',
  'tidak_memenuhi_syarat',
];
export const VALID_ELIGIBILITY_STATUS = [
  'belum_ditentukan',
  'mendapatkan_tpt',
  'tidak_mendapatkan_tpt',
];
export const VALID_TREATMENT_STATUS = [
  'belum_dimulai',
  'sedang_berjalan',
  'selesai',
  'terhenti',
];
export const VALID_SCHEDULE_FREQUENCY = ['daily', 'weekly'];

export function isValidIsoDate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function parseLocalMs(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

/**
 * Normalize TPT screening & eligibility states so inconsistent combinations
 * never corrupt patient/staff displays.
 */
export function normalizeTptMedicalState({
  screening_status = 'belum_diperiksa',
  screening_date = null,
  screening_result = 'belum_ada_hasil',
  tpt_eligibility_status = 'belum_ditentukan',
  treatment_status = 'belum_dimulai',
}) {
  const safeScreening = VALID_SCREENING_STATUS.includes(screening_status)
    ? screening_status
    : 'belum_diperiksa';

  if (safeScreening === 'belum_diperiksa') {
    return {
      screening_status: 'belum_diperiksa',
      screening_date: null,
      screening_result: 'belum_ada_hasil',
      tpt_eligibility_status: 'belum_ditentukan',
      treatment_status: 'belum_dimulai',
    };
  }

  const safeResult = VALID_SCREENING_RESULT.includes(screening_result)
    ? screening_result
    : 'belum_ada_hasil';

  let safeEligibility = VALID_ELIGIBILITY_STATUS.includes(tpt_eligibility_status)
    ? tpt_eligibility_status
    : 'belum_ditentukan';

  if (safeResult === 'tidak_memenuhi_syarat') {
    safeEligibility = 'tidak_mendapatkan_tpt';
  } else if (safeResult === 'belum_ada_hasil' && safeEligibility === 'mendapatkan_tpt') {
    safeEligibility = 'belum_ditentukan';
  }

  let safeTreatmentStatus = VALID_TREATMENT_STATUS.includes(treatment_status)
    ? treatment_status
    : 'belum_dimulai';

  if (safeEligibility !== 'mendapatkan_tpt') {
    safeTreatmentStatus = 'belum_dimulai';
  }

  const cleanDate = isValidIsoDate(screening_date) ? screening_date : getLocalDateStr();

  return {
    screening_status: safeScreening,
    screening_date: cleanDate,
    screening_result: safeResult,
    tpt_eligibility_status: safeEligibility,
    treatment_status: safeTreatmentStatus,
  };
}

/**
 * Calculate TPT treatment progress based on elapsed duration & logged doses.
 */
export function calculateTptProgress(member, medLogs = [], todayStr = getLocalDateStr()) {
  const isEligible = member.tpt_eligibility_status === 'mendapatkan_tpt';
  const startDate = isValidIsoDate(member.treatment_start_date)
    ? member.treatment_start_date
    : null;
  const endDate = isValidIsoDate(member.treatment_target_end_date)
    ? member.treatment_target_end_date
    : null;

  let totalDurationDays = 90;
  if (startDate && endDate && endDate >= startDate) {
    const diff = Math.floor((parseLocalMs(endDate) - parseLocalMs(startDate)) / 86400000) + 1;
    totalDurationDays = Math.max(1, diff);
  } else if (member.regimen && String(member.regimen).includes('6')) {
    totalDurationDays = 180;
  }

  let elapsedDays = 0;
  if (isEligible && startDate) {
    if (member.treatment_status === 'selesai') {
      elapsedDays = totalDurationDays;
    } else if (member.treatment_status === 'belum_dimulai' || todayStr < startDate) {
      elapsedDays = 0;
    } else {
      const rawElapsed = Math.floor((parseLocalMs(todayStr) - parseLocalMs(startDate)) / 86400000) + 1;
      elapsedDays = Math.min(totalDurationDays, Math.max(0, rawElapsed));
    }
  }

  const durationPercentage =
    isEligible && totalDurationDays > 0
      ? Math.min(100, Math.round((elapsedDays / totalDurationDays) * 100))
      : 0;

  const remainingDays = isEligible ? Math.max(0, totalDurationDays - elapsedDays) : 0;

  const logDates = medLogs.map((l) => l.log_date).filter(Boolean);
  const logDateSet = new Set(logDates);
  const confirmedToday = logDateSet.has(todayStr);

  // For weekly regimens (e.g. 3HP), check if confirmed within the last 7 days (including today)
  let confirmedCurrentPeriod = confirmedToday;
  if (member.schedule_frequency === 'weekly' && !confirmedToday) {
    for (let offset = -6; offset <= 0; offset += 1) {
      if (logDateSet.has(shiftDateStr(todayStr, offset))) {
        confirmedCurrentPeriod = true;
        break;
      }
    }
  }

  const expectedDosesSoFar =
    member.schedule_frequency === 'weekly'
      ? Math.max(1, Math.ceil(elapsedDays / 7))
      : Math.max(1, elapsedDays);

  const confirmedDosesCount = logDateSet.size;
  const doseCompliancePercentage =
    elapsedDays > 0
      ? Math.min(100, Math.round((confirmedDosesCount / expectedDosesSoFar) * 100))
      : confirmedDosesCount > 0
      ? 100
      : 0;

  return {
    isEligible,
    startDate,
    targetEndDate: endDate,
    totalDurationDays,
    elapsedDays,
    remainingDays,
    durationPercentage,
    confirmedDosesCount,
    doseCompliancePercentage,
    confirmedToday,
    confirmedCurrentPeriod,
  };
}

export function buildPatientTptData(db, patientId, todayStr = getLocalDateStr()) {
  const members = db
    .prepare(
      `SELECT *
       FROM tpt_family_members
       WHERE patient_id = ?
       ORDER BY id ASC`
    )
    .all(Number(patientId));

  const logs = db
    .prepare(
      `SELECT id, member_id, patient_id, log_date, taken_at, notes
       FROM tpt_medication_logs
       WHERE patient_id = ?
       ORDER BY log_date DESC, id DESC`
    )
    .all(Number(patientId));

  const logsByMember = new Map();
  for (const log of logs) {
    if (!logsByMember.has(log.member_id)) {
      logsByMember.set(log.member_id, []);
    }
    logsByMember.get(log.member_id).push(log);
  }

  const enrichedMembers = members.map((m) => {
    const memberLogs = logsByMember.get(m.id) || [];
    const progress = calculateTptProgress(m, memberLogs, todayStr);
    return {
      ...m,
      progress,
      medicationLogs: memberLogs,
    };
  });

  const summary = {
    totalMembers: enrichedMembers.length,
    screenedCount: enrichedMembers.filter((m) => m.screening_status === 'sudah_diperiksa').length,
    unscreenedCount: enrichedMembers.filter((m) => m.screening_status === 'belum_diperiksa').length,
    eligibleCount: enrichedMembers.filter((m) => m.screening_result === 'memenuhi_syarat').length,
    receivingTptCount: enrichedMembers.filter((m) => m.tpt_eligibility_status === 'mendapatkan_tpt').length,
    ongoingTptCount: enrichedMembers.filter(
      (m) => m.tpt_eligibility_status === 'mendapatkan_tpt' && m.treatment_status === 'sedang_berjalan'
    ).length,
    completedTptCount: enrichedMembers.filter(
      (m) => m.tpt_eligibility_status === 'mendapatkan_tpt' && m.treatment_status === 'selesai'
    ).length,
  };

  return {
    members: enrichedMembers,
    summary,
  };
}
