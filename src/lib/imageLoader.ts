import type { CropRect, Rotation } from '../core/types';
import type { RawImage } from './imageOps';

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ACCEPTED_EXT = /\.(jpe?g|png|webp)$/i;
export const MAX_FILE_BYTES = 30 * 1024 * 1024;

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_TYPES.includes(file.type) && !ACCEPTED_EXT.test(file.name)) {
    return 'Formato não suportado. Use JPG, JPEG, PNG ou WEBP.';
  }
  if (file.size > MAX_FILE_BYTES) return 'Arquivo muito grande (máximo de 30 MB).';
  if (file.size === 0) return 'O arquivo está vazio.';
  return null;
}

export async function decodeImage(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob);
  } catch {
    throw new Error('Não foi possível ler a imagem. O arquivo pode estar corrompido.');
  }
}

/** Desenha a imagem girada em um canvas (sem recorte). */
export function rotatedCanvas(img: ImageBitmap, rotation: Rotation, maxSide = 4096): HTMLCanvasElement {
  const swap = rotation === 90 || rotation === 270;
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);
  const c = document.createElement('canvas');
  c.width = swap ? h : w;
  c.height = swap ? w : h;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return c;
}

/**
 * Gera os pixels da área recortada, em resolução suficiente para a média de área
 * (até ~8 pixels de origem por miçanga), sem perder a imagem original.
 */
export function extractPixels(
  img: ImageBitmap,
  rotation: Rotation,
  crop: CropRect,
  gridW: number,
  gridH: number,
): RawImage {
  const rotated = rotatedCanvas(img, rotation);
  const sx = crop.x * rotated.width;
  const sy = crop.y * rotated.height;
  const sw = Math.max(1, crop.w * rotated.width);
  const sh = Math.max(1, crop.h * rotated.height);
  const factor = Math.min(8, Math.max(1, Math.floor(Math.min(sw / gridW, sh / gridH))));
  const tw = Math.max(gridW, Math.min(Math.round(sw), gridW * factor));
  const th = Math.max(gridH, Math.min(Math.round(sh), gridH * factor));
  const c = document.createElement('canvas');
  c.width = tw;
  c.height = th;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(rotated, sx, sy, sw, sh, 0, 0, tw, th);
  const data = ctx.getImageData(0, 0, tw, th).data;
  return { width: tw, height: th, data };
}

export function cropAspect(img: { width: number; height: number }, rotation: Rotation, crop: CropRect): number {
  const swap = rotation === 90 || rotation === 270;
  const w = (swap ? img.height : img.width) * crop.w;
  const h = (swap ? img.width : img.height) * crop.h;
  return w / h;
}
