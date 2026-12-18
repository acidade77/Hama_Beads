import { describe, expect, it } from 'vitest';
import { convertImage } from '../converter';
import { countMaterials, physicalSize } from '../materials';
import { resizeArea, type RawImage } from '../imageOps';
import { computeProgress, emptyGuidedState, pruneMarks, setAllForColor, stepColor, toggleMark, usedColorIds } from '../guided';
import { UNIVERSAL_PALETTE } from '../../core/palettes';
import type { BeadGrid, ConversionSettings, GuidedState } from '../../core/types';

const settings = (o: Partial<ConversionSettings> = {}): ConversionSettings => ({
  width: 4, height: 4, keepAspect: true, paletteId: 'universal', maxColors: 8, dithering: false,
  brightness: 0, contrast: 0, saturation: 0, alphaThreshold: 128, ...o,
});

/** Imagem 8x8: metade esquerda vermelha, metade direita azul, canto transparente. */
function sample(): RawImage {
  const w = 8, h = 8;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (x < 4) { data[i] = 214; data[i + 1] = 40; data[i + 2] = 40; }
    else { data[i] = 29; data[i + 1] = 78; data[i + 2] = 216; }
    data[i + 3] = x >= 6 && y >= 6 ? 0 : 255;
  }
  return { width: w, height: h, data };
}

describe('resizeArea', () => {
  it('faz a média exata das áreas', () => {
    const img: RawImage = { width: 2, height: 1, data: new Uint8ClampedArray([0, 0, 0, 255, 200, 100, 50, 255]) };
    const out = resizeArea(img, 1, 1);
    expect(Array.from(out.data)).toEqual([100, 50, 25, 255]);
  });
});

describe('convertImage', () => {
  it('mapeia para a paleta e respeita transparência', () => {
    const grid = convertImage(sample(), settings(), UNIVERSAL_PALETTE.colors);
    expect(grid.width).toBe(4);
    expect(grid.cells).toHaveLength(16);
    const names = grid.colors.map((c) => c.name).sort();
    expect(names).toEqual(['Azul', 'Vermelho']);
    expect(grid.cells[15]).toBe(-1); // canto transparente
    const m = countMaterials(grid);
    expect(m.total).toBe(15);
    expect(m.empty).toBe(1);
    expect(m.rows.reduce((s, r) => s + r.count, 0)).toBe(15);
    expect(m.rows.find((r) => r.color.name === 'Vermelho')!.count).toBe(8);
  });

  it('limita a quantidade de cores', () => {
    const grid = convertImage(sample(), settings({ maxColors: 1 }), UNIVERSAL_PALETTE.colors);
    expect(grid.colors).toHaveLength(1);
  });

  it('modo automático usa corte mediano', () => {
    const grid = convertImage(sample(), settings({ maxColors: 4 }), null);
    expect(grid.colors.length).toBe(2);
    expect(grid.colors[0].code).toBe('A01');
  });
});

describe('physicalSize', () => {
  it('40x40 com 5 mm ≈ 20x20 cm', () => {
    expect(physicalSize({ width: 40, height: 40 }, { preset: '5', mm: 5 })).toEqual({ widthCm: 20, heightCm: 20 });
  });
});

describe('montagem guiada', () => {
  const grid: BeadGrid = {
    width: 3, height: 1,
    colors: [{ id: 'R', code: 'R', name: 'Vermelho', hex: '#FF0000' }, { id: 'B', code: 'B', name: 'Azul', hex: '#0000FF' }],
    cells: [0, 0, 1],
  };

  it('só marca a cor selecionada e calcula o progresso', () => {
    let st: GuidedState = { ...emptyGuidedState(), selectedColorId: 'R' };
    const bad = toggleMark(grid, st, 2);
    expect(bad.ok).toBe(false);
    const r = toggleMark(grid, st, 0);
    expect(r.ok).toBe(true);
    if (r.ok) st = r.state;
    const p = computeProgress(grid, st);
    expect(p.perColor[0]).toMatchObject({ total: 2, done: 1, remaining: 1, percent: 50 });
    expect(p.done).toBe(1);
    expect(p.total).toBe(3);
    const undo = toggleMark(grid, st, 0);
    expect(undo.ok && computeProgress(grid, undo.state).done).toBe(0);
  });

  it('ignora marcações inválidas após mudança na grade', () => {
    let st = setAllForColor(grid, emptyGuidedState(), 'R', true);
    expect(computeProgress(grid, st).done).toBe(2);
    const edited: BeadGrid = { ...grid, cells: [1, 0, 1] };
    expect(computeProgress(edited, st).done).toBe(1);
    st = pruneMarks(edited, st);
    expect(Object.keys(st.marks)).toEqual(['1']);
  });

  it('navega entre cores circularmente', () => {
    const ids = usedColorIds(grid);
    expect(ids).toEqual(['R', 'B']);
    expect(stepColor(ids, 'R', 1)).toBe('B');
    expect(stepColor(ids, 'B', 1)).toBe('R');
    expect(stepColor(ids, 'R', -1)).toBe('B');
    expect(stepColor(ids, null, 1)).toBe('R');
    const withUnused: BeadGrid = { ...grid, colors: [...grid.colors, { id: 'G', code: 'G', name: 'Verde', hex: '#00FF00' }] };
    expect(usedColorIds(withUnused)).toEqual(['R', 'B']);
  });
});

import { removeColor, replaceColor, setCell } from '../gridEdit';
describe('edição da grade', () => {
  const g: BeadGrid = {
    width: 3, height: 1,
    colors: [
      { id: 'R', code: 'R', name: 'Vermelho', hex: '#FF0000' },
      { id: 'D', code: 'D', name: 'Vermelho escuro', hex: '#AA0000' },
      { id: 'B', code: 'B', name: 'Azul', hex: '#0000FF' },
    ],
    cells: [0, 1, 2],
  };
  it('pinta, substitui e remove cores sem mutar a original', () => {
    expect(setCell(g, 0, 2).cells).toEqual([2, 1, 2]);
    expect(g.cells).toEqual([0, 1, 2]);
    expect(replaceColor(g, 0, g.colors[2]).cells).toEqual([2, 1, 2]);
    const r = removeColor(g, 1);
    expect(r.colors.map((c) => c.id)).toEqual(['R', 'B']);
    expect(r.cells).toEqual([0, 0, 1]);
  });
});

import { resizeDominant } from '../imageOps';
describe('resizeDominant', () => {
  it('escolhe a cor majoritária do bloco', () => {
    // 3 pixels brancos e 1 preto -> branco (a média daria cinza).
    const img: RawImage = {
      width: 2, height: 2,
      data: new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 0, 0, 0, 255]),
    };
    expect(Array.from(resizeDominant(img, 1, 1).data)).toEqual([255, 255, 255, 255]);
  });
});

import { boardWindow, cellsInSection, clampSection } from '../screenBoard';
describe('placa sobre a tela', () => {
  it('calcula o tamanho real e o trecho visível', () => {
    // 10 px por mm, miçanga de 5 mm => 50 px; tela 390x840 => 7 x 16 miçangas
    const win = boardWindow(390, 840, 5, 10);
    expect(win).toEqual({ cellPx: 50, cols: 7, rows: 16 });
    expect(clampSection(30, -3, 32, 32, win)).toEqual({ col: 25, row: 0 });
    const g = { width: 3, height: 2, cells: [0, 1, 0, 0, 0, 1] };
    expect(cellsInSection(g, 0, 0, 0, { cellPx: 1, cols: 2, rows: 2 })).toEqual([0, 3, 4]);
  });
});

import { nameFromFile } from '../../core/project';
describe('nome do projeto', () => {
  const d = new Date(2026, 11, 18);
  it('usa a data para nomes genéricos de câmera', () => {
    expect(nameFromFile('17976222223368463302366750418234.jpg', d)).toBe('Projeto 18/12/2026');
    expect(nameFromFile('IMG_20261218_163120.jpg', d)).toBe('Projeto 18/12/2026');
    expect(nameFromFile('WhatsApp Image 2026-12-18 at 16.33.20.jpeg', d)).toBe('Projeto 18/12/2026');
    expect(nameFromFile('cerveja odin.png', d)).toBe('cerveja odin');
  });
});
