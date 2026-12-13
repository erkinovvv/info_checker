const WINDOW_MINUTES = 120;
const isMinute = value => Number.isInteger(value) && value >= 0 && value < 1440;
const metric = value => Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;

function currentVotes(reports, now) {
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

function consensus(votes) {
  if (votes.length < 2) return 'unknown';
  const first = votes[0].status;
  return votes.every(vote => vote.status === first) ? first : 'conflict';
}

export function decide(reports, now) {
  return consensus(currentVotes(reports, now));
}

// Different groups can have the same timestamp. No need to sort all the votes.
function secondNewestAt(votes) {
  let first = -1;
  let second = -1;
  for (const { at } of votes) {
    if (at >= first) {
      second = first;
      first = at;
    } else if (at > second) {
      second = at;
    }
  }
  return second;
}

// Only unanimous groups qualify. This measures evidence, not the quality of the place.
function trustScore(count, secondAge, evidence) {
  const volume = 100 * Math.min(3, count) / 3;
  const freshness = 100 * (WINDOW_MINUTES - secondAge) / WINDOW_MINUTES;
  let weighted = 30 * volume + 25 * freshness + 10 * 100;
  let coverage = 30 + 25 + 10;
  const photo = metric(evidence?.photo);
  const integrity = metric(evidence?.integrity);
  for (const [value, weight] of [[photo, 20], [integrity, 15]]) {
    if (value === null) continue;
    weighted += weight * value;
    coverage += weight;
  }
  return { score: Math.round(weighted / coverage), coverage, photo, integrity };
}

export function assess(reports, now, eta, evidence = {}) {
  // Scope reports to one place and service before calling. ETA can only expire known votes.
  const votes = currentVotes(reports, now);
  const current = consensus(votes);
  const count = votes.length;
  const validEta = isMinute(now) && isMinute(eta) && eta >= now;
  const remaining = validEta ? votes.filter(vote => eta - vote.at <= WINDOW_MINUTES) : [];
  const atArrival = consensus(remaining);
  const arrivalCount = remaining.length;
  const reasons = [`Сейчас разных групп: ${count}. Учитываем сообщения не старше ${WINDOW_MINUTES} мин.`];

  let score = null;
  if (current === 'unknown') {
    if (count === 1) reasons.push(`Возраст единственного сообщения: ${now - votes[0].at} мин.`);
    reasons.push('Для статуса и оценки нужны сообщения хотя бы двух групп.');
  } else {
    const secondAge = now - secondNewestAt(votes);
    reasons.push(`Возраст второго по свежести сообщения: ${secondAge} мин.`);
    if (current === 'conflict') {
      reasons.push('Сообщения расходятся. Даже если один голос устареет, рекомендовать поездку нельзя.');
    } else {
      const result = trustScore(count, secondAge, evidence);
      score = result.score;
      reasons.push(`Все группы сообщили «${current === 'open' ? 'открыт' : 'закрыт'}». Покрытие весов: ${result.coverage}/100.`);
      reasons.push(`Фото: ${result.photo ?? 'нет данных'}. Целостность отзывов: ${result.integrity ?? 'нет данных'}.`);
    }
  }

  if (!isMinute(now)) {
    reasons.push('Неверное время проверки. Укажите целую минуту текущего дня.');
  } else if (!validEta) {
    reasons.push('Проверьте время приезда: оно должно быть не раньше текущего времени и в пределах того же дня.');
  } else if (atArrival === 'unknown') {
    reasons.push(`К приезду данных не хватит. Групп со свежими сообщениями: ${arrivalCount} из необходимых двух.`);
  } else {
    reasons.push(`К приезду останутся свежими сообщения от ${arrivalCount} групп. Это проверка давности, а не прогноз.`);
  }
  return { current, atArrival, count, arrivalCount, score, reasons };
}
