/**
 * Format Date object or YYYY-MM-DD string to local YYYY-MM-DD.
 */
export function getLocalDateStr(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Shift a YYYY-MM-DD string by offsetDays (can be negative).
 */
export function shiftDateStr(dateStr, offsetDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offsetDays);
  return getLocalDateStr(dt);
}

/**
 * Calculate medication adherence percentage, streak, and category.
 */
export function calculateAdherence({
  startDate,
  totalTargetDays = 180,
  takenDates = [],
  todayStr = getLocalDateStr(),
}) {
  const safeStart = startDate && startDate <= todayStr ? startDate : todayStr;
  const [sy, sm, sd] = safeStart.split('-').map(Number);
  const [ty, tm, td] = todayStr.split('-').map(Number);

  const startMs = new Date(sy, sm - 1, sd).getTime();
  const todayMs = new Date(ty, tm - 1, td).getTime();
  const rawElapsed = Math.floor((todayMs - startMs) / 86400000) + 1;
  const elapsedDays = Math.min(totalTargetDays, Math.max(1, rawElapsed));

  const validTakenSet = new Set(
    takenDates.filter((d) => typeof d === 'string' && d >= safeStart && d <= todayStr)
  );

  const takenCount = validTakenSet.size;
  const percentage = Math.min(100, Math.round((takenCount / elapsedDays) * 100));
  const missedCount = Math.max(0, elapsedDays - takenCount);
  const remainingDays = Math.max(0, totalTargetDays - elapsedDays);
  const takenToday = validTakenSet.has(todayStr);

  // Compute current consecutive streak ending today (or yesterday if today isn't logged yet)
  let streak = 0;
  let cursor = takenToday ? todayStr : shiftDateStr(todayStr, -1);
  while (cursor >= safeStart && validTakenSet.has(cursor)) {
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
