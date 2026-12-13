import {comparePlaces} from './compare.mjs';
import {initHome, icon} from './home.mjs';
import {pilotConfig} from './pilot-config.mjs';

// One demo day, Asia/Tashkent. Never use the device clock for evidence.
const initialTrip = {service:'pool',now:600,eta:660,budget:1000000,currency:'UZS',adults:2,children:2,timeZone:'Asia/Tashkent'};
const linkedEta = new URLSearchParams(location.search).get('eta');
const initialPlaces = [
  {id:'A',name:'Чарвак A',total:850000,currency:'UZS',reports:[{sourceId:'a1',at:562,status:'closed',verified:true},{sourceId:'a2',at:590,status:'closed',verified:true}]},
  {id:'B',name:'Чимган B',total:720000,currency:'UZS',reports:[{sourceId:'b1',at:575,status:'open',verified:true},{sourceId:'b2',at:595,status:'open',verified:true}]}
];
const waits = [{sourceId:'w1',at:590,minutes:5,verified:true},{sourceId:'w2',at:595,minutes:12,verified:true},{sourceId:'w3',at:598,minutes:45,verified:true}];
const demoReviewText = 'Бассейн был открыт, отдыхали всей семьёй, дети купались, место для спокойного выходного.';
const initialReviews = [{id:'review-b1',sourceId:'b1',placeId:'B',service:'pool',at:575,text:demoReviewText,verified:true,photoHash:null}];
const demoWeather = {tempC:24,rainPct:15,at:595,source:'demo'};
const modules = {}, missing = [];
// No replacement algorithms or mock modules: unavailable integrations fail closed.
let modulesLoaded = false;
const app = document.querySelector('#app');
const setStage = initHome(app, pilotConfig);
const time = n => `${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const words = {open:'Открыт',closed:'Закрыт',conflict:'Данные расходятся',unknown:'Нет достаточных данных'};
const button = (action,label,kind='secondary') => kind==='primary'
  ? `<button class="primary cta" data-action="${action}">${label.replace(/ →$/, '')}<span>${icon('ArrowRight')}</span></button>`
  : `<button class="${kind}" data-action="${action}">${label}</button>`;
const statusIcons = {open:'CircleCheck',closed:'CircleX',conflict:'CircleAlert',unknown:'CircleHelp'};
const stIcon = status => icon(statusIcons[status] ?? 'CircleHelp',18);
const stepNames = ['Условие','Сравнение','План Б','Визит'];
// Presentation only: where each counted report sits in the 120-minute window, now and at arrival.
function freshness(reports) {
  const {now,eta} = state.trip, start = now-120, end = Math.max(eta,now);
  const at = t => Math.min(100,Math.max(0,(t-start)/(end-start)*100)).toFixed(1);
  let shown = reports.filter(r => r?.verified===true && Number.isInteger(r.at) && now-r.at>=0 && now-r.at<=120);
  try { const current = modules.trust?.currentReports?.(reports,now); if(Array.isArray(current)) shown = current; } catch {}
  const expired = shown.filter(r => eta-r.at>120).length;
  return `<div class="fresh" role="img" aria-label="Шкала свежести: сообщений за 120 минут — ${shown.length}${expired?`, к приезду устареет — ${expired}`:''}">
    <div class="fresh-track">${eta>now?`<i class="fresh-old" style="width:${at(eta-120)}%"></i>`:''}${shown.map(r=>`<b class="fresh-dot ${r.status==='open'?'open':'closed'}${eta-r.at>120?' expired':''}" style="left:${at(r.at)}%"></b>`).join('')}<i class="fresh-now${at(now)>88?' end':''}" style="left:${at(now)}%"></i></div>
    <div class="fresh-scale"><span>2 часа назад</span><span>${eta>now?`приезд ${time(eta)}`:'сейчас'}</span></div>${expired?'<p class="fresh-note">Пустая точка — сообщение устареет к приезду.</p>':''}
  </div>`;
}
const etaSwitch = () => `<div class="segmented" role="group" aria-label="Время приезда"><span>Приезд</span>${[660,700].map(t=>`<button aria-pressed="${state.trip.eta===t}"${state.trip.eta===t?'':' data-action="eta"'}>${time(t)}</button>`).join('')}</div>`;
let state, epoch = 0, conditionRequest = 0;
function freshState() {
  return {trip:structuredClone(initialTrip),places:structuredClone(initialPlaces),stage:location.hash==='#compare'?'compare':'start',history:[],visits:modules.visits?.createDemoVisits?.(),redeemed:null,visitStatus:'open',recheckStatus:'open',recheckNote:'',visitNote:'',rechecked:false,photo:null,risk:[],reviewHistory:structuredClone(initialReviews),conditions:null,weatherOff:false,details:false,snapshot:null,promiseNote:'',share:'',busy:false};
}
const unavailable = reports => ({current:modules.trust?.decide?.(reports,state.trip.now) ?? 'unknown',atArrival:'unknown',arrivalChecked:false,count:null,arrivalCount:null,score:null,reasons:['Проверка к приезду ещё не подключена. Текущий статус не заменяет проверку на время приезда.']});
function evidenceMetrics() {
  try { return modules.evidence?.evidenceMetrics(state.photo,state.risk) ?? {photo:null,integrity:null}; }
  catch { return {photo:null,integrity:null}; }
}
function ranked() {
  const metrics=evidenceMetrics();
  return comparePlaces(state.places.map(p => {
    let assessment = unavailable(p.reports);
    try { const result=modules.trust?.assess(p.reports,state.trip.now,state.trip.eta,p.id==='B'?metrics:{});if(result)assessment={...result,arrivalChecked:true}; }
    catch { assessment={...unavailable(p.reports),reasons:['Ошибка проверки доверия — нет данных к приезду.']}; }
    return {...p,assessment,conditions:p.id==='B'?state.conditions:null};
  }),state.trip);
}
const candidate = () => ranked().find(p => p.id==='B');
const reasons = values => `<ul class="why">${(values || []).map(v=>`<li>${esc(v)}</li>`).join('')}</ul>`;
function card(id) {
  const p=ranked().find(p=>p.id===id), a=p.assessment;
  const arrival = !a.arrivalChecked ? 'К приезду · проверка недоступна'
   : a.current==='open' && a.atArrival==='unknown' ? 'Сейчас открыт. К приезду данных не хватит'
   : a.atArrival==='unknown' ? 'К приезду данных не хватит'
   : a.atArrival==='conflict' ? 'К приезду останется спор' : 'К приезду данные ещё свежие';
  return `<article class="card place-card ${id==='A'?'selected':p.eligible?'alt':'neutral'}">
   <div class="place">
    <img src="/images/${id==='A'?'garden':'pool'}.webp" alt="Иллюстрация, не фото объекта">
    <div class="card-label">${id==='A'?'Ваш исходный выбор':p.eligible?'Вариант замены':'Проверяемый вариант'}</div>
    <h2>${esc(p.name)}</h2>
   </div>
   <div class="card-body">
    <div class="promise">Заявлено: <strong>«Есть бассейн»</strong></div>
    <div class="status ${esc(a.current)}">${stIcon(a.current)}Сообщили гости: ${esc(words[a.current] ?? 'нет данных')}<small>Сейчас · ${time(state.trip.now)} · Разных групп: ${a.count??'нет данных'}</small></div>
    <ul class="reports" aria-label="Сигналы ${id}">${p.reports.map((r,i)=>`<li><span>${i+1} · ${r.status==='open'?'открыт':'закрыт'}</span><time>${time(r.at)}</time></li>`).join('')}</ul>
    ${freshness(p.reports)}<div class="status ${esc(a.atArrival)}">${stIcon(a.atArrival)}${esc(arrival)}<small>${time(state.trip.eta)} · Разных групп: ${a.arrivalCount??'нет данных'}</small></div>
    <strong>${p.total.toLocaleString('ru-RU')} сум</strong><p class="hint">Вся группа: 2 взрослых + 2 детей, со сборами</p>
    <div class="trust"><p class="hint">Доверие к данным · <strong>${a.score==null?'нет данных':`${esc(a.score)}/100`}</strong></p><div class="trust-bar" aria-hidden="true"><i style="width:${Number(a.score)||0}%"></i></div></div>
    <details><summary>Почему · ${p.eligible?'подходит':'не рекомендуем'}</summary>
     <p class="provenance">Оценка данных, не качества отдыха. Учебные визиты, не проверка сервером.</p>
     ${reasons([...p.reasons,...(a.reasons||[])])}
    </details>
   </div></article>`;
}
function chrome(step) {
  return `<div class="context"><span class="eyebrow">Демо · данные условные</span><span class="time">${time(state.trip.now)} · Ташкент</span></div>${missing.length?`<p class="notice" role="status">Не все проверки доступны: ${missing.map(name=>esc(({trust:'доверие к данным',visits:'одноразовые визиты',evidence:'фото и отзывы',conditions:'очередь и погода',promise:'учебные условия','trust.assess (v2)':'проверка к приезду'})[name]??'проверка данных')).join(', ')}. Без проверки к приезду не рекомендуем поездку.</p>`:''}<div class="steps" aria-label="Шаг ${step} из 4">${[1,2,3,4].map(i=>`<i class="${i<=step?'active':''}"><span>${stepNames[i-1]}</span></i>`).join('')}</div>`;
}
const caution='<p class="notice">Сигналы не гарантируют работу к приезду. 2 источника и 120 минут — гипотезы команды. Это не предсказание открытия.</p>';
function controls() {
  return `<div class="trip-controls">${etaSwitch()}<span>Бюджет · 1 000 000 сум</span></div>${state.trip.eta===700?`<div class="jump">Отдельный сценарий TripGuard: приезд в 11:40, не визит в 11:00. В 11:36 и 11:40 без новой проверки остаётся только одна группа.${!state.rechecked?`<p>Запрос симулирует 10:10 и ответ новой группы.</p><label>Ответ новой группы <select id="recheck-status"><option value="" ${state.recheckStatus===null?'selected':''}>Выберите ответ</option><option value="open" ${state.recheckStatus==='open'?'selected':''}>Открыт</option><option value="closed" ${state.recheckStatus==='closed'?'selected':''}>Закрыт — конфликт</option></select></label>${button('recheck','Запросить проверку · демо')}<p role="status">${esc(state.recheckNote)}</p>`:'<p>Новая группа уже ответила в 10:10. Повтор не добавит голос.</p>'}</div>`:''}`;
}
function promisePanel() {
 const snapshot=state.snapshot;
 if(!snapshot)return button('terms','Условия · демо');
 const labels={saved:'условия сохранены',reserved:'бронь · демо',disputed:'обращение · демо',approved:'одобрено · демо',rejected:'отклонено · демо',replaced:'замена · демо',refunded:'возврат · демо'};
 const actions={
  saved:button('reserve','Забронировать · демо'),
  reserved:button('claim','Сообщить о закрытом бассейне'),
  disputed:button('approve','Одобрить обращение')+button('reject','Отклонить обращение'),
  approved:button('replace','Выбрать замену')+button('refund','Вернуть оплату'),
 };
 return `<p>${esc(snapshot.terms.condition)} · ${time(snapshot.terms.from)}–${time(snapshot.terms.to)}
  · ${snapshot.total.toLocaleString('ru-RU')} сум</p>
  <strong>${labels[snapshot.state]}</strong>
  ${actions[snapshot.state]??button('new-terms','Начать другую симуляцию')}`;
}

function integrations() {
 const c=state.conditions,metrics=evidenceMetrics(),photo=state.photo,risk=state.risk.at(-1);
 return `<details id="integrations" ${state.details?'open':''}>
 <summary>Подробности: фото, отзывы, очередь, погода и условия</summary>
 <section class="integration">
  <h3>Сравнить фотографии · Чимган B</h3>
  <p>Фото остаются на устройстве. JPEG, PNG и WebP до 8 МБ и 24 мегапикселей.</p>
  <label>Фото из объявления <input id="advertised" type="file" accept="image/jpeg,image/png,image/webp"></label>
  <label>Фото гостя <input id="guest" type="file" accept="image/jpeg,image/png,image/webp"></label>
  <label>Архив для поиска повторов · необязательно<input id="archive" type="file" accept="image/jpeg,image/png,image/webp" multiple></label>
  ${button('photo','Найти повторы')}${button('photo-example','Проверить учебную пару')}
  <div id="photo-result" role="status">
   ${state.example?'<p>Учебные изображения: объявление и снимок гостя</p><div class="example-pair"><img src="/assets/evidence/ridge0.webp" alt="Объявление"><img src="/assets/evidence/lanes1.webp" alt="Снимок гостя"></div>':''}
   ${photo?`${esc(photo.method)} · ${({similar:'похожи',different:'различаются',unknown:'нет данных'})[photo.match]} · дубликат: ${photo.duplicate==null?'нет данных':photo.duplicate?'да':'нет'}${reasons(photo.reasons)}`:'Нет данных'}
  </div>
  <p class="hint">Для новых фото можно загрузить CLIP (около 100 МБ при первом запуске). Сравнение выполняется в браузере.</p>
  ${button('photo-ai','Загрузить AI и сравнить мои фото')}
  <p id="ai-result" role="status">${esc(state.aiResult)}</p>
  <h3>Риск поддельного отзыва</h3>
  <label>Текст отзыва <textarea id="review-text" maxlength="2000" placeholder="Не указывайте персональные данные">${esc(state.reviewText)}</textarea></label>
  ${button('review-example','Вставить учебный повтор')}${button('review','Проверить отзыв')}
  <p class="hint">Сравнение с одним учебным отзывом другой группы. Совпадение — повод проверить, не доказательство обмана.</p>
  <div id="review-result" role="status">${risk?`${({low:'низкий риск',review:'нужна проверка',unknown:'недостаточно данных'})[risk.level]}${reasons(risk.signals)}`:'Нет данных'}</div>
  <p id="evidence-metrics" class="hint">Качество фото: ${metrics.photo??'нет данных'}. Целостность отзывов: ${metrics.integrity??'нет данных'}. Это показатели доказательств, не вероятность правды.</p>
  <h3>Очередь и погода</h3>
  <p>Очередь B · ${c?.waitMinutes==null?'нет данных':c.waitMinutes+' минут'} · ${c?.sampleCount??'нет данных'} групп${[2,3,4].includes(c?.sampleCount)?'ы':''}</p>
  <p>Погода · ${c?.weather?`${c.weather.tempC} °C, дождь ${c.weather.rainPct}% · ${time(c.weather.at)} · демо`:'нет данных'}</p>
  ${reasons(c?.reasons)}${button('conditions','Обновить условия · демо')}${button('weather-off','Отказ погоды · демо')}
  <h3>Реальный прогноз для Чимгана</h3>
  <p class="hint">Если выехать сейчас, до приезда ${state.trip.eta-state.trip.now} мин. Прогноз на час прибытия по данным <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p>
  ${button('forecast','Узнать погоду к приезду')}
  <p id="forecast-result" role="status">${esc(state.forecast)}</p>
  <h3>Условия и учебное урегулирование</h3>
  <p>Симуляция для Чимгана B, не реальная бронь. Решение партнёра выбираете вы. Платежей нет.</p>
  ${promisePanel()}<p role="status">${esc(state.promiseNote)}</p>
 </section></details>`;
}
function render(focus=true) {
 const b=candidate(), s=state.stage; let html='';
 setStage(s);
 if(s==='compare') html=`${chrome(2)}<section class="intro"><span class="condition">Бассейн обязателен</span><h1>Бассейн открыт сегодня?</h1><p class="hint">Честное сравнение · полная цена, без оплаты за выдачу</p><p>Чарвак A — ваш исходный выбор.</p></section>${controls()}<div class="cards">${card('A')}${card('B')}</div><div class="action-zone">${button('switch',b.eligible?'Найти план Б →':'Уточнить у площадки','primary')}${caution}</div>${integrations()}`;
 if(s==='switch') html=`${chrome(3)}<section class="intro"><span class="condition">Бассейн обязателен</span><h1>${b.eligible?'Есть план Б':'Замена не найдена'}</h1><p>${b.eligible?'Подходит по условию: две группы гостей сообщили, что бассейн открыт.':esc(b.reasons.join(' '))}</p></section>${controls()}<div class="detail-layout">${card('B',true)}<section>${caution}${b.eligible?button('save','Сохранить поездку','primary'):'<h3>Уточните у площадки</h3><p>Контакты демо-объекта не заданы.</p>'+button('compare','Вернуться к сравнению','primary')}<p class="hint">Только решение в демо. Это не бронь.</p></section></div>${integrations()}`;
 if(s==='saved') html=`${chrome(3)}<section class="intro"><div class="large-check">✓</div><h1>Чимган сохранён</h1><p class="lead">Нодира выбрала запасной вариант по сообщениям гостей сейчас и к приезду.</p><p class="notice">Сохранено только в этой демо-сессии. Бронирования и оплаты нет.</p>${state.trip.eta===660&&!state.rechecked?`<div class="jump">Следующий шаг — после визита. Демо перенесёт часы в 11:00.</div>${button('after','После визита · демо →','primary')}`:`<p class="notice">Поздний ETA отделён от визита в 11:00. Для стандартного показа нажмите «Сбросить».</p>`}${button('share','Текст для семейного чата')}${state.share?`<label>Ничего не отправлено<textarea readonly id="share-text">${esc(state.share)}</textarea></label>${button('copy','Скопировать текст')}${navigator.share?button('send','Отправить в чат…'):''}<p role="status" id="copy-note">${esc(state.copyNote)}</p>`:''}${button('compare','Повторно открыть сравнение')}</section>${integrations()}`;
 if(s==='visit') html=`${chrome(4)}<section class="intro"><span class="eyebrow">После визита · скачок времени в демо</span><h1>Бассейн был открыт?</h1><p class="lead">Нодира уже в Чимгане. Добавим её сообщение для следующей семьи.</p><div class="jump">Время в демо: <strong>10:00 → 11:00</strong><br>Один визит группы — один источник.</div>${button('confirm','Да, бассейн открыт','primary')}${button('closed','Закрыт')}${button('uncertain','Не могу подтвердить')}<p class="hint">Код B-1100 — одноразовая учебная проверка, в реальности код проверяет сервер.</p><p role="status">${esc(state.visitNote)}</p></section>`;
 if(s==='proof') html=`${chrome(4)}<section class="intro"><span class="eyebrow">Глазами следующей семьи</span><h1>Теперь данных больше</h1><p>Ваш визит поможет следующей семье.</p></section><div class="detail-layout">${card('B')}<section><div class="proof-count">${esc(b.assessment.count)} <span>разных подтверждения</span></div><p>Не баллы: один источник на группу.</p><div class="inline-complete" role="status">${esc(state.visitNote)}</div>${button('confirm','Подтвердить повторно')}<p class="hint" id="duplicate-note">Повтор не добавит четвёртый источник.</p>${caution}${button('reset','Начать заново · 10:00','primary')}</section></div>`;
 // Keep the native file inputs (including their private file handles) across a re-render.
 const inputs=Array.from(app.querySelectorAll('input[type=file]'));
 app.dataset.stage=s;app.dataset.ready=modulesLoaded?'settled':'loading';
 if(s!=='start')app.innerHTML=html;
 for(const input of inputs)app.querySelector(`#${input.id}`)?.replaceWith(input);
 if(state.busy)for(const btn of app.querySelectorAll('[data-action^="photo"]'))btn.disabled=true;
 if(state.forecastBusy&&app.querySelector('[data-action="forecast"]'))app.querySelector('[data-action="forecast"]').disabled=true;
 if(focus)app.focus({preventScroll:true});
}
async function conditions() {
 const token=epoch, request=++conditionRequest;state.conditions=null;
 try {
  const result=await modules.conditions?.getConditions({waits:structuredClone(waits),now:state.trip.now,weather:state.weatherOff?null:{...demoWeather}});
  if(token===epoch&&request===conditionRequest)state.conditions=result??null;
 } catch { if(token===epoch&&request===conditionRequest)state.conditions={waitMinutes:null,sampleCount:null,weather:null,reasons:['Условия недоступны — нет данных.']}; }
}
function reset(){epoch++;state=freshState();state.stage='start';render();void conditions().then(()=>render(false));window.scrollTo(0,0);}
document.querySelector('#reset').addEventListener('click',reset);
app.addEventListener('toggle',e=>{if(e.target.id==='integrations')state.details=e.target.open;},true);
function invalidateEvidence(kind) {
  if(kind==='photo'){
    state.photoRequest=null;state.busy=false;state.photo=null;state.example=false;state.aiResult='';
    app.querySelector('#ai-result').textContent='';
    app.querySelector('#photo-result').textContent='Фото изменены — результат ещё не получен.';
    for(const btn of app.querySelectorAll('[data-action^="photo"]'))btn.disabled=false;
  }
  else {state.risk=[];app.querySelector('#review-result').textContent='Отзыв изменён — результат ещё не получен.';}
  const cards=app.querySelector('.cards');if(cards)cards.innerHTML=card('A')+card('B');
  const detail=app.querySelector('.detail-layout .card');if(detail)detail.outerHTML=card('B',state.stage==='switch');
  const metrics=evidenceMetrics(),label=app.querySelector('#evidence-metrics');
  if(label)label.textContent=`Качество фото: ${metrics.photo??'нет данных'}. Целостность отзывов: ${metrics.integrity??'нет данных'}. Это показатели доказательств, не вероятность правды.`;
}
app.addEventListener('change',e=>{
  if(e.target.id==='recheck-status'){state.recheckStatus=['open','closed'].includes(e.target.value)?e.target.value:null;state.recheckNote='';}
  if(e.target.id==='pool')app.querySelector('[data-action="compare"]').disabled=!e.target.checked;
  if(['advertised','guest','archive'].includes(e.target.id))invalidateEvidence('photo');
});
app.addEventListener('input',e=>{
 if(e.target.id==='review-text'){state.reviewText=e.target.value;invalidateEvidence('review');}
});
async function compareImages(action) {
 const request=Symbol();
 state.photoRequest=request;
 const isCurrent=()=>state.photoRequest===request;
 const advertised=app.querySelector('#advertised').files[0],guest=app.querySelector('#guest').files[0];
 const archive=Array.from(app.querySelector('#archive').files);
 const ai=action==='photo-ai',example=action==='photo-example';
 state.busy=true;
 for(const btn of app.querySelectorAll('[data-action^="photo"]'))btn.disabled=true;
 const output=app.querySelector(ai?'#ai-result':'#photo-result');
 output.textContent=ai?'Загружаем модель и сравниваем кадры…':'Проверяем фото…';
 try{
  if(ai){
   const {analyzeNewPhotos}=await import('./photo-ai.mjs');
   if(!isCurrent())return;
   const {similarity}=await analyzeNewPhotos({advertised,guest});
   if(isCurrent())state.aiResult=`CLIP · сходство ваших фото: ${similarity.toFixed(3)} по шкале от −1 до 1. Ближе к 1 — похожие сцены. Это не проверка подлинности.`;
  }else{
   let input={advertised,guest,archive};
   if(example){
    const [a,b,c]=await Promise.all(['ridge0','lanes1','room'].map(async name=>{
     const response=await fetch(`/assets/evidence/${name}.webp`);
     if(!response.ok)throw new Error();
     return response.blob();
    }));
    input={advertised:a,guest:b,archive:[c]};
   }
   const result=await modules.evidence.inspectPhoto(input);
   if(isCurrent()){state.photo=result;state.example=example;}
  }
 }catch{
  if(!isCurrent())return;
  if(ai)state.aiResult='Не удалось сравнить фото. Проверьте оба файла, подключение и поддержку WebAssembly, затем повторите.';
  else{state.example=false;state.photo={match:'unknown',duplicate:null,method:'Нет данных',reasons:['Не удалось проверить изображения.']};}
 }finally{
  if(isCurrent()){state.busy=false;render(false);}
 }
}
async function loadForecast(){
 const current=state;
 const duration=state.trip.eta-state.trip.now;
 const request=new AbortController();
 state.forecastRequest=request;
 state.forecastBusy=true;
 state.forecast='Запрашиваем прогноз…';
 render(false);
 try{
  // The simulation sets a journey duration, not a real calendar date.
  const arrivalISO=new Date(new Date().getTime()+duration*60000).toISOString();
  const {weather,reasons}=await modules.conditions.fetchForecast({
   lat:41.548,lon:70.023,zone:initialTrip.timeZone,arrivalISO,signal:request.signal,
  });
  if(current!==state||state.forecastRequest!==request)return;
  state.forecast=weather
   ? `${weather.forecastFor.replace('T',' ')} · Ташкентское время · ${weather.tempC} °C · вероятность осадков ${weather.rainPct}%`
   : reasons.join(' ');
 }catch{
  if(current===state&&state.forecastRequest===request)state.forecast='Прогноз недоступен. Попробуйте снова.';
 }finally{
  if(current===state&&state.forecastRequest===request){state.forecastBusy=false;render(false);}
 }
}
function clearForecast(){
 state.forecastRequest?.abort();
 state.forecastRequest=null;state.forecastBusy=false;state.forecast='';
}
app.addEventListener('click',async e=>{
 const target=e.target.closest('[data-action]');if(!target)return;
 const action=target.dataset.action;
 if(action==='reset')return reset();
 if(action==='compare')state.stage='compare';
 if(action==='switch')state.stage='switch';
 if(action==='eta'){clearForecast();state.trip.eta=state.trip.eta===660?700:660;state.share='';}
 if(action==='recheck'&&!state.rechecked&&state.trip.eta===700){
  const status=state.recheckStatus;
  if(!['open','closed'].includes(status)||app.querySelector('#recheck-status')?.value!==status){
   state.recheckNote='Выберите допустимый ответ новой группы. Голос не создан.';render(false);return;
  }
  clearForecast();state.conditions=null;state.trip.now=610;state.places.find(p=>p.id==='B').reports.push({sourceId:'b4',at:610,status,verified:true});state.rechecked=true;render(false);await conditions();
 }
 if(action==='save'&&candidate().eligible){state.history.push({placeId:'B',at:state.trip.now,eta:state.trip.eta});state.stage='saved';}
 if(action==='after'&&state.trip.eta===660&&!state.rechecked){epoch++;state.busy=false;state.conditions=null;state.trip.now=660;state.stage='visit';render(false);await conditions();}
 if(action==='uncertain'){state.visitNote='Нет уверенности — голос не создан. Можно уточнить или сбросить демо.';}
 if(action==='confirm'||action==='closed'){
  if(state.redeemed){state.visits?.redeem({code:'B-1100',placeId:'B',at:660,status:state.redeemed.report.status});const note=document.querySelector('#duplicate-note');if(note)note.textContent=`Уже учтено: по-прежнему ${candidate().assessment.count} разных подтверждения.`;return;}
  if(state.stage!=='visit')return;
  const result=state.visits?.redeem({code:'B-1100',placeId:'B',at:660,status:action==='closed'?'closed':'open'});
  if(result?.ok&&result.report){state.places.find(p=>p.id==='B').reports.push({...result.report});state.redeemed=result;state.visitNote=`Сообщение учтено в 11:00 · ${action==='closed'?'закрыт':'открыт'}`;state.stage='proof';}
  else state.visitNote=result?.reason??'Модуль визитов недоступен. Голос не создан.';
 }
 if(action==='forecast')return loadForecast();
 if(action.startsWith('photo'))return compareImages(action);
 if(action==='review-example'){
  state.reviewText=demoReviewText;
  app.querySelector('#review-text').value=demoReviewText;
  invalidateEvidence('review');return;
 }
 if(action==='review'){
  const text=app.querySelector('#review-text').value;
  try {state.risk=[modules.evidence?.reviewRisk({id:'demo-review',sourceId:'demo-unverified',placeId:'B',service:state.trip.service,at:state.trip.now,text,verified:false,photoHash:null},state.reviewHistory)??{level:'unknown',signals:['Модуль отзывов недоступен.']}];}
  catch {state.risk=[{level:'unknown',signals:['Не удалось проверить отзыв — нет данных.']}];}
 }
 if(action==='conditions'||action==='weather-off'){state.weatherOff=action==='weather-off';const token=epoch;await conditions();if(token!==epoch)return;}
 if(action==='new-terms'){state.snapshot=null;state.promiseNote='';}
 if(action==='terms'){
  try {state.snapshot=modules.promise?.lockPromise({placeId:'B',service:state.trip.service,total:720000,currency:state.trip.currency,at:state.trip.now,terms:{condition:'Бассейн открыт, вся группа, сборы включены · демо',from:state.trip.eta,to:state.trip.eta+60,remedy:'replace_or_refund'}})??null;state.promiseNote=state.snapshot?'Условия сохранены · демо':'Модуль условий недоступен.';}
  catch {state.promiseNote='Не удалось сохранить условия.';}
 }
 if(['reserve','claim','approve','reject','replace','refund'].includes(action)){
  try {if(!state.snapshot)throw new RangeError();state.snapshot=modules.promise.transition(state.snapshot,{type:action,note:action==='claim'?'Бассейн закрыт в указанное время.':'Демо · смоделированный ответ'});state.promiseNote='Состояние изменено только в симуляции. Реальных платежей нет.';}
  catch {state.promiseNote='Переход недоступен: сначала условия → бронь → обращение → ответ партнёра.';}
 }
 if(action==='share'){state.copyNote='';
  const url=new URL(location.href);url.hash='compare';url.search='';url.searchParams.set('eta',String(state.trip.eta));
  state.share=`Демо · данные условные. Обновлено ${time(state.trip.now)} Asia/Tashkent. Приезд ${time(state.trip.eta)}. Чимган B: ${words[candidate().assessment.current]}. Перепроверьте при открытии: Это не бронь и не гарантия. Ссылка (при открытии пересчитаем): ${url.href}`;
 }
 if(action==='copy'){
  try{await navigator.clipboard.writeText(state.share);state.copyNote='Скопировано. Вставьте текст в семейный чат.';}
  catch{state.copyNote='Не удалось скопировать автоматически. Выделите текст и скопируйте вручную.';}
 }
 if(action==='send'){try{await navigator.share({text:state.share});}catch{}return;}
 render();if(['compare','switch','save','after','confirm','closed'].includes(action))window.scrollTo(0,0);
});
window.addEventListener('hashchange',()=>{if(location.hash==='#compare'){state.stage='compare';render();}});
state=freshState();
if(linkedEta==='660'||linkedEta==='700')state.trip.eta=Number(linkedEta);
// Render the product immediately; background imports must not hold the page's load event
// or reset a user who has already clicked into comparison.
render(false);
void Promise.all(['trust','visits','evidence','conditions','promise'].map(async name => {
  try { modules[name] = await import(`./${name}.mjs`); }
  catch { missing.push(name); }
})).then(async () => {
  if (modules.trust && typeof modules.trust.assess !== 'function') missing.push('trust.assess (v2)');
  if (!state.visits) state.visits=modules.visits?.createDemoVisits?.();
  await conditions();modulesLoaded=true;render(false);
});
