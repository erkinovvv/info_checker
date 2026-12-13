import assert from 'node:assert/strict';
import test from 'node:test';
import { decide } from '../web/trust.mjs';

const guest = (sourceId, at, status = 'open') => ({ sourceId, at, status, verified: true });

test('the two destinations and the third visitor produce the expected decisions', () => {
  assert.equal(decide([guest('a1', 562, 'closed'), guest('a2', 590, 'closed')], 600), 'closed');
  const b = [guest('b1', 575), guest('b2', 595)];
  assert.equal(decide(b, 600), 'open');
  assert.equal(decide([...b, guest('b3', 660)], 660), 'open');
  assert.equal(decide(b, 716), 'unknown');
});

test('two different guests are required, including the 120 minute boundary', () => {
  const one = guest('a', 590);
  assert.equal(decide([one, guest('b', 480)], 600), 'open');
  for (const invalid of [one, guest('b', 479), guest('b', 601), guest(' ', 560),
    { ...guest('b', 555), verified: false }, guest('b', 530, 'maybe'), null]) {
    assert.equal(decide([one, invalid], 600), 'unknown');
  }
});

test('latest valid report wins per group but a conflicting group blocks recommendations', () => {
  const rows = Object.freeze([guest('a', 595), guest('b', 590), guest('a', 562, 'closed')]);
  assert.equal(decide(rows, 600), 'open');
  assert.equal(decide([...rows, guest('c', 560, 'closed')], 600), 'conflict');
  assert.equal(decide([...rows, guest('b', 590, 'closed')], 600), 'conflict');
});
