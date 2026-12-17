import type { BeadColor, RGB } from '../core/types';
import { hexToRgb, labDistSq, rgbToHex, rgbToLab } from './color';

/**
 * Corte mediano (median cut): divide o cubo RGB recursivamente na dimensão
 * de maior amplitude até obter `k` caixas; cada caixa vira a média de seus pixels.
 */
export function medianCut(pixels: RGB[], k: number): RGB[] {
  if (pixels.length === 0 || k <= 0) return [];
  type Box = { px: RGB[]; range: number; ch: 'r' | 'g' | 'b' };
  const makeBox = (px: RGB[]): Box => {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0;
    for (const p of px) {
      if (p.r < rMin) rMin = p.r; if (p.r > rMax) rMax = p.r;
      if (p.g < gMin) gMin = p.g; if (p.g > gMax) gMax = p.g;
      if (p.b < bMin) bMin = p.b; if (p.b > bMax) bMax = p.b;
    }
    const rr = rMax - rMin, gr = gMax - gMin, br = bMax - bMin;
    const ch = rr >= gr && rr >= br ? 'r' : gr >= br ? 'g' : 'b';
    return { px, range: Math.max(rr, gr, br), ch };
  };
  const boxes: Box[] = [makeBox(pixels)];
  while (boxes.length < k) {
    let best = -1, bestScore = 0;
    for (let i = 0; i < boxes.length; i++) {
      const bx = boxes[i];
      if (bx.px.length < 2 || bx.range === 0) continue;
      const score = bx.range * Math.sqrt(bx.px.length);
      if (score > bestScore) { bestScore = score; best = i; }
    }
    if (best < 0) break;
    const bx = boxes[best];
    const sorted = [...bx.px].sort((a, b) => a[bx.ch] - b[bx.ch]);
    const mid = sorted.length >> 1;
    boxes.splice(best, 1, makeBox(sorted.slice(0, mid)), makeBox(sorted.slice(mid)));
  }
  return boxes.map(({ px }) => {
    let r = 0, g = 0, b = 0;
    for (const p of px) { r += p.r; g += p.g; b += p.b; }
    return { r: r / px.length, g: g / px.length, b: b / px.length };
  });
}

/** Busca da cor mais próxima (em Lab) com cache por valor RGB. */
export class NearestMatcher {
  private labs: Array<[number, number, number]>;
  private cache = new Map<number, number>();
  constructor(private colors: RGB[]) {
    this.labs = colors.map((c) => rgbToLab(c.r, c.g, c.b));
  }
  get size(): number {
    return this.colors.length;
  }
  rgb(i: number): RGB {
    return this.colors[i];
  }
  nearest(r: number, g: number, b: number, allowed?: Uint8Array): number {
    r = Math.round(r); g = Math.round(g); b = Math.round(b);
    const key = (r << 16) | (g << 8) | b;
    if (!allowed) {
      const hit = this.cache.get(key);
      if (hit !== undefined) return hit;
    }
    const lab = rgbToLab(r, g, b);
    let best = -1, bestD = Infinity;
    for (let i = 0; i < this.labs.length; i++) {
      if (allowed && !allowed[i]) continue;
      const d = labDistSq(lab, this.labs[i]);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (!allowed) this.cache.set(key, best);
    return best;
  }
}

/**
 * Escolhe até `max` cores da paleta que melhor representam a imagem:
 * mapeia cada pixel para a cor mais próxima e elimina gulosamente a cor
 * menos usada, redistribuindo seus pixels, até restarem `max` cores.
 */
export function selectPaletteSubset(pixels: RGB[], palette: RGB[], max: number): Uint8Array {
  const matcher = new NearestMatcher(palette);
  const allowed = new Uint8Array(palette.length).fill(1);
  const assign = new Int32Array(pixels.length);
  const counts = new Array<number>(palette.length).fill(0);
  pixels.forEach((p, i) => {
    const n = matcher.nearest(p.r, p.g, p.b);
    assign[i] = n;
    counts[n]++;
  });
  // Cores nunca usadas saem primeiro.
  for (let i = 0; i < palette.length; i++) if (counts[i] === 0) allowed[i] = 0;
  let active = allowed.reduce((s, v) => s + v, 0);
  while (active > Math.max(1, max)) {
    let worst = -1, worstCount = Infinity;
    for (let i = 0; i < palette.length; i++) {
      if (allowed[i] && counts[i] < worstCount) { worstCount = counts[i]; worst = i; }
    }
    allowed[worst] = 0;
    active--;
    for (let i = 0; i < pixels.length; i++) {
      if (assign[i] !== worst) continue;
      const p = pixels[i];
      const n = matcher.nearest(p.r, p.g, p.b, allowed);
      assign[i] = n;
      counts[n]++;
    }
    counts[worst] = 0;
  }
  return allowed;
}

export interface QuantizeResult {
  /** índice em `colors` ou -1 (vazio). */
  cells: number[];
  colors: BeadColor[];
}

/**
 * Mapeia a imagem (já redimensionada) para as cores dadas, com dithering
 * Floyd–Steinberg opcional. Retorna apenas as cores efetivamente usadas,
 * ordenadas da mais usada para a menos usada.
 */
export function mapToColors(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  colors: BeadColor[],
  dithering: boolean,
  alphaThreshold: number,
): QuantizeResult {
  const rgbs = colors.map((c) => hexToRgb(c.hex));
  const matcher = new NearestMatcher(rgbs);
  const n = width * height;
  const raw = new Int32Array(n).fill(-1);
  const buf = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    buf[i * 3] = data[i * 4];
    buf[i * 3 + 1] = data[i * 4 + 1];
    buf[i * 3 + 2] = data[i * 4 + 2];
  }
  const spread = (x: number, y: number, er: number, eg: number, eb: number, f: number) => {
    if (x < 0 || x >= width || y >= height) return;
    const j = y * width + x;
    if (data[j * 4 + 3] < alphaThreshold) return;
    buf[j * 3] += er * f;
    buf[j * 3 + 1] += eg * f;
    buf[j * 3 + 2] += eb * f;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (data[i * 4 + 3] < alphaThreshold) continue;
      const r = Math.min(255, Math.max(0, buf[i * 3]));
      const g = Math.min(255, Math.max(0, buf[i * 3 + 1]));
      const b = Math.min(255, Math.max(0, buf[i * 3 + 2]));
      const k = matcher.nearest(r, g, b);
      raw[i] = k;
      if (dithering) {
        const c = rgbs[k];
        const er = r - c.r, eg = g - c.g, eb = b - c.b;
        spread(x + 1, y, er, eg, eb, 7 / 16);
        spread(x - 1, y + 1, er, eg, eb, 3 / 16);
        spread(x, y + 1, er, eg, eb, 5 / 16);
        spread(x + 1, y + 1, er, eg, eb, 1 / 16);
      }
    }
  }
  return compactColors(Array.from(raw), colors);
}

/** Remove cores não usadas e ordena por uso (desc). */
export function compactColors(cells: number[], colors: BeadColor[]): QuantizeResult {
  const counts = new Array<number>(colors.length).fill(0);
  for (const c of cells) if (c >= 0) counts[c]++;
  const order = colors
    .map((_, i) => i)
    .filter((i) => counts[i] > 0)
    .sort((a, b) => counts[b] - counts[a] || a - b);
  const remap = new Map<number, number>();
  order.forEach((old, idx) => remap.set(old, idx));
  return {
    cells: cells.map((c) => (c >= 0 ? remap.get(c)! : -1)),
    colors: order.map((i) => colors[i]),
  };
}

export function autoColorsFromRgb(list: RGB[]): BeadColor[] {
  return list.map((c, i) => {
    const code = `A${String(i + 1).padStart(2, '0')}`;
    return { id: code, code, name: `Cor ${i + 1}`, hex: rgbToHex(c) };
  });
}
