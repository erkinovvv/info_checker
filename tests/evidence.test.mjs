import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { inspectPhoto, reviewRisk, evidenceMetrics } from '../web/evidence.mjs';

const text = 'Вода прохладная, но дорожки чистые. Детям хватило места!';
const entry = { id: 'n', sourceId: 'b3', placeId: 'B', at: 600, verified: true, text };
const other = { ...entry, id: 'm', sourceId: 'b2', at: 590, text: 'Отлично' };
const risk = (fields, history = [other]) => reviewRisk({ ...entry, ...fields }, history);
const burst = Array.from({ length: 4 }, (_, i) => ({ ...other, id: `r${i}`, sourceId: `s${i}`, at: 590 + i }));

test('RU: регистр, пробелы, пунктуация; не публикуем чужой текст', () => {
  const result = risk({}, [{ ...other, text: `  ${text.toUpperCase().replace(', ', ' —\n  ')}...` }]);
  assert.equal(result.level, 'review');
  assert.match(result.signals.join(), /текст/i);
  assert.doesNotMatch(result.signals.join(), /прохладная/i);
});

test('UZ: Unicode и варианты апострофов; без перевода по смыслу', () => {
  const uz = "Ｂugun bolalar bilan tog‘ga bordik, hovuz juda yaxshi edi";
  assert.equal(risk({ text: uz }, [{ ...other, text: "bugun bolalar bilan tog'ga bordik hovuz juda yaxshi edi" }]).level, 'review');
  assert.equal(risk({ text: uz }, [{ ...other, text }]).level, 'low');
});

test('порог после нормализации: 39 / 40; короткая похвала и негатив не флаги', () => {
  for (const t of ['жуда яхши', 'Ужасно!']) {
    assert.equal(risk({ text: t }, [{ ...other, text: t }]).level, 'low');
  }
  assert.equal(risk({text:'я'.repeat(39) + '…'}).level, 'unknown');
  const t = 'я'.repeat(40);
  assert.equal(risk({ text: t }, [{ ...other, text: t }]).level, 'review');
});

test('свой id, свой визит, чужой объект, будущее и неверное время не дают историю', () => {
  for (const patch of [{ id: 'n' }, { sourceId: 'b3' }, { placeId: 'A' }, { at: 601 }, { at: -1 }, { at: 599.5 }, { sourceId: '' }]) {
    const row = { ...other, text, photoHash: 'abc', ...patch };
    assert.equal(risk({ photoHash: 'abc' }, [row]).level, 'unknown');
    assert.equal(risk({ photoHash: 'abc' }, [row, other]).level, 'low');
  }
});

test('незаполненные хеши не совпадают, совпадение фото требует только проверки', () => {
  for (const photoHash of [undefined, null, '', '  ']) {
    assert.equal(risk({ photoHash }, [{ ...other, photoHash }]).level, 'low');
  }
  const result = risk({ photoHash: 'abc', text: '' }, [{ ...other, photoHash: 'abc' }]);
  assert.equal(result.level, 'review');
  assert.match(result.signals.join(), /фото/i);
});

test('пять посещений включая текущее за 10 минут включительно: не обвинение', () => {
  const result = risk({}, burst);
  assert.equal(result.level, 'unknown');
  assert.match(result.signals.join(), /всплеск/i);
  for (const patch of [{ at: 589 }, { at: 601 }, { sourceId: 's1' }, { placeId: 'A' }, { id: 'n' }]) {
    assert.equal(risk({}, [{ ...burst[0], ...patch }, ...burst.slice(1)]).level, 'low');
  }
  assert.equal(risk({}, [{ ...burst[0], text }, ...burst.slice(1)]).level, 'review');
});

test('нет истории, данных или проверки посещения; дубль важнее неопределённости', () => {
  for (const x of [null, {}, { ...entry, at: 1440 }, { ...entry, text: ' ! ' }]) assert.equal(reviewRisk(x, [other]).level, 'unknown');
  for (const history of [null, [], [null], '']) assert.equal(risk({}, history).level, 'unknown');
  assert.equal(reviewRisk(entry).level, 'unknown');
  const plain = risk({ verified: false });
  assert.equal(plain.level, 'unknown');
  assert.match(plain.signals.join(), /визит|посещен/i);
  const both = risk({ verified: false, photoHash: 'x' }, [{ ...other, text, photoHash: 'x' }]);
  assert.equal(both.level, 'review');
  assert.equal(both.signals.length, 3);
});

test('консервативная целостность: флаг даёт 0, отсутствие флагов оставляет null', () => {
  const risks = ['unknown', 'low', 'review', 'low'].map(level => ({ level }));
  assert.deepEqual(evidenceMetrics(), { photo: null, integrity: null });
  assert.deepEqual(evidenceMetrics(null, risks.slice(0, 1)), { photo: null, integrity: null });
  for (const [match, duplicate, photo] of [['similar', false, 100], ['different', false, 0], ['unknown', false, null], ['similar', true, null], ['different', null, null]]) {
    assert.deepEqual(evidenceMetrics({ match, duplicate }, risks), { photo, integrity: 0 });
  }
});

test('пустой, неподдерживаемый, слишком большой и повреждённый файл: безопасный ответ', async () => {
  for (const guest of [null, new Blob(), new Blob(['gif'], { type: 'image/gif' }),
    new Blob([new Uint8Array(8 * 1024 ** 2 + 1)], { type: 'image/png' }), new Blob(['broken'], { type: 'image/jpeg' })]) {
    const result = await inspectPhoto({ guest });
    assert.equal(result.match, 'unknown');
    assert.equal(result.duplicate, null);
    assert.ok(result.reasons.length && result.method);
  }
  assert.equal((await inspectPhoto()).match, 'unknown');
});

test('предрасчёт привязан к байтам учебных пар, а не именам', async () => {
  const { pairs } = await import('../web/assets/evidence/pairs.mjs');
  assert.ok(pairs.length >= 2);
  for (const pair of pairs) {
    for (const side of ['advertised', 'guest']) {
      const bytes = await readFile(new URL(`../web/assets/evidence/${pair[side].file}`, import.meta.url));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), pair[side].sha256);
    }
    assert.ok(pair.score >= -1 && pair.score <= 1);
  }
});

test('другая услуга и предыдущая версия визита не участвуют, более поздняя правка из будущего исключена', () => {
  const edit = { ...other, id: 'edit', text, at: 580 };
  assert.equal(risk({}, [other, edit]).level, 'low');
  assert.equal(risk({}, [edit, { ...other, at: 601 }]).level, 'review');
  assert.equal(risk({ service: 'pool' }, [{ ...edit, service: 'lift' }]).level, 'unknown');
});

test('ошибка чтения и граница размера до декодирования', async () => {
  class Unreadable extends Blob {
    slice() { throw new Error('read error'); }
  }
  const bytes = new Uint8Array(8 * 1024 ** 2);
  const atLimit = await inspectPhoto({ guest: new Unreadable([bytes]) });
  assert.match(atLimit.reasons.join(), /прочитать/);
  const above = await inspectPhoto({ guest: new Unreadable([bytes, 'x']) });
  assert.match(above.reasons.join(), /8 МиБ/);
});

test('одинаковая общая инструкция может дать ложный сигнал, не приговор', () => {
  const shared = 'Перед посещением бассейна необходимо принять душ и надеть шапочку';
  const result = risk({ text: shared }, [{ ...other, text: shared }]);
  assert.equal(result.level, 'review');
  assert.match(result.signals.join(), /ручная проверка/);
  assert.doesNotMatch(result.signals.join(), /фейк|обман|удал|блокир/i);
});


test('P0: бессодержательный ввод не даёт ни low, ни прироста доверия', () => {
  for (const text of ['', '   ', 'а', 'aaaaaaa', '123456', '!!!!!', '🔥🔥🔥']) {
    const result = risk({ text });
    assert.equal(result.level, 'unknown', JSON.stringify(text));
    assert.equal(evidenceMetrics(null, [result]).integrity, null);
  }
});

test('P0: отсутствие флагов не является положительным доказательством целостности', () => {
  for (const text of ['Бассейн закрыт', 'Hovuz bugun yopiq', 'Бассейн сегодня работал, вода чистая, очередь на вход заняла десять минут.']) {
    const result = risk({text, verified:false});
    assert.match(result.signals.join(), /Визит не подтверждён/);
    assert.equal(evidenceMetrics(null, [result]).integrity, null);
  }
  assert.equal(evidenceMetrics(null, [{level:'low'}]).integrity, null);
  assert.equal(evidenceMetrics(null, [risk({})]).integrity, null);
  assert.equal(risk({text:'Бассейн закрыт'}).level, 'low');
  assert.equal(risk({text:'Hovuz bugun yopiq'}).level, 'low');
  const duplicate = risk({verified:false}, [{...other, text}]);
  assert.equal(duplicate.level, 'review');
  assert.equal(evidenceMetrics(null, [duplicate]).integrity, 0);
});
