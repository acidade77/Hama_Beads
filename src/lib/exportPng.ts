import type { BeadGrid } from '../core/types';
import { contrastText } from './color';
import { renderGridCanvas } from './thumbnail';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function canvasBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Falha ao gerar PNG'))), 'image/png'));
}

/** PNG da Pixel Art: cada miçanga vira um quadrado de `scale` pixels (fundo transparente). */
export function pixelArtPng(grid: BeadGrid, scale: number): Promise<Blob> {
  return canvasBlob(renderGridCanvas(grid, scale));
}

/** PNG com grade, linhas a cada 10, coordenadas e (opcional) números das cores. */
export function gridPng(grid: BeadGrid, cell: number, withNumbers: boolean): Promise<Blob> {
  const margin = Math.max(18, Math.round(cell * 1.1));
  const c = document.createElement('canvas');
  c.width = grid.width * cell + margin * 2;
  c.height = grid.height * cell + margin * 2;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(renderGridCanvas(grid, cell, { gridLines: false, background: '#FFFFFF' }), margin, margin);
  ctx.beginPath();
  for (let x = 0; x <= grid.width; x++) {
    ctx.moveTo(margin + x * cell + 0.5, margin);
    ctx.lineTo(margin + x * cell + 0.5, margin + grid.height * cell);
  }
  for (let y = 0; y <= grid.height; y++) {
    ctx.moveTo(margin, margin + y * cell + 0.5);
    ctx.lineTo(margin + grid.width * cell, margin + y * cell + 0.5);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  for (let x = 0; x <= grid.width; x += 10) {
    ctx.moveTo(margin + x * cell + 0.5, margin);
    ctx.lineTo(margin + x * cell + 0.5, margin + grid.height * cell);
  }
  for (let y = 0; y <= grid.height; y += 10) {
    ctx.moveTo(margin, margin + y * cell + 0.5);
    ctx.lineTo(margin + grid.width * cell, margin + y * cell + 0.5);
  }
  ctx.strokeStyle = '#6d28d9';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#334';
  ctx.font = `600 ${Math.max(9, Math.min(14, cell * 0.5))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const step = cell >= 16 ? 1 : 5;
  for (let x = 0; x < grid.width; x++) {
    if ((x + 1) % step && x) continue;
    ctx.fillText(String(x + 1), margin + x * cell + cell / 2, margin / 2);
    ctx.fillText(String(x + 1), margin + x * cell + cell / 2, c.height - margin / 2);
  }
  for (let y = 0; y < grid.height; y++) {
    if ((y + 1) % step && y) continue;
    ctx.fillText(String(y + 1), margin / 2, margin + y * cell + cell / 2);
    ctx.fillText(String(y + 1), c.width - margin / 2, margin + y * cell + cell / 2);
  }
  if (withNumbers && cell >= 14) {
    ctx.font = `600 ${Math.floor(cell * 0.42)}px sans-serif`;
    for (let y = 0; y < grid.height; y++) {
      for (let x = 0; x < grid.width; x++) {
        const ci = grid.cells[y * grid.width + x];
        if (ci < 0) continue;
        ctx.fillStyle = contrastText(grid.colors[ci].hex);
        ctx.fillText(String(ci + 1), margin + x * cell + cell / 2, margin + y * cell + cell / 2 + 0.5);
      }
    }
  }
  return canvasBlob(c);
}
