const WINDOW_MINUTES = 120;

function isMinute(value) {
  return Number.isInteger(value) && value >= 0 && value <= 1439;
}

// Карточка и статус должны учитывать ровно одни и те же визиты.
export function currentReports(reports, now) {
  if (!Array.isArray(reports) || !isMinute(now)) return [];

  const latest = new Map();
  for (const report of reports) {
    if (report === null || typeof report !== 'object' || Array.isArray(report)) continue;

    const { sourceId, at, status, verified } = report;
    if (verified !== true || typeof sourceId !== 'string') continue;
    if (status !== 'open' && status !== 'closed') continue;
    if (!isMinute(at) || at > now || now - at > WINDOW_MINUTES) continue;

    const id = sourceId.trim();
    if (!id) continue;

    const previous = latest.get(id);
    // При равном времени побеждает последняя допустимая запись в массиве.
    if (!previous || at >= previous.at) latest.set(id, { sourceId: id, at, status });
  }
  return [...latest.values()];
}

export function decide(reports, now) {
  const latest = currentReports(reports, now);
  let consensus;
  for (const { status } of latest) {
    if (consensus !== undefined && consensus !== status) return 'conflict';
    consensus = status;
  }
  return latest.length < 2 ? 'unknown' : consensus;
}
