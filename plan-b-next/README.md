# Plan B — варианты дизайна

Независимый прототип на Next.js и TypeScript. Не заменяет статическую сборку команды. Сценарий v1 использует только условные сообщения, визиты и демовремя. Нет бронирования, оплаты, внешних запросов для статусов или хранения данных семьи.

Из корня репозитория:

```sh
cd plan-b-next
npm ci
npm test
npm run typecheck
npm run build
npm start
```

Для самостоятельного проекта Vercel укажите Root Directory `plan-b-next` и Framework Preset `Next.js`. Действующий сайт TripGuard v2 собирается из `web/` и не меняется от добавления этой папки.

Для разработки — `npm run dev`. На главной странице откройте «Дизайн» или перейдите на нужный маршрут: `/` — «Панорама», `/sweet` — «Лайм», `/signal` — «Орбита», `/club` — «Клуб». Смена варианта запускает демо сначала.

Отметьте бассейн, сравните места и выберите «Найти план Б». Сохраните решение, перейдите к визиту, подтвердите статус. Повторное нажатие не меняет число визитов. Сброс возвращает 10:00.

## Графика

Интерпретации [Sweet Tape](https://sweet-tape.com/), [Cyera](https://secure-the-unknown.cyera.com/) и [Aardvark](https://www.aardvarkbookclub.com/). В проекте использованы собственные графические композиции и локальные кириллические гарнитуры Onest, Lora, Caveat, Roboto Condensed, Manrope и Unbounded из Fontsource (OFL). Иконки Lucide.

Фотографии — иллюстрации, а не снимки условных площадок. Источники: [Joel Vodell](https://unsplash.com/photos/TApAkERW5pQ), [Artem Bryzgalov](https://unsplash.com/photos/1XpEnhD4m0I) и [Чимган](https://unsplash.com/photos/uDa7num4wvY), [Dimitris Kiriakakis](https://unsplash.com/photos/uuvue8CnM6E), [Max Harlynking](https://unsplash.com/photos/Irn0tSJPPWY), [Marie Dehayes](https://unsplash.com/photos/epof3ZhDKMc), [лицензия Unsplash](https://unsplash.com/license).
