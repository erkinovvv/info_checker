const reject = reason => ({ ok: false, report: null, reason });

// Учебный визит одной группы на бассейн. Сброс демо создаёт новый экземпляр.
export function createDemoVisits() {
  let used = false;

  return {
    redeem(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) return reject('Неверный формат ответа.');
      if (input.code !== 'B-1100') return reject('Неизвестный код демо.');
      if (used) return reject('Визит этой группы уже учтён.');
      if (input.placeId !== 'B') return reject('Код выдан для другого места.');
      if (input.at !== 660) return reject('Код действует только в 11:00 по времени демо.');
      const { status } = input;
      if (status !== 'open' && status !== 'closed') return reject('Укажите, открыт бассейн или закрыт.');

      used = true;
      return {
        ok: true,
        report: { sourceId: 'b3', at: 660, status, verified: true },
        reason: 'Учебный визит учтён.',
      };
    },
  };
}
