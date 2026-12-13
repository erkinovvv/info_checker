import { decodePhoto, photoInputError } from './evidence.mjs';

// Same vision encoder and RGB normalization as tools/evidence/clip.py.
const WEIGHTS = 'https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/6b7c523703ae26e39be4b03774966f8571c7f523/onnx/vision_model_quantized.onnx';
const ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const SIZE = 224;
const MEAN = [0.48145466, 0.4578275, 0.40821073];
const STD = [0.26862954, 0.26130258, 0.27577711];
let model;

async function download(url, digest) {
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer', integrity: `sha256-${digest}`,
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.arrayBuffer();
}

async function loadModel() {
  const [runtime, loader, binary, weights] = await Promise.all([
    download(ORT + 'ort.wasm.min.mjs', 'bvcm81W3kRKffd8/YueHeha5t3er6HAEuKswbmuc8mU='),
    download(ORT + 'ort-wasm-simd-threaded.mjs', 'MN2FHZwAYilAUA9x3dL/iCDFy2UnCBYIAXW5WHBThag='),
    download(ORT + 'ort-wasm-simd-threaded.wasm', 'ca7wSVnFwbbeRhtlOOIFjjBmEANKharSdC0Mf9RTP+Q='),
    download(WEIGHTS, 'WD/REQpRRmeBL+59aElSqvgqmblZdgyNfcp+CrmDkpk='),
  ]);
  // Import only checked bytes; don't let the runtime resolve other CDN resources.
  const script = bytes => URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
  const entry = script(runtime);
  const mjs = script(loader);
  const wasm = URL.createObjectURL(new Blob([binary], { type: 'application/wasm' }));
  try {
    const ort = await import(entry);
    Object.assign(ort.env.wasm, { numThreads: 1, wasmPaths: { mjs, wasm }, initTimeout: 30_000 });
    const session = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] });
    return async pixels => {
      const pixel_values = new ort.Tensor('float32', pixels, [1, 3, SIZE, SIZE]);
      const output = await session.run({ pixel_values }, ['image_embeds']);
      return output.image_embeds.data;
    };
  } finally {
    URL.revokeObjectURL(entry);
    URL.revokeObjectURL(mjs);
    URL.revokeObjectURL(wasm);
  }
}

async function preprocess(file) {
  const error = await photoInputError(file);
  if (error) throw new Error(error);
  const bitmap = await decodePhoto(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.imageSmoothingQuality = 'high';
    const { width, height } = bitmap;
    const side = Math.min(width, height);
    ctx.drawImage(bitmap, (width - side) / 2, (height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    const rgba = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const plane = SIZE * SIZE;
    const pixels = new Float32Array(3 * plane);
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < plane; i++) {
        pixels[c * plane + i] = (rgba[4 * i + c] / 255 - MEAN[c]) / STD[c];
      }
    }
    return pixels;
  } finally {
    bitmap.close?.();
  }
}

function cosine(a, b) {
  let dot = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  const score = dot / Math.sqrt(aa * bb);
  if (!Number.isFinite(score)) throw new Error('Некорректный вектор CLIP.');
  return Math.max(-1, Math.min(1, score));
}

// Caller must obtain explicit consent before invoking, not on file selection.
export async function analyzeNewPhotos({ advertised, guest }) {
  const a = await preprocess(advertised);
  const b = await preprocess(guest);
  model ??= loadModel().catch(cause => {
    model = undefined;
    throw new Error('Не удалось загрузить CLIP. Проверьте соединение и поддержку WebAssembly.', { cause });
  });
  const embed = await model;
  return { similarity: cosine(await embed(a), await embed(b)) };
}
