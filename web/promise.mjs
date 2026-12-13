// Демо · данные условные. Нет заказа, оплаты или подтверждения от партнёра.
const minute = n => Number.isInteger(n) && n >= 0 && n < 1440;
const text = value => typeof value === 'string' && value.trim().length > 0;

// Копируем только дерево данных: freeze не защищает внутреннее состояние Date, Map и Set.
function copyTerms(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) {
    return value;
  }
  if (typeof value !== 'object' || ancestors.has(value) ||
      (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype)) {
    throw new RangeError('Условия должны быть данными JSON без циклов.');
  }
  ancestors.add(value);
  const copy = Array.isArray(value)
    ? value.map(item => copyTerms(item, ancestors))
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copyTerms(item, ancestors)]));
  ancestors.delete(value);
  return Object.freeze(copy);
}

export function lockPromise(input) {
  const { placeId, service, total, currency, at, terms } = input ?? {};
  if (!text(placeId) || !text(service)) throw new RangeError('Укажите площадку и услугу.');
  if (currency !== 'UZS' || !Number.isSafeInteger(total) || total < 0) {
    throw new RangeError('Цена группы должна быть целым неотрицательным числом в UZS.');
  }
  const copy = copyTerms(terms);
  if (!text(copy?.condition) || copy.remedy !== 'replace_or_refund') {
    throw new RangeError('Укажите условие и вариант урегулирования: замена или возврат.');
  }
  if (![at, copy.from, copy.to].every(minute) || at > copy.from || copy.from >= copy.to) {
    throw new RangeError('Укажите будущее или текущее окно в пределах одного дня.');
  }
  return Object.freeze({ id: crypto.randomUUID(), state: 'saved', demo: true,
    placeId, service, total, currency, at, terms: copy });
}

const transitions = {
  saved: { reserve: 'reserved' },
  reserved: { claim: 'disputed' },
  disputed: { approve: 'approved', reject: 'rejected' },
  approved: { replace: 'replaced', refund: 'refunded' },
};

export function transition(snapshot, event) {
  const { type, note } = event ?? {};
  const state = snapshot?.state;
  if (snapshot?.demo !== true || typeof state !== 'string' || !Object.hasOwn(transitions, state) ||
      typeof type !== 'string' || !Object.hasOwn(transitions[state], type)) {
    throw new RangeError('Это действие недоступно в текущем состоянии.');
  }
  if (type === 'claim' && !text(note)) throw new RangeError('Опишите причину претензии.');
  return Object.freeze({ ...snapshot, state: transitions[state][type],
    ...(type === 'claim' ? { claimNote: note.trim() } : {}) });
}
