import assert from 'node:assert/strict';
import test from 'node:test';
import { assess, decide } from '../web/trust.mjs';
import { createDemoVisits } from '../web/visits.mjs';

const report = (sourceId, at, status = 'open') => ({ sourceId, at, status, verified: true });
const a = [report('a1', 562, 'closed'), report('a2', 590, 'closed')];
const b = [report('b1', 575), report('b2', 595)];

test('В 10:00 Чарвак закрыт, Чимган открыт; к 11:00 у обоих остаётся по две группы', () => {
  for (const [reports, status, score] of [[a, 'closed', 72], [b, 'open', 77]]) {
    assert.equal(decide(reports, 600), status);
    const { reasons, ...result } = assess(reports, 600, 660);
    assert.deepEqual(result, {
      current: status, atArrival: status, count: 2, arrivalCount: 2, score,
    });
    assert.ok(reasons.length > 0 && reasons.every(reason => typeof reason === 'string' && /[а-я]/i.test(reason)));
  }
  const why = assess(b, 600, 660).reasons.join(' ');
  assert.match(why, /25 мин/);
  assert.match(why, /65\/100/);
  assert.match(why, /нет данных/i);
});

test('Возраст 120 минут включён, 121 минута исключена, в том числе на краях дня', () => {
  for (const now of [120, 600, 1439]) {
    const pair = [report('x', now - 120), report('y', now - 10)];
    assert.equal(decide(pair, now), 'open');
    assert.equal(assess(pair, now, now).score, 46);
    assert.equal(decide([report('x', now - 121), pair[1]], now), 'unknown');
  }
  assert.equal(assess([report('x', 0), report('y', 0)], 0, 120).atArrival, 'open');
});

test('Нет двух источников или неверное время проверки — нет статуса и балла', () => {
  for (const reports of [null, undefined, 'open', {}, [], [null], [b[0]], [b[0], b[0]]]) {
    const result = assess(reports, 600, 660, { photo: 100, integrity: 100 });
    assert.equal(result.current, 'unknown');
    assert.equal(result.atArrival, 'unknown');
    assert.equal(result.score, null);
    assert.match(result.reasons.join(' '), /групп/i);
  }
  for (const now of [null, -1, 1440, '600', NaN, 600.5]) {
    const result = assess(b, now, 660);
    assert.equal(decide(b, now), 'unknown');
    assert.equal(result.count, 0);
    assert.equal(result.arrivalCount, 0);
    assert.equal(result.score, null);
    assert.match(result.reasons.join(' '), /время проверки/i);
  }
});

test('Неверные и неподтверждённые записи не добавляют группу и не меняют её ответ', () => {
  const expected = assess(b, 600, 660);
  for (const id of ['b1', 'new']) {
    const other = report(id, 600, 'closed');
    for (const invalid of [
      null, 1, {}, Object.assign([], other), Object.assign(() => {}, other),
      { ...other, verified: 1 }, { ...other, verified: false },
      { ...other, sourceId: 12 }, { ...other, sourceId: ' \t ' },
      { ...other, status: 'unknown' }, { ...other, status: undefined },
      { ...other, at: 601 }, { ...other, at: 599.5 }, { ...other, at: '600' },
    ]) {
      assert.deepEqual(assess([...b, invalid], 600, 660), expected);
    }
  }
  assert.equal(decide([report('x', -1), report('y', 0)], 0), 'unknown');
});

test('Один визит — один ответ: trim по краям, регистр и внутренние пробелы значимы', () => {
  const rows = [report(' b1 ', 591), report('b1', 590), report('b1', 590)];
  assert.equal(assess(rows, 600, 660).count, 1);
  assert.equal(decide(rows, 600), 'unknown');
  assert.equal(assess([...rows, report('B1', 600), report('b 1', 600)], 600, 660).count, 3);
});

test('Побеждает поздний валидный ответ; при равенстве времени — последний в массиве', () => {
  const newer = report('b1', 596, 'closed');
  const rows = Object.freeze([newer, ...b].map(Object.freeze));
  assert.equal(decide(rows, 600), 'conflict');
  assert.deepEqual(assess(rows, 600, 700), assess([...rows].reverse(), 600, 700));
  const correction = report(' b1 ', 596);
  assert.equal(decide([...rows, correction], 600), 'open');
  assert.equal(decide([correction, ...rows], 600), 'conflict');
  assert.equal(assess([b[0], newer], 600, 660).count, 1);
});

test('Спор 1:1 или 2:1 не решается большинством, высокой оценкой фото или таймером', () => {
  const dissent = report('x', 480, 'closed');
  for (const reports of [[b[0], dissent], [...b, dissent], [dissent, ...b]]) {
    const result = assess(reports, 600, 600, { photo: 100, integrity: 100 });
    assert.equal(result.current, 'conflict');
    assert.equal(result.atArrival, 'conflict');
    assert.equal(result.score, null);
  }
  const later = assess([...b, dissent], 600, 601);
  assert.equal(later.current, 'conflict');
  assert.equal(later.atArrival, 'open');
  assert.equal(later.score, null);
  assert.match(later.reasons.join(' '), /не рекомендуем/i);
});

test('TripGuard: ETA не меняет оценку сейчас; второй источник теряется в 11:36', () => {
  for (const [eta, status, count] of [
    [695, 'open', 2], [696, 'unknown', 1], [700, 'unknown', 1],
    [715, 'unknown', 1], [716, 'unknown', 0],
  ]) {
    const result = assess(b, 600, eta);
    assert.equal(result.current, 'open');
    assert.equal(result.count, 2);
    assert.equal(result.score, 77);
    assert.equal(result.atArrival, status);
    assert.equal(result.arrivalCount, count);
    if (count < 2) assert.match(result.reasons.join(' '), /к приезду данных не хватит/i);
  }
});

test('Поездка в прошлое, за полночь или неточный ETA не отменяют текущий статус', () => {
  for (const eta of [599, 1440, null, '660', 660.5, NaN, undefined]) {
    const result = assess(b, 600, eta);
    assert.equal(result.current, 'open');
    assert.equal(result.score, 77);
    assert.equal(result.atArrival, 'unknown');
    assert.equal(result.arrivalCount, 0);
    assert.match(result.reasons.join(' '), /время приезда/i);
  }
});

test('Будущие b3 и b4 не помогают. В 10:10 учитываем только ответ b4 и старые группы', () => {
  for (const status of ['open', 'closed']) {
    const withRecheck = [...b, report('b4', 610, status), report('b3', 660)];
    assert.deepEqual(assess(withRecheck, 600, 700), assess(b, 600, 700));
    const result = assess(withRecheck, 610, 700);
    const expected = status === 'open' ? 'open' : 'conflict';
    assert.equal(result.count, 3);
    assert.equal(result.arrivalCount, 2);
    assert.equal(result.current, expected);
    assert.equal(result.atArrival, expected);
    assert.equal(result.score, status === 'open' ? 95 : null);
  }
});

test('Балл за данные, а не за открытие: три группы могут надёжно сообщить о закрытии', () => {
  const closed = ['x', 'y', 'z'].map(id => report(id, 600, 'closed'));
  const result = assess(closed, 600, 721);
  assert.equal(result.current, 'closed');
  assert.equal(result.atArrival, 'unknown');
  assert.equal(result.score, 100);
  assert.equal(assess([...closed, report('w', 600, 'closed')], 600, 600).score, 100);
});

test('Веса: ноль известен, пропуски и неверные метрики исключены, цена не участвует', () => {
  for (const [evidence, score, coverage] of [
    [null, 77, 65], [{ photo: null, integrity: null }, 77, 65],
    [{ photo: 100, integrity: 100 }, 85, 100],
    [{ photo: 100, integrity: 0 }, 70, 100], [{ photo: 0, integrity: 100 }, 65, 100],
    [{ integrity: 100 / 3 }, 68, 80],
    [{ photo: 0 }, 59, 85], [{ integrity: 0 }, 62, 80],
    [{ photo: 0, integrity: 0 }, 50, 100],
    [{ photo: -1, integrity: 101 }, 77, 65],
    [{ photo: '100', integrity: NaN, total: 720000, commission: 10000 }, 77, 65],
  ]) {
    const result = assess(b, 600, 660, evidence);
    assert.equal(result.score, score);
    assert.ok(result.reasons.join(' ').includes(`${coverage}/100`));
  }
  const missing = assess(b, 600, 660, { photo: 0, integrity: NaN });
  assert.match(missing.reasons.join(' '), /Фото: 0/);
  assert.match(missing.reasons.join(' '), /Целостность отзывов: нет данных/);
});

test('Округляется только итог, свежесть берётся у второй группы, не у второго клика', () => {
  const rows = [report('x', 596), report('y', 598), report('y', 600)];
  const result = assess(rows, 600, 660);
  assert.equal(result.score, 83);
  assert.match(result.reasons.join(' '), /4 мин/);
});

const request = { code: 'B-1100', placeId: 'B', at: 660, status: 'open' };

test('Ошибки формы не расходуют код. Группу и подтверждение задаёт не форма', () => {
  const visits = createDemoVisits();
  for (const input of [
    null, undefined, { verified: true }, { ...request, code: 'A-1100', verified: true },
    Object.assign([], request), Object.assign(() => {}, request),
    { ...request, placeId: 'A' }, { ...request, at: 659 }, { ...request, at: 661 },
    { ...request, at: '660' }, { ...request, status: 'unknown' },
  ]) {
    const { reason, ...result } = visits.redeem(input);
    assert.deepEqual(result, { ok: false, report: null });
    assert.match(reason, /[а-я]/i);
  }
  const result = visits.redeem({ ...request, sourceId: 'other', verified: false });
  assert.equal(result.ok, true);
  assert.deepEqual(result.report, report('b3', 660));
  assert.equal(typeof result.reason, 'string');
});

test('Подтверждение Нодиры даёт третью группу один раз, сброс начинает новое демо', () => {
  const visits = createDemoVisits();
  const first = visits.redeem(request);
  const second = visits.redeem({ ...request, status: 'closed' });
  assert.equal(second.ok, false);
  assert.equal(second.report, null);
  assert.match(second.reason, /уже/i);
  const rows = [...b, first.report];
  assert.equal(assess(rows, 660, 660).count, 3);
  assert.equal(assess([...rows, first.report], 660, 660).count, 3);
  assert.equal(decide(rows, 715), 'open');
  assert.equal(decide(rows, 716), 'unknown');

  const reset = createDemoVisits();
  const closed = reset.redeem({ ...request, status: 'closed' });
  assert.equal(closed.ok, true);
  assert.deepEqual(closed.report, report('b3', 660, 'closed'));
  assert.equal(assess([...b, closed.report], 660, 660).current, 'conflict');
  assert.equal(visits.redeem(request).ok, false);
});
