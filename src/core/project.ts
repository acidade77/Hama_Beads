import type { BeadProject } from './types';
import { UNIVERSAL_PALETTE } from './palettes';

export function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function newProject(name = 'Novo projeto'): BeadProject {
  const now = Date.now();
  return {
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
    sourceImage: null,
    sourceName: null,
    rotation: 0,
    crop: { x: 0, y: 0, w: 1, h: 1 },
    settings: {
      width: 32,
      height: 32,
      keepAspect: true,
      paletteId: UNIVERSAL_PALETTE.id,
      maxColors: 16,
      dithering: false,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      alphaThreshold: 128,
      sampling: 'average',
    },
    beadSize: { preset: '5', mm: 5 },
    grid: null,
    thumbnail: null,
    guided: null,
  };
}

/**
 * Nome do projeto a partir do arquivo. Fotos da câmera e do WhatsApp costumam ter
 * nomes como "IMG_20261218_163120" ou "1797622222336846…": nesses casos usamos a data.
 */
export function nameFromFile(fileName: string, now = new Date()): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  const generic =
    !base ||
    /^(img|pxl|dsc|dcim|photo|foto|image|imagem|screenshot|captura|whatsapp image)[\s_-]?/i.test(base) ||
    (base.replace(/[^0-9]/g, '').length >= 8 && base.replace(/[0-9\s_.-]/g, '').length <= 2);
  return generic ? `Projeto ${now.toLocaleDateString('pt-BR')}` : base.slice(0, 60);
}
