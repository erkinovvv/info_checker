import { pilotConfig } from './pilot-config.mjs';
import { createPilot } from './pilot.mjs';
import { assess } from './trust.mjs';

const $ = id => document.getElementById(id);
const place = $('place');
const form = document.querySelector('form');
const labels = { open: 'Открыт', closed: 'Закрыт', conflict: 'Ответы расходятся', unknown: 'Недостаточно данных' };
const time = new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
const minute = 60000;
const windowMinutes = 120;
let pilot, timer, expiryTimer, expires = 0, revision = 0;

function clear(message) {
  $('reports').replaceChildren();
  $('summary').className = 'status unknown';
  $('summary').textContent = message;
}

function render(rows, requestedAt) {
  // Relative minutes, not wall-clock time: a report at 23:59 still counts at 00:01.
  const votes = [];
  const items = [];
  expires = Infinity;
  for (const row of rows) {
    const stamp = Date.parse(row.at);
    // Use the database clock, conservatively including network time.
    const age = Date.parse(row.serverAt) - stamp + (performance.now() - requestedAt);
    if (age < 0 || age > windowMinutes * minute) continue;
    expires = Math.min(expires, performance.now() + windowMinutes * minute - age + 1);
    votes.push({ ...row, at: windowMinutes - Math.floor(age / minute) });
    const item = document.createElement('li');
    const description = document.createElement('span');
    description.textContent = `Группа ${votes.length} · ${labels[row.status]}`;
    if (row.text) {
      const review = document.createElement('p');
      review.textContent = row.text;
      description.append(review);
    }
    const clock = document.createElement('time');
    clock.dateTime = row.at;
    clock.textContent = time.format(stamp);
    item.append(description, clock);
    items.push(item);
  }
  const { current, count } = assess(votes, windowMinutes, windowMinutes);
  $('summary').className = `status ${current}`;
  $('summary').textContent = `${labels[current]} · Групп: ${count}`;
  $('reports').replaceChildren(...items);
}

async function refresh() {
  clearTimeout(timer);
  const request = ++revision;
  const requestedAt = performance.now();
  if (requestedAt >= expires) clear('Загружаем сообщения…');
  $('refresh').disabled = true;
  try {
    const rows = await pilot.list(place.value);
    if (request !== revision) return;
    render(rows, requestedAt);
  } catch {
    if (request !== revision) return;
    clear('Нет связи с пилотом. Попробуйте обновить список.');
    expires = Infinity;
  }
  $('refresh').disabled = false;
  clearTimeout(expiryTimer);
  const delay = expires - performance.now();
  if (Number.isFinite(delay)) {
    expiryTimer = setTimeout(() => clear('Проверяем свежесть сообщений…'), delay);
  }
  timer = setTimeout(refresh, Math.min(30000, delay));
}

async function submit(event) {
  event.preventDefault();
  if (place.disabled) return;
  const report = { placeId: place.value, code: $('code').value, status: $('status').value, text: $('review').value };
  place.disabled = true;
  for (const field of form.elements) field.disabled = true;
  $('result').textContent = 'Отправляем…';
  try {
    await pilot.submit(report);
    form.reset();
    $('result').textContent = 'Сообщение принято. Спасибо!';
  } catch {
    $('result').textContent = 'Не удалось подтвердить отправку. Проверьте связь, площадку, код и текст отзыва.';
  } finally {
    place.disabled = false;
    for (const field of form.elements) field.disabled = false;
    refresh();
  }
}

if (pilotConfig) {
  try { pilot = createPilot(pilotConfig); } catch { /* Keep the offline view. */ }
}
if (pilot) {
  $('offline').hidden = true;
  $('pilot').hidden = false;
  form.addEventListener('submit', submit);
  $('refresh').addEventListener('click', refresh);
  place.addEventListener('change', () => {
    form.reset();
    $('result').textContent = '';
    expires = 0;
    refresh();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  refresh();
}
