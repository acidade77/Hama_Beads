import type { BeadColor, BeadGrid, ConversionSettings, RGB } from '../core/types';
import { adjustImage, resizeArea, resizeDominant, type RawImage } from './imageOps';
import { autoColorsFromRgb, mapToColors, medianCut, selectPaletteSubset } from './quantize';
import { hexToRgb } from './color';

export const MIN_GRID = 4;
export const MAX_GRID = 200;
export const MAX_COLORS_LIMIT = 64;

/**
 * Pipeline completo de conversão (puro, roda no Web Worker e nos testes):
 * 1. redimensiona por média de área; 2. ajusta brilho/contraste/saturação;
 * 3. escolhe as cores (paleta + limite, ou corte mediano no modo automático);
 * 4. mapeia cada pixel para uma miçanga (com dithering opcional).
 */
export function convertImage(
  src: RawImage,
  settings: ConversionSettings,
  palette: BeadColor[] | null,
): BeadGrid {
  const w = Math.max(MIN_GRID, Math.min(MAX_GRID, Math.round(settings.width)));
  const h = Math.max(MIN_GRID, Math.min(MAX_GRID, Math.round(settings.height)));
  const resize = settings.sampling === 'dominant' ? resizeDominant : resizeArea;
  const resized = src.width === w && src.height === h ? src : resize(src, w, h);
  const adjusted = adjustImage(resized, settings.brightness, settings.contrast, settings.saturation);
  const { data } = adjusted;

  const opaque: RGB[] = [];
  for (let i = 0; i < w * h; i++) {
    if (data[i * 4 + 3] >= settings.alphaThreshold) {
      opaque.push({ r: data[i * 4], g: data[i * 4 + 1], b: data[i * 4 + 2] });
    }
  }
  const maxColors = Math.max(1, Math.min(MAX_COLORS_LIMIT, Math.round(settings.maxColors)));

  let candidates: BeadColor[];
  if (!palette || palette.length === 0) {
    candidates = autoColorsFromRgb(medianCut(opaque, maxColors));
  } else {
    const allowed = selectPaletteSubset(opaque, palette.map((c) => hexToRgb(c.hex)), maxColors);
    candidates = palette.filter((_, i) => allowed[i]);
  }
  if (candidates.length === 0) {
    return { width: w, height: h, colors: [], cells: new Array(w * h).fill(-1) };
  }
  const result = mapToColors(data, w, h, candidates, settings.dithering, settings.alphaThreshold);
  let colors = result.colors;
  if (!palette || palette.length === 0) {
    // Renumera as cores automáticas na ordem de uso.
    colors = autoColorsFromRgb(colors.map((c) => hexToRgb(c.hex)));
  }
  return { width: w, height: h, colors, cells: result.cells };
}

/** Calcula a altura proporcional a partir da largura e da proporção do recorte. */
export function proportionalHeight(width: number, aspect: number): number {
  return Math.max(MIN_GRID, Math.min(MAX_GRID, Math.round(width / aspect)));
}
