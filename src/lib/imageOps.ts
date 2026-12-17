import { clamp } from './color';

export interface RawImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes por pixel. */
  data: Uint8ClampedArray;
}

/**
 * Redimensiona por média de área (box filter) ponderada pelo alfa.
 * Cada pixel de destino recebe a média exata de todos os pixels de origem que ele cobre,
 * o que preserva melhor as cores e os detalhes do que o vizinho mais próximo.
 */
export function resizeArea(src: RawImage, tw: number, th: number): RawImage {
  const out = new Uint8ClampedArray(tw * th * 4);
  const sx = src.width / tw;
  const sy = src.height / th;
  const sd = src.data;
  for (let ty = 0; ty < th; ty++) {
    const y0 = ty * sy;
    const y1 = y0 + sy;
    for (let tx = 0; tx < tw; tx++) {
      const x0 = tx * sx;
      const x1 = x0 + sx;
      let r = 0, g = 0, b = 0, a = 0, wsum = 0;
      for (let y = Math.floor(y0); y < Math.ceil(y1) && y < src.height; y++) {
        const wy = Math.min(y + 1, y1) - Math.max(y, y0);
        if (wy <= 0) continue;
        for (let x = Math.floor(x0); x < Math.ceil(x1) && x < src.width; x++) {
          const wx = Math.min(x + 1, x1) - Math.max(x, x0);
          if (wx <= 0) continue;
          const w = wx * wy;
          const i = (y * src.width + x) * 4;
          const alpha = sd[i + 3] / 255;
          const wa = w * alpha;
          r += sd[i] * wa;
          g += sd[i + 1] * wa;
          b += sd[i + 2] * wa;
          a += sd[i + 3] * w;
          wsum += w;
        }
      }
      const o = (ty * tw + tx) * 4;
      const alphaSum = a / 255;
      if (alphaSum > 0) {
        out[o] = r / alphaSum;
        out[o + 1] = g / alphaSum;
        out[o + 2] = b / alphaSum;
      }
      out[o + 3] = wsum > 0 ? a / wsum : 0;
    }
  }
  return { width: tw, height: th, data: out };
}

/** Ajusta brilho, contraste e saturação (cada um em -100..100). Retorna uma cópia. */
export function adjustImage(
  img: RawImage,
  brightness: number,
  contrast: number,
  saturation: number,
): RawImage {
  const data = new Uint8ClampedArray(img.data);
  if (brightness === 0 && contrast === 0 && saturation === 0) return { ...img, data };
  const bOff = (brightness / 100) * 255 * 0.5;
  const c = (contrast / 100) * 255;
  const cf = (259 * (c + 255)) / (255 * (259 - c));
  const s = 1 + saturation / 100;
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];
    r = cf * (r - 128) + 128 + bOff;
    g = cf * (g - 128) + 128 + bOff;
    b = cf * (b - 128) + 128 + bOff;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    r = l + (r - l) * s;
    g = l + (g - l) * s;
    b = l + (b - l) * s;
    data[i] = clamp(r, 0, 255);
    data[i + 1] = clamp(g, 0, 255);
    data[i + 2] = clamp(b, 0, 255);
  }
  return { ...img, data };
}

/**
 * Redimensiona escolhendo a cor DOMINANTE de cada bloco (ideal para desenhos,
 * logotipos e pixel art): evita as cores intermediárias que a média cria nas bordas.
 */
export function resizeDominant(src: RawImage, tw: number, th: number): RawImage {
  const out = new Uint8ClampedArray(tw * th * 4);
  const sx = src.width / tw;
  const sy = src.height / th;
  const sd = src.data;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let ty = 0; ty < th; ty++) {
    const ya = Math.floor(ty * sy);
    const yb = Math.max(ya + 1, Math.min(src.height, Math.floor((ty + 1) * sy)));
    for (let tx = 0; tx < tw; tx++) {
      const xa = Math.floor(tx * sx);
      const xb = Math.max(xa + 1, Math.min(src.width, Math.floor((tx + 1) * sx)));
      buckets.clear();
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          const i = (y * src.width + x) * 4;
          const key = sd[i + 3] < 128 ? -1 : ((sd[i] >> 4) << 8) | ((sd[i + 1] >> 4) << 4) | (sd[i + 2] >> 4);
          let bk = buckets.get(key);
          if (!bk) {
            bk = { n: 0, r: 0, g: 0, b: 0 };
            buckets.set(key, bk);
          }
          bk.n++;
          bk.r += sd[i];
          bk.g += sd[i + 1];
          bk.b += sd[i + 2];
        }
      }
      let bestKey = -1, best: { n: number; r: number; g: number; b: number } | null = null;
      for (const [k, v] of buckets) if (!best || v.n > best.n) { best = v; bestKey = k; }
      const o = (ty * tw + tx) * 4;
      if (best && bestKey !== -1) {
        out[o] = best.r / best.n;
        out[o + 1] = best.g / best.n;
        out[o + 2] = best.b / best.n;
        out[o + 3] = 255;
      }
    }
  }
  return { width: tw, height: th, data: out };
}
