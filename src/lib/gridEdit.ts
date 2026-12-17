import type { BeadColor, BeadGrid } from '../core/types';
import { hexToRgb, labDistSq, rgbToLab } from './color';

/** Todas as funções retornam uma NOVA grade (imutável), para o histórico funcionar. */

export function setCell(grid: BeadGrid, cell: number, colorIndex: number): BeadGrid {
  if (grid.cells[cell] === colorIndex) return grid;
  const cells = grid.cells.slice();
  cells[cell] = colorIndex;
  return { ...grid, cells };
}

/** Garante que a cor existe na grade; retorna a grade e o índice da cor. */
export function ensureColor(grid: BeadGrid, color: BeadColor): { grid: BeadGrid; index: number } {
  const i = grid.colors.findIndex((c) => c.id === color.id);
  if (i >= 0) return { grid, index: i };
  return { grid: { ...grid, colors: [...grid.colors, color] }, index: grid.colors.length };
}

/** Substitui todas as miçangas de uma cor por outra. */
export function replaceColor(grid: BeadGrid, fromIndex: number, to: BeadColor): BeadGrid {
  const ens = ensureColor(grid, to);
  if (ens.index === fromIndex) return grid;
  const cells = ens.grid.cells.map((c) => (c === fromIndex ? ens.index : c));
  return { ...ens.grid, cells };
}

/** Remove uma cor, trocando suas miçangas pela cor restante mais parecida. */
export function removeColor(grid: BeadGrid, index: number): BeadGrid {
  if (grid.colors.length <= 1) return grid;
  const target = hexToRgb(grid.colors[index].hex);
  const tl = rgbToLab(target.r, target.g, target.b);
  let best = -1, bestD = Infinity;
  grid.colors.forEach((c, i) => {
    if (i === index) return;
    const { r, g, b } = hexToRgb(c.hex);
    const d = labDistSq(tl, rgbToLab(r, g, b));
    if (d < bestD) { bestD = d; best = i; }
  });
  const colors = grid.colors.filter((_, i) => i !== index);
  const newBest = best > index ? best - 1 : best;
  const cells = grid.cells.map((c) => (c === index ? newBest : c > index ? c - 1 : c));
  return { ...grid, colors, cells };
}
