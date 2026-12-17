/// <reference lib="webworker" />
import { convertImage } from '../lib/converter';
import type { BeadColor, BeadGrid, ConversionSettings } from '../core/types';

export interface ConvertRequest {
  id: number;
  width: number;
  height: number;
  data: Uint8ClampedArray;
  settings: ConversionSettings;
  palette: BeadColor[] | null;
}

export type ConvertResponse = { id: number; grid: BeadGrid } | { id: number; error: string };

self.onmessage = (e: MessageEvent<ConvertRequest>) => {
  const { id, width, height, data, settings, palette } = e.data;
  try {
    const grid = convertImage({ width, height, data }, settings, palette);
    (self as unknown as Worker).postMessage({ id, grid } satisfies ConvertResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) } satisfies ConvertResponse);
  }
};
