/** Opções e utilitários de layout do PDF (sem dependência do jsPDF, para carregamento sob demanda). */

export interface PdfOptions {
  /** Página de capa com imagem de referência e dimensões. */
  cover: boolean;
  /** Legenda de cores (código, nome, HEX, quantidade). */
  legend: boolean;
  /** Grade numerada (o molde em si). */
  pattern: boolean;
  /** Imprime cada miçanga no tamanho físico configurado. */
  realSize: boolean;
  /** Máximo de colunas/linhas por página no modo normal. */
  maxCols: number;
  maxRows: number;
}

export const DEFAULT_PDF: PdfOptions = { cover: true, legend: true, pattern: true, realSize: false, maxCols: 30, maxRows: 40 };

export interface Tile {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Divide a grade em partes que cabem em uma página. */
export function splitTiles(w: number, h: number, maxCols: number, maxRows: number): Tile[] {
  const tiles: Tile[] = [];
  const nx = Math.ceil(w / maxCols);
  const ny = Math.ceil(h / maxRows);
  // Distribui de forma equilibrada.
  const cw = Math.ceil(w / nx);
  const ch = Math.ceil(h / ny);
  for (let ty = 0; ty < ny; ty++) {
    for (let tx = 0; tx < nx; tx++) {
      tiles.push({ x0: tx * cw, y0: ty * ch, x1: Math.min(w, (tx + 1) * cw), y1: Math.min(h, (ty + 1) * ch) });
    }
  }
  return tiles;
}

export function safeFileName(name: string): string {
  return (
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'projeto'
  );
}

/** Gera o PDF carregando o jsPDF apenas quando necessário. */
export async function makePdf(project: import('../core/types').BeadProject, opts: PdfOptions = DEFAULT_PDF) {
  const { generatePdf } = await import('./exportPdf');
  return generatePdf(project, opts);
}
