// Pure comparison. The trust module alone determines observation statuses.
export function comparePlaces(places, trip) {
  const seen = new Set();
  const validMoney = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const price = p => validMoney(p.total) ? p.total : Infinity;
  const score = p => Number.isInteger(p.assessment?.score) && p.assessment.score >= 0 && p.assessment.score <= 100 ? p.assessment.score : -1;
  return places.filter(p => !seen.has(p.id) && seen.add(p.id)).map(p => {
    const reasons = [];
    if (p.assessment?.current !== 'open') reasons.push(({closed:'Гости сообщили: услуга закрыта сейчас.',conflict:'Сейчас сообщения гостей противоречат друг другу.',unknown:'Сейчас недостаточно согласованных данных об открытии.'})[p.assessment?.current] ?? 'Текущий статус услуги неизвестен.');
    if (p.assessment?.atArrival !== 'open') reasons.push(p.assessment?.arrivalChecked === false ? 'Проверка к приезду недоступна.' : ({closed:'К приезду свежие сообщения указывают на закрытие.',conflict:'К приезду свежие сообщения противоречат друг другу.'})[p.assessment?.atArrival] ?? 'К приезду недостаточно согласованных данных об открытии.');
    if (!validMoney(p.total)) reasons.push('Конечная цена на всю группу неизвестна.');
    else if (!validMoney(trip.budget) || p.total > trip.budget) reasons.push('Цена не укладывается в бюджет поездки.');
    if (!trip.currency || p.currency !== trip.currency) reasons.push('Валюта отличается или не задана; курса нет.');
    return {...p, eligible: reasons.length === 0, reasons};
  }).sort((a,b) => Number(b.eligible)-Number(a.eligible) || price(a)-price(b) || score(b)-score(a) || String(a.id).localeCompare(String(b.id), 'en'));
}
