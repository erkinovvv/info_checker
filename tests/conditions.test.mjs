import test from 'node:test';
import assert from 'node:assert/strict';
import { getConditions, fetchForecast } from '../web/conditions.mjs';

const wait = (sourceId, at, minutes, verified = true) => ({ sourceId, at, minutes, verified });
const waits = [wait('a', 590, 5), wait('b', 595, 12), wait('c', 598, 45)];
const demo = { tempC: 24, rainPct: 15, at: 595, source: 'demo' };
const read = (rows, weather = null, now = 600) => getConditions({ waits: rows, now, weather });

// No test in this file may contact the forecast service.
test.beforeEach(t => { t.mock.method(globalThis, 'fetch', async () => { throw Error('offline'); }); });

test('импорт и демо работают без сети; выброс не сдвигает медиану', async () => {
  await import('../web/conditions.mjs?offline');
  const result = await read(waits, demo);
  assert.equal(result.waitMinutes, 12);
  assert.equal(result.sampleCount, 3);
  assert.deepEqual(result.weather, demo);
  assert.match(result.reasons.join(' '), /демо/i);
  assert.equal(fetch.mock.callCount(), 0);
});

test('15 минут включительно, 16 и будущее исключаются; чётная выборка', async () => {
  const result = await read([wait('a', 585, 5), wait('b', 584, 1), wait('c', 600, 12), wait('d', 601, 4)]);
  assert.equal(result.sampleCount, 2);
  assert.equal(result.waitMinutes, 9);
});

test('последняя валидная запись на группу, при равенстве побеждает последняя в массиве', async () => {
  const rows = [wait('a', 595, 4), wait('a', 595, 10), wait('a', 594, 8),
    wait('a', 599, null), wait('a', 600, 55, false), wait('b', 598, 20)];
  const before = structuredClone(rows);
  const result = await read(rows);
  assert.equal(result.waitMinutes, 15);
  assert.equal(result.sampleCount, 2);
  assert.deepEqual(rows, before);
});

test('нет данных не равно нулю; длина очереди не означает заполненность', async () => {
  for (const rows of [[], [wait('a', 600, 0)]]) {
    const result = await read(rows);
    assert.equal(result.waitMinutes, null);
    assert.equal(result.sampleCount, rows.length);
    assert.match(result.reasons.join(' '), /нет данных/i);
  }
  const zero = await read([wait('a', 599, 0), wait('b', 600, 0)]);
  assert.equal(zero.waitMinutes, 0);
  assert.doesNotMatch(zero.reasons.join(' '), /%/);
});

test('числа без приведения типов, только подтверждённые группы и допустимые минуты', async () => {
  const bad = [null, {}, wait('', 599, 1), wait(' ', 599, 0), wait(1, 600, 5),
    wait('a', 590, 1, 1), wait('b', 590.5, 3), wait('c', '599', 1),
    ...[null, '3', false, NaN, Infinity, -1, 241].map((n, i) => wait(`m${i}`, 600, n))];
  const result = await read([...bad, wait('x', 600, 240), wait('y', 590, 1.5)]);
  assert.equal(result.sampleCount, 2);
  assert.equal(result.waitMinutes, 121);
});

test('полночь: не берём вчерашние или несуществующие минуты', async () => {
  const rows = [wait('x', 1439, 1), wait('y', -1, 2), wait('z', 0, 0)];
  const now = await read(rows, { ...demo, at: 1439 }, 0);
  assert.equal(now.sampleCount, 1);
  assert.equal(now.weather, null);
  for (const time of [null, 1440, -1, 600.1, '600']) {
    const invalid = await read(waits, demo, time);
    assert.equal(invalid.sampleCount, 0);
    assert.equal(invalid.weather, null);
  }
});

test('60 минут включительно, нулевая вероятность, источник прогноза отдельно', async () => {
  const weather = { tempC: -4, at: 540, rainPct: 0, source: 'forecast' };
  const result = await read([], weather);
  assert.deepEqual(result.weather, weather);
  assert.match(result.reasons.join(' '), /прогноз/i);
  assert.equal(result.waitMinutes, null);
});

test('неверная или недоступная погода не обнуляет очередь и не обещает сухой день', async () => {
  for (const change of [{ at: 539 }, { at: 601 }, { at: 595.3 }, { at: null }, { source: ' ' },
    { tempC: 999 }, { tempC: NaN }, { tempC: null }, { rainPct: null }, { rainPct: -1 },
    { rainPct: '0' }, { rainPct: 101 }, null]) {
    const result = await read(waits, change && { ...demo, ...change });
    assert.equal(result.weather, null);
    assert.equal(result.waitMinutes, 12);
    assert.match(result.reasons.join(' '), /погод.*нет данных/i);
  }
});

const request = { lat: 41.55, lon: 70.02, zone: 'Asia/Tashkent', arrivalISO: '2026-12-14T00:40' };
const hourly = {
  time: ['2026-12-12T19:00Z', '2026-12-13T19:00Z'].map(s => Date.parse(s) / 1000),
  temperature_2m: [8, 21], precipitation_probability: [35, 0],
};
const units = { time: 'unixtime', temperature_2m: '°C', precipitation_probability: '%' };
const respond = (data, status = 200) => fetch.mock.mockImplementation(async () => Response.json(data, { status }));

test('Open-Meteo: дата и час площадки, не день устройства; время получения отдельно', async () => {
  respond({ hourly, hourly_units: units });
  for (const arrivalISO of [request.arrivalISO, '2026-12-13T19:40:00Z', '2026-12-14T00:40+05:00']) {
    const { weather, reasons } = await fetchForecast({ ...request, arrivalISO });
    assert.equal(weather.tempC, 21);
    assert.equal(weather.rainPct, 0);
    assert.equal(weather.forecastFor, '2026-12-14T00:00');
    assert.equal(weather.zone, request.zone);
    assert.ok(Number.isFinite(Date.parse(weather.fetchedAt)));
    assert.equal(weather.at, undefined);
    assert.match(reasons.join(' '), /прогноз/i);
    assert.match(weather.source, /Open-Meteo/);
    assert.equal((await read([], weather)).weather, null);
  }
  const url = new URL(fetch.mock.calls[0].arguments[0]);
  assert.equal(url.origin + url.pathname, 'https://api.open-meteo.com/v1/forecast');
  for (const [key, value] of Object.entries({ latitude: '41.55', longitude: '70.02',
    timezone: request.zone, hourly: 'temperature_2m,precipitation_probability', timeformat: 'unixtime' })) {
    assert.equal(url.searchParams.get(key), value);
  }
});

test('ошибки входа и отмена до запроса не отправляют координаты', async () => {
  for (const change of [{ lat: null }, { lon: 181 }, { zone: 'wrong' }, { zone: undefined },
    { arrivalISO: '2026-02-30T00:00' }, { arrivalISO: '11:40' }, { signal: AbortSignal.abort() }]) {
    assert.equal((await fetchForecast({ ...request, ...change })).weather, null);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('не подменяем отсутствующий час, неверные единицы и пустые значения', async () => {
  for (const payload of [{}, { hourly, hourly_units: { ...units, temperature_2m: '°F' } },
    { hourly, hourly_units: { ...units, precipitation_probability: 'mm' } },
    ...[{ time: [hourly.time[0]] }, { temperature_2m: [5, null] }, { precipitation_probability: [0, null] },
      { precipitation_probability: [0, 101] }].map(change => ({ hourly_units: units, hourly: { ...hourly, ...change } }))]) {
    respond(payload);
    assert.equal((await fetchForecast(request)).weather, null);
  }
});

test('сеть, 429 и 5xx: причина вместо фиктивной погоды, без повторов', async () => {
  assert.equal((await fetchForecast(request)).weather, null);
  for (const code of [429, 500, 503]) {
    respond({}, code);
    const result = await fetchForecast(request);
    assert.equal(result.weather, null);
    assert.match(result.reasons.join(' '), new RegExp(String(code)));
  }
  assert.equal(fetch.mock.callCount(), 4);
});

test('таймаут и внешняя отмена прерывают запрос', async t => {
  t.mock.method(globalThis, 'setTimeout', fn => { queueMicrotask(fn); return 1; });
  fetch.mock.mockImplementation((url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  assert.match((await fetchForecast(request)).reasons.join(' '), /время/i);
  const controller = new AbortController();
  const pending = fetchForecast({ ...request, signal: controller.signal });
  controller.abort();
  assert.match((await pending).reasons.join(' '), /отмен/i);
});

test('границы очереди по ожиданию: 9 / 10 / 24 / 25 минут', async () => {
  for (const [minutes, label] of [[9, 'Малая'], [10, 'Средняя'], [24, 'Средняя'], [25, 'Большая']]) {
    const result = await read([wait('a', 600, minutes), wait('b', 600, minutes)]);
    assert.ok(result.reasons.includes(`${label} очередь по ожиданию: ${minutes} мин. Групп за 15 минут: 2.`));
  }
});

test('два одинаковых местных часа при переводе часов не дают однозначной оценки', async () => {
  const time = ['2026-10-25T00:00Z', '2026-10-25T01:00Z'].map(s => Date.parse(s) / 1000);
  respond({ hourly: { ...hourly, time }, hourly_units: units });
  const result = await fetchForecast({ ...request, zone: 'Europe/Berlin', arrivalISO: '2026-10-25T02:10' });
  assert.equal(result.weather, null);
  assert.match(result.reasons.join(' '), /однозначного/);
});
