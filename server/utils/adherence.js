/**
 * Format Date object or YYYY-MM-DD string to local YYYY-MM-DD.
 */
export function getLocalDateStr(date = new Date()) {
  return new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}

/**
 * Shift a YYYY-MM-DD string by offsetDays (can be negative).
 */
export function shiftDateStr(dateStr, offsetDays) {
  return new Date(Date.parse(dateStr) + offsetDays * 86400000).toISOString().slice(0, 10);
}

/**
 * Calculate medication adherence percentage, streak, and category.
 */
export function calculateAdherence({
  startDate,
  registeredDate,
  totalTargetDays = 180,
  takenDates = [],
  todayStr = getLocalDateStr(),
}) {
  const safeStart = startDate && startDate <= todayStr ? startDate : todayStr;
  const days = (date) => Math.floor((Date.parse(todayStr) - Date.parse(date)) / 86400000) + 1;
  const elapsedDays = days(safeStart);
  const trackingStart = registeredDate || safeStart;
  const trackedDays = Math.max(1, days(trackingStart));
  const validTakenSet = new Set(
    takenDates.filter((d) => typeof d === 'string' && d >= trackingStart && d <= todayStr),
  );

  const takenCount = validTakenSet.size;
  const percentage = Math.min(100, Math.round((takenCount / trackedDays) * 100));
  const missedCount = Math.max(0, trackedDays - takenCount);
  const remainingDays = Math.max(0, totalTargetDays - elapsedDays);
  const takenToday = validTakenSet.has(todayStr);

  // Compute current consecutive streak ending today (or yesterday if today isn't logged yet)
  let streak = 0;
  let cursor = takenToday ? todayStr : shiftDateStr(todayStr, -1);
  while (cursor >= trackingStart && validTakenSet.has(cursor)) {
    streak += 1;
    cursor = shiftDateStr(cursor, -1);
  }

  let statusLabel = 'Perlu Perhatian';
  let statusLevel = 'danger';
  if (percentage >= 95) {
    statusLabel = 'Sangat Patuh';
    statusLevel = 'excellent';
  } else if (percentage >= 80) {
    statusLabel = 'Cukup Patuh';
    statusLevel = 'good';
  }

  return {
    startDate: safeStart,
    todayStr,
    trackedDays,
    trackingStart,
    elapsedDays,
    totalTargetDays,
    takenCount,
    missedCount,
    remainingDays,
    percentage,
    streak,
    takenToday,
    statusLabel,
    statusLevel,
  };
}

export function validDate(date) {
  return (
    typeof date === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date)) &&
    shiftDateStr(date, 0) === date &&
    date <= getLocalDateStr()
  );
}

export function patientProgress(patient, takenDates) {
  return calculateAdherence({
    startDate: patient.treatment_start_date,
    registeredDate: getLocalDateStr(new Date(patient.created_at)),
    todayStr: patient.completed_at
      ? getLocalDateStr(new Date(patient.completed_at))
      : getLocalDateStr(),
    totalTargetDays: patient.total_target_days || 180,
    takenDates,
  });
}
