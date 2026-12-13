import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const api = fileURLToPath(new URL('../server/visits/api.py', import.meta.url));
const request = { placeId: 'B', service: 'pool', status: 'open' };

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tripguard-'));
  const db = join(dir, 'test.sqlite');
  const args = [api, '--db', db];
  const servers = [];
  t.after(async () => {
    for (const server of servers) {
      if (server.exitCode !== null || server.signalCode !== null) continue;
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
    if (existsSync(db)) unlinkSync(db);
    rmdirSync(dir);
  });

  function issue(source = 'visit-1', service = 'pool') {
    const output = execFileSync('python3', [...args, 'issue', 'B', service, source], {
      encoding: 'utf8', stdio: 'pipe',
    });
    return JSON.parse(output).code;
  }

  async function serve() {
    const child = spawn('python3', [...args, 'serve', '--port', '0'], { stdio: ['ignore', 'pipe', 'inherit'] });
    servers.push(child);
    const lines = createInterface({ input: child.stdout });
    for await (const line of lines) return JSON.parse(line).url;
    throw new Error('Сервер не сообщил локальный адрес');
  }

  // Независимая проверка сохранённых данных, не через ответ HTTP.
  function sql(statement) {
    const program = `import json, sqlite3, sys
with sqlite3.connect(sys.argv[1]) as conn:
    print(json.dumps(conn.execute(sys.argv[2]).fetchall()))`;
    return JSON.parse(execFileSync('python3', ['-c', program, db, statement], { encoding: 'utf8' }));
  }

  return { issue, serve, sql };
}

async function post(url, data, path = '/redeem', contentType = 'application/json') {
  const response = await fetch(url + path, {
    method: 'POST', headers: { 'Content-Type': contentType },
    body: typeof data === 'string' ? data : JSON.stringify(data), signal: AbortSignal.timeout(8000),
  });
  const body = await response.json();
  assert.equal(body.ok, response.ok);
  if (!body.ok) {
    assert.equal(body.report, null);
    assert.ok(body.reason);
  }
  return { status: response.status, body };
}

test('Один код, два параллельных HTTP-запроса в разные процессы — одна запись в SQLite', async t => {
  const { issue, serve, sql } = fixture(t);
  const code = issue();
  const [one, two] = await Promise.all([serve(), serve()]);
  const replies = await Promise.all([
    post(one, { ...request, code }),
    post(two, { ...request, code, status: 'closed' }),
  ]);
  assert.deepEqual(replies.map(r => r.status).sort(), [201, 409]);
  const winner = replies.findIndex(r => r.status === 201);
  const { body } = replies[winner];
  assert.equal(body.report.status, winner === 0 ? 'open' : 'closed');
  assert.equal(body.report.sourceId, 'visit-1');
  assert.equal(body.report.verified, true);
  assert.equal(body.placeId, 'B');
  assert.equal(body.service, 'pool');
  assert.equal(body.timeZone, 'Asia/Tashkent');
  assert.ok(!JSON.stringify(body).includes(code));
  const saved = sql(`SELECT source_id, status, redeemed_at FROM visits
    JOIN reports ON visits.id = reports.visit_id`);
  assert.deepEqual(saved, [['visit-1', body.report.status, Date.parse(body.atUtc) / 1000]]);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: body.timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(body.atUtc));
  const local = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  assert.equal(body.localDate, `${local.year}-${local.month}-${local.day}`);
  assert.equal(body.report.at, Number(local.hour) * 60 + Number(local.minute));
  assert.equal((await post(await serve(), { ...request, code })).status, 409);
  assert.deepEqual(sql('SELECT count(*) FROM reports'), [[1]]);
});

test('Выдача только оператором; неверный объект, услуга, статус или поля клиента не тратят код', async t => {
  const { issue, serve, sql } = fixture(t);
  const url = await serve();
  const code = issue();
  assert.throws(() => issue(), /уже/i);
  const other = issue('visit-1', 'beach');
  assert.notEqual(code, other);
  assert.equal((await post(url, request, '/issue')).status, 404);
  for (const [changes, expected] of [
    [{ code: 'B-1100' }, 409],
    [{ placeId: 'A' }, 409], [{ service: 'beach' }, 409], [{ status: 'unknown' }, 400],
    [{ verified: true }, 400], [{ at: 660 }, 400], [{ sourceId: 'other' }, 400],
  ]) {
    assert.equal((await post(url, { ...request, code, ...changes })).status, expected);
  }
  assert.deepEqual(sql('SELECT redeemed_at FROM visits'), [[null], [null]]);
  assert.equal((await post(url, { ...request, code })).status, 201);
  assert.equal((await post(url, { ...request, service: 'beach', code: other })).status, 201);
});

test('Ошибки формата запроса не создают отчёты и не расходуют код', async t => {
  const { issue, serve, sql } = fixture(t);
  const code = issue();
  const url = await serve();
  const valid = { ...request, code };
  for (const body of [null, [valid], {}, '{"code":', { ...valid, code: 1 }, { ...valid, status: null }]) {
    assert.equal((await post(url, body)).status, 400);
  }
  assert.equal((await post(url, valid, '/redeem', 'text/plain')).status, 415);
  assert.deepEqual(sql('SELECT count(*) FROM reports'), [[0]]);
  assert.equal((await post(url, valid)).status, 201);
});

test('Истёкший код отклонён сервером, часы формы не продлевают срок', async t => {
  const { issue, serve, sql } = fixture(t);
  const code = issue();
  const url = await serve();
  assert.deepEqual(sql('SELECT expires_at - issued_at FROM visits'), [[900]]);
  sql('UPDATE visits SET issued_at = 1, expires_at = 901');
  assert.equal((await post(url, { ...request, code, at: 2 })).status, 400);
  assert.equal((await post(url, { ...request, code })).status, 409);
  assert.deepEqual(sql('SELECT redeemed_at FROM visits'), [[null]]);
  assert.deepEqual(sql('SELECT count(*) FROM reports'), [[0]]);

  const replacement = issue();
  assert.notEqual(replacement, code);
  assert.equal((await post(url, { ...request, code })).status, 409);
  assert.equal((await post(url, { ...request, code: replacement })).status, 201);
  sql('UPDATE visits SET issued_at = 1, expires_at = 901, redeemed_at = 300');
  assert.throws(() => issue(), /уже/i);
  assert.deepEqual(sql('SELECT count(*) FROM visits'), [[1]]);
  assert.deepEqual(sql('SELECT count(*) FROM reports'), [[1]]);
});

test('При отказе INSERT откатывается и погашение: код можно использовать после сбоя', async t => {
  const { issue, serve, sql } = fixture(t);
  const code = issue();
  const url = await serve();
  sql(`CREATE TRIGGER fail_once BEFORE INSERT ON reports WHEN NEW.status = 'closed'
    BEGIN SELECT RAISE(ABORT, 'test write failure'); END`);
  assert.equal((await post(url, { ...request, code, status: 'closed' })).status, 500);
  assert.deepEqual(sql('SELECT redeemed_at FROM visits'), [[null]]);
  assert.deepEqual(sql('SELECT count(*) FROM reports'), [[0]]);
  assert.equal((await post(url, { ...request, code })).status, 201);
  assert.deepEqual(sql('SELECT status FROM reports'), [['open']]);
});
