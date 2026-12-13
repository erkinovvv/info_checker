const WINDOW_MINUTES = 120;
const isMinute = value => Number.isInteger(value) && value >= 0 && value < 1440;

function currentVotes(reports, now) {
  if (!Array.isArray(reports) || !isMinute(now)) return [];

  const latest = new Map();
  for (const report of reports) {
    if (report?.verified !== true || typeof report.sourceId !== 'string') continue;
    const id = report.sourceId.trim();
    const { at, status } = report;
    if (!id || !isMinute(at) || at > now || now - at > WINDOW_MINUTES) continue;
    if (status !== 'open' && status !== 'closed') continue;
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

// Only unanimous groups qualify. This measures evidence, not the quality of the place.
function trustScore(count, secondAge, evidence) {
  const volume = 100 * Math.min(3, count) / 3;
  const freshness = 100 * (WINDOW_MINUTES - secondAge) / WINDOW_MINUTES;
  let weighted = 30 * volume + 25 * freshness + 10 * 100;
  let coverage = 30 + 25 + 10;
  for (const [metric, weight] of [[evidence?.photo, 20], [evidence?.integrity, 15]]) {
    if (!Number.isFinite(metric) || metric < 0 || metric > 100) continue;
    weighted += weight * metric;
    coverage += weight;
  }
  return { score: Math.round(weighted / coverage), coverage };
}

export function assess(reports, now, eta, evidence = {}) {
  // Scope reports to one place and service before calling. ETA can only expire known votes.
  const votes = currentVotes(reports, now).sort((a, b) => b.at - a.at);
  const current = consensus(votes);
  const count = votes.length;
  const validEta = isMinute(now) && isMinute(eta) && eta >= now;
  const remaining = validEta ? votes.filter(vote => eta - vote.at <= WINDOW_MINUTES) : [];
  const atArrival = consensus(remaining);
  const arrivalCount = remaining.length;
  const reasons = [`Сейчас разных групп: ${count}. Учитываем сообщения не старше ${WINDOW_MINUTES} мин.`];

  let score = null;
  if (current === 'unknown') {
    reasons.push('Для статуса и оценки нужны сообщения хотя бы двух групп.');
  } else {
    const secondAge = now - votes[1].at;
    reasons.push(`Возраст второго по свежести сообщения: ${secondAge} мин.`);
    if (current === 'conflict') {
      reasons.push('Сообщения расходятся. Даже если один голос устареет, рекомендовать поездку нельзя.');
    } else {
      const result = trustScore(count, secondAge, evidence);
      score = result.score;
      reasons.push(`Все группы сообщили «${current === 'open' ? 'открыт' : 'закрыт'}». Покрытие весов: ${result.coverage}/100.`);
    }
  }

  if (!validEta) {
    reasons.push('Проверьте время приезда: оно должно быть не раньше текущего времени и в пределах того же дня.');
  } else if (atArrival === 'unknown') {
    reasons.push(`К приезду данных не хватит. Групп со свежими сообщениями: ${arrivalCount} из необходимых двух.`);
  } else {
    reasons.push(`К приезду останутся свежими сообщения от ${arrivalCount} групп. Это проверка давности, а не прогноз.`);
  }
  return { current, atArrival, count, arrivalCount, score, reasons };
}
