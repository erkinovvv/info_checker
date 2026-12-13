# Пилот · бассейн

Отдельно от демо: нет начальных сообщений, учебных кодов, аккаунтов или клиентских отметок времени.

1. В существующем проекте Supabase с Data API выполните один раз от владельца [миграцию](../supabase/migrations/20261213000000_pilot.sql). Для API оставьте `public`; **не открывайте** `pilot_private`. Роли `anon` доступны только две функции пилота: `pilot_list` и `pilot_submit`.
2. Оператор на месте создаёт один случайный UUID на группу и визит (`select gen_random_uuid();`). Не используйте ID клиента или брони. Для одного визита всегда используйте тот же UUID. В SQL Editor от владельца, подставив UUID вместо заполнителя:

   ```sql
   select pilot_private.issue_code('B', '<UUID>'::uuid);
   ```

   Передайте 16 символов только этой группе. Не помещайте код в ссылку, журнал или конфиг. Код действует 15 минут только для выбранной площадки (`A` или `B`). В таблице хранится только SHA-256, после приёма он стирается. Повторная выдача для той же пары возможна лишь после истечения неиспользованного кода. Две независимые группы получают разные UUID. Проверяется право отправить одно сообщение, не достоверность наблюдения.
3. В `web/pilot-config.mjs` экспортируйте `export const pilotConfig = { url, key };`, где `url` — Project URL, `key` — **publishable** key (`sb_publishable_…`, также поддерживается старый публичный `anon` JWT). Никогда не используйте `service_role` или secret key. `export const pilotConfig = null;` отключает пилот: на `/pilot.html` форма скрыта, подстановки демо нет.
4. Откройте `/pilot.html`, выберите площадку, введите код и состояние бассейна. На другом устройстве выберите ту же площадку и нажмите «Обновить». Список также обновляется каждые 30 секунд и при возвращении на вкладку. На экране — время Ташкента. Для `trust.assess` считаем возраст относительно текущего момента, без обнуления в полночь. Часы устройства должны быть синхронизированы.

   Контракт клиента:

   ```js
   // web/pilot-config.mjs
   export const pilotConfig = { url: 'https://YOUR_REF.supabase.co', key: 'sb_publishable_...' };
   ```

   После подключения в шапке появится «Отзывы гостей». Пример вызова:

   ```js
   import { createPilot } from './pilot.mjs';
   import { pilotConfig } from './pilot-config.mjs';
   const pilot = createPilot(pilotConfig);
   await pilot.submit({ placeId: 'B', code, status: 'open', text: 'Вода тёплая' });
   const reports = await pilot.list('B');
   ```

   `status`: `open` / `closed`. `submit` завершается только после `true` от сервера; при ошибке не добавляйте локальную запись. После сетевого сбоя перечитайте список. `list` возвращает `{sourceId, at, status, verified: true, text}[]`, новые первыми, за последние 120 минут по часам БД. `at` — ISO UTC, **не** минута демо. Истечение окна скрывает запись, но не удаляет её из БД.

Текст необязателен, публичен, одна строка до 240 символов. Предупредите об этом до отправки: никаких имён, контактов, адресов и кодов. Сервер отклоняет явные телефоны, `@`, ссылки с `http(s)://` или `www.`, похожие на код строки и разметку `< >`, но не распознаёт все персональные данные. Показывайте текст через `textContent`. Оператор может убрать отзыв по публичному `sourceId`: `update pilot_private.visits set review = '' where source_id = '<UUID>'::uuid;`. По завершении пилота удалите данные согласно сроку хранения.

## Локальная проверка

Из корня, Node 24. PGlite запускает миграцию в памяти, без подключения к Supabase. Без `PGLITE_PATH` выполняются только тесты клиента.

```sh
lab=$(mktemp -d)
npm install --prefix "$lab" --ignore-scripts --no-audit --no-fund --no-save @electric-sql/pglite@0.3.14
PGLITE_PATH="$lab/node_modules/@electric-sql/pglite/dist/index.js" node --test tests/pilot.test.mjs
```

Браузерный тест использует два изолированных контекста Chromium, локальный HTTP-адаптер и ту же миграцию в PGlite. Он подменяет только конфигурацию проекта и транспорт, блокирует внешние запросы и не требует настоящих ключей.

```sh
npm install --prefix "$lab" --no-audit --no-fund --no-save @electric-sql/pglite@0.3.14 playwright
"$lab/node_modules/.bin/playwright" install chromium
PLAYWRIGHT_MODULE="$lab/node_modules/playwright/index.mjs" \
PGLITE_PATH="$lab/node_modules/@electric-sql/pglite/dist/index.js" \
node --test tests/pilot.test.mjs tests/pilot-flow.spec.mjs
```
