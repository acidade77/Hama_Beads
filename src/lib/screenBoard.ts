/**
 * Modo "placa sobre a tela": a grade é desenhada em TAMANHO REAL para que a placa
 * transparente de miçangas possa ser apoiada diretamente sobre o celular/tablet.
 * Como cada aparelho tem uma densidade de tela diferente, é preciso calibrar
 * quantos pixels CSS correspondem a 1 mm (o valor fica salvo neste aparelho).
 */

const KEY = 'bps.screen.pxPerMm';
/** Largura padrão de um cartão de crédito / débito (ISO/IEC 7810 ID-1). */
export const CARD_WIDTH_MM = 85.6;
export const CARD_HEIGHT_MM = 53.98;

/** Estimativa inicial (CSS define 96 px por polegada); quase sempre precisa de ajuste. */
export const DEFAULT_PX_PER_MM = 96 / 25.4;

export function loadPxPerMm(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return Number.isFinite(v) && v > 0.5 && v < 40 ? v : null;
  } catch {
    return null;
  }
}

export function savePxPerMm(v: number): void {
  try {
    localStorage.setItem(KEY, String(v));
  } catch {
    /* armazenamento indisponível */
  }
}

export interface BoardWindow {
  /** Tamanho de cada miçanga na tela, em px CSS. */
  cellPx: number;
  /** Quantas colunas/linhas inteiras cabem na tela. */
  cols: number;
  rows: number;
}

export function boardWindow(screenW: number, screenH: number, beadMm: number, pxPerMm: number): BoardWindow {
  const cellPx = beadMm * pxPerMm;
  return {
    cellPx,
    cols: Math.max(1, Math.floor(screenW / cellPx)),
    rows: Math.max(1, Math.floor(screenH / cellPx)),
  };
}

/** Mantém o trecho visível dentro da grade. */
export function clampSection(col: number, row: number, gridW: number, gridH: number, win: BoardWindow) {
  return {
    col: Math.max(0, Math.min(Math.max(0, gridW - win.cols), col)),
    row: Math.max(0, Math.min(Math.max(0, gridH - win.rows), row)),
  };
}

/** Lista as células de uma cor dentro do trecho visível. */
export function cellsInSection(
  grid: { width: number; height: number; cells: number[] },
  colorIndex: number,
  col: number,
  row: number,
  win: BoardWindow,
): number[] {
  const out: number[] = [];
  for (let y = row; y < Math.min(grid.height, row + win.rows); y++) {
    for (let x = col; x < Math.min(grid.width, col + win.cols); x++) {
      const i = y * grid.width + x;
      if (grid.cells[i] === colorIndex) out.push(i);
    }
  }
  return out;
}
