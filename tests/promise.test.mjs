import test from 'node:test';
import assert from 'node:assert/strict';
import { lockPromise, transition } from '../web/promise.mjs';

const input = {
  placeId: 'B', service: 'pool', total: 720000, currency: 'UZS', at: 600,
  terms: { condition: 'Бассейн открыт', from: 660, to: 720, remedy: 'replace_or_refund' },
};
const step = (snapshot, type) => transition(snapshot, { type, note: 'Бассейн закрыт' });

test('снимок копирует условия, включая вложенные массивы, но не замораживает вход', () => {
  const terms = { ...input.terms, details: [{ service: 'pool' }] };
  const saved = lockPromise({ ...input, terms });
  assert.ok(saved.id);
  assert.notEqual(saved.id, lockPromise(input).id);
  assert.equal(saved.state, 'saved');
  assert.equal(saved.demo, true);
  terms.condition = 'Изменено';
  terms.details[0].service = 'other';
  assert.equal(saved.terms.condition, input.terms.condition);
  assert.equal(saved.terms.details[0].service, 'pool');
  assert.throws(() => { saved.terms.details[0].service = 'other'; }, TypeError);
  assert.throws(() => { saved.total = 1; }, TypeError);
});

test('нельзя сохранить неверную сумму, пустое условие или окно вне дня', () => {
  assert.equal(lockPromise({ ...input, total: 0 }).total, 0);
  for (const change of [{ total: -1 }, { total: 0.5 }, { total: '0' }, { total: null },
    { total: 2 ** 53 }, { currency: 'USD' }, { placeId: ' ' }, { service: '' }, { at: 1440 },
    { terms: null }, ...[{ from: 720 }, { from: 721 }, { from: 599 }, { to: 1440 }, { from: 660.2 },
      { condition: '  ' }, { remedy: '' }].map(term => ({ terms: { ...input.terms, ...term } }))]) {
    assert.throws(() => lockPromise({ ...input, ...change }), RangeError);
  }
});

test('претензия требует резерва и текста, а не означает одобрение', () => {
  const saved = lockPromise(input);
  assert.throws(() => step(saved, 'claim'), RangeError);
  const reserved = step(saved, 'reserve');
  for (const note of [undefined, null, '', '  ', 1]) {
    assert.throws(() => transition(reserved, { type: 'claim', note }), RangeError);
  }
  assert.equal(step(reserved, 'claim').state, 'disputed');
});

test('все состояния: только шесть разрешённых переходов, без изменения предыдущего снимка', () => {
  const saved = lockPromise(input);
  const reserved = step(saved, 'reserve');
  const disputed = step(reserved, 'claim');
  const approved = step(disputed, 'approve');
  const states = [saved, reserved, disputed, approved, step(disputed, 'reject'),
    step(approved, 'replace'), step(approved, 'refund')];
  const valid = new Map([['saved:reserve', 'reserved'], ['reserved:claim', 'disputed'],
    ['disputed:approve', 'approved'], ['disputed:reject', 'rejected'],
    ['approved:replace', 'replaced'], ['approved:refund', 'refunded']]);
  for (const snapshot of states) {
    const before = structuredClone(snapshot);
    for (const type of ['reserve', 'claim', 'approve', 'reject', 'replace', 'refund', 'constructor', 'other']) {
      const expected = valid.get(`${snapshot.state}:${type}`);
      if (!expected) assert.throws(() => step(snapshot, type), RangeError);
      else {
        const next = step(snapshot, type);
        assert.notEqual(next, snapshot);
        assert.equal(next.state, expected);
        assert.equal(next.id, saved.id);
        assert.equal(next.demo, true);
        for (const key of Object.keys(input)) assert.deepEqual(next[key], input[key]);
      }
      assert.deepEqual(snapshot, before);
    }
  }
});

test('после возврата нельзя повторить выплату или дать замену', () => {
  const refunded = ['reserve', 'claim', 'approve', 'refund'].reduce(step, lockPromise(input));
  assert.equal(refunded.state, 'refunded');
  for (const action of ['refund', 'replace']) assert.throws(() => step(refunded, action), RangeError);
  assert.throws(() => transition(null, { type: 'refund' }), RangeError);
  assert.throws(() => transition(lockPromise(input), null), RangeError);
});
