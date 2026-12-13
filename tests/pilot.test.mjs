import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const config = { url: 'https://pilot.example/', key: 'sb_publishable_test' };

test('pilot uses only the two RPCs, posts no caller-supplied identity or time', async t => {
  const { createPilot } = await import('../web/pilot.mjs');
  const pilot = createPilot(config);
  const report = { sourceId: crypto.randomUUID(), at: new Date().toISOString(), serverAt: new Date().toISOString(),
    status: 'open', verified: true, text: 'Тепло' };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.apikey, config.key);
    calls.push([String(url), JSON.parse(options.body)]);
    return Response.json(calls.length === 1 ? true : [{ ...report, other: 'omit' }]);
  });
  const code = crypto.randomUUID().replaceAll('-', '').slice(-16);
  await pilot.submit({ ...report, placeId: 'B', code });
  assert.deepEqual(await pilot.list('B'), [report]);
  assert.deepEqual(calls, [
    ['https://pilot.example/rest/v1/rpc/pilot_submit',
      { p_place_id: 'B', p_code: code, p_status: 'open', p_text: 'Тепло' }],
    ['https://pilot.example/rest/v1/rpc/pilot_list', { p_place_id: 'B' }],
  ]);
});

test('submit requires explicit server approval and list fails closed', async t => {
  const { createPilot } = await import('../web/pilot.mjs');
  assert.throws(() => createPilot({ ...config, key: 'sb_secret_test' }));
  const pilot = createPilot(config);
  let response;
  t.mock.method(globalThis, 'fetch', async () => response);
  for (response of [Response.json(false), Response.json({ ok: true }),
    Response.json(true, { status: 403 }), new Response(null, { status: 204 })]) {
    await assert.rejects(pilot.submit({ placeId: 'B', code: '0123456789abcdef', status: 'closed' }));
  }
  response = Response.json([{ verified: false }]);
  await assert.rejects(pilot.list('B'));
});

test('pilot migration: operator issuance, anon RPCs, expiry and one-time redemption',
  { skip: !process.env.PGLITE_PATH }, async t => {
    const { PGlite } = await import(process.env.PGLITE_PATH);
    const db = new PGlite();
    t.after(() => db.close());
    await db.exec(`create role anon; create role authenticated; create role service_role;
      alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;`);
    const migration = new URL('../supabase/migrations/20261213000000_pilot.sql', import.meta.url);
    await db.exec(await readFile(migration, 'utf8'));
    const rows = async (sql, args) => (await db.query(sql, args)).rows;
    const issue = async (group = crypto.randomUUID()) =>
      (await rows("select pilot_private.issue_code('B', $1) as code", [group]))[0].code;
    const group = crypto.randomUUID();
    const code = await issue(group);
    assert.match(code, /^[a-f0-9]{16}$/);
    await assert.rejects(issue(group));
    assert.ok(!JSON.stringify(await rows('select * from pilot_private.visits')).includes(code));
    const expired = await issue();
    await db.exec(`update pilot_private.visits set expires_at = now() - interval '1 second'`);
    const fresh = await issue(group);
    const second = await issue();
    assert.notEqual(fresh, code);
    await db.exec('set role anon');
    await assert.rejects(issue());
    await assert.rejects(rows('select * from pilot_private.visits'));
    const submit = async (value, place = 'B', status = 'open', text = '') =>
      (await rows('select public.pilot_submit($1,$2,$3,$4) as ok', [place, value, status, text]))[0].ok;
    const list = place => rows('select * from public.pilot_list($1)', [place]);
    for (const args of [[expired], [code], ['B-1100'], [fresh, 'A'], [fresh, 'B', 'unknown'],
      ...['x'.repeat(241), 'a@example.org', '+998 90 123 4567', fresh].map(text => [fresh, 'B', 'open', text])]) {
      assert.equal(await submit(...args), false);
    }
    assert.deepEqual(await list('B'), []);
    assert.equal(await submit(fresh, 'B', 'closed', '  Уборка  '), true);
    assert.equal(await submit(fresh), false);
    assert.equal(await submit(second), true);
    assert.deepEqual(await list('A'), []);
    const reports = await list('B');
    assert.equal(new Set(reports.map(r => r.sourceId)).size, 2);
    assert.equal(reports.length, 2);
    const closed = reports.find(r => r.status === 'closed');
    assert.ok(closed.serverAt >= closed.at && closed.serverAt <= new Date());
    assert.ok(Math.abs(Date.now() - Date.parse(closed.at)) < 10000);
    assert.deepEqual(closed, { sourceId: closed.sourceId, at: closed.at, serverAt: closed.serverAt,
      status: 'closed', verified: true, text: 'Уборка' });
    assert.ok(!JSON.stringify(reports).includes(fresh));
    await db.exec(`reset role;
      update pilot_private.visits set observed_at = now() - interval '121 minutes' where status = 'closed';
      update pilot_private.visits set observed_at = now() - interval '119 minutes' where status = 'open';
      set role anon`);
    assert.deepEqual((await list('B')).map(r => r.status), ['open']);
    await db.exec('reset role');
    await assert.rejects(issue(group));
    await db.exec(`update pilot_private.visits set observed_at = now() + interval '1 minute' where status = 'open';
      set role authenticated`);
    await assert.rejects(list('B'));
    await db.exec('set role anon');
    assert.deepEqual(await list('B'), []);
  });
