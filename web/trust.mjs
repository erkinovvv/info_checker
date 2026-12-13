const WINDOW_MINUTES = 120;
const isMinute = value => Number.isInteger(value) && value >= 0 && value < 1440;
const metric = value => Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;

function knownReports(reports, now) {
  if (!Array.isArray(reports) || !isMinute(now)) return [];

  const latest = new Map();
  for (const report of reports) {
    if (!report || typeof report !== 'object' || Array.isArray(report)) continue;
    if (report.verified !== true || typeof report.sourceId !== 'string') continue;
    const id = report.sourceId.trim();
    const { at, status } = report;
    if (!id || !isMinute(at) || at > now || now - at > WINDOW_MINUTES) continue;
    if (status !== 'open' && status !== 'closed') continue;
    // При равном времени побеждает последняя допустимая запись в массиве.
    if (!latest.has(id) || at >= latest.get(id).at) latest.set(id, report);
  }
  return [...latest.values()];
}

function consensus(rows) {
  if (rows.length < 2) return 'unknown';
  const first = rows[0].status;
  return rows.every(row => row.status === first) ? first : 'conflict';
}

export function decide(reports, now) {
  return consensus(knownReports(reports, now));
}

function secondNewest(rows) {
  let first = -1;
  let second = -1;
  for (const { at } of rows) {
    if (at >= first) {
      second = first;
      first = at;
    } else if (at > second) {
      second = at;
    }
  }
  return second;
}

const explanation = {
  open: 'Все группы сообщили об открытии.',
  closed: 'Все группы сообщили о закрытии.',
  conflict: 'Данные расходятся. Даже если спорный ответ устареет, поездку не рекомендуем.',
  unknown: 'Для вывода нужны хотя бы две разные группы.',
};

function scoreAgreed(count, age, evidence) {
  const photo = metric(evidence?.photo);
  const integrity = metric(evidence?.integrity);
  const volume = Math.min(100, count * 100 / 3);
  const freshness = 100 * (WINDOW_MINUTES - age) / WINDOW_MINUTES;
  const agreement = 100;
  const factors = [[30, volume], [25, freshness], [20, photo], [15, integrity], [10, agreement]];

  let weight = 0;
  let sum = 0;
  for (const [w, value] of factors) {
    if (value === null) continue;
    weight += w;
    sum += w * value;
  }
  return {
    score: Math.round(sum / weight),
    reason: `Покрытие весов: ${weight}/100. Фото: ${photo ?? 'нет данных'}. Целостность отзывов: ${integrity ?? 'нет данных'}.`,
  };
}

export function assess(reports, now, eta, evidence = {}) {
  const known = knownReports(reports, now);
  const count = known.length;
  const current = consensus(known);
  // Меняется только возраст уже известных сообщений, а не момент их получения.
  const validEta = isMinute(now) && isMinute(eta) && eta >= now;
  const remaining = validEta ? known.filter(row => eta - row.at <= WINDOW_MINUTES) : [];
  const arrivalCount = remaining.length;
  const atArrival = consensus(remaining);
  const reasons = [`Разных групп за последние ${WINDOW_MINUTES} мин.: ${count}. ${explanation[current]}`];
  if (!isMinute(now)) reasons.push('Неверное время проверки.');

  let score = null;
  const age = count >= 2 ? now - secondNewest(known) : null;
  if (age !== null) reasons.push(`Возраст второго по свежести сообщения: ${age} мин.`);
  else if (count === 1) reasons.push(`Возраст единственного сообщения: ${now - known[0].at} мин.`);

  if (current === 'open' || current === 'closed') {
    const quality = scoreAgreed(count, age, evidence);
    score = quality.score;
    reasons.push(quality.reason);
  } else {
    reasons.push('При нехватке групп или разногласии балл и покрытие весов не рассчитываются.');
  }

  if (!validEta) {
    reasons.push('Укажите время приезда в целых минутах того же дня, не раньше проверки.');
  } else if (arrivalCount < 2) {
    reasons.push(`К приезду данных не хватит. Свежих ответов: ${arrivalCount}. Запросите перепроверку.`);
  } else {
    reasons.push(`Групп со свежим ответом к приезду: ${arrivalCount}. Это проверка свежести, не прогноз.`);
  }
  return { current, atArrival, count, arrivalCount, score, reasons };
}
