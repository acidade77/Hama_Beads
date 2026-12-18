import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crop, Eye, Grid3x3, Hash, ImagePlus, MousePointer2, Paintbrush, Pipette, Redo2, RefreshCw, RotateCcw, RotateCw, Camera, ChevronLeft, ChevronRight, SlidersHorizontal,
  Ruler, Trash2, Undo2, Upload, Palette as PaletteIcon, Hand, AlertTriangle, Loader2,
} from 'lucide-react';
import type { BeadColor, BeadProject, ConversionSettings, Viewport } from '../core/types';
import type { ProjectApi } from './ProjectShell';
import { AUTO_PALETTE_ID } from '../core/palettes';
import { nameFromFile } from '../core/project';
import { usePalettes } from '../hooks/usePalettes';
import { navigate } from '../hooks/useRoute';
import { BeadCanvas, type DisplayOptions } from '../components/BeadCanvas';
import { CropEditor, centeredCrop } from '../components/CropEditor';
import { PaletteManager } from '../components/PaletteManager';
import { ColorPanel } from '../components/ColorPanel';
import { decodeImage, extractPixels, rotatedCanvas, validateImageFile, cropAspect } from '../lib/imageLoader';
import { convertInWorker } from '../lib/convertClient';
import { MAX_COLORS_LIMIT, MAX_GRID, MIN_GRID, proportionalHeight } from '../lib/converter';
import { renderGridCanvas } from '../lib/thumbnail';
import { countMaterials, formatNumber, physicalSize } from '../lib/materials';
import { setCell, ensureColor } from '../lib/gridEdit';
import { pruneMarks } from '../lib/guided';

const SIZE_PRESETS = [16, 24, 32, 48, 64, 80, 100];
const STEPS = ['Imagem', 'Ajustes', 'Grade'] as const;
type Step = 1 | 2 | 3;

type Tool = 'inspect' | 'paint' | 'pick';

export function EditorPage({ api, project }: { api: ProjectApi; project: BeadProject }) {
  const { update, commitGrid, undo, redo, canUndo, canRedo } = api;
  const { palettes, loaded: palettesLoaded, save: savePalette, remove: removePalette } = usePalettes();
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [display, setDisplay] = useState<DisplayOptions>({ showGrid: true, showCoords: true, showColors: true, showNumbers: false });
  const [viewport, setViewport] = useState<Viewport | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [tool, setTool] = useState<Tool>('inspect');
  const [paintIndex, setPaintIndex] = useState(0);
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [managePalettes, setManagePalettes] = useState(false);
  const [compare, setCompare] = useState(50);
  const [customSize, setCustomSize] = useState(!SIZE_PRESETS.includes(project.settings.width));
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [step, setStep] = useState<Step>(project.grid ? 3 : 1);
  const goStep = (n: Step) => {
    setStep(n);
    window.scrollTo({ top: 0 });
  };
  const convSeq = useRef(0);

  const s = project.settings;
  const grid = project.grid;

  // Decodifica a imagem original (que permanece intacta no armazenamento).
  useEffect(() => {
    let alive = true;
    setError(null);
    if (!project.sourceImage) {
      setBitmap(null);
      return;
    }
    decodeImage(project.sourceImage)
      .then((b) => alive && setBitmap(b))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [project.sourceImage]);

  const rotated = useMemo(() => (bitmap ? rotatedCanvas(bitmap, project.rotation, 1400) : null), [bitmap, project.rotation]);
  const aspect = bitmap ? cropAspect(bitmap, project.rotation, project.crop) : 1;
  const effHeight = s.keepAspect ? proportionalHeight(s.width, aspect) : s.height;

  const paletteColors: BeadColor[] | null = useMemo(() => {
    if (s.paletteId === AUTO_PALETTE_ID) return null;
    return (palettes.find((p) => p.id === s.paletteId) ?? palettes[0]).colors;
  }, [palettes, s.paletteId]);

  const convKey = useMemo(
    () =>
      JSON.stringify({
        img: [project.sourceName, project.sourceImage?.size],
        r: project.rotation,
        c: project.crop,
        s: { ...s, height: effHeight },
        p: paletteColors ? paletteColors.map((c) => c.id + c.hex) : 'auto',
      }),
    [project.sourceName, project.sourceImage, project.rotation, project.crop, s, effHeight, paletteColors],
  );

  // Mantém a altura proporcional salva nas configurações.
  useEffect(() => {
    if (s.keepAspect && bitmap && s.height !== effHeight) {
      update((p) => ({ ...p, settings: { ...p.settings, height: effHeight } }), { touch: false });
    }
  }, [s.keepAspect, s.height, effHeight, bitmap, update]);

  // Conversão em tempo real (com pequeno atraso e em Web Worker).
  useEffect(() => {
    if (!bitmap || !palettesLoaded || convKey === project.gridKey) return;
    const seq = ++convSeq.current;
    const t = window.setTimeout(async () => {
      setConverting(true);
      try {
        const settings: ConversionSettings = { ...s, height: effHeight };
        const pixels = extractPixels(bitmap, project.rotation, project.crop, settings.width, settings.height);
        const g = await convertInWorker(pixels, settings, paletteColors);
        if (seq !== convSeq.current) return;
        const sizeChanged = !project.grid || project.grid.width !== g.width || project.grid.height !== g.height;
        commitGrid(g, {
          gridKey: convKey,
          guided: project.guided ? pruneMarks(g, project.guided) : null,
        });
        setSelectedCell(null);
        if (sizeChanged) setFitSignal((n) => n + 1);
      } catch (e) {
        setError(`Falha na conversão: ${(e as Error).message}`);
      } finally {
        if (seq === convSeq.current) setConverting(false);
      }
    }, 180);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convKey, bitmap, palettesLoaded]);

  const setSettings = (patch: Partial<ConversionSettings>) =>
    update((p) => ({ ...p, settings: { ...p.settings, ...patch } }));

  const onFile = (file: File) => {
    const err = validateImageFile(file);
    if (err) return setError(err);
    update((p) => ({
      ...p,
      sourceImage: file,
      sourceName: file.name,
      rotation: 0,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      name: p.sourceImage ? p.name : nameFromFile(file.name),
    }));
  };

  const removeImage = () => {
    if (!window.confirm('Remover a imagem e a grade convertida deste projeto?')) return;
    update((p) => ({ ...p, sourceImage: null, sourceName: null, grid: null, gridKey: null, thumbnail: null, guided: null }));
  };

  const rotate = (dir: 1 | -1) => {
    const r = (((project.rotation + dir * 90) % 360) + 360) % 360;
    update((p) => {
      let crop = { x: 0, y: 0, w: 1, h: 1 };
      if (!p.settings.keepAspect && bitmap) {
        const swap = r === 90 || r === 270;
        const srcAspect = swap ? bitmap.height / bitmap.width : bitmap.width / bitmap.height;
        crop = centeredCrop(srcAspect, p.settings.width / p.settings.height);
      }
      return { ...p, rotation: r as BeadProject['rotation'], crop };
    });
  };

  const setKeepAspect = (keep: boolean) => {
    update((p) => {
      let crop = p.crop;
      if (!keep && rotated) crop = centeredCrop(rotated.width / rotated.height, p.settings.width / p.settings.height);
      return { ...p, crop, settings: { ...p.settings, keepAspect: keep } };
    });
  };

  const setSize = (w: number, h?: number) => {
    const width = Math.max(MIN_GRID, Math.min(MAX_GRID, Math.round(w) || MIN_GRID));
    const height = h === undefined ? s.height : Math.max(MIN_GRID, Math.min(MAX_GRID, Math.round(h) || MIN_GRID));
    update((p) => {
      let crop = p.crop;
      if (!p.settings.keepAspect && rotated) crop = centeredCrop(rotated.width / rotated.height, width / height);
      return { ...p, crop, settings: { ...p.settings, width, height: p.settings.keepAspect ? p.settings.height : height } };
    });
  };

  const onCellTap = (cell: number) => {
    if (!grid) return;
    if (tool === 'inspect') setSelectedCell(cell);
    else if (tool === 'pick') {
      const ci = grid.cells[cell];
      if (ci >= 0) {
        setPaintIndex(ci);
        setTool('paint');
      }
    } else if (tool === 'paint' && paintIndex >= 0 && paintIndex < grid.colors.length) {
      const g = setCell(grid, cell, paintIndex);
      if (g !== grid) commitGrid(g);
      setSelectedCell(cell);
    }
  };

  // Atalhos de teclado: Ctrl+Z / Ctrl+Y.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if ((e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [undo, redo]);

  const cropPreview = useMemo(() => {
    if (!rotated) return '';
    const c = document.createElement('canvas');
    const sw = project.crop.w * rotated.width;
    const sh = project.crop.h * rotated.height;
    const k = Math.min(1, 600 / Math.max(sw, sh));
    c.width = Math.max(1, Math.round(sw * k));
    c.height = Math.max(1, Math.round(sh * k));
    c.getContext('2d')!.drawImage(rotated, project.crop.x * rotated.width, project.crop.y * rotated.height, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }, [rotated, project.crop]);

  const pixelPreview = useMemo(() => {
    if (!grid) return '';
    const cell = Math.max(1, Math.floor(600 / Math.max(grid.width, grid.height)));
    return renderGridCanvas(grid, cell).toDataURL('image/png');
  }, [grid]);

  const size = grid ? physicalSize(grid, project.beadSize) : null;
  const resultColors = useMemo(() => (grid ? countMaterials(grid) : { rows: [], total: 0, empty: 0 }), [grid]);
  const info = grid && selectedCell !== null && selectedCell >= 0 ? grid.cells[selectedCell] : -2;

  const renderCompare = () => grid && (
          <section className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-semibold">
                <Eye size={18} className="text-electric-400" /> Original × Convertida
              </h2>
              {converting && (
                <span className="flex items-center gap-1 text-xs text-ink-300">
                  <Loader2 size={14} className="animate-spin" /> Convertendo…
                </span>
              )}
            </div>
            <div className="flex justify-center">
              <div
                className="checker relative overflow-hidden rounded-lg"
                style={{ aspectRatio: `${grid.width} / ${grid.height}`, width: `min(100%, ${Math.round((320 * grid.width) / grid.height)}px)` }}
              >
                <img src={cropPreview} alt="Original" className="absolute inset-0 h-full w-full object-fill" />
                <img
                  src={pixelPreview}
                  alt="Pixel Art"
                  className="absolute inset-0 h-full w-full object-fill"
                  style={{ imageRendering: 'pixelated', clipPath: `inset(0 0 0 ${compare}%)` }}
                />
                <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${compare}%` }} />
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={compare}
              onChange={(e) => setCompare(+e.target.value)}
              className="mt-3 w-full"
              aria-label="Comparar original e convertida"
            />
            <div className="flex justify-between text-xs text-ink-400">
              <span>← Pixel Art</span>
              <span>Original →</span>
            </div>
          </section>
  );

  return (
    <div className="grid gap-4 pb-20 lg:grid-cols-[380px_minmax(0,1fr)] lg:pb-0">
      {/* Etapas (somente celular/tablet estreito) */}
      <nav className="grid grid-cols-3 gap-1 rounded-2xl border border-ink-700 bg-ink-850 p-1 lg:hidden" aria-label="Etapas do editor">
        {STEPS.map((st, i) => {
          const n = (i + 1) as Step;
          const disabled = n > 1 && !grid;
          return (
            <button
              key={st}
              disabled={disabled}
              onClick={() => goStep(n)}
              aria-current={step === n ? 'step' : undefined}
              className={`flex items-center justify-center gap-1.5 rounded-xl px-1 py-2 text-xs font-medium disabled:opacity-40 ${
                step === n ? 'bg-gradient-to-r from-electric to-violet text-white' : 'text-ink-300'
              }`}
            >
              <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] ${step === n ? 'bg-white/25' : 'bg-ink-700'}`}>{n}</span>
              {st}
            </button>
          );
        })}
      </nav>
      {/* Coluna de configurações */}
      <div className="flex flex-col gap-4">
        <section className={`card ${step !== 1 ? 'max-lg:hidden' : ''} p-4`}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <ImagePlus size={18} className="text-electric-400" /> Imagem
          </h2>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            data-testid="file-input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = '';
            }}
          />
          {!project.sourceImage ? (
            <>
            <button
              className="btn btn-primary btn-lg mb-3 w-full lg:hidden"
              onClick={() => cameraRef.current?.click()}
            >
              <Camera size={20} /> Tirar foto
            </button>
            <button
              className="grid w-full place-items-center gap-2 rounded-xl border-2 border-dashed border-ink-600 p-8 text-center text-ink-300 hover:border-electric"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files[0];
                if (f) onFile(f);
              }}
            >
              <Upload size={32} className="text-electric-400" />
              <span className="font-medium text-slate-100">Selecione ou arraste uma imagem</span>
              <span className="text-xs">JPG, JPEG, PNG ou WEBP · até 30 MB</span>
            </button>
            </>
          ) : (
            <>
              {rotated ? (
                <CropEditor
                  source={rotated}
                  crop={project.crop}
                  lockAspect={s.keepAspect ? null : s.width / s.height}
                  onChange={(crop) => update((p) => ({ ...p, crop }))}
                />
              ) : (
                <div className="grid h-40 place-items-center text-ink-300">
                  <Loader2 className="animate-spin" />
                </div>
              )}
              <p className="mt-2 flex items-center gap-1 text-xs text-ink-400">
                <Crop size={12} /> Arraste o retângulo e as alças para recortar e enquadrar.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn" onClick={() => rotate(-1)} title="Girar à esquerda">
                  <RotateCcw size={16} />
                </button>
                <button className="btn" onClick={() => rotate(1)} title="Girar à direita">
                  <RotateCw size={16} />
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    update((p) => ({
                      ...p,
                      crop: p.settings.keepAspect || !rotated ? { x: 0, y: 0, w: 1, h: 1 } : centeredCrop(rotated.width / rotated.height, s.width / s.height),
                    }))
                  }
                  title="Redefinir recorte"
                >
                  <RefreshCw size={16} /> Recorte
                </button>
                <button className="btn lg:hidden" onClick={() => cameraRef.current?.click()} aria-label="Tirar outra foto">
                  <Camera size={16} />
                </button>
                <button className="btn" onClick={() => fileRef.current?.click()}>
                  <Upload size={16} /> Substituir
                </button>
                <button className="btn btn-danger" onClick={removeImage}>
                  <Trash2 size={16} /> Remover
                </button>
              </div>
              <p className="mt-2 truncate text-xs text-ink-400">{project.sourceName}</p>
            </>
          )}
          {error && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-red-500/10 p-2 text-sm text-red-300">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}
        </section>

        {grid && cropPreview && step === 2 && (
          <div className="flex flex-col gap-4 lg:hidden">
            {renderCompare()}
            <section className="card p-4" data-testid="result-colors">
              <h2 className="mb-2 text-sm font-semibold">
                Cores do resultado ({resultColors.rows.length}) · {formatNumber(resultColors.total, 0)} miçangas
              </h2>
              <ul className="flex flex-wrap gap-1.5">
                {resultColors.rows.map((r) => (
                  <li key={r.color.id} className="flex items-center gap-1.5 rounded-full bg-ink-800 py-1 pr-2.5 pl-1 text-xs" title={`${r.color.code} · ${r.color.name}`}>
                    <span className="swatch h-5 w-5 rounded-full" style={{ background: r.color.hex }} />
                    <span className="max-w-24 truncate">{r.color.name}</span>
                    <span className="text-ink-400 tabular-nums">{r.count}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
        <section className={`card ${step !== 2 ? 'max-lg:hidden' : ''} p-4`}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Grid3x3 size={18} className="text-electric-400" /> Conversão
          </h2>
          <span className="label">Tamanho da grade (miçangas)</span>
          <div className="flex flex-wrap gap-1.5">
            {SIZE_PRESETS.map((n) => (
              <button
                key={n}
                className={`chip ${!customSize && s.width === n ? 'chip-on' : ''}`}
                onClick={() => {
                  setCustomSize(false);
                  setSize(n, n);
                }}
              >
                {n} × {n}
              </button>
            ))}
            <button className={`chip ${customSize ? 'chip-on' : ''}`} onClick={() => setCustomSize(true)}>
              Personalizado
            </button>
          </div>
          {customSize && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label>
                <span className="label">Largura</span>
                <input
                  className="input"
                  type="number"
                  min={MIN_GRID}
                  max={MAX_GRID}
                  defaultValue={s.width}
                  key={`w${s.width}`}
                  onBlur={(e) => setSize(+e.target.value, s.keepAspect ? undefined : s.height)}
                />
              </label>
              <label>
                <span className="label">Altura</span>
                <input
                  className="input"
                  type="number"
                  min={MIN_GRID}
                  max={MAX_GRID}
                  disabled={s.keepAspect}
                  defaultValue={effHeight}
                  key={`h${effHeight}`}
                  onBlur={(e) => setSize(s.width, +e.target.value)}
                />
              </label>
            </div>
          )}
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.keepAspect} onChange={(e) => setKeepAspect(e.target.checked)} />
            Manter proporção da imagem
          </label>
          <p className="mt-1 text-xs text-ink-400">
            Grade final: <b className="text-slate-200">{s.width} × {effHeight}</b> = {formatNumber(s.width * effHeight, 0)} posições.
            {!s.keepAspect && ' O recorte segue a proporção da grade.'}
          </p>

          <Slider
            label="Quantidade máxima de cores"
            value={s.maxColors}
            min={1}
            max={Math.min(MAX_COLORS_LIMIT, paletteColors?.length ?? MAX_COLORS_LIMIT)}
            onChange={(v) => setSettings({ maxColors: v })}
            suffix=""
          />
          <div className="mt-3">
            <span className="label">Tipo de imagem</span>
            <div className="flex flex-wrap gap-1.5">
              <button className={`chip ${s.sampling !== 'dominant' ? 'chip-on' : ''}`} onClick={() => setSettings({ sampling: 'average' })}>
                Foto (média de cores)
              </button>
              <button className={`chip ${s.sampling === 'dominant' ? 'chip-on' : ''}`} onClick={() => setSettings({ sampling: 'dominant' })}>
                Desenho / logotipo (cor dominante)
              </button>
            </div>
          </div>
          <button className="btn mt-4 w-full lg:hidden" onClick={() => setShowAdvanced((v) => !v)} aria-expanded={showAdvanced}>
            <SlidersHorizontal size={16} /> {showAdvanced ? 'Menos ajustes' : 'Mais ajustes (paleta, brilho, contraste…)'}
          </button>
          <div className={showAdvanced ? '' : 'max-lg:hidden'}>
          <div className="mt-4">
            <span className="label">Paleta de cores</span>
            <div className="flex gap-2">
              <select className="input" value={s.paletteId} onChange={(e) => setSettings({ paletteId: e.target.value })}>
                {palettes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.source === 'custom' ? ' (personalizada)' : ''}
                  </option>
                ))}
                <option value={AUTO_PALETTE_ID}>Automática (cores extraídas da imagem)</option>
              </select>
              <button className="btn" onClick={() => setManagePalettes(true)} title="Gerenciar paletas">
                <PaletteIcon size={16} />
              </button>
            </div>
          </div>

          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.dithering} onChange={(e) => setSettings({ dithering: e.target.checked })} />
            Dithering (Floyd–Steinberg) — suaviza degradês
          </label>

          <div className="mt-4 border-t border-ink-700 pt-3">
            <Slider label="Brilho" value={s.brightness} min={-100} max={100} onChange={(v) => setSettings({ brightness: v })} />
            <Slider label="Contraste" value={s.contrast} min={-100} max={100} onChange={(v) => setSettings({ contrast: v })} />
            <Slider label="Saturação" value={s.saturation} min={-100} max={100} onChange={(v) => setSettings({ saturation: v })} />
            <button className="btn btn-ghost mt-2 text-xs" onClick={() => setSettings({ brightness: 0, contrast: 0, saturation: 0 })}>
              Redefinir ajustes
            </button>
          </div>
          </div>
        </section>

        <section className={`card ${step !== 2 ? 'max-lg:hidden' : ''} p-4`}>
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Ruler size={18} className="text-electric-400" /> Dimensões físicas
          </h2>
          <BeadSizePicker project={project} update={update} />
          {size && (
            <p className="mt-3 text-sm text-ink-300">
              Montagem de aproximadamente{' '}
              <b className="text-slate-100">
                {formatNumber(size.widthCm)} × {formatNumber(size.heightCm)} cm
              </b>{' '}
              (pode variar entre fabricantes e espaçamentos).
            </p>
          )}
        </section>
      </div>

      {/* Coluna de visualização */}
      <div className="flex min-w-0 flex-col gap-4">
        {grid && cropPreview && <div className="max-lg:hidden">{renderCompare()}</div>}

        <section className={`card ${step !== 3 ? 'max-lg:hidden' : ''} flex min-w-0 flex-col p-0`}>
          <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 p-3">
            <h2 className="mr-2 font-semibold">Grade de montagem</h2>
            {(
              [
                ['showGrid', 'Grade'],
                ['showCoords', 'Coordenadas'],
                ['showColors', 'Cores'],
                ['showNumbers', 'Números'],
              ] as const
            ).map(([k, label]) => (
              <button key={k} className={`chip ${display[k] ? 'chip-on' : ''}`} onClick={() => setDisplay((d) => ({ ...d, [k]: !d[k] }))}>
                {k === 'showNumbers' && <Hash size={12} />} {label}
              </button>
            ))}
            <div className="ml-auto flex gap-1">
              <button className="btn px-2.5" onClick={undo} disabled={!canUndo} title="Desfazer (Ctrl+Z)">
                <Undo2 size={16} />
              </button>
              <button className="btn px-2.5" onClick={redo} disabled={!canRedo} title="Refazer (Ctrl+Y)">
                <Redo2 size={16} />
              </button>
            </div>
          </div>
          {grid ? (
            <>
              <div className="flex flex-wrap items-center gap-1 border-b border-ink-700 px-3 py-2 text-sm">
                <ToolBtn active={tool === 'inspect'} onClick={() => setTool('inspect')} icon={MousePointer2} label="Identificar" />
                <ToolBtn active={tool === 'paint'} onClick={() => setTool('paint')} icon={Paintbrush} label="Pintar miçanga" />
                <ToolBtn active={tool === 'pick'} onClick={() => setTool('pick')} icon={Pipette} label="Conta-gotas" />
                {tool === 'paint' && grid.colors[paintIndex] && (
                  <span className="ml-2 flex items-center gap-1.5 text-xs text-ink-300">
                    <span className="swatch h-4 w-4" style={{ background: grid.colors[paintIndex].hex }} />
                    {grid.colors[paintIndex].code} · {grid.colors[paintIndex].name}
                  </span>
                )}
                <button className="btn btn-primary ml-auto max-lg:hidden" onClick={() => navigate('guided', project.id)}>
                  <Hand size={16} /> Montagem guiada
                </button>
              </div>
              <BeadCanvas
                grid={grid}
                display={display}
                viewport={viewport}
                onViewportChange={setViewport}
                onCellTap={onCellTap}
                fitSignal={fitSignal}
                selectedCell={selectedCell}
                className="h-[52vh] min-h-72 lg:h-[62vh] lg:min-h-80"
              />
              <div className="min-h-11 border-t border-ink-700 px-3 py-2 text-sm" aria-live="polite">
                {info >= 0 && selectedCell !== null ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="swatch h-5 w-5" style={{ background: grid.colors[info].hex }} />
                    <b>{grid.colors[info].name}</b>
                    <span className="text-ink-300">
                      {grid.colors[info].code} · {grid.colors[info].hex} · Coluna {(selectedCell % grid.width) + 1}, Linha{' '}
                      {Math.floor(selectedCell / grid.width) + 1}
                    </span>
                  </span>
                ) : info === -1 ? (
                  <span className="text-ink-300">Posição vazia (sem miçanga).</span>
                ) : (
                  <span className="text-ink-400">Toque em uma miçanga para ver sua identificação. Use a pinça ou a roda do mouse para o zoom.</span>
                )}
              </div>
            </>
          ) : (
            <div className="grid h-80 place-items-center p-6 text-center text-ink-300">
              {converting ? <Loader2 className="animate-spin" /> : 'Envie uma imagem para gerar a grade de miçangas.'}
            </div>
          )}
        </section>

        {grid && (
          <div className={step !== 3 ? 'max-lg:hidden' : ''}>
          <ColorPanel
            grid={grid}
            paletteColors={paletteColors ?? palettes[0].colors}
            paintIndex={paintIndex}
            onSelect={(i) => {
              setPaintIndex(i);
              setTool('paint');
            }}
            onAdd={(c) => {
              const ens = ensureColor(grid, c);
              if (ens.grid !== grid) commitGrid(ens.grid);
              setPaintIndex(ens.index);
              setTool('paint');
            }}
            onCommit={(g) => {
              commitGrid(g);
              setPaintIndex(0);
            }}
          />
          </div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-ink-700 bg-ink-900/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
        {step > 1 && (
          <button className="btn btn-lg flex-1" onClick={() => goStep((step - 1) as Step)}>
            <ChevronLeft size={20} /> {STEPS[step - 2]}
          </button>
        )}
        {step < 3 ? (
          <button className="btn btn-primary btn-lg flex-[2]" disabled={!grid} onClick={() => goStep((step + 1) as Step)}>
            {STEPS[step as 1 | 2]} <ChevronRight size={20} />
          </button>
        ) : (
          <button className="btn btn-primary btn-lg flex-[2]" disabled={!grid} onClick={() => navigate('guided', project.id)}>
            <Hand size={20} /> Montar
          </button>
        )}
      </div>

      {managePalettes && (
        <PaletteManager
          palettes={palettes}
          onSave={savePalette}
          onRemove={async (id) => {
            await removePalette(id);
            if (s.paletteId === id) setSettings({ paletteId: palettes[0].id });
          }}
          onUse={(id) => setSettings({ paletteId: id })}
          onClose={() => setManagePalettes(false)}
        />
      )}
    </div>
  );
}

function Slider({
  label, value, min, max, onChange, suffix,
}: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <label className="mt-3 block">
      <span className="flex justify-between text-sm">
        <span>{label}</span>
        <span className="text-ink-300 tabular-nums">
          {value > 0 && min < 0 ? '+' : ''}
          {value}
          {suffix ?? ''}
        </span>
      </span>
      <input type="range" className="w-full" min={min} max={max} value={value} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

function ToolBtn({ active, onClick, icon: Icon, label }: { active: boolean; onClick: () => void; icon: typeof Eye; label: string }) {
  return (
    <button className={`btn px-2.5 py-1.5 ${active ? 'btn-primary' : 'btn-ghost'}`} onClick={onClick} title={label}>
      <Icon size={16} /> <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

export function BeadSizePicker({ project, update }: { project: BeadProject; update: ProjectApi['update'] }) {
  const b = project.beadSize;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {(['2.6', '5'] as const).map((p) => (
        <button key={p} className={`chip ${b.preset === p ? 'chip-on' : ''}`} onClick={() => update((pr) => ({ ...pr, beadSize: { preset: p, mm: Number(p) } }))}>
          {p.replace('.', ',')} mm {p === '2.6' ? '(mini)' : '(midi)'}
        </button>
      ))}
      <button className={`chip ${b.preset === 'custom' ? 'chip-on' : ''}`} onClick={() => update((pr) => ({ ...pr, beadSize: { preset: 'custom', mm: pr.beadSize.mm } }))}>
        Personalizado
      </button>
      {b.preset === 'custom' && (
        <label className="flex items-center gap-2 text-sm">
          <input
            className="input w-24"
            type="number"
            step="0.1"
            min="1"
            max="20"
            defaultValue={b.mm}
            onBlur={(e) => {
              const mm = Math.max(1, Math.min(20, parseFloat(e.target.value.replace(',', '.')) || b.mm));
              update((pr) => ({ ...pr, beadSize: { preset: 'custom', mm } }));
            }}
          />
          mm
        </label>
      )}
    </div>
  );
}
