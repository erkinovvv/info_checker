import {comparePlaces} from './compare.mjs';

// One demo day, Asia/Tashkent. Never use the device clock for evidence.
const initialTrip = {service:'pool',now:600,eta:660,budget:1000000,currency:'UZS',adults:2,children:2,timeZone:'Asia/Tashkent'};
const initialPlaces = [
  {id:'A',name:'Чарвак A',total:850000,currency:'UZS',reports:[{sourceId:'a1',at:562,status:'closed',verified:true},{sourceId:'a2',at:590,status:'closed',verified:true}]},
  {id:'B',name:'Чимган B',total:720000,currency:'UZS',reports:[{sourceId:'b1',at:575,status:'open',verified:true},{sourceId:'b2',at:595,status:'open',verified:true}]}
];
const waits = [{sourceId:'w1',at:590,minutes:5,verified:true},{sourceId:'w2',at:595,minutes:12,verified:true},{sourceId:'w3',at:598,minutes:45,verified:true}];
const demoWeather = {tempC:24,rainPct:15,at:595,source:'demo'};
const modules = {}, missing = [];
// No replacement algorithms or mock modules: unavailable integrations fail closed.
await Promise.all(['trust','visits','evidence','conditions','promise'].map(async name => {
  try { modules[name] = await import(`./${name}.mjs`); } catch { missing.push(name); }
}));
const app = document.querySelector('#app');
const time = n => `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words = {open:'Открыт по данным гостей',closed:'Закрыт по данным гостей',conflict:'Данные расходятся',unknown:'Нет достаточных данных'};
const button = (action,label,kind='secondary') => `<button class="${kind}" data-action="${action}">${label}</button>`;
let state, epoch = 0;
function freshState() {
  return {trip:structuredClone(initialTrip),places:structuredClone(initialPlaces),stage:location.hash==='#compare'?'compare':'start',history:[],visits:modules.visits?.createDemoVisits?.(),redeemed:null,visitStatus:'open',visitNote:'',rechecked:false,photo:null,risk:[],conditions:null,weatherOff:false,details:false,snapshot:null,promiseNote:'',share:'',busy:false};
}
const unavailable = () => ({current:'unknown',atArrival:'unknown',count:null,arrivalCount:null,score:null,reasons:['Модуль доверия недоступен — нет данных.']});
function ranked() {
  let metrics = {photo:null,integrity:null};
  try { metrics = modules.evidence?.evidenceMetrics(state.photo,state.risk) ?? metrics; } catch { /* no invented evidence */ }
  return comparePlaces(state.places.map(p => {
    let assessment = unavailable();
    try { assessment = modules.trust?.assess(p.reports,state.trip.now,state.trip.eta,p.id==='B'?metrics:{}) ?? assessment; }
    catch { assessment.reasons=['Ошибка проверки доверия — нет данных.']; }
    return {...p,assessment,conditions:p.id==='B'?state.conditions:null};
  }),state.trip);
}
const candidate = () => ranked().find(p => p.id==='B');
const reasons = values => `<ul class="why">${(values || []).map(v=>`<li>${esc(v)}</li>`).join('')}</ul>`;
function card(id, detail=false) {
  const p=ranked().find(p=>p.id===id), a=p.assessment;
  const arrival = a.current==='open' && a.atArrival==='unknown' ? 'Сейчас открыт. К приезду данных не хватит' : `К приезду · ${words[a.atArrival] ?? 'нет данных'}`;
  return `<article class="card ${id==='A'?'selected':p.eligible?'alt':'neutral'}">${detail?'<img class="detail-art" src="assets/landscape.svg" alt="Иллюстрация, не фото объекта">':''}<div class="card-body"><div class="card-label">${id==='A'?'Ваш исходный выбор':p.eligible?'Вариант замены':'Проверяемый вариант'}</div><div class="place"><div><h2>${esc(p.name)}</h2><p class="area">Ташкентская область · условный объект</p></div><span class="letter">${id}</span></div><div class="promise">Заявлено: <strong>«Есть бассейн»</strong></div><div class="status ${esc(a.current)}">Сообщили гости: ${esc(words[a.current] ?? 'нет данных')}<small>Сейчас · ${time(state.trip.now)} · Разных групп: ${a.count==null?'нет данных':esc(a.count)}</small></div><ul class="reports" aria-label="Сигналы ${id}">${p.reports.map((r,i)=>`<li><span>Группа ${i+1} · ${r.status==='open'?'открыт':'закрыт'}</span><time>${time(r.at)}</time></li>`).join('')}</ul><p class="provenance">Verified Reviews · Live Status Updates · учебные визиты, не проверка сервером</p><div class="status ${esc(a.atArrival)}">${esc(arrival)}<small>${time(state.trip.eta)} · Разных групп: ${a.arrivalCount==null?'нет данных':esc(a.arrivalCount)}</small></div><strong>${p.total.toLocaleString('ru-RU')} сум</strong><p class="hint">Вся группа: 2 взрослых + 2 детей, со сборами</p><p class="hint">Trust Score · ${a.score==null?'нет данных':`${esc(a.score)}/100`} · доверие к данным, не качество отдыха</p><details><summary>Почему · ${p.eligible?'подходит':'не рекомендуем'}</summary>${reasons([...p.reasons,...(a.reasons||[])])}</details></div></article>`;
}
function chrome(step) {
  return `<div class="context"><span class="eyebrow">Демо · данные условные</span><span class="time">${time(state.trip.now)} · Ташкент</span></div>${missing.length?`<p class="notice" role="status">Интеграции недоступны: ${missing.map(esc).join(', ')}. Нет данных; рекомендации и соответствующие действия заблокированы.</p>`:''}<div class="steps" aria-label="Шаг ${step} из 4">${[1,2,3,4].map(i=>`<i class="${i<=step?'active':''}"></i>`).join('')}</div>`;
}
const caution='<p class="notice">Сигналы не гарантируют работу к приезду. 2 источника и 120 минут — гипотезы команды. Это не предсказание открытия.</p>';
function controls() {
  return `<div class="trip-controls">${button('eta',`К приезду · ${time(state.trip.eta)} ↔`)}<span>Бюджет · 1 000 000 сум</span></div>${state.trip.eta===700?`<div class="jump">Отдельный сценарий TripGuard: приезд в 11:40, не визит в 11:00. В 11:36 и 11:40 без b4 остаётся только b2.${!state.rechecked?`<p>Запрос симулирует 10:10 и новую группу b4.</p><label>Ответ новой группы <select id="recheck-status"><option value="open">Открыт</option><option value="closed">Закрыт — конфликт</option></select></label>${button('recheck','Запросить проверку · демо')}`:'<p>Перепроверка b4 уже добавлена однократно в 10:10.</p>'}</div>`:''}`;
}
function integrations() {
 const c=state.conditions;
 return `<details id="integrations" ${state.details?'open':''}><summary>Подробности: фото, отзывы, очередь, погода и условия</summary><section class="integration"><h3>Photo verification AI · проверка фото</h3><p>Локальные файлы не отправляются. Метод и ограничения сообщает модуль, это не обещание вызова AI.</p><label>Фото из объявления <input id="advertised" type="file" accept="image/*"></label><label>Фото гостя <input id="guest" type="file" accept="image/*"></label>${button('photo',state.busy?'Проверяем…':'Проверить два фото')}<div id="photo-result" role="status">${state.photo?`${esc(state.photo.method)} · ${esc(({similar:'похожи',different:'различаются',unknown:'нет данных'})[state.photo.match]??'нет данных')} · дубликат: ${state.photo.duplicate==null?'нет данных':state.photo.duplicate?'да':'нет'}${reasons(state.photo.reasons)}`:'Нет данных'}</div><h3>Fake-review detection · риск отзыва</h3><label>Текст отзыва <textarea id="review-text" maxlength="2000" placeholder="Не указывайте персональные данные"></textarea></label>${button('review','Проверить отзыв')}<div role="status">${state.risk.length?`${esc(({low:'низкий риск',review:'нужна проверка',unknown:'нет данных'})[state.risk.at(-1).level]??'нет данных')}${reasons(state.risk.at(-1).signals)}`:'Нет данных'}</div><h3>Crowd & Weather Meter</h3><p>Очередь B · ${c?.waitMinutes==null?'нет данных':esc(c.waitMinutes)+' минут'} · ${c?.sampleCount==null?'нет данных':esc(c.sampleCount)} групп</p><p>Погода · ${c?.weather?`${esc(c.weather.tempC)} °C, дождь ${esc(c.weather.rainPct)}% · ${time(c.weather.at)} · ${esc(c.weather.source)}`:'нет данных'}</p>${reasons(c?.reasons)}${button('conditions','Обновить условия · демо')}${button('weather-off','Отказ погоды · демо')}<h3>Booking with guarantee · условия, не реальная гарантия</h3><p>Сохранение не равно брони. Платежей и обязательств реального партнёра нет.</p>${button('terms','Условия · демо')}${state.snapshot?`<p>Снимок ${esc(state.snapshot.id)} · ${esc(({saved:'условия сохранены',reserved:'бронь · демо',claimed:'обращение · демо',approved:'одобрено · демо',rejected:'отклонено · демо',replaced:'замена · демо',refunded:'возврат · демо'})[state.snapshot.state]??state.snapshot.state)} · ${esc(state.snapshot.total)} ${esc(state.snapshot.currency)}</p>${button('reserve','Бронь · симуляция')}${button('claim','Сообщить о несоответствии · демо')}${button('approve','Ответ партнёра · симуляция')}`:''}<p role="status">${esc(state.promiseNote)}</p></section></details>`;
}
function render(focus=true) {
 const b=candidate(), s=state.stage; let html='';
 if(s==='start') html=`${chrome(1)}<div class="hero-grid"><section><span class="eyebrow">Сегодня · С детьми</span><h1>Что обязательно для вашей поездки?</h1><p class="lead">Проверим важное условие до выезда.</p><div class="quote">«Дети уже собрались.<br>Бассейн точно открыт?»<br><small>Нодира, мама двоих детей</small></div><label class="requirement"><input id="pool" type="checkbox" checked><span>Бассейн<small>Обязательное условие</small></span></label>${button('compare','Сравнить 2 варианта →','primary')}</section><div class="hero-visual"><img class="hero-art" src="assets/landscape.svg" alt="Условная иллюстрация гор и водоёма"><p class="caption">Иллюстрация · не доказательство состояния объекта</p></div></div>`;
 if(s==='compare') html=`${chrome(2)}<section class="intro"><span class="condition">Бассейн обязателен</span><h1>Бассейн открыт сегодня?</h1><p class="hint">Honest Comparison · по условию и конечной цене, без оплаты за выдачу</p><p>Чарвак A — ваш исходный выбор.</p></section>${controls()}<div class="cards">${card('A')}${card('B')}</div><div class="action-zone">${button('switch',b.eligible?'Найти план Б →':'Уточнить у площадки','primary')}${caution}</div>${integrations()}`;
 if(s==='switch') html=`${chrome(3)}<section class="intro"><span class="condition">Бассейн обязателен</span><h1>${b.eligible?'Есть план Б':'Замена не найдена'}</h1><p>${b.eligible?'Подходит по условию: две группы гостей сообщили, что бассейн открыт.':'У B нет согласованных подтверждений сейчас и к приезду. Мы не советуем его как замену.'}</p></section>${controls()}<div class="detail-layout">${card('B',true)}<section>${caution}${b.eligible?button('save','Сохранить поездку','primary'):'<h3>Уточните у площадки</h3><p>Контакты демо-объекта не заданы.</p>'+button('compare','Вернуться к сравнению','primary')}<p class="hint">Только решение в демо. Это не бронь.</p></section></div>${integrations()}`;
 if(s==='saved') html=`${chrome(3)}<section class="intro"><div class="large-check">✓</div><h1>Чимган сохранён</h1><p class="lead">Нодира выбрала запасной вариант по сообщениям гостей сейчас и к приезду.</p><p class="notice">Сохранено только в этой демо-сессии. Бронирования и оплаты нет.</p>${state.trip.eta===660&&!state.rechecked?`<div class="jump">Следующий шаг — после визита. Демо перенесёт часы в 11:00.</div>${button('after','После визита · демо →','primary')}`:`<p class="notice">Поздний ETA отделён от визита в 11:00. Для стандартного показа нажмите «Сбросить».</p>`}${button('share','Текст для семейного чата')}${state.share?`<label>Ничего не отправлено<textarea readonly id="share-text">${esc(state.share)}</textarea></label>`:''}${button('compare','Повторно открыть сравнение')}</section>${integrations()}`;
 if(s==='visit') html=`${chrome(4)}<section class="intro"><span class="eyebrow">После визита · скачок времени в демо</span><h1>Бассейн был открыт?</h1><p class="lead">Нодира уже в Чимгане. Добавим её сообщение для следующей семьи.</p><div class="jump">Время в демо: <strong>10:00 → 11:00</strong><br>Один визит группы — один источник.</div>${button('confirm','Да, бассейн открыт','primary')}${button('closed','Закрыт')}${button('uncertain','Не могу подтвердить')}<p class="hint">Код B-1100 — одноразовая учебная проверка, в реальности код проверяет сервер.</p><p role="status">${esc(state.visitNote)}</p></section>`;
 if(s==='proof') html=`${chrome(4)}<section class="intro"><span class="eyebrow">Глазами следующей семьи</span><h1>Теперь данных больше</h1><p>Ваш визит поможет следующей семье.</p></section><div class="detail-layout">${card('B')}<section><div class="proof-count">${esc(b.assessment.count)} <span>разных подтверждения</span></div><p>Не баллы: один источник на группу.</p><div class="inline-complete" role="status">${esc(state.visitNote)}</div>${button('confirm','Подтвердить повторно')}<p class="hint" id="duplicate-note">Повтор не добавит четвёртый источник.</p>${caution}${button('reset','Начать заново · 10:00','primary')}</section></div>`;
 app.dataset.stage=s;app.innerHTML=html;
 if(focus)app.focus({preventScroll:true});
}
async function conditions() {
 const token=epoch;
 try {
  const result=await modules.conditions?.getConditions({waits:structuredClone(waits),now:state.trip.now,weather:state.weatherOff?null:{...demoWeather}});
  if(token===epoch)state.conditions=result??null;
 } catch { if(token===epoch)state.conditions={waitMinutes:null,sampleCount:0,weather:null,reasons:['Условия недоступны — нет данных.']}; }
}
function reset(){epoch++;state=freshState();state.stage='start';render();window.scrollTo(0,0);}
document.querySelector('#reset').addEventListener('click',reset);
app.addEventListener('toggle',e=>{if(e.target.id==='integrations')state.details=e.target.open;},true);
app.addEventListener('change',e=>{if(e.target.id==='pool')app.querySelector('[data-action="compare"]').disabled=!e.target.checked;});
app.addEventListener('click',async e=>{
 const target=e.target.closest('[data-action]');if(!target)return;
 const action=target.dataset.action;
 if(action==='reset')return reset();
 if(action==='compare')state.stage='compare';
 if(action==='switch')state.stage='switch';
 if(action==='eta'){state.trip.eta=state.trip.eta===660?700:660;state.share='';}
 if(action==='recheck'&&!state.rechecked&&state.trip.eta===700){
  const status=app.querySelector('#recheck-status')?.value==='closed'?'closed':'open';
  state.trip.now=610;state.places.find(p=>p.id==='B').reports.push({sourceId:'b4',at:610,status,verified:true});state.rechecked=true;
 }
 if(action==='save'&&candidate().eligible){state.history.push({placeId:'B',at:state.trip.now,eta:state.trip.eta});state.stage='saved';}
 if(action==='after'&&state.trip.eta===660&&!state.rechecked){state.trip.now=660;state.stage='visit';}
 if(action==='uncertain'){state.visitNote='Нет уверенности — голос не создан. Можно уточнить или сбросить демо.';}
 if(action==='confirm'||action==='closed'){
  if(state.redeemed){state.visits?.redeem({code:'B-1100',placeId:'B',at:660,status:state.redeemed.report.status});const note=document.querySelector('#duplicate-note');if(note)note.textContent=`Уже учтено: по-прежнему ${candidate().assessment.count} разных подтверждения.`;return;}
  if(state.stage!=='visit')return;
  const result=state.visits?.redeem({code:'B-1100',placeId:'B',at:660,status:action==='closed'?'closed':'open'});
  if(result?.ok&&result.report){state.places.find(p=>p.id==='B').reports.push({...result.report});state.redeemed=result;state.visitNote=`Сообщение учтено в 11:00 · ${action==='closed'?'закрыт':'открыт'}`;state.stage='proof';}
  else state.visitNote=result?.reason??'Модуль визитов недоступен. Голос не создан.';
 }
 if(action==='photo'){
  const advertised=app.querySelector('#advertised')?.files[0],guest=app.querySelector('#guest')?.files[0],token=epoch;
  target.disabled=true;state.busy=true;
  try { const result=await modules.evidence?.inspectPhoto({advertised,guest,archive:[]});if(token!==epoch)return;state.photo=result??{match:'unknown',duplicate:null,method:'Нет данных',reasons:['Модуль фото недоступен.']}; }
  catch {if(token!==epoch)return;state.photo={match:'unknown',duplicate:null,method:'Нет данных',reasons:['Фото не удалось прочитать. Сравнение не заблокировано.']};}
  finally {if(token===epoch)state.busy=false;}
 }
 if(action==='review'){
  const text=app.querySelector('#review-text').value;
  try {state.risk=[modules.evidence?.reviewRisk({id:'demo-review',sourceId:'b2',placeId:'B',at:595,text,verified:true,photoHash:null},[])??{level:'unknown',signals:['Модуль отзывов недоступен.']}];}
  catch {state.risk=[{level:'unknown',signals:['Не удалось проверить отзыв — нет данных.']}];}
 }
 if(action==='conditions'||action==='weather-off'){if(action==='weather-off')state.weatherOff=true;const token=epoch;await conditions();if(token!==epoch)return;}
 if(action==='terms'){
  try {state.snapshot=modules.promise?.lockPromise({placeId:'B',service:state.trip.service,total:720000,currency:state.trip.currency,at:state.trip.now,terms:'Учебные условия: бассейн, вся группа, сборы включены. Реальной гарантии и оплаты нет.'})??null;state.promiseNote=state.snapshot?'Условия сохранены · демо':'Модуль условий недоступен.';}
  catch {state.promiseNote='Не удалось сохранить условия.';}
 }
 if(['reserve','claim','approve'].includes(action)){
  try {if(!state.snapshot)throw new RangeError();state.snapshot=modules.promise.transition(state.snapshot,{type:action,note:'Демо · смоделированный ответ, не реальный партнёр'});state.promiseNote='Состояние изменено только в симуляции. Реальных платежей нет.';}
  catch {state.promiseNote='Переход недоступен: сначала условия → бронь → обращение → ответ партнёра.';}
 }
 if(action==='share'){
  const url=new URL(location.href);url.hash='compare';url.search='';
  state.share=`Демо · данные условные. Обновлено ${time(state.trip.now)} Asia/Tashkent. Приезд ${time(state.trip.eta)}. Чимган B: ${words[candidate().assessment.current]}. Перепроверьте при открытии: ${url.href}. Это не бронь и не гарантия.`;
 }
 render();if(['compare','switch','save','after','confirm','closed'].includes(action))window.scrollTo(0,0);
});
window.addEventListener('hashchange',()=>{if(location.hash==='#compare'){state.stage='compare';render();}});
state=freshState();await conditions();render(false);
