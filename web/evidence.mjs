// Демо · данные условные. No status decisions, storage or external inference.
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_DISTANCE = 6;
const clean = value => typeof value === 'string' ? value.trim() : '';

function normalize(text) {
  return clean(text).normalize('NFKC').toLowerCase()
    .replace(/[ʻʼ]/gu, "'")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
}

function validRow(row) {
  return clean(row?.id) && clean(row.sourceId) && clean(row.placeId) &&
    Number.isInteger(row.at) && row.at >= 0 && row.at < 1440;
}

// The caller scopes inputs to one service and one local day.
export function reviewRisk(review, history = []) {
  const signals = [];
  if (review?.verified !== true) signals.push('Визит не подтверждён.');
  if (!validRow(review)) return { level: 'unknown', signals: [...signals, 'Не хватает данных о визите.'] };

  const latest = new Map();
  for (const row of Array.isArray(history) ? history : []) {
    if (!validRow(row) || row.at > review.at || row.placeId !== review.placeId ||
        row.service !== review.service || row.id === review.id || row.sourceId === review.sourceId) continue;
    if (!latest.has(row.sourceId) || latest.get(row.sourceId).at <= row.at) latest.set(row.sourceId, row);
  }
  const others = [...latest.values()];
  const text = normalize(review.text);
  const hash = clean(review.photoHash);
  const sameText = [...text].length >= 40 && others.some(row => normalize(row.text) === text);
  const samePhoto = hash && others.some(row => clean(row.photoHash) === hash);
  const burst = others.filter(row => row.at >= review.at - 10).length >= 4;
  if (sameText) signals.push('Текст совпал с отзывом другой группы. Нужна ручная проверка.');
  if (samePhoto) signals.push('Отпечаток фото совпал у разных групп. Нужна ручная проверка.');
  if (burst) signals.push('Всплеск: за 10 минут написали минимум пять групп. Возможен общий заезд.');
  if (!others.length) signals.push('Нет истории других групп для сравнения.');
  if (!text && !hash) signals.push('Нет текста или отпечатка фото для сравнения.');
  if (sameText || samePhoto) return { level: 'review', signals };
  return { level: signals.length ? 'unknown' : 'low', signals };
}

export function evidenceMetrics(photoResult, riskResults = []) {
  let photo = null;
  if (photoResult?.duplicate === false) {
    if (photoResult.match === 'similar') photo = 100;
    if (photoResult.match === 'different') photo = 0;
  }
  const rows = Array.isArray(riskResults) ? riskResults : [];
  const low = rows.filter(row => row?.level === 'low').length;
  const total = low + rows.filter(row => row?.level === 'review').length;
  return { photo, integrity: total ? 100 * low / total : null };
}

function imageType(bytes) {
  const starts = (...pattern) => pattern.every((b, i) => bytes[i] === b);
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
  if (starts(255, 216, 255)) return 'image/jpeg';
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

// Average 8×8 cells before comparing neighbours, to suppress resize noise.
async function dHash(blob) {
  const bitmap = await createImageBitmap(blob, { resizeWidth: 72, resizeHeight: 64, resizeQuality: 'high' });
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 72;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 72, 64);
    ctx.drawImage(bitmap, 0, 0, 72, 64);
    const pixels = ctx.getImageData(0, 0, 72, 64).data;
    const gray = new Float64Array(9 * 8);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 72; x++) {
        const i = (72 * y + x) * 4;
        gray[(y >> 3) * 9 + (x >> 3)] += 299 * pixels[i] + 587 * pixels[i + 1] + 114 * pixels[i + 2];
      }
    }
    let bits = 0n;
    for (let i = 0; i < gray.length; i++) {
      if (i % 9 !== 8) bits = (bits << 1n) | BigInt(gray[i] > gray[i + 1]);
    }
    return bits;
  } finally {
    bitmap.close();
  }
}

function hamming(left, right) {
  let count = 0;
  for (let xor = left ^ right; xor; xor &= xor - 1n) count++;
  return count;
}

async function fingerprint(blob, label, reasons, needDigest = true) {
  function reject(message) {
    reasons.push(`${label}: ${message}`);
    return null;
  }
  if (!(blob instanceof Blob) || !blob.size) return reject('нет файла.');
  if (blob.size > MAX_BYTES) return reject('размер больше 8 МиБ.');
  try {
    const type = imageType(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
    if (!type || (blob.type && type !== blob.type)) return reject('нужен PNG, JPEG или WebP с верной подписью.');
    if (!globalThis.createImageBitmap || !globalThis.document) return reject('нужен браузер с декодером изображений.');
    const hash = await dHash(blob);
    let sha256 = null;
    if (needDigest && globalThis.crypto?.subtle) {
      try {
        const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
        sha256 = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
      } catch {
        reasons.push(`${label}: SHA-256 недоступен, проверяем только повторы.`);
      }
    }
    return { hash, sha256 };
  } catch {
    return reject('не удалось прочитать изображение.');
  }
}

async function comparePair(ad, guest, reasons) {
  if (!ad?.sha256 || !guest.sha256) return null;
  try {
    // Local static manifest only. Neither filenames nor dHash select an AI result.
    const { pairs, thresholds: [lo, hi] } = await import('./assets/evidence/pairs.mjs');
    const pair = pairs.find(p => p.advertised.sha256 === ad.sha256 && p.guest.sha256 === guest.sha256);
    if (!pair) return null;
    if (pair.score > hi) return 'similar';
    if (pair.score < lo) return 'different';
    reasons.push('Сходство в зоне неопределённости CLIP.');
    return 'unknown';
  } catch {
    return null;
  }
}

export async function inspectPhoto(input = {}) {
  const { advertised, guest, archive } = input ?? {};
  const reasons = [];
  const visitor = await fingerprint(guest, 'Фото гостя', reasons);
  if (!visitor) return { match: 'unknown', duplicate: null, method: 'none', reasons };
  const ad = await fingerprint(advertised, 'Фото площадки', reasons);
  const files = Array.isArray(archive) ? archive : [];
  const matches = item => item && hamming(visitor.hash, item.hash) <= MAX_DISTANCE;
  let complete = Boolean(ad && files.length);
  let source = matches(ad) ? 'с рекламным фото' : null;
  if (!files.length) reasons.push('Архив пуст: повторы в нём не проверены.');
  for (let i = 0; !source && i < files.length; i++) {
    const previous = await fingerprint(files[i], `Архив, фото ${i + 1}`, reasons, false);
    if (!previous) complete = false;
    if (matches(previous)) source = 'с фото из архива';
  }
  const duplicate = source ? true : complete ? false : null;
  if (source) reasons.push(`Возможен повтор: сходство ${source}. Проверьте источник.`);
  if (duplicate === false) reasons.push('Среди переданных снимков повтор не найден.');

  const match = await comparePair(ad, visitor, reasons);
  if (!match) reasons.push('Для этой пары нет доступного расчёта CLIP. Данных о сходстве сцен недостаточно.');
  if (match === 'similar') reasons.push('Демо · данные условные. Сцены бассейна похожи. Это не подтверждает работу бассейна сегодня.');
  if (match === 'different') reasons.push('Демо · данные условные. Вид бассейна различается. Уточните ракурс и источник.');
  return { match: match ?? 'unknown', duplicate, method: match ? 'CLIP (предрасчёт) + dHash' : 'dHash', reasons };
}
