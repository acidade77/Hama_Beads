/**
 * Modelo de dados central do Bead Pixel Studio.
 * Tudo que é persistido (localmente hoje, na nuvem no futuro) passa por estes tipos.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

/** Uma cor de miçanga. `code` é a identificação exibida ao usuário (ex.: "U07"). */
export interface BeadColor {
  id: string;
  code: string;
  name: string;
  hex: string;
}

export interface Palette {
  id: string;
  name: string;
  /** Origem da paleta: embutida, criada pelo usuário ou (futuro) catálogo de fabricante. */
  source: 'builtin' | 'custom' | 'catalog' | 'auto';
  colors: BeadColor[];
}

export type Rotation = 0 | 90 | 180 | 270;

/** Recorte normalizado (0..1) aplicado sobre a imagem já girada. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ConversionSettings {
  width: number;
  height: number;
  keepAspect: boolean;
  /** id da paleta, ou "auto" para quantização livre por corte mediano. */
  paletteId: string;
  maxColors: number;
  dithering: boolean;
  /** -100..100 */
  brightness: number;
  /** -100..100 */
  contrast: number;
  /** -100..100 */
  saturation: number;
  /** Pixels com alfa abaixo deste valor viram posições vazias. */
  alphaThreshold: number;
  /** Amostragem: média de área (fotos) ou cor dominante (desenhos/logotipos). */
  sampling?: 'average' | 'dominant';
}

export interface BeadSize {
  preset: '2.6' | '5' | 'custom';
  /** Diâmetro / passo da miçanga em milímetros. */
  mm: number;
}

/**
 * Grade de montagem. `cells[y * width + x]` contém o índice em `colors`,
 * ou -1 para posição vazia.
 */
export interface BeadGrid {
  width: number;
  height: number;
  colors: BeadColor[];
  cells: number[];
}

export type GuidedViewMode = 'grayscale' | 'white' | 'outline';

export interface Viewport {
  zoom: number;
  panX: number;
  panY: number;
}

/** Estado do modo de montagem guiada (seção 11). Nunca altera a grade. */
export interface GuidedState {
  selectedColorId: string | null;
  /** índice da célula -> id da cor que estava na célula quando foi marcada. */
  marks: Record<number, string>;
  viewMode: GuidedViewMode;
  viewport: Viewport | null;
  /** Modo "placa sobre a tela": primeira coluna/linha visível e ajuste fino em px. */
  board?: { col: number; row: number; nudgeX: number; nudgeY: number } | null;
  updatedAt: number;
}

export interface BeadProject {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Imagem original intacta (Blob guardado no IndexedDB). */
  sourceImage: Blob | null;
  sourceName: string | null;
  rotation: Rotation;
  crop: CropRect;
  settings: ConversionSettings;
  beadSize: BeadSize;
  grid: BeadGrid | null;
  /** Assinatura das configurações que geraram a grade atual (evita reconversões). */
  gridKey?: string | null;
  /** Miniatura (data URL) para a galeria. */
  thumbnail: string | null;
  guided: GuidedState | null;
  /** Reservado para sincronização futura com a nuvem. */
  ownerId?: string | null;
  remoteId?: string | null;
}
