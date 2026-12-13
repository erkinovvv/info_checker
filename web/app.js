import { decide } from './trust.mjs';

// Только демонстрационные минуты по Ташкенту. Часы устройства не используются.
const initialA = [
  {sourceId:'a1', at:562, status:'closed', verified:true},
  {sourceId:'a2', at:590, status:'closed', verified:true}
];
const initialB = [
  {sourceId:'b1', at:575, status:'open', verified:true},
  {sourceId:'b2', at:595, status:'open', verified:true}
];
const visit = {sourceId:'b3', at:660, status:'open', verified:true};
let now = 600, stage = 'start', reportsB = [...initialB];
const app = document.querySelector('#app');
const time = n => `${Math.floor(n / 60).toString().padStart(2,'0')}:${(n % 60).toString().padStart(2,'0')}`;
const words = {open:'✓ Открыт по данным гостей',closed:'× Закрыт по данным гостей',conflict:'↔ Данные расходятся',unknown:'? Мало данных'};
const fresh = reports => [...new Map(reports.filter(r => r.verified && r.at <= now && now-r.at <= 120).sort((a,b)=>a.at-b.at).map(r=>[r.sourceId,r])).values()];
const stateOf = reports => decide(reports, now);
function status(reports) {
  const state = stateOf(reports), rows = fresh(reports);
  const latest = rows.length ? `Последний сигнал · ${time(Math.max(...rows.map(r=>r.at)))}` : 'Свежих подтверждений нет';
  return `<div class="status ${state}">${words[state]}<small>${latest}</small></div>`;
}
function evidence(reports) {
  return `<ul class="reports" aria-label="Источники">${fresh(reports).map((r,i)=>`<li><span>Группа гостей ${i+1} · ${r.status==='open'?'открыт':'закрыт'}</span><time>${time(r.at)}</time></li>`).join('')}</ul><p class="provenance">Подтверждение визита задано в демо</p>`;
}
function card(id, detail = false) {
  const b = id === 'B', reports = b ? reportsB : initialA;
  const available = stateOf(reports) === 'open';
  return `<article class="card ${b?`candidate ${available?'alt':'neutral'}`:'selected'}">${detail?'<img class="detail-art" src="assets/landscape.svg" alt="Условная иллюстрация гор и водоёма, не фото объекта">':''}<div class="card-body"><div class="card-label">${b?(available?'Вариант замены':'Проверяемый вариант'):'Ваш исходный выбор'}</div><div class="place"><div><h2>${b?'Чимган B':'Чарвак A'}</h2><p class="area">Ташкентская область · условный объект</p></div><span class="letter">${id}</span></div><div class="promise">На сайте площадки: <strong>«Есть бассейн»</strong></div>${status(reports)}${evidence(reports)}</div></article>`;
}
function chrome(step) {
  return `<div class="context"><span class="eyebrow">Демо · данные условные</span><span class="time">${time(now)} · Ташкент</span></div><div class="steps" aria-label="Шаг ${step} из 4">${[1,2,3,4].map(i=>`<i class="${i<=step?'active':''}"></i>`).join('')}</div>`;
}
const caution = '<p class="notice">Сигналы не гарантируют работу к приезду. 2 источника и 120 минут — гипотезы команды.</p>';
function render(focus = true) {
  const bOpen = stateOf(reportsB) === 'open';
  let html = '';
  if (stage === 'start') {
    html = `${chrome(1)}<div class="hero-grid"><section><span class="eyebrow">Сегодня · С детьми</span><h1>Что обязательно для вашей поездки?</h1><p class="lead">Проверим важное условие до выезда.</p><div class="quote">«Дети уже собрались.<br>Бассейн точно открыт?»<br><small>Нодира, мама двоих детей</small></div><label class="requirement"><input id="pool" type="checkbox" checked><span>Бассейн<small>Обязательное условие</small></span></label><button class="primary" data-action="compare">Сравнить 2 варианта →</button></section><div class="hero-visual"><img class="hero-art" src="assets/landscape.svg" alt="Условная иллюстрация гор и водоёма"><p class="caption">Иллюстрация · не доказательство состояния объекта</p></div></div>`;
  } else if (stage === 'compare') {
    html = `${chrome(2)}<div class="compare-heading"><section class="intro"><span class="condition">Бассейн обязателен</span><h1>Бассейн открыт сегодня?</h1><p>Чарвак A — ваш исходный выбор.</p></section></div><div class="cards">${card('A')}${card('B')}</div><div class="action-zone"><button class="primary" data-action="switch">${bOpen?'Найти план Б →':'Уточнить у площадки'}</button>${caution}</div>`;
  } else if (stage === 'switch') {
    html = `${chrome(3)}<section class="intro"><span class="condition">Бассейн обязателен</span><h1>${bOpen?'Есть план Б':'Замена не найдена'}</h1><p>${bOpen?'Подходит по условию: две группы гостей сообщили, что бассейн открыт.':'У B нет согласованного подтверждения работы бассейна. Мы не советуем его как замену.'}</p></section><div class="detail-layout">${card('B',true)}<section class="decision">${bOpen?'':'<h3>Уточните у площадки</h3><p>Перед выездом спросите, работает ли бассейн сегодня. Контакты демо-объекта не заданы.</p>'}${caution}<div class="action-zone">${bOpen?'<button class="primary" data-action="save">Сохранить поездку</button><p class="hint">Только решение в демо. Это не бронь.</p>':'<button class="primary" data-action="compare">Вернуться к сравнению</button>'}</div><p class="caption">Изображение — иллюстрация, не свидетельство.</p></section></div>`;
  } else if (stage === 'saved') {
    html = `${chrome(3)}<section class="intro"><div class="large-check">✓</div><h1>Чимган сохранён</h1><p class="lead">Нодира выбрала запасной вариант с работающим бассейном по текущим сообщениям гостей.</p><p class="notice">Сохранено только в этой демо-сессии. Бронирования и оплаты нет.</p><div class="jump"><strong>Следующий шаг — после визита</strong><br>Демо перенесёт часы с 10:00 на 11:00. Это не реальное ожидание.</div><button class="primary" data-action="after">После визита · демо →</button></section>`;
  } else if (stage === 'visit') {
    html = `${chrome(4)}<section class="intro"><span class="eyebrow">После визита · скачок времени в демо</span><h1>Бассейн был открыт?</h1><p class="lead">Нодира уже в Чимгане. Добавим её сообщение для следующей семьи.</p><div class="jump">Время в демо: <strong>10:00 → 11:00</strong><br>Один визит группы — один источник.</div><button class="primary" data-action="confirm">Да, бассейн открыт</button><p class="hint">Подтверждённый визит задан вручную. Код и геопроверка не реализованы.</p></section>`;
  } else if (stage === 'proof') {
    html = `${chrome(4)}<section class="intro"><span class="eyebrow">Глазами следующей семьи</span><h1>Теперь данных больше</h1><p>Ваш визит поможет следующей семье.</p></section><div class="detail-layout">${card('B')}<section><div class="proof-count">${fresh(reportsB).length} <span>разных подтверждения</span></div><p>Не баллы: один источник на группу.</p><div class="inline-complete" role="status">✓ Ваше сообщение учтено в 11:00</div><button class="secondary" data-action="confirm">Подтвердить повторно</button><p class="hint" id="duplicate-note">Повтор не добавит четвёртый источник.</p>${caution}<button class="primary" data-action="reset">Начать заново · 10:00</button></section></div>`;
  }
  app.dataset.stage = stage;
  app.innerHTML = html;
  if (focus) app.focus({preventScroll:true});
}
function reset(){ now=600; stage='start'; reportsB=[...initialB]; render(); window.scrollTo(0,0); }
document.querySelector('#reset').addEventListener('click', reset);
app.addEventListener('change', e => {
  if (e.target.id==='pool') app.querySelector('[data-action="compare"]').disabled = !e.target.checked;
});
app.addEventListener('click', e => {
  const button = e.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if(action==='reset') return reset();
  if(action==='compare') stage='compare';
  if(action==='switch') stage='switch';
  if(action==='save' && stateOf(reportsB)==='open') stage='saved';
  if(action==='after'){now=660;stage='visit';}
  if(action==='confirm'){
    if(reportsB.some(r=>r.sourceId===visit.sourceId)){
      document.querySelector('#duplicate-note').textContent='Уже учтено: по-прежнему 3 разных подтверждения.';
      return;
    }
    reportsB.push({...visit}); stage='proof';
  }
  render(); window.scrollTo(0,0);
});
render(false);
