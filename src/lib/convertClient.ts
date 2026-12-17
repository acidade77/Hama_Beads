import type { BeadColor, BeadGrid, ConversionSettings } from '../core/types';
import type { RawImage } from './imageOps';
import type { ConvertRequest, ConvertResponse } from '../workers/convert.worker';
import { convertImage } from './converter';

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (g: BeadGrid) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL('../workers/convert.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<ConvertResponse>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if ('error' in e.data) p.reject(new Error(e.data.error));
      else p.resolve(e.data.grid);
    };
    return worker;
  } catch {
    return null;
  }
}

/** Converte em um Web Worker para não travar a interface (com fallback síncrono). */
export function convertInWorker(img: RawImage, settings: ConversionSettings, palette: BeadColor[] | null): Promise<BeadGrid> {
  const w = getWorker();
  if (!w) return Promise.resolve(convertImage(img, settings, palette));
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const msg: ConvertRequest = { id, width: img.width, height: img.height, data: img.data, settings, palette };
    w.postMessage(msg, [img.data.buffer]);
  });
}
