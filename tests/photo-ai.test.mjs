import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('import and invalid input never download the runtime or weights', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('unexpected request'); });
  const { analyzeNewPhotos } = await import('../web/photo-ai.mjs');
  const bytes = await readFile(new URL('../web/assets/evidence/room.webp', import.meta.url));
  const guest = new File([bytes], 'room.webp');
  const oversized = Buffer.alloc(24);
  oversized.set([137,80,78,71,13,10,26,10]);
  oversized.writeUInt32BE(12000,16);
  oversized.writeUInt32BE(8000,20);
  for (const [advertised, reason] of [
    [null, /нет файла/],
    [new File([], 'empty.jpg'), /нет файла/],
    [new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'big.webp'), /8 МиБ/],
    [new File(['<svg/>'], 'fake.jpg', { type: 'image/jpeg' }), /PNG, JPEG/],
    [new File([oversized], 'large.png', { type: 'image/png' }), /мегапиксел/],
    [new File([bytes], 'wrong.png', { type: 'image/png' }), /PNG, JPEG/],
  ]) await assert.rejects(analyzeNewPhotos({ advertised, guest }), reason);
  assert.equal(fetch.mock.callCount(), 0);
});

// Explicit opt-in only: this test downloads the real model. See docs/photo-ai.md.
test('local Chromium: offline failure, retry, unseen pair and identical frames', {
  skip: process.env.PHOTO_AI_BROWSER !== '1',
}, async t => {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  await page.goto('http://127.0.0.1:8011/assets/evidence/angle.webp');
  await page.evaluate(async () => {
    const file = async name => new File([await (await fetch(`${name}.webp`)).blob()], 'private.webp');
    window.a = await file('angle');
    window.b = await file('room');
  });
  page.on('request', req => {
    if (/^https?:/.test(req.url())) requests.push([req.method(), req.url(), req.postData()]);
  });
  await page.evaluate(async () => {
    const { analyzeNewPhotos } = await import('/photo-ai.mjs');
    window.compare = guest => analyzeNewPhotos({ advertised: window.a, guest });
  });
  await assert.rejects(page.evaluate(() => window.compare(window.b.slice(0, 12))));
  assert.ok(requests.every(([, url]) => url.startsWith('http://127.0.0.1:8011/')));
  await page.context().setOffline(true);
  await assert.rejects(page.evaluate(() => window.compare(window.b)));
  await page.context().setOffline(false);
  const pair = await page.evaluate(() => window.compare(window.b));
  const count = requests.length;
  await page.context().setOffline(true);
  const self = await page.evaluate(() => window.compare(window.a));
  assert.deepEqual(Object.keys(pair), ['similarity']);
  assert.ok(pair.similarity >= -1 && pair.similarity < 1);
  assert.ok(Math.abs(self.similarity - 1) < 1e-6);
  assert.ok(requests.some(([, url]) => url.endsWith('vision_model_quantized.onnx')));
  assert.equal(requests.length, count);
  for (const [method, url, body] of requests) {
    assert.equal(method, 'GET');
    assert.equal(body, null);
    assert.ok(!url.includes('private.webp'));
  }
  t.diagnostic(`angle/room: ${pair.similarity}; angle/angle: ${self.similarity}`);
});
