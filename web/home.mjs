const themes = [
  ['lake', '/', 'Панорама', 'Авторский дизайн'],
  ['sweet', '/sweet/', 'Лайм', 'Sweet Tape'],
  ['signal', '/signal/', 'Орбита', 'Cyera'],
  ['club', '/club/', 'Клуб', 'Aardvark Book Club'],
];

const steps = [
  ['summer', 'Выберите важное', 'Если дети ждут купания, отметьте бассейн как обязательное условие поездки.'],
  ['shore', 'Сверьте сообщения', 'Сравните обещания площадки с тем, что рассказали гости за последние два часа.'],
  ['pool', 'Найдите план Б', 'Проверьте, хватит ли свежих сообщений о запасном варианте к вашему приезду.'],
];

const questions = [
  ['Откуда берутся сведения?', 'В демо визиты и время заданы заранее. За последние 120 минут учитывается не больше одного сообщения от каждой группы.'],
  ['Что, если гости не согласны?', 'Не выбираем большинство. Даже при двух голосах против одного покажем расхождение и не предложим поездку. Если групп меньше двух, данных мало. Это не значит, что бассейн закрыт.'],
  ['Бассейн точно будет открыт к приезду?', 'Гарантии нет. TripGuard проверяет, останутся ли сообщения достаточно свежими. Укажите время приезда на экране сравнения. Если данных мало, запросите перепроверку.'],
  ['Сохранение поездки — это бронь?', 'Нет. Выбор сохраняется только на время этой демонстрации. Мы не бронируем места и не принимаем оплату.'],
];

const rules = [
  ['1', 'визит — один голос', 'Код выдают на месте, и он срабатывает один раз. Повторный ответ той же группы голос не добавляет.'],
  ['2', 'группы — минимум', 'Статус появляется, когда совпали ответы двух разных групп. Если их меньше, пишем «данных мало», а не «закрыто».'],
  ['120', 'минут свежести', 'Более старые сообщения не учитываем — ни сейчас, ни на время вашего приезда.'],
  ['0', 'решений большинством', 'Одно возражение останавливает рекомендацию. Спор показываем как спор.'],
];

export const icon = (name, size = 20, cls = '') =>
  `<svg class="icon ${cls}" aria-hidden="true" width="${size}" height="${size}"><use href="/assets/icons.svg#${name}"></use></svg>`;

const brand = `<span class="brand">
  <svg class="mark" viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
    <rect width="64" height="64" rx="17" fill="var(--mark-bg)"/>
    <path d="M17.5 12.5h9.5a7.25 7.25 0 0 1 0 14.5h-9.5h12a8.25 8.25 0 0 1 0 16.5h-12z" fill="none" stroke="var(--mark-fg)" stroke-width="6" stroke-linejoin="round"/>
    <circle cx="49.5" cy="49.5" r="9.5" fill="var(--mark-dot)" stroke="var(--mark-bg)" stroke-width="3"/>
    <path d="m45.3 49.8 2.9 2.9 5.5-6" fill="none" stroke="var(--mark-tick)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>Plan B</span>`;

function headerControls(header, pilot) {
  const theme = document.body.dataset.design;
  const number = themes.findIndex(([key]) => key === theme) + 1;
  header.innerHTML = `
    <a class="brand-button" aria-label="Plan B — в начало" href="./">${brand}</a>
    <nav class="nav" id="nav" aria-label="Основное меню">
      <a href="#start">Подбор места</a><a href="#how">Как это работает</a><a href="#trust">Доверие</a><a href="#faq">Вопросы</a>
    </nav>
    <button class="nav-trigger" aria-expanded="false" aria-label="Меню" aria-controls="nav">${icon('Menu',24)}</button>
    <a id="pilot-link" href="/pilot.html" ${pilot ? '' : 'hidden'}>Отзывы гостей</a>
    <button id="reset" class="reset">${icon('RotateCcw',16)}Сбросить</button>
    <button class="picker" aria-haspopup="dialog" aria-label="Выбрать дизайн. Сейчас 0${number}">
      ${icon('LayoutGrid',17)}<span>Дизайн 0${number}</span>${icon('ChevronDown',15)}
    </button>
    <dialog class="designs" aria-labelledby="variants-title">
      <div class="design-box">
        <div class="design-heading"><h2 id="variants-title">Выберите дизайн</h2>
          <button aria-label="Закрыть">${icon('X',24)}</button>
        </div>
        <div class="design-grid">${themes.map(([key, url, name, source], i) =>
          `<a href="${url}" ${key === theme ? 'aria-current="page"' : ''}>
            <div class="sample sample-${key}"><span>0${i+1}</span>${key === theme ? icon('Check',23) : ''}</div>
            <div><span><b>${name}</b><small>${source}</small></span>${icon('ArrowRight')}</div>
          </a>`).join('')}
        </div>
        <p>При смене дизайна демо начнётся с первого шага.</p>
      </div>
    </dialog>`;

  const dialog = header.querySelector('dialog');
  const trigger = header.querySelector('.nav-trigger');
  const nav = header.querySelector('nav');
  function menu(open) {
    nav.classList.toggle('visible', open);
    trigger.setAttribute('aria-expanded', String(open));
    trigger.innerHTML = icon(open ? 'X' : 'Menu', 24);
  }
  trigger.onclick = () => menu(!nav.classList.contains('visible'));
  document.addEventListener('click', event => {
    if (nav.classList.contains('visible') && !trigger.contains(event.target)) menu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('visible')) {
      menu(false);
      trigger.focus();
    }
  });
  header.querySelector('.picker').onclick = () => dialog.showModal();
  dialog.onclick = event => {
    if (event.target === dialog || event.target.closest('button, [aria-current]')) {
      event.preventDefault();
      dialog.close();
    }
  };
}

function illustrations(app) {
  const gallery = app.querySelector('.gallery');
  if (gallery) {
    const thumbs = [...gallery.querySelectorAll('.thumb')];
    const photo = app.querySelector('.panorama img');
    let index = 0;
    gallery.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const step = button === gallery.querySelector('button') ? -1 : 1;
      index = button.matches('.thumb') ? thumbs.indexOf(button) : (index + step + thumbs.length) % thumbs.length;
      thumbs.forEach((thumb, i) => thumb.setAttribute('aria-pressed', String(i === index)));
      gallery.querySelector('.sr').textContent = thumbs[index].getAttribute('aria-label');
      photo.src = thumbs[index].querySelector('img').src.replace('-small.webp', '.webp');
    };
  }
  const cards = app.querySelector('.postcards button');
  if (cards) cards.onclick = () => {
    cards.setAttribute('aria-pressed', String(cards.getAttribute('aria-pressed') !== 'true'));
    for (const card of cards.querySelectorAll('.postcard')) {
      card.classList.toggle('front');
      card.classList.toggle('behind');
    }
  };
  const sky = app.querySelector('.cosmos');
  if (sky && matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches) {
    sky.parentElement.onpointermove = event => {
      sky.style.setProperty('--mx', `${(event.clientX / innerWidth - .5) * 34}px`);
      sky.style.setProperty('--my', `${(event.clientY / innerHeight - .5) * 24}px`);
    };
  }
}

export function initHome(app, pilot) {
  const header = document.querySelector('.site-header');
  headerControls(header, pilot);
  app.querySelector('.controls').innerHTML = `
    <div class="options">
      <span class="option" aria-label="Поездка с детьми: 2 взрослых и 2 детей">
        ${icon('UsersRound',25,'field-icon')}<span><small>Поездка</small>С детьми</span><i>${icon('Check',12)}</i>
      </span>
      <label class="option">
        <input class="sr" id="pool" type="checkbox" checked>
        ${icon('WavesLadder',25,'field-icon')}<span><small>Что важно</small>Бассейн обязателен</span><i>${icon('Check',12)}</i>
      </label>
    </div>
    <button class="cta" data-action="compare">Сравнить 2 варианта<span>${icon('ArrowRight')}</span></button>`;
  app.insertAdjacentHTML('beforeend', `
    <section class="guide" id="how">
      <h2>Как это работает</h2><div class="guide-cards">${steps.map(([photo, title, copy],i) =>
        `<article><div class="guide-photo"><img src="/images/${photo}.webp" alt="" loading="lazy"><span>0${i+1}</span></div>
          <h3>${title}</h3><p>${copy}</p></article>`).join('')}</div>
    </section>
    <section class="rules" id="trust">
      <div class="rules-head"><h2>Правила доверия</h2>
        <p>Код подтверждает визит, а не правдивость ответа. Поэтому считаем группы, а не отзывы, и не прячем расхождения.</p></div>
      <ol class="rule-grid">${rules.map(([n, title, copy]) => `<li class="rule"><b>${n}</b><h3>${title}</h3><p>${copy}</p></li>`).join('')}</ol>
      <p class="rules-note">Две группы и 120 минут — гипотезы команды, а не доказанные пороги.</p>
    </section>
    <section class="faq" id="faq">
      <div><h2>Есть вопросы?</h2><a href="#start">К подбору ${icon('ArrowUpRight',19)}</a></div>
      <div>${questions.map(([q, answer]) => `<details><summary>${q}${icon('Plus',21)}</summary><p>${answer}</p></details>`).join('')}</div>
    </section>
    <footer class="footer"><a href="#start">${brand}</a><p>Ташкентская область · Демо · данные условные<br>
      Фотографии — иллюстрации, не доказательство статуса.</p></footer>`);
  illustrations(app);
  const landing = [...app.children];
  return stage => {
    const home = stage === 'start';
    if (home && !app.contains(landing[0])) app.replaceChildren(...landing);
    document.body.classList.toggle('home', home);
    document.body.classList.toggle('inside', !home);
    header.classList.toggle('home-header', home);
    header.classList.toggle('inner-header', !home);
    app.classList.toggle('journey', !home);
  };
}
