// Real browser modules only; no interception, test doubles or generated neighbour modules.
// npm install --prefix /tmp/tripguard-browser playwright
// PLAYWRIGHT_MODULE=/tmp/tripguard-browser/node_modules/playwright/index.mjs node --test tests/flow.spec.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {access,readFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const names=['trust','visits','evidence','conditions','promise'],real={},missingFiles=[];
for(const name of names){
 try{await access(new URL(`../web/${name}.mjs`,import.meta.url));real[name]=await import(`../web/${name}.mjs`);}
 catch{missingFiles.push(name);}
}
const hasAssess=typeof real.trust?.assess==='function';
const hasVisits=typeof real.visits?.createDemoVisits==='function';
let chromium;
try{({chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright'));}catch{}
const out=process.env.PROOF_DIR || '/tmp/tripguard-proof';await mkdir(out,{recursive:true});
const source=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
test('preserves stage/action protocol, delegates algorithms and renders before background loading',()=>{
 for(const stage of ['start','compare','switch','saved','visit','proof'])assert.ok(source.includes(`'${stage}'`));
 for(const api of ['.assess(','.redeem(','.inspectPhoto(','.reviewRisk(','.evidenceMetrics(','.getConditions(','.lockPromise(','.transition('])assert.ok(source.includes(api),api);
 assert.ok(!source.includes('Date.now('));assert.ok(!source.includes('const fresh ='));
 assert.ok(source.indexOf('render(false);\nvoid Promise.all')>0);
});
test('actual assess: inclusive freshness, renewal and disagreement that expires by ETA', {skip:!hasAssess&&'Real trust v2 assess not supplied'},()=>{
 const rows=[{sourceId:'b1',at:575,status:'open',verified:true},{sourceId:'b2',at:595,status:'open',verified:true}];
 assert.equal(real.trust.assess(rows,600,660).atArrival,'open');
 assert.equal(real.trust.assess(rows,600,695).arrivalCount,2);
 assert.equal(real.trust.assess(rows,600,696).atArrival,'unknown');
 assert.equal(real.trust.assess(rows,600,700).arrivalCount,1);
 const renewed=[...rows,{sourceId:'b4',at:610,status:'open',verified:true}];
 assert.equal(real.trust.assess(renewed,610,700).atArrival,'open');
 assert.equal(real.trust.assess(renewed,610,700).arrivalCount,2);
 renewed[2].status='closed';assert.equal(real.trust.assess(renewed,610,700).current,'conflict');
 const disagree=[{sourceId:'x',at:490,status:'closed',verified:true},...rows];
 assert.equal(real.trust.assess(disagree,600,660).current,'conflict');
});
async function serve(){
 const server=spawn('python3',['-m','http.server','0','--bind','127.0.0.1','--directory','web'],{stdio:['ignore','pipe','pipe'],env:{...process.env,PYTHONUNBUFFERED:'1'}});
 const url=await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{const m=String(d).match(/port (\d+)/);if(m)resolve(`http://127.0.0.1:${m[1]}`);});server.on('error',reject);server.on('exit',code=>reject(new Error(`server ${code}`)));});
 return {server,url};
}
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal scroll');}
async function settled(page){await page.locator('[data-ready="settled"]').waitFor();}
async function click(page,action){await (action==='reset'?page.locator('#reset'):page.locator(`[data-action="${action}"]`)).click();if(action==='photo')await page.locator('[data-action="photo"]:not(:disabled)').waitFor();}
async function begin(page){await click(page,'compare');await page.locator('[data-stage="compare"]').waitFor();}
async function details(page){if(!await page.locator('#integrations').evaluate(e=>e.open))await page.locator('#integrations > summary').click();}
for(const width of [375,390,1280])test(`actual modules/UI ${width}px: comparison, available integrations, late and negative paths`,{skip:!chromium&&'Install Playwright (see header)'},async()=>{
 const {server,url}=await serve(),browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width,height:844},deviceScaleFactor:2});
 page.setDefaultTimeout(6000);
 const errors=[],consoleErrors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 const start=performance.now();
 try{
  await page.goto(url,{waitUntil:'domcontentloaded'});await page.locator('[data-stage="start"]').waitFor();
  // A click during background loading must not be reset when imports settle.
  await page.locator('[data-action="compare"]').focus();await page.keyboard.press('Enter');await settled(page);
  assert.equal(await page.locator('#app').getAttribute('data-stage'),'compare');await noOverflow(page);
  if(real.trust?.decide){assert.match(await page.locator('.cards .card').nth(0).innerText(),/Сообщили гости: Закрыт/);assert.match(await page.locator('.cards .card').nth(1).innerText(),/Сообщили гости: Открыт/);}
  if(!hasAssess){assert.match(await page.locator('.cards .card').nth(1).innerText(),/К приезду · проверка недоступна/);assert.ok(!(await page.locator('.cards').innerText()).includes('К приезду данных не хватит'));}
  if(width===390)await page.screenshot({path:`${out}/01-compare.png`,fullPage:true});
  // Available integrations are exercised even without trust v2 or visits.
  await details(page);
  assert.equal(await page.getByText('Узнать погоду к приезду').count(),1);
  assert.equal(await page.locator('.cards .card').last().getByText(/77\/100/).isVisible(),true);
  if(real.conditions){assert.match(await page.locator('.integration').innerText(),/Очередь B · 12 минут · 3 групп/);assert.match(await page.locator('.integration').innerText(),/24 °C/);}
  await click(page,'weather-off');assert.match(await page.locator('.integration').innerText(),/Погода · нет данных/);
  if(real.promise){
   await click(page,'terms');assert.match(await page.locator('.integration').innerText(),/условия сохранены/);
   assert.equal(await page.locator('[data-action="claim"]').count(),0);
   await click(page,'reserve');assert.match(await page.locator('.integration').innerText(),/бронь оформлена/);
   await click(page,'claim');assert.match(await page.locator('.integration').innerText(),/обращение подано/);
   await click(page,'approve');assert.match(await page.locator('.integration').innerText(),/обращение одобрено/);
   await click(page,'refund');assert.match(await page.locator('.integration').innerText(),/оплата возвращена/);
   assert.equal(await page.locator('[data-action="replace"]').count(),0);
  }
  if(real.evidence){
   if(width===375)await page.evaluate(()=>{window.createImageBitmap=undefined;});
   await page.locator('#advertised').setInputFiles(new URL('../web/assets/evidence/ridge0.webp',import.meta.url).pathname);
   await page.locator('#guest').setInputFiles(new URL('../web/assets/evidence/ridge1.webp',import.meta.url).pathname);
   await page.locator('#archive').setInputFiles(new URL('../web/assets/evidence/lanes0.webp',import.meta.url).pathname);
   await click(page,'photo');assert.match(await page.locator('#photo-result').innerText(),/похожи/);assert.match(await page.locator('#evidence-metrics').innerText(),/Качество фото: 100/);
   assert.equal(await page.locator('#guest').evaluate(el=>el.files.length),1);
   await click(page,'photo-example');
   await page.locator('#photo-result').getByText(/различаются/).waitFor();
   await click(page,'review-example');await click(page,'review');assert.match(await page.locator('#review-result').innerText(),/нужна проверка/);assert.match(await page.locator('#evidence-metrics').innerText(),/Целостность отзывов: 0/);
   await page.locator('#review-text').fill('Другой подробный учебный отзыв без совпадения с историей.');assert.match(await page.locator('#review-result').innerText(),/результат ещё не получен/);
   await click(page,'review');assert.match(await page.locator('#review-result').innerText(),/недостаточно данных/);
   await click(page,'review-example');assert.match(await page.locator('#review-result').innerText(),/результат ещё не получен/);
  }
  const fake={name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid image bytes')};
  await page.locator('#advertised').setInputFiles(fake);await page.locator('#guest').setInputFiles(fake);await click(page,'photo');
  assert.ok((await page.locator('#photo-result').innerText()).length>0);
  await page.locator('#review-text').fill('<img src=x onerror="window.bad=1">');await click(page,'review');assert.equal(await page.evaluate(()=>window.bad),undefined);
  await noOverflow(page);if(width===390)await page.locator('#integrations').screenshot({path:`${out}/03-details.png`});
  await click(page,'reset');await begin(page);
  if(hasAssess&&hasVisits){
   await click(page,'switch');if(width===390)await page.screenshot({path:`${out}/02-switch.png`,fullPage:true});
   await click(page,'save');await click(page,'share');
   const text=await page.locator('#share-text').inputValue();assert.match(text,/eta=660/);assert.ok(!text.endsWith('.'));
   await click(page,'after');await click(page,'uncertain');assert.match(await page.locator('#app').innerText(),/голос не создан/);
   await click(page,'confirm');assert.match(await page.locator('.proof-count').innerText(),/^3 /);
   await click(page,'confirm');assert.match(await page.locator('#duplicate-note').innerText(),/по-прежнему 3/);
   if(width===390)await page.screenshot({path:`${out}/03-proof.png`,fullPage:true});
   console.log(`REAL CORE DEMO ${width}px ${((performance.now()-start)/1000).toFixed(2)} seconds including extra checks; not human rehearsal`);
   await click(page,'reset');await begin(page);await click(page,'switch');await click(page,'save');await click(page,'after');await click(page,'closed');
   assert.match(await page.locator('#app').innerText(),/Данные расходятся/);await noOverflow(page);
   await click(page,'reset');await begin(page);
  }
  await click(page,'eta');assert.match(await page.locator('#app').innerText(),/11:40/);
  if(hasAssess)assert.match(await page.locator('#app').innerText(),/Сейчас открыт. К приезду данных не хватит/);
  if(!hasAssess){assert.match(await page.locator('#app').innerText(),/проверка к приезду/);await click(page,'switch');assert.match(await page.locator('h1').innerText(),/Замена не найдена/);await click(page,'compare');}
  await click(page,'recheck');assert.match(await page.locator('.context').innerText(),/10:10/);assert.equal(await page.locator('[data-action="recheck"]').count(),0);
  await details(page);if(real.conditions)assert.match(await page.locator('.integration').innerText(),/Очередь B · 29 минут · 2 групп/);
  await click(page,'switch');
  if(hasAssess){await click(page,'save');assert.equal(await page.locator('[data-action="after"]').count(),0);await click(page,'share');assert.match(await page.locator('#share-text').inputValue(),/eta=700/);}
  else {assert.equal(await page.locator('[data-action="save"]').count(),0);if(width===390)await page.screenshot({path:`${out}/02-switch-blocked.png`,fullPage:true});}
  // The disagreeing recheck must block a recommendation, not turn into closed.
  await click(page,'reset');await begin(page);await click(page,'eta');await page.locator('#recheck-status').selectOption('closed');await click(page,'recheck');
  if(real.trust?.decide||hasAssess)assert.match(await page.locator('.cards .card').nth(1).innerText(),/Данные расходятся/);
  await click(page,'switch');assert.equal(await page.locator('[data-action="save"]').count(),0);await noOverflow(page);
  await click(page,'eta');assert.equal(await page.locator('[data-action="save"]').count(),0);
  await click(page,'reset');await begin(page);assert.match(await page.locator('.context').innerText(),/10:00/);
  await details(page);if(real.conditions){assert.match(await page.locator('.integration').innerText(),/12 минут/);assert.match(await page.locator('.integration').innerText(),/24 °C/);}
  // URL transports only ETA, never a frozen outcome.
  await page.goto(`${url}/?eta=700#compare`);await settled(page);assert.match(await page.locator('#app').innerText(),/11:40/);
  assert.equal(await page.locator('[data-action="save"]').count(),0);await noOverflow(page);
  await click(page,'reset');await begin(page);assert.match(await page.locator('.trip-controls').innerText(),/11:00/);
  assert.deepEqual(errors,[]);
  assert.ok(consoleErrors.every(x=>/404|Failed to fetch dynamically imported module/.test(x)),JSON.stringify(consoleErrors));
  if(!missingFiles.length)assert.deepEqual(consoleErrors,[]);
  console.log(`ACTUAL ${width}px ${(performance.now()-start).toFixed(0)} ms; missing files ${missingFiles.join(',')||'none'}; assess=${hasAssess}; visits=${hasVisits}; resource errors=${consoleErrors.length}`);
 }finally{await browser.close();server.kill();}
});
test('real core visit scenario requires actual assess and redeem', {skip:!(hasAssess&&hasVisits)&&'trust v2 assess and/or visits not supplied; successful visit flow NOT verified'},()=>assert.ok(hasAssess&&hasVisits));


// These regressions run against the real modules and DOM, never substitute responses.
for (const width of [375,390,1280]) {
 test(`P0 negative recheck survives unrelated renders ${width}px`, {skip:!chromium&&'Install Playwright'}, async()=>{
  const {server,url}=await serve(), browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try {
   await page.goto(url);await settled(page);await begin(page);await click(page,'eta');
   await page.locator('#recheck-status').selectOption('closed');
   await details(page);await click(page,'conditions');
   const selected=await page.locator('#recheck-status').inputValue();
   // Each other asynchronous/synchronous render must preserve the same intention.
   await click(page,'photo');
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   await page.locator('#review-text').fill('Hovuz bugun yopiq');await click(page,'review');
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   await click(page,'weather-off');
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   // Exercise the actual forecast rejection and its finally-render (not a fake response).
   await page.context().setOffline(true);
   await click(page,'forecast');
   await page.locator('[data-action="forecast"]:not(:disabled)').waitFor();
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   assert.match(await page.locator('#forecast-result').innerText(),/нет данных|недоступен/);
   await page.context().setOffline(false);
   await click(page,'photo-example');
   await page.locator('#photo-result').getByText(/различаются/).waitFor();
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   await click(page,'switch');
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   await click(page,'compare');
   assert.equal(await page.locator('#recheck-status').inputValue(),'closed');
   await click(page,'recheck');
   if(width===390)await page.screenshot({path:`${out}/p0-negative-recheck.png`,fullPage:true});
   assert.equal(selected,'closed','conditions must not change the chosen negative answer');
   assert.match(await page.locator('.cards .card').last().innerText(),/Данные расходятся/);
   assert.match(await page.locator('.cards .card').last().innerText(),/Разных групп: 3/);
   assert.equal(await page.locator('[data-action="recheck"]').count(),0);
   await click(page,'switch');assert.equal(await page.locator('[data-action="save"]').count(),0);
   // Explicit reset starts another trip with the ordinary positive default.
   await click(page,'reset');await begin(page);await click(page,'eta');
   assert.equal(await page.locator('#recheck-status').inputValue(),'open');
   await details(page);await click(page,'conditions');
   assert.equal(await page.locator('#recheck-status').inputValue(),'open');
   await click(page,'recheck');await click(page,'switch');await click(page,'save');
   assert.equal(await page.locator('#app').getAttribute('data-stage'),'saved');
   // Invalid and missing DOM values fail closed rather than silently adding open.
   await click(page,'reset');await begin(page);await click(page,'eta');
   await page.locator('#recheck-status').evaluate(el=>{
    el.append(new Option('invalid','invalid'));el.value='invalid';
    el.dispatchEvent(new Event('change',{bubbles:true}));
   });
   await click(page,'recheck');
   assert.match(await page.locator('.context').innerText(),/10:00/);
   assert.match(await page.locator('.cards .card').last().innerText(),/Разных групп: 2/);
   assert.match(await page.locator('#app').innerText(),/Голос не создан/);
   await page.locator('#recheck-status').evaluate(el=>el.remove());
   await click(page,'recheck');
   assert.match(await page.locator('.context').innerText(),/10:00/);
   assert.equal(await page.locator('[data-action="recheck"]').count(),1);
   await noOverflow(page);assert.deepEqual(errors,[]);
  } finally {await browser.close();server.kill();}
 });
 test(`P0 typed review must not inflate score ${width}px`, {skip:!chromium&&'Install Playwright'}, async()=>{
  const {server,url}=await serve(), browser=await chromium.launch({headless:true});
  const page=await browser.newPage({viewport:{width,height:844}});
  try {
   await page.goto(url);await settled(page);await begin(page);await details(page);
   const score=()=>page.locator('.cards .card').last().innerText();
   assert.match(await score(),/77\/100/);
   await page.locator('#review-text').fill('а');await click(page,'review');
   if(width===390)await page.screenshot({path:`${out}/p0-one-letter.png`,fullPage:true});
   assert.match(await page.locator('#review-result').innerText(),/недостаточно данных/i);
   assert.match(await page.locator('#evidence-metrics').innerText(),/Целостность отзывов: нет данных/);
   assert.match(await score(),/77\/100/);
   await click(page,'review-example');await click(page,'review');
   assert.match(await page.locator('#review-result').innerText(),/нужна проверка/);
   assert.match(await score(),/62\/100/);
   await page.locator('#review-text').fill('Бассейн сегодня работал, вода чистая и места хватило всем детям.');
   assert.match(await score(),/77\/100/);
   await click(page,'review');assert.match(await score(),/77\/100/);
   await page.locator('#review-text').fill('а');
   assert.match(await page.locator('#review-result').innerText(),/результат ещё не получен/);
   assert.match(await score(),/77\/100/);
   await click(page,'review');assert.match(await score(),/77\/100/);await noOverflow(page);
  } finally {await browser.close();server.kill();}
 });
}
