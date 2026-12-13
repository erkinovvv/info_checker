import assert from 'node:assert/strict';
import test from 'node:test';
import { assess, decide } from '../web/trust.mjs';
import { createDemoVisits } from '../web/visits.mjs';

const guest = (sourceId, at, status = 'open') => ({ sourceId, at, status, verified: true });
const A = [guest('a1', 562, 'closed'), guest('a2', 590, 'closed')];
const B = [guest('b1', 575), guest('b2', 595)];
const full = { photo: 100, integrity: 100 };

test('10:00 → 11:00: independent groups, Russian explanations and current-data scores', () => {
  for (const [reports, status, score, age] of [[A, 'closed', 72, 38], [B, 'open', 77, 25]]) {
    const { reasons, ...result } = assess(reports, 600, 660);
    assert.deepEqual(result, { current: status, atArrival: status, count: 2, arrivalCount: 2, score });
    assert.equal(decide(reports, 600), status);
    assert.ok(Array.isArray(reasons));
    assert.match(reasons.join(' '), /групп/i);
    assert.match(reasons.join(' '), new RegExp(`${age} мин`));
    assert.match(reasons.join(' '), /65\/100/);
  }
});

test('optional weights exclude missing values but include zero; round only the final score', () => {
  for (const [evidence, expected, coverage] of [
    [full, 85, 100],
    [{ photo: 100, integrity: 0 }, 70, 100],
    [{ photo: 0, integrity: 100 }, 65, 100],
    [{ integrity: 100 / 3 }, 68, 80],
    [{ photo: 0, integrity: null }, 59, 85],
    [{ integrity: 0 }, 62, 80],
    [{ photo: 0, integrity: 0 }, 50, 100],
    [{ photo: '100', integrity: NaN }, 77, 65],
    [{ photo: -1, integrity: 101, commission: 10000, total: 720000 }, 77, 65],
    [null, 77, 65],
  ]) {
    const { score, reasons } = assess(B, 600, 700, evidence);
    assert.equal(score, expected);
    assert.ok(reasons.join(' ').includes(`${coverage}/100`));
  }
  assert.equal(assess([guest('x', 590), guest('y', 600)], 600, 600).score, 81);
});

test('reasons distinguish unavailable evidence from a measured zero', () => {
  const result = assess(B, 600, 660, { photo: 0, integrity: NaN });
  assert.match(result.reasons.join(' '), /Фото: 0/);
  assert.match(result.reasons.join(' '), /Целостность отзывов: нет данных/);
});

test('fresh unanimous closure can score 100; group contribution saturates at three', () => {
  const reports = ['x', 'y', 'z'].map(id => guest(id, 600, 'closed'));
  assert.equal(assess(reports, 600, 660).score, 100);
  const result = assess([...reports, guest('w', 480, 'closed')], 600, 660, full);
  assert.equal(result.current, 'closed');
  assert.equal(result.score, 100);
  assert.equal(result.count, 4);
  assert.equal(result.arrivalCount, 3);
});

test('120 minutes inclusive, then unknown; boundaries of the demo day', () => {
  const reports = [guest('x', 0), guest('y', 120)];
  assert.equal(assess(reports, 120, 120).score, 46);
  assert.equal(assess(reports, 120, 121).atArrival, 'unknown');
  assert.equal(assess(reports, 121, 121, full).score, null);
  assert.equal(assess([guest('x', 1439), guest('y', 1439)], 1439, 1439).atArrival, 'open');
});

test('invalid reports, clock or group cannot establish an open status', () => {
  for (const rows of [null, [], {}, [null, undefined]]) {
    assert.equal(assess(rows, 600, 660).count, 0);
  }
  for (const now of [null, '600', 600.1, -1, 1440, NaN]) {
    const result = assess(B, now, 660);
    assert.equal(result.count, 0);
    assert.equal(result.arrivalCount, 0);
    assert.equal(result.score, null);
    assert.match(result.reasons.join(' '), /время проверки/i);
    assert.equal(decide(B, now), 'unknown');
  }
  for (const row of [
    guest(' ', 600), guest(1, 600), guest('x', 600, 'unknown'), guest('x', 600, null),
    guest('x', '600'), guest('x', 590.5), guest('x', 601), guest('x', 479),
    { ...B[1], verified: false }, { ...B[1], verified: 1 }, { ...B[1], verified: 'true' },
    B[0], guest(' b1 ', 600), null,
  ]) {
    const result = assess([B[0], row], 600, 660, full);
    assert.equal(result.count, 1);
    assert.equal(result.current, 'unknown');
    assert.equal(result.atArrival, 'unknown');
    assert.equal(result.score, null);
  }
  assert.equal(assess([guest('x', -1), guest('y', 0)], 0, 0).count, 1);
});

test('arrays and functions with report fields cannot contribute or overwrite a vote', () => {
  for (const invalid of [[], () => {}]) {
    Object.assign(invalid, B[1]);
    assert.equal(decide([B[0], invalid], 600), 'unknown');
    assert.equal(assess([B[0], invalid], 600, 660).arrivalCount, 1);
    Object.assign(invalid, guest('b1', 600, 'closed'));
    assert.deepEqual(assess([...B, invalid], 600, 660), assess(B, 600, 660));
  }
});

test('only outer whitespace is removed; a second click is not a second group', () => {
  const rows = [guest(' x ', 596), guest('x', 598), guest('x', 600)];
  assert.equal(assess(rows, 600, 660).count, 1);
  assert.equal(assess([...rows, guest('X', 596)], 600, 660).score, 83);
  assert.equal(assess([guest('x y', 600), guest('xy', 600)], 600, 660).count, 2);
});

test('latest valid report per trimmed ID wins, with ties settled by input order, without mutation', () => {
  const rows = Object.freeze([
    ...B, guest(' b1 ', 599, 'closed'), guest('b1', 580), guest('b1', 600, 'maybe'),
  ].map(Object.freeze));
  assert.equal(assess(rows, 600, 660).current, 'conflict');
  const result = assess([...rows, guest('b1', 599)], 600, 660);
  assert.equal(result.current, 'open');
  assert.equal(result.count, 2);
  assert.equal(result.score, 83);
});

test('ETA filters known reports only; b4 starts counting at 10:10, not at 10:00', () => {
  const rows = [...B, guest('b4', 610), guest('b3', 660)];
  for (const [eta, remaining] of [[695, 2], [696, 1], [700, 1], [715, 1], [716, 0]]) {
    const result = assess(rows, 600, eta);
    assert.equal(result.count, 2);
    assert.equal(result.current, 'open');
    assert.equal(result.arrivalCount, remaining);
    assert.equal(result.score, 77);
    assert.equal(result.atArrival, eta === 695 ? 'open' : 'unknown');
    if (eta > 695) assert.match(result.reasons.join(' '), /к приезду.*не хватит/i);
  }
  const updated = assess(rows, 610, 700);
  assert.equal(updated.count, 3);
  assert.equal(updated.arrivalCount, 2);
  assert.equal(updated.atArrival, 'open');
  assert.equal(updated.score, 95);
});

test('2:1 remains a current conflict even if the dissenting report expires before arrival', () => {
  for (const [at, eta, expected] of [[610, 700, 'conflict'], [565, 695, 'open']]) {
    const result = assess([...B, guest('b4', at, 'closed')], 610, eta, full);
    assert.equal(result.current, 'conflict');
    assert.equal(result.atArrival, expected);
    assert.equal(result.score, null);
    assert.match(result.reasons.join(' '), /расход|конфликт/i);
  }
});

test('invalid ETA explains missing arrival data without changing current status or score', () => {
  for (const eta of [599, 1440, 660.5, '660', null, undefined]) {
    const result = assess(B, 600, eta);
    assert.equal(result.current, 'open');
    assert.equal(result.score, 77);
    assert.equal(result.atArrival, 'unknown');
    assert.equal(result.arrivalCount, 0);
    assert.match(result.reasons.join(' '), /время приезда/i);
  }
});

test('demo visit: invalid attempts do not spend the code, repeat fails, reset allows closure', () => {
  const visits = createDemoVisits();
  const valid = { code: 'B-1100', placeId: 'B', at: 660, status: 'open' };
  for (const attempt of [
    null, {}, { ...valid, code: 'other', verified: true }, { ...valid, placeId: 'A' },
    Object.assign([], valid), Object.assign(() => {}, valid),
    { ...valid, status: 'unknown' }, { ...valid, at: 659 }, { ...valid, at: 661 }, { ...valid, at: '660' },
  ]) {
    const failure = visits.redeem(attempt);
    assert.equal(failure.ok, false);
    assert.equal(failure.report, null);
    assert.match(failure.reason, /[а-я]/i);
  }
  const result = visits.redeem({ ...valid, sourceId: 'other', verified: false });
  assert.equal(result.ok, true);
  assert.deepEqual(result.report, guest('b3', 660));
  assert.equal(assess([...B, result.report], 660, 660).count, 3);
  const repeat = visits.redeem(valid);
  assert.equal(repeat.ok, false);
  assert.equal(repeat.report, null);
  assert.match(repeat.reason, /[а-я]/i);
  assert.equal(visits.redeem({ ...valid, status: 'closed' }).ok, false);
  const reset = createDemoVisits().redeem({ ...valid, status: 'closed' });
  assert.deepEqual(reset.report, guest('b3', 660, 'closed'));
  assert.equal(assess([...B, reset.report], 660, 660).current, 'conflict');
});
