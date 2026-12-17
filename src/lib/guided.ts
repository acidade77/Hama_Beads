import type { BeadGrid, GuidedState } from '../core/types';

/**
 * Lógica pura do modo de montagem guiada.
 * Nada aqui altera a grade: as marcações ficam em `GuidedState.marks`,
 * guardando a cor que a célula tinha quando foi marcada. Se a grade for
 * editada depois, marcações que não correspondem mais à cor da célula são ignoradas.
 */

export function emptyGuidedState(): GuidedState {
  return { selectedColorId: null, marks: {}, viewMode: 'grayscale', viewport: null, updatedAt: Date.now() };
}

export function colorIndexById(grid: BeadGrid, id: string | null): number {
  if (!id) return -1;
  return grid.colors.findIndex((c) => c.id === id);
}

export function isMarked(grid: BeadGrid, state: GuidedState, cell: number): boolean {
  const id = state.marks[cell];
  if (!id) return false;
  const ci = grid.cells[cell];
  return ci >= 0 && grid.colors[ci]?.id === id;
}

export interface ColorProgress {
  colorId: string;
  index: number;
  total: number;
  done: number;
  remaining: number;
  /** 0..100 */
  percent: number;
}

export interface GuidedProgress {
  perColor: ColorProgress[];
  total: number;
  done: number;
  remaining: number;
  percent: number;
}

export function computeProgress(grid: BeadGrid, state: GuidedState): GuidedProgress {
  const totals = new Array<number>(grid.colors.length).fill(0);
  const dones = new Array<number>(grid.colors.length).fill(0);
  for (let i = 0; i < grid.cells.length; i++) {
    const ci = grid.cells[i];
    if (ci < 0) continue;
    totals[ci]++;
    if (state.marks[i] && state.marks[i] === grid.colors[ci].id) dones[ci]++;
  }
  const perColor = grid.colors.map((c, index) => ({
    colorId: c.id,
    index,
    total: totals[index],
    done: dones[index],
    remaining: totals[index] - dones[index],
    percent: totals[index] > 0 ? (dones[index] / totals[index]) * 100 : 0,
  }));
  const total = totals.reduce((s, v) => s + v, 0);
  const done = dones.reduce((s, v) => s + v, 0);
  return { perColor, total, done, remaining: total - done, percent: total > 0 ? (done / total) * 100 : 0 };
}

export type ToggleResult =
  | { ok: true; state: GuidedState; marked: boolean }
  | { ok: false; reason: 'no-color' | 'other-color' | 'empty' };

/**
 * Alterna a marcação de uma célula. Só é permitido marcar células da cor
 * selecionada — evita marcar por engano uma posição de outra cor.
 */
export function toggleMark(grid: BeadGrid, state: GuidedState, cell: number): ToggleResult {
  const ci = grid.cells[cell];
  if (ci === undefined || ci < 0) return { ok: false, reason: 'empty' };
  if (!state.selectedColorId) return { ok: false, reason: 'no-color' };
  const color = grid.colors[ci];
  if (color.id !== state.selectedColorId) return { ok: false, reason: 'other-color' };
  const marks = { ...state.marks };
  let marked: boolean;
  if (marks[cell] === color.id) {
    delete marks[cell];
    marked = false;
  } else {
    marks[cell] = color.id;
    marked = true;
  }
  return { ok: true, state: { ...state, marks, updatedAt: Date.now() }, marked };
}

/** Marca ou desmarca todas as posições da cor selecionada. */
export function setAllForColor(grid: BeadGrid, state: GuidedState, colorId: string, value: boolean): GuidedState {
  const marks = { ...state.marks };
  for (let i = 0; i < grid.cells.length; i++) {
    const ci = grid.cells[i];
    if (ci >= 0 && grid.colors[ci].id === colorId) {
      if (value) marks[i] = colorId;
      else delete marks[i];
    }
  }
  return { ...state, marks, updatedAt: Date.now() };
}

/** Remove marcações que não correspondem mais à grade (ex.: após nova conversão). */
export function pruneMarks(grid: BeadGrid, state: GuidedState): GuidedState {
  const marks: Record<number, string> = {};
  let changed = false;
  for (const [k, id] of Object.entries(state.marks)) {
    const cell = Number(k);
    if (isMarked(grid, state, cell)) marks[cell] = id;
    else changed = true;
  }
  const selectedValid = state.selectedColorId === null || colorIndexById(grid, state.selectedColorId) >= 0;
  if (!changed && selectedValid) return state;
  return { ...state, marks, selectedColorId: selectedValid ? state.selectedColorId : null };
}

/** Ids das cores que realmente aparecem na grade, na ordem da grade. */
export function usedColorIds(grid: BeadGrid): string[] {
  const used = new Array<boolean>(grid.colors.length).fill(false);
  for (const c of grid.cells) if (c >= 0) used[c] = true;
  return grid.colors.filter((_, i) => used[i]).map((c) => c.id);
}

/** Próxima/anterior cor da lista, de forma circular. */
export function stepColor(ids: string[], currentId: string | null, dir: 1 | -1): string | null {
  const n = ids.length;
  if (n === 0) return null;
  const cur = currentId ? ids.indexOf(currentId) : -1;
  if (cur < 0) return dir === 1 ? ids[0] : ids[n - 1];
  return ids[(((cur + dir) % n) + n) % n];
}
