"""Local CLIP experiment for the checked-in synthetic pools. No network or uploads."""

import argparse
import hashlib
import json
from functools import cache
from itertools import product
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image, ImageOps

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[1] / 'web/assets/evidence'
WEIGHTS = '583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299'
MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32)
STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


@cache
def vector(session, path):
    with Image.open(path) as im:
        frame = ImageOps.fit(im.convert('RGB'), (224, 224), Image.Resampling.BICUBIC)
    pixels = (np.asarray(frame, dtype=np.float32) / 255 - MEAN) / STD
    batch = pixels.transpose(2, 0, 1)[None, :]
    features = session.run(['image_embeds'], {'pixel_values': batch})[0][0]
    length = np.linalg.norm(features)
    if not np.isfinite(length) or length <= 0:
        raise ValueError(f'Некорректный вектор: {path}')
    return features / length


def measure(session, folder, scenes):
    # Two views per design. Labels are set by design identity, never by the score.
    for left, right in product(scenes, repeat=2):
        a, b = folder / f'{left}0.webp', folder / f'{right}1.webp'
        score = float(vector(session, a) @ vector(session, b))
        yield {
            'advertised': {'file': a.name, 'sha256': digest(a)},
            'guest': {'file': b.name, 'sha256': digest(b)},
            'label': 'similar' if left == right else 'different',
            'score': round(score, 6),
        }


def calibrate(rows):
    best_negative = max(r['score'] for r in rows if r['label'] == 'different')
    worst_positive = min(r['score'] for r in rows if r['label'] == 'similar')
    # Abstain throughout the gap (or overlap), with a minimum width of 0.01.
    margin = max(0.005, abs(worst_positive - best_negative) / 2)
    midpoint = (worst_positive + best_negative) / 2
    return [round(midpoint - margin, 6), round(midpoint + margin, 6)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('model', type=Path)
    parser.add_argument('--write', action='store_true', help='Обновить учебный предрасчёт')
    args = parser.parse_args()
    if not args.model.is_file() or digest(args.model) != WEIGHTS:
        parser.error('Нужен vision_model_quantized.onnx с SHA-256 из docs/evidence.md')
    session = ort.InferenceSession(str(args.model), providers=['CPUExecutionProvider'])
    calibration = list(measure(session, HERE / 'calibration', ['sport', 'spa', 'beach']))
    lo, hi = calibrate(calibration)
    for row in calibration:
        print(row['advertised']['file'], row['guest']['file'], row['label'], row['score'])
    print('Пороги:', lo, hi)
    pairs = list(measure(session, ASSETS, ['ridge', 'lanes']))
    fp = fn = abstain = 0
    for pair in pairs:
        score = pair['score']
        prediction = 'similar' if score > hi else 'different' if score < lo else 'unknown'
        fp += prediction == 'similar' and pair['label'] == 'different'
        fn += prediction == 'different' and pair['label'] == 'similar'
        abstain += prediction == 'unknown'
        print(pair['advertised']['file'], pair['guest']['file'], pair['label'], score, prediction)
    print(f'FP={fp} FN={fn} unknown={abstain} n={len(pairs)}')
    if args.write:
        data = '// Демо · данные условные. Генератор: tools/evidence/clip.py\n'
        data += f'export const thresholds = [{lo}, {hi}];\n'
        data += 'export const pairs = ' + json.dumps(pairs, indent=2) + ';\n'
        (ASSETS / 'pairs.mjs').write_text(data, encoding='utf-8')


if __name__ == '__main__':
    main()
