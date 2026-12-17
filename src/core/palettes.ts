import type { BeadColor, Palette } from './types';

/**
 * Paleta universal com cores genéricas comuns em miçangas termocolantes.
 * Os códigos (U01, U02…) são identificadores internos do Bead Pixel Studio —
 * NÃO são códigos comerciais de fabricantes. Catálogos oficiais (Hama, Perler…)
 * poderão ser adicionados por meio de um `CatalogProvider` (ver src/core/catalog.ts).
 */
const UNIVERSAL: Array<[string, string]> = [
  ['Branco', '#FFFFFF'],
  ['Creme', '#F3E9C6'],
  ['Amarelo claro', '#FFF27A'],
  ['Amarelo', '#FFD60A'],
  ['Amarelo ouro', '#F5B700'],
  ['Laranja claro', '#FFB067'],
  ['Laranja', '#FF7F11'],
  ['Laranja escuro', '#E2530F'],
  ['Vermelho', '#D62828'],
  ['Vermelho escuro', '#9D0208'],
  ['Vinho', '#6A040F'],
  ['Rosa claro', '#FFC8DD'],
  ['Rosa', '#FF8FAB'],
  ['Pink', '#F72585'],
  ['Magenta', '#B5179E'],
  ['Lilás', '#CDB4DB'],
  ['Roxo claro', '#9D79BC'],
  ['Roxo', '#6A2C91'],
  ['Roxo escuro', '#3C1361'],
  ['Azul bebê', '#BDE0FE'],
  ['Azul céu', '#73C2FB'],
  ['Azul claro', '#4895EF'],
  ['Azul', '#1D4ED8'],
  ['Azul marinho', '#14213D'],
  ['Turquesa', '#2EC4B6'],
  ['Ciano', '#00B4D8'],
  ['Verde água', '#99E2B4'],
  ['Verde claro', '#8AC926'],
  ['Verde limão', '#C7F464'],
  ['Verde', '#2B9348'],
  ['Verde escuro', '#1B4332'],
  ['Verde oliva', '#6B705C'],
  ['Pele clara', '#F8D7C1'],
  ['Pele média', '#E0AC86'],
  ['Pele bronzeada', '#C68642'],
  ['Pele escura', '#8D5524'],
  ['Bege', '#D6C6A8'],
  ['Caramelo', '#B5651D'],
  ['Marrom', '#7F4F24'],
  ['Marrom escuro', '#432818'],
  ['Cinza claro', '#D3D3D3'],
  ['Cinza', '#9A9A9A'],
  ['Cinza escuro', '#5A5A5A'],
  ['Grafite', '#333333'],
  ['Preto', '#111111'],
  ['Pêssego', '#FFCDB2'],
  ['Coral', '#FF6B6B'],
  ['Menta', '#B8F2E6'],
];

export const UNIVERSAL_PALETTE: Palette = {
  id: 'universal',
  name: 'Paleta universal (48 cores)',
  source: 'builtin',
  colors: UNIVERSAL.map(([name, hex], i) => {
    const code = `U${String(i + 1).padStart(2, '0')}`;
    return { id: code, code, name, hex } satisfies BeadColor;
  }),
};

const BASIC_NAMES = new Set([
  'Branco', 'Preto', 'Vermelho', 'Amarelo', 'Azul', 'Verde', 'Laranja', 'Rosa', 'Roxo',
  'Marrom', 'Cinza', 'Pele média', 'Azul claro', 'Verde claro', 'Bege', 'Cinza escuro',
]);

export const BASIC_PALETTE: Palette = {
  id: 'basica',
  name: 'Paleta básica (16 cores)',
  source: 'builtin',
  colors: UNIVERSAL_PALETTE.colors.filter((c) => BASIC_NAMES.has(c.name)),
};

export const AUTO_PALETTE_ID = 'auto';

export const BUILTIN_PALETTES: Palette[] = [UNIVERSAL_PALETTE, BASIC_PALETTE];
