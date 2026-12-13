// Демо · данные условные. Один вызов на площадку, услугу и местный день.
const minute = n => Number.isInteger(n) && n >= 0 && n < 1440;
const within = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const validWeather = (tempC, rainPct) => within(tempC, -100, 60) && within(rainPct, 0, 100);

function recentWaits(waits, now) {
  const latest = new Map();
  for (const row of waits) {
    if (row?.verified !== true || typeof row.sourceId !== 'string') continue;
    const id = row.sourceId.trim();
    if (!id || !minute(row.at) || !within(now - row.at, 0, 15) || !within(row.minutes, 0, 240)) continue;
    if (!latest.has(id) || row.at >= latest.get(id).at) latest.set(id, row);
  }
  return Array.from(latest.values(), row => row.minutes).sort((a, b) => a - b);
}

function weatherIssue(weather, now) {
  if (!weather || typeof weather.source !== 'string' || !weather.source.trim()) return 'нет источника';
  if (!minute(weather.at)) return 'неверная минута обновления';
  if (weather.at > now) return 'обновление из будущего';
  if (now - weather.at > 60) return 'обновление старше часа';
  if (!validWeather(weather.tempC, weather.rainPct)) return 'неверная температура или вероятность осадков';
  return null;
}

export async function getConditions({ waits, now, weather } = {}) {
  if (!minute(now)) {
    return { waitMinutes: null, sampleCount: 0, weather: null,
      reasons: ['Очередь и погода: нет данных. Неверное время сценария.'] };
  }
  const samples = recentWaits(Array.isArray(waits) ? waits : [], now);
  const sampleCount = samples.length;
  const mid = Math.floor(sampleCount / 2);
  const waitMinutes = sampleCount < 2 ? null
    : Math.round((samples[mid] + samples[Math.floor((sampleCount - 1) / 2)]) / 2);
  const reasons = [];
  if (waitMinutes === null) {
    reasons.push('Очередь: нет данных. Нужны две разные группы за последние 15 минут.');
  } else {
    const size = waitMinutes < 10 ? 'Малая' : waitMinutes < 25 ? 'Средняя' : 'Большая';
    reasons.push(`${size} очередь по ожиданию: ${waitMinutes} мин. Групп за 15 минут: ${sampleCount}.`);
  }
  const issue = weatherIssue(weather, now);
  if (issue) reasons.push(`Погода: нет данных (${issue}).`);
  else reasons.push(weather.source.trim() === 'demo' ? 'Погода: демо · данные условные.'
    : 'Погода: прогноз, не подтверждение работы услуги.');
  return { waitMinutes, sampleCount, weather: issue ? null : { ...weather }, reasons };
}

// В отличие от сценарных минут здесь нужны календарная дата и зона площадки.
function localHourFormatter(zone) {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  });
  return instant => {
    const parts = Object.fromEntries(format.formatToParts(instant).map(p => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:00`;
  };
}

function arrivalHour(iso, localHour) {
  if (typeof iso !== 'string' || !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)?$/.test(iso)) return null;
  const date = iso.slice(0, 10);
  const day = Date.parse(`${date}T00:00Z`);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== date) return null;
  // Без смещения пользователь уже указал время объекта, не устройства.
  if (!/(Z|[+-]\d\d:\d\d)$/.test(iso)) return `${iso.slice(0, 13)}:00`;
  const instant = Date.parse(iso);
  return Number.isFinite(instant) ? localHour(instant) : null;
}

const unavailable = reason => ({ weather: null, reasons: [`Прогноз: нет данных. ${reason}`] });

function readForecast(data, zone, localHour, forecastFor) {
  const { hourly, hourly_units: units } = data ?? {};
  if (units?.temperature_2m !== '°C' || units.precipitation_probability !== '%' || units.time !== 'unixtime') {
    return unavailable('Не удалось проверить единицы измерения.');
  }
  const { time, temperature_2m: temps, precipitation_probability: rain } = hourly ?? {};
  if (![time, temps, rain].every(Array.isArray) || temps.length !== time.length || rain.length !== time.length) {
    return unavailable('Неполный почасовой ответ.');
  }
  // Не выбираем между двумя одинаковыми местными часами при переводе часов.
  const matches = [];
  time.forEach((seconds, i) => {
    if (Number.isSafeInteger(seconds) && localHour(seconds * 1000) === forecastFor) matches.push(i);
  });
  const [i] = matches;
  if (matches.length !== 1 || !validWeather(temps[i], rain[i])) {
    return unavailable('Нет однозначного прогноза на час приезда.');
  }
  return {
    weather: { tempC: temps[i], rainPct: rain[i], forecastFor, zone,
      fetchedAt: new Date().toISOString(), source: 'Open-Meteo' },
    reasons: ['Прогноз Open-Meteo на час приезда. Не подтверждает работу услуги.'],
  };
}

// Только явный вызов вне демо. Бесплатный API для некоммерческого использования.
export async function fetchForecast({ lat, lon, zone, arrivalISO, signal } = {}) {
  if (!within(lat, -90, 90) || !within(lon, -180, 180) || typeof zone !== 'string' || !zone.trim()) {
    return unavailable('Проверьте координаты и часовую зону площадки.');
  }
  let localHour;
  try {
    localHour = localHourFormatter(zone);
  } catch {
    return unavailable('Неизвестная часовая зона площадки.');
  }
  const forecastFor = arrivalHour(arrivalISO, localHour);
  if (!forecastFor) return unavailable('Неверная дата или время приезда.');
  const date = forecastFor.slice(0, 10);
  const params = new URLSearchParams({ latitude: lat, longitude: lon, timezone: zone,
    hourly: 'temperature_2m,precipitation_probability', temperature_unit: 'celsius',
    timeformat: 'unixtime', start_date: date, end_date: date });
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) return unavailable('Запрос отменён.');
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 5000);
  try {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, {
      signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    if (response.status === 429) return unavailable('Лимит запросов Open-Meteo (429).');
    if (!response.ok) return unavailable(`Сервис недоступен (HTTP ${response.status}).`);
    return readForecast(await response.json(), zone, localHour, forecastFor);
  } catch {
    if (signal?.aborted) return unavailable('Запрос отменён.');
    if (controller.signal.aborted) return unavailable('Истекло время ожидания.');
    return unavailable('Не удалось получить или прочитать ответ Open-Meteo.');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
