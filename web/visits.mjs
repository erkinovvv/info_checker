const reject = reason => ({ ok: false, report: null, reason });

// Local demo only: a new instance resets the code, not a server-side verification.
export function createDemoVisits() {
  const visit = { code: 'B-1100', placeId: 'B', at: 660, sourceId: 'b3' };
  let used = false;

  return {
    redeem(input) {
      if (!input || typeof input !== 'object' || Array.isArray(input)) return reject('Неверный формат ответа.');
      const { code, placeId, at, status } = input;
      if (code !== visit.code) return reject('Неверный учебный код.');
      if (used) return reject('Учебный код уже использован.');
      if (placeId !== visit.placeId) return reject('Код выдан для другого места.');
      if (at !== visit.at) return reject('Код действует только в 11:00 по времени демо.');
      if (status !== 'open' && status !== 'closed') return reject('Укажите «открыт» или «закрыт».');

      used = true;
      return {
        ok: true,
        report: { sourceId: visit.sourceId, at: visit.at, status, verified: true },
        reason: 'Учебный визит учтён в этой демо-сессии.',
      };
    },
  };
}
