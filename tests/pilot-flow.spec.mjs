import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const { PLAYWRIGHT_MODULE, PGLITE_PATH } = process.env;
const file = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('two independent pilot visitors share only redeemed, current pool reports', {
  skip: !PLAYWRIGHT_MODULE || !PGLITE_PATH, timeout: 30000,
}, async t => {
  const { PGlite } = await import(PGLITE_PATH);
  const { chromium } = await import(PLAYWRIGHT_MODULE);
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec('create role anon; create role authenticated; create role service_role;');
  await db.exec(await file('supabase/migrations/20261213000000_pilot.sql'));
  const issue = async () => (await db.query(
    `select pilot_private.issue_code('B', gen_random_uuid()) as code`)).rows[0].code;

  // Only transport is adapted: real browser modules and SQL under the anon role.
  let config = null, holdList = null;
  const server = createServer(async (req, res) => {
    try {
      const path = req.url;
      if (path === '/pilot-config.mjs') {
        res.setHeader('Content-Type', 'text/javascript');
        return res.end(`export const pilotConfig = ${JSON.stringify(config)};`);
      }
      if (/^\/(pilot\.html|pilot(-page)?\.mjs|trust\.mjs|style\.css|assets\/mark\.svg)$/.test(path)) {
        const types = { html: 'text/html', mjs: 'text/javascript', css: 'text/css', svg: 'image/svg+xml' };
        res.setHeader('Content-Type', `${types[path.split('.').at(-1)]}; charset=utf-8`);
        return res.end(await file(`web${path}`));
      }
      const list = path === '/rest/v1/rpc/pilot_list';
      if (list && holdList) await holdList;
      if ((!list && path !== '/rest/v1/rpc/pilot_submit') || req.method !== 'POST' ||
          !config || req.headers.apikey !== config.key) return res.writeHead(404).end();
      let body = '';
      for await (const chunk of req.setEncoding('utf8')) body += chunk;
      const { p_place_id, p_code, p_status, p_text } = JSON.parse(body);
      const result = await db.transaction(async tx => {
        await tx.exec('set local role anon');
        if (list) return (await tx.query('select * from public.pilot_list($1)', [p_place_id])).rows;
        return (await tx.query('select public.pilot_submit($1,$2,$3,$4) as ok',
          [p_place_id, p_code, p_status, p_text])).rows[0].ok;
      });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
    } catch {
      res.writeHead(500).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const a = await browser.newPage({ viewport: { width: 375, height: 800 } });
  const b = await browser.newPage();
  for (const page of [a, b]) {
    page.setDefaultTimeout(4000);
    await page.route('**/*', route => new URL(route.request().url()).origin === url
      ? route.continue() : route.abort());
  }
  await a.goto(`${url}/pilot.html`);
  await a.getByText('Пилот не подключён').waitFor();
  assert.equal(await a.locator('form').isVisible(), false);
  config = { url, key: 'sb_publishable_local' };
  await b.clock.install({ time: new Date(Date.now() - 5 * 60000) });
  await Promise.all([a.reload(), b.goto(`${url}/pilot.html`)]);
  const summary = (page, state, n) => page.locator(`#summary.${state}`).filter({ hasText: `Групп: ${n}` }).waitFor();
  const send = async (page, code, status, text = '') => {
    await page.locator('#code').fill(code);
    await page.locator('#status').selectOption(status);
    await page.locator('#review').fill(text);
    await page.locator('button[type=submit]').click();
  };
  await summary(a, 'unknown', 0);
  await summary(b, 'unknown', 0);
  const code = await issue();
  await send(a, code, 'open', 'Вода тёплая');
  await summary(a, 'unknown', 1);
  assert.equal(await a.locator('#code').inputValue(), '');
  await b.locator('#refresh').click();
  await b.getByText('Вода тёплая').waitFor();
  await send(b, code, 'closed');
  await b.getByText(/Не удалось подтвердить/).waitFor();
  await send(b, await issue(), 'open');
  await summary(b, 'open', 2);
  await a.locator('#refresh').click();
  await summary(a, 'open', 2);
  await send(a, await issue(), 'closed');
  await summary(a, 'conflict', 3);
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await a.locator('#place').selectOption('A');
  await summary(a, 'unknown', 0);
  assert.equal(await a.locator('#reports li').count(), 0);
  await db.exec(`update pilot_private.visits set observed_at = now() - interval '119 minutes 50 seconds'`);
  await b.locator('#refresh').click();
  await b.locator('#refresh:enabled').waitFor();
  await summary(b, 'conflict', 3);
  let release;
  holdList = new Promise(resolve => { release = resolve; });
  await b.locator('#refresh').click();
  await b.clock.fastForward(11000);
  assert.equal(await b.locator('#reports li').count(), 0);
  await db.exec(`update pilot_private.visits set observed_at = now() - interval '121 minutes'`);
  release();
  await summary(b, 'unknown', 0);
  assert.equal(await b.locator('#reports li').count(), 0);
});
