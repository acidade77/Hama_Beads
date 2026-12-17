import type { BeadGrid } from '../core/types';

/** Desenha a grade em um canvas, `cell` pixels por miçanga. */
export function renderGridCanvas(grid: BeadGrid, cell: number, opts: { gridLines?: boolean; background?: string | null } = {}): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = grid.width * cell;
  c.height = grid.height * cell;
  const ctx = c.getContext('2d')!;
  if (opts.background) {
    ctx.fillStyle = opts.background;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  for (let y = 0; y < grid.height; y++) {
    for (let x = 0; x < grid.width; x++) {
      const ci = grid.cells[y * grid.width + x];
      if (ci < 0) continue;
      ctx.fillStyle = grid.colors[ci].hex;
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
  if (opts.gridLines && cell >= 4) {
    ctx.beginPath();
    for (let x = 0; x <= grid.width; x++) {
      ctx.moveTo(x * cell + 0.5, 0);
      ctx.lineTo(x * cell + 0.5, c.height);
    }
    for (let y = 0; y <= grid.height; y++) {
      ctx.moveTo(0, y * cell + 0.5);
      ctx.lineTo(c.width, y * cell + 0.5);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  return c;
}

export function gridThumbnail(grid: BeadGrid): string {
  const cell = Math.max(1, Math.floor(240 / Math.max(grid.width, grid.height)));
  return renderGridCanvas(grid, cell, { background: '#1a1e33' }).toDataURL('image/png');
}
