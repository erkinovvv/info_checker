const isMinute = value => Number.isInteger(value) && value >= 0 && value < 1440;

export function decide(reports, now) {
  if (!Array.isArray(reports) || !isMinute(now)) return 'unknown';

  const latest = new Map();
  for (const report of reports) {
    if (report?.verified !== true || typeof report.sourceId !== 'string') continue;
    const id = report.sourceId.trim();
    const { at, status } = report;
    if (!id || !isMinute(at) || at > now || now - at > 120) continue;
    if (status !== 'open' && status !== 'closed') continue;
    if (!latest.has(id) || at >= latest.get(id).at) latest.set(id, report);
  }

  if (latest.size < 2) return 'unknown';
  const statuses = new Set(Array.from(latest.values(), report => report.status));
  return statuses.size === 1 ? statuses.values().next().value : 'conflict';
}
