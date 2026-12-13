import assert from 'node:assert/strict';
import test from 'node:test';
import { decide } from './trust.mjs';

function report(sourceId, at, status = 'open') {
  return { sourceId, at, status, verified: true };
}

const charvak = [report('a1', 562, 'closed'), report('a2', 590, 'closed')];
const chimgan = [report('b1', 575), report('b2', 595)];
const visit = report('b3', 660);
const disagreement = [report('x1', 580), report('x2', 590, 'closed')];

test('10:00: в Чарваке A бассейн закрыт, в Чимгане B открыт', () => {
  assert.equal(decide(charvak, 600), 'closed');
  assert.equal(decide(chimgan, 600), 'open');
});

test('11:00: Нодира подтверждает B; в 11:56 исходных данных уже недостаточно', () => {
  assert.equal(decide([...chimgan, visit], 660), 'open');
  assert.equal(decide(chimgan, 716), 'unknown');
  assert.equal(decide(chimgan, 600), 'open');
});

test('В 11:55 голос Нодиры решающий, в 11:56 повтор не заменяет вторую группу', () => {
  const afterVisit = [...chimgan, visit];
  assert.equal(decide(afterVisit, 715), 'open');
  assert.equal(decide(chimgan, 715), 'unknown');
  assert.equal(decide([...afterVisit, { ...visit }], 716), 'unknown');
});

test('Пустой массив, неверный тип и мусор не дают статуса', () => {
  for (const input of [[], null, undefined, {}, 'open', 42, new Set(chimgan)]) {
    assert.equal(decide(input, 600), 'unknown');
  }
  const junk = [null, undefined, false, 1, 'closed', [], {}, { verified: true }];
  assert.equal(decide(junk, 600), 'unknown');
  assert.equal(decide([...junk, ...chimgan], 600), 'open');
});

test('Без любого из четырёх обязательных полей запись не даёт второго голоса', () => {
  for (const field of ['sourceId', 'at', 'status', 'verified']) {
    const incomplete = { ...chimgan[1] };
    delete incomplete[field];
    assert.equal(decide([chimgan[0], incomplete], 600), 'unknown', `Нет поля ${field}`);
  }
});

test('now принимает только целые минуты одного дня, включая 0 и 1439', () => {
  for (const now of [null, undefined, '600', 600.5, -1, NaN, Infinity]) {
    assert.equal(decide(chimgan, now), 'unknown');
  }
  const start = [report('a', 0), report('b', 0)];
  const end = [report('a', 1439), report('b', 1439)];
  assert.equal(decide(start, 0), 'open');
  assert.equal(decide(end, 1439), 'open');
  assert.equal(decide(end, 1440), 'unknown');
  assert.equal(decide(start, null), 'unknown');
});

test('В 10:00 сообщение в 08:00 ещё учитывается, в 07:59 уже нет', () => {
  const second = report('b', 590);
  assert.equal(decide([report('a', 480), second], 600), 'open');
  assert.equal(decide([report('a', 479), second], 600), 'unknown');
});

test('Строки, дроби, время вне дня и будущее не учитываются', () => {
  for (const at of ['595', 595.5, NaN, 601, 1440]) {
    assert.equal(decide([chimgan[0], report('b', at)], 600), 'unknown');
  }
  for (const at of [null, -1]) {
    assert.equal(decide([report('a', 0), report('b', at)], 0), 'unknown');
  }
  assert.equal(decide([...chimgan, report('b1', 601, 'closed')], 600), 'open');
});

test('Повторное нажатие Нодиры не создаёт второй источник', () => {
  assert.equal(decide([visit, { ...visit }], 660), 'unknown');
  assert.equal(decide([...chimgan, visit, { ...visit }], 660), 'open');
});

test('ID должен быть непустой строкой; регистр и внутренние пробелы важны', () => {
  for (const id of [null, undefined, 2, {}, '', ' \t ', ' b1\t']) {
    assert.equal(decide([chimgan[0], report(id, 590)], 600), 'unknown');
  }
  assert.equal(decide([chimgan[0], report('B1', 590)], 600), 'open');
  assert.equal(decide([chimgan[0], report('b 1', 590)], 600), 'open');
});

test('Смена мнения заменяет предыдущий голос, а не создаёт конфликт с собой', () => {
  const correction = report(' b1 ', 599, 'closed');
  assert.equal(decide([chimgan[0], correction], 600), 'unknown');
  assert.equal(decide([...chimgan, correction], 600), 'conflict');
});

test('Более старое сообщение в конце массива не отменяет новое', () => {
  const old = report('b1', 550, 'closed');
  assert.equal(decide([...chimgan, old], 600), 'open');
  assert.equal(decide([old, chimgan[1], chimgan[0]], 600), 'open');
});

test('В одну минуту решает последняя допустимая запись в массиве', () => {
  const opposite = report('b1', 575, 'closed');
  assert.equal(decide([...chimgan, opposite], 600), 'conflict');
  assert.equal(decide([opposite, ...chimgan], 600), 'open');
});

test('Поздний неподтверждённый голос не вытесняет подтверждённый', () => {
  for (const verified of [false, 'true', 1, null, undefined]) {
    const update = { ...report('b1', 600, 'closed'), verified };
    assert.equal(decide([...chimgan, update], 600), 'open');
  }
});

test('Неверный статус не засчитывается и не заменяет допустимый', () => {
  for (const status of ['OPEN', ' open ', 'unknown', 'conflict', null, true]) {
    const invalid = report('b1', 600, status);
    assert.equal(decide([chimgan[1], invalid], 600), 'unknown');
    assert.equal(decide([...chimgan, invalid], 600), 'open');
  }
});

test('Конфликт 1:1 — ехать не советуем', () => {
  assert.equal(decide(disagreement, 600), 'conflict');
});

test('Конфликт 2:1 не решается большинством ни в одну сторону', () => {
  assert.equal(decide([...disagreement, report('x3', 595)], 600), 'conflict');
  assert.equal(decide([...disagreement, report('x3', 595, 'closed')], 600), 'conflict');
});

test('Два совпавших голоса в начале массива не отменяют возражение третьей группы', () => {
  assert.equal(decide([...chimgan, { ...visit, status: 'closed' }], 660), 'conflict');
  assert.equal(decide([...charvak, report('a3', 600)], 600), 'conflict');
});

test('Новый непроверенный голос не меняет ни один из четырёх результатов', () => {
  for (const reports of [[chimgan[0]], chimgan, charvak, disagreement]) {
    const before = decide(reports, 600);
    for (const status of ['open', 'closed']) {
      const extra = { ...report('extra', 600, status), verified: false };
      assert.equal(decide([...reports, extra], 600), before);
    }
  }
});

test('Можно передать замороженные записи и массив без сортировки на месте', () => {
  const reports = Object.freeze([
    Object.freeze(report(' b2 ', 595)),
    Object.freeze(report('b1', 575)),
  ]);
  assert.equal(decide(reports, 600), 'open');
});
