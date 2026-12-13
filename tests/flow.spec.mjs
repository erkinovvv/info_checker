// Browser acceptance without replacing any colleague module.
// npm install --prefix /tmp/tripguard-browser playwright
// PLAYWRIGHT_MODULE=/tmp/tripguard-browser/node_modules/playwright/index.mjs node --test tests/flow.spec.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {access,readFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
const names=['trust','visits','evidence','conditions','promise'];
const missing=[];
for(const name of names)try{await access(new URL(`../web/${name}.mjs`,import.meta.url));}catch{missing.push(name);}
let chromium;
try{({chromium}=await import(process.env.PLAYWRIGHT_MODULE || 'playwright'));}catch{}
const out=process.env.PROOF_DIR || '/tmp/tripguard-proof';
await mkdir(out,{recursive:true});
const source=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
test('preserves stage/action protocol and delegates all evidence algorithms',()=>{
 for(const stage of ['start','compare','switch','saved','visit','proof'])assert.ok(source.includes(`'${stage}'`));
 for(const api of ['.assess(','.redeem(','.inspectPhoto(','.reviewRisk(','.evidenceMetrics(','.getConditions(','.lockPromise(','.transition('])assert.ok(source.includes(api),api);
 assert.ok(!source.includes('Date.now('));assert.ok(!source.includes('const fresh ='));
});
async function serve(){
 const server=spawn('python3',['-m','http.server','0','--bind','127.0.0.1','--directory','web'],{stdio:['ignore','pipe','pipe'],env:{...process.env,PYTHONUNBUFFERED:'1'}});
 const url=await new Promise((resolve,reject)=>{server.stdout.on('data',d=>{const m=String(d).match(/port (\d+)/);if(m)resolve(`http://127.0.0.1:${m[1]}`);});server.on('error',reject);server.on('exit',code=>reject(new Error(`server ${code}`)));});
 return {server,url};
}
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal scroll');}
for(const width of [375,390,1280])test(`actual UI ${width}px: accessible fallback or complete real-module flow`,{skip:!chromium&&'Install Playwright (see header)'},async()=>{
 const {server,url}=await serve();const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width,height:844},deviceScaleFactor:2});
 const errors=[],consoleErrors=[];page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});
 const start=performance.now();
 try{
  await page.goto(url);await page.locator('[data-stage="start"]').waitFor();await noOverflow(page);
  await page.locator('[data-action="compare"]').focus();await page.keyboard.press('Enter');
  await page.locator('[data-stage="compare"]').waitFor();await noOverflow(page);
  if(missing.length){
   assert.ok((await page.locator('#app').innerText()).includes('Интеграции недоступны'));
   assert.equal(await page.getByText('Сохранить поездку',{exact:true}).count(),0);
   if(width===390)await page.screenshot({path:`${out}/01-compare-unavailable.png`,fullPage:true});
   await page.locator('[data-action="eta"]').click();assert.ok((await page.locator('#app').innerText()).includes('11:40'));
   await page.locator('#recheck-status').selectOption('closed');await page.locator('[data-action="recheck"]').click();
   assert.ok((await page.locator('.context').innerText()).includes('10:10'));
   assert.equal(await page.locator('[data-action="recheck"]').count(),0);
   await page.locator('[data-action="switch"]').click();assert.ok((await page.locator('h1').innerText()).includes('Замена не найдена'));
   if(width===390)await page.screenshot({path:`${out}/02-switch-blocked.png`,fullPage:true});
  }else{
   await page.locator('[data-action="switch"]').click();await page.locator('[data-action="save"]').click();
   await page.locator('[data-action="after"]').click();await page.locator('[data-action="uncertain"]').click();
   await page.locator('[data-action="confirm"]').click();assert.ok((await page.locator('.proof-count').innerText()).startsWith('3'));
   await page.locator('[data-action="confirm"]').click();assert.match(await page.locator('#duplicate-note').innerText(),/по-прежнему 3/);
   console.log(`REAL-MODULE DEMO ${width}px ${((performance.now()-start)/1000).toFixed(2)} seconds`);
   await page.locator('#reset').click();await page.locator('[data-action="compare"]').click();
   await page.locator('[data-action="eta"]').click();assert.ok((await page.locator('#app').innerText()).includes('Сейчас открыт. К приезду данных не хватит'));
   await page.locator('[data-action="recheck"]').click();await page.locator('[data-action="switch"]').click();await page.locator('[data-action="save"]').waitFor();
   assert.equal(await page.locator('[data-action="after"]').count(),0);
  }
  await noOverflow(page);
  await page.locator('#integrations > summary').click();
  await page.locator('[data-action="photo"]').click();assert.ok((await page.locator('#photo-result').innerText()).length>0);
  await page.locator('[data-action="weather-off"]').click();assert.match(await page.locator('.integration').innerText(),/Погода · нет данных/);
  await page.locator('#review-text').fill('<img src=x onerror="window.bad=1">');await page.locator('[data-action="review"]').click();
  assert.equal(await page.evaluate(()=>window.bad),undefined);
  if(width===390)await page.screenshot({path:`${out}/03-details-unavailable.png`,fullPage:true});
  await noOverflow(page);await page.locator('#reset').click();await page.locator('[data-stage="start"]').waitFor();
  await page.locator('[data-action="compare"]').click();assert.ok((await page.locator('.context').innerText()).includes('10:00'));
  assert.equal(await page.locator('[data-action="recheck"]').count(),0);
  assert.deepEqual(errors,[]);
  if(missing.length){assert.ok(consoleErrors.every(x=>/404|Failed to fetch dynamically imported module/.test(x)),JSON.stringify(consoleErrors));console.log(`FALLBACK ${width}px ${(performance.now()-start).toFixed(0)} ms; missing ${missing.join(',')}; console resource errors: ${consoleErrors.length}`);}
  else assert.deepEqual(consoleErrors,[]);
 }finally{await browser.close();server.kill();}
});
test('full integration gate: real modules available', {skip:missing.length?`Not supplied: ${missing.join(', ')}; success scenario NOT verified`:false},()=>{assert.equal(missing.length,0);});
