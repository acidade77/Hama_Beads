import type { BeadColor, BeadGrid, BeadSize } from '../core/types';

export interface MaterialRow {
  index: number;
  color: BeadColor;
  count: number;
  /** 0..100 */
  percent: number;
}

export interface MaterialsSummary {
  rows: MaterialRow[];
  total: number;
  empty: number;
}

/** Contagem exata de miçangas por cor, a partir da grade convertida. */
export function countMaterials(grid: BeadGrid): MaterialsSummary {
  const counts = new Array<number>(grid.colors.length).fill(0);
  let empty = 0;
  for (const c of grid.cells) {
    if (c >= 0 && c < counts.length) counts[c]++;
    else empty++;
  }
  const total = counts.reduce((s, v) => s + v, 0);
  const rows = grid.colors
    .map((color, index) => ({
      index,
      color,
      count: counts[index],
      percent: total > 0 ? (counts[index] / total) * 100 : 0,
    }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.index - b.index);
  return { rows, total, empty };
}

/** Dimensões físicas aproximadas da montagem, em centímetros. */
export function physicalSize(grid: { width: number; height: number }, bead: BeadSize) {
  return {
    widthCm: (grid.width * bead.mm) / 10,
    heightCm: (grid.height * bead.mm) / 10,
  };
}

export function formatNumber(n: number, digits = 1): string {
  return n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function materialsCsv(grid: BeadGrid, bead: BeadSize, title: string): string {
  const { rows, total } = countMaterials(grid);
  const size = physicalSize(grid, bead);
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const lines = [
    `${esc('Projeto')};${esc(title)}`,
    `${esc('Grade')};${esc(`${grid.width} x ${grid.height}`)}`,
    `${esc('Tamanho aproximado')};${esc(`${formatNumber(size.widthCm)} x ${formatNumber(size.heightCm)} cm (miçanga de ${formatNumber(bead.mm)} mm)`)}`,
    '',
    ['Identificação', 'Nome da cor', 'HEX', 'Quantidade', 'Porcentagem'].map(esc).join(';'),
    ...rows.map((r) =>
      [esc(r.color.code), esc(r.color.name), esc(r.color.hex), String(r.count), esc(`${formatNumber(r.percent, 2)}%`)].join(';'),
    ),
    `${esc('Total')};;;${total};${esc('100%')}`,
  ];
  return '\uFEFF' + lines.join('\r\n');
}
