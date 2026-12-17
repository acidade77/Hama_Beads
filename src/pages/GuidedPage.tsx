import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, Check, CheckCheck, ChevronLeft, ChevronRight, Eye, EyeOff, Grid3x3, Lightbulb, LightbulbOff, Palette as PaletteIcon,
  RotateCcw, Smartphone, Undo2, X,
} from 'lucide-react';
import type { BeadProject, GuidedState, GuidedViewMode, Viewport } from '../core/types';
import type { ProjectApi } from './ProjectShell';
import { navigate } from '../hooks/useRoute';
import { BeadCanvas, type DisplayOptions, type GuidedRender } from '../components/BeadCanvas';
import {
  colorIndexById, computeProgress, emptyGuidedState, isMarked, pruneMarks, setAllForColor, stepColor, toggleMark, usedColorIds,
} from '../lib/guided';
import { formatNumber } from '../lib/materials';
import { useWakeLock } from '../hooks/useWakeLock';
import { ScreenBoard } from '../components/ScreenBoard';

const VIEW_MODES: Array<{ id: GuidedViewMode; label: string; hint: string }> = [
  { id: 'grayscale', label: 'Cinza', hint: 'Demais cores em escala de cinza' },
  { id: 'white', label: 'Branco', hint: 'Demais posições em branco' },
  { id: 'outline', label: 'Contorno', hint: 'Demais posições só com contorno discreto' },
];

interface Toast {
  text: string;
  action?: { label: string; run: () => void };
}

/**
 * Seção 11 — Modo de montagem guiada para celular e tablet.
 * Só altera a VISUALIZAÇÃO: a grade e a imagem original nunca são modificadas.
 * Todo o estado (cor, marcações, modo de visualização, posição da grade) é salvo automaticamente.
 */
export function GuidedPage({ api, project }: { api: ProjectApi; project: BeadProject }) {
  const grid = project.grid;
  const { update } = api;

  const state: GuidedState = useMemo(() => {
    const base = project.guided ?? emptyGuidedState();
    return grid ? pruneMarks(grid, base) : base;
  }, [project.guided, grid]);

  const [viewport, setViewport] = useState<Viewport | null>(project.guided?.viewport ?? null);
  const [fullView, setFullView] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const [showCoords, setShowCoords] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);
    const undoStack = useRef<number[]>([]);
  const [undoCount, setUndoCount] = useState(0);
  const vpTimer = useRef<number | undefined>(undefined);
  const toastTimer = useRef<number | undefined>(undefined);
  const wake = useWakeLock();

  const ids = useMemo(() => (grid ? usedColorIds(grid) : []), [grid]);
  const progress = useMemo(() => (grid ? computeProgress(grid, state) : null), [grid, state]);
  const selIndex = grid ? colorIndexById(grid, state.selectedColorId) : -1;
  const selColor = selIndex >= 0 && grid ? grid.colors[selIndex] : null;
  const selProg = selIndex >= 0 && progress ? progress.perColor[selIndex] : null;

  const setGuided = useCallback(
    (fn: (s: GuidedState) => GuidedState) => update((p) => ({ ...p, guided: fn(p.guided ?? emptyGuidedState()) }), { touch: false }),
    [update],
  );

  // Primeira entrada: seleciona a primeira cor automaticamente.
  useEffect(() => {
    if (grid && !state.selectedColorId && ids.length) setGuided((s) => ({ ...s, selectedColorId: ids[0], updatedAt: Date.now() }));
  }, [grid, state.selectedColorId, ids, setGuided]);

  // Evita o "puxar para atualizar" e a rolagem da página durante a montagem.
  useEffect(() => {
    const prev = document.body.style.overscrollBehavior;
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overscrollBehavior = prev;
    };
  }, []);

  const showToast = (t: Toast, ms = 2600) => {
    window.clearTimeout(toastTimer.current);
    setToast(t);
    toastTimer.current = window.setTimeout(() => setToast(null), ms);
  };

  const onViewportChange = (v: Viewport) => {
    setViewport(v);
    window.clearTimeout(vpTimer.current);
    vpTimer.current = window.setTimeout(() => setGuided((s) => ({ ...s, viewport: v })), 500);
  };
  useEffect(() => () => window.clearTimeout(vpTimer.current), []);

  const selectColor = (id: string | null) => {
    if (!id) return;
    setFullView(false);
    setGuided((s) => ({ ...s, selectedColorId: id, updatedAt: Date.now() }));
  };

  const onCellTap = (cell: number) => {
    if (!grid) return;
    const ci = grid.cells[cell];
    if (fullView) {
      if (ci >= 0) {
        selectColor(grid.colors[ci].id);
        showToast({ text: `Cor selecionada: ${grid.colors[ci].name} (${grid.colors[ci].code})` });
      }
      return;
    }
    const res = toggleMark(grid, state, cell);
    if (!res.ok) {
      if (res.reason === 'other-color' && ci >= 0) {
        const other = grid.colors[ci];
        showToast({
          text: `Esta posição é de ${other.name} (${other.code}). Só é possível marcar a cor selecionada.`,
          action: { label: `Trocar para ${other.name}`, run: () => selectColor(other.id) },
        }, 3500);
      } else if (res.reason === 'empty') {
        showToast({ text: 'Posição vazia: não leva miçanga.' });
      }
      return;
    }
    undoStack.current.push(cell);
    setUndoCount(undoStack.current.length);
    if (navigator.vibrate) navigator.vibrate(res.marked ? 12 : [6, 40, 6]);
    update((p) => ({ ...p, guided: res.state }), { touch: false });
    if (res.marked && selIndex >= 0) {
      const after = computeProgress(grid, res.state).perColor[selIndex];
      if (after.remaining === 0) {
        const next = ids.find((id) => {
          const i = colorIndexById(grid, id);
          return computeProgress(grid, res.state).perColor[i].remaining > 0;
        });
        showToast(
          {
            text: `🎉 ${grid.colors[selIndex].name} concluída!`,
            action: next ? { label: 'Próxima cor', run: () => selectColor(next) } : undefined,
          },
          5000,
        );
      }
    }
  };

  const undo = () => {
    if (!grid) return;
    const cell = undoStack.current.pop();
    setUndoCount(undoStack.current.length);
    if (cell === undefined) return;
    const ci = grid.cells[cell];
    if (ci < 0) return;
    const colorId = grid.colors[ci].id;
    // Desfaz a última ação sobre a célula, mesmo que outra cor esteja selecionada.
    setGuided((s) => {
      const marks = { ...s.marks };
      if (marks[cell] === colorId) delete marks[cell];
      else marks[cell] = colorId;
      return { ...s, marks, updatedAt: Date.now() };
    });
  };

  const markAll = (value: boolean) => {
    if (!grid || !selColor) return;
    if (!value && !window.confirm(`Desmarcar todas as miçangas de ${selColor.name}?`)) return;
    if (value && !window.confirm(`Marcar todas as ${selProg?.total ?? ''} miçangas de ${selColor.name} como montadas?`)) return;
    undoStack.current = [];
    setUndoCount(0);
    setGuided((s) => setAllForColor(grid, s, selColor.id, value));
  };

  const resetAll = () => {
    if (!window.confirm('Reiniciar toda a montagem? Todas as marcações serão apagadas (o desenho não é alterado).')) return;
    undoStack.current = [];
    setUndoCount(0);
    setGuided((s) => ({ ...s, marks: {}, updatedAt: Date.now() }));
  };

  const guidedRender: GuidedRender = useMemo(
    () => ({
      selectedIndex: fullView ? -1 : selIndex,
      viewMode: state.viewMode,
      isMarked: (cell: number) => (grid ? isMarked(grid, state, cell) : false),
      version: state.updatedAt,
    }),
    [fullView, selIndex, state, grid],
  );

  const display: DisplayOptions = useMemo(
    () => ({ showGrid: true, showCoords, showColors: true, showNumbers: false }),
    [showCoords],
  );

  if (!grid || !progress) {
    return (
      <div className="grid h-dvh place-items-center p-6 text-center">
        <div>
          <p className="mb-4 text-ink-300">Converta uma imagem no editor antes de iniciar a montagem guiada.</p>
          <button className="btn btn-lg" onClick={() => navigate('editor', project.id)}>
            <ArrowLeft size={18} /> Ir para o editor
          </button>
        </div>
      </div>
    );
  }

  const fmtPct = (v: number) => `${formatNumber(v, 1)}%`;

  if (onScreen) {
    return (
      <ScreenBoard
        grid={grid}
        state={state}
        ids={ids}
        beadMm={project.beadSize.mm}
        setGuided={setGuided}
        onExit={() => setOnScreen(false)}
      />
    );
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-ink-950" data-testid="guided-page">
      {/* Barra superior */}
      <header className="flex items-center gap-2 border-b border-ink-700 bg-ink-900 px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <button className="btn btn-lg px-3" onClick={() => navigate('editor', project.id)} aria-label="Sair do modo guiado">
          <ArrowLeft size={22} /> <span className="hidden sm:inline">Sair</span>
        </button>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{project.name}</div>
          <div className="flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-700" aria-label="Progresso geral">
              <div className="h-full rounded-full bg-gradient-to-r from-electric to-violet transition-all" style={{ width: `${progress.percent}%` }} />
            </div>
            <span className="text-xs whitespace-nowrap text-ink-300 tabular-nums" data-testid="overall-progress">
              Geral {fmtPct(progress.percent)} · {progress.done}/{progress.total}
            </span>
          </div>
        </div>
        <button
          className="btn btn-lg px-3"
          onClick={() => setOnScreen(true)}
          aria-label="Placa sobre a tela"
          title="Apoiar a placa sobre a tela (tamanho real)"
        >
          <Smartphone size={22} />
          <span className="hidden md:inline">Placa sobre a tela</span>
        </button>
        <button
          className={`btn btn-lg px-3 ${fullView ? 'btn-primary' : ''}`}
          onClick={() => setFullView((v) => !v)}
          aria-pressed={fullView}
          aria-label={fullView ? 'Destacar cor' : 'Visão completa'}
          title={fullView ? 'Voltar ao destaque da cor' : 'Ver o desenho completo'}
        >
          {fullView ? <EyeOff size={22} /> : <Eye size={22} />}
          <span className="hidden md:inline">{fullView ? 'Destacar cor' : 'Visão completa'}</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col landscape:flex-row">
        {/* Grade */}
        <div className="relative min-h-0 flex-1">
          <BeadCanvas
            grid={grid}
            display={display}
            guided={guidedRender}
            viewport={viewport}
            onViewportChange={onViewportChange}
            onCellTap={onCellTap}
            className="absolute inset-0"
            topInset={68}
            zoomLayout="row"
            ariaLabel="Grade de montagem guiada"
          />
          {/* Modo de visualização */}
          <div className="absolute top-2 right-2 left-2 flex flex-wrap items-center justify-end gap-1.5 pl-6">
            <div className="flex rounded-xl border border-ink-600 bg-ink-900/90 p-1 backdrop-blur" role="radiogroup" aria-label="Modo de visualização">
              {VIEW_MODES.map((m) => (
                <button
                  key={m.id}
                  role="radio"
                  aria-checked={state.viewMode === m.id}
                  title={m.hint}
                  onClick={() => setGuided((s) => ({ ...s, viewMode: m.id, updatedAt: Date.now() }))}
                  className={`min-h-10 rounded-lg px-3 text-sm font-medium ${state.viewMode === m.id ? 'bg-violet text-white' : 'text-ink-300'}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              className={`grid h-12 w-12 place-items-center rounded-xl border border-ink-600 bg-ink-900/90 backdrop-blur ${showCoords ? 'text-electric-400' : 'text-ink-400'}`}
              onClick={() => setShowCoords((v) => !v)}
              title="Mostrar/ocultar coordenadas"
              aria-pressed={showCoords}
            >
              <Grid3x3 size={20} />
            </button>
            {wake.supported && (
              <button
                className={`grid h-12 w-12 place-items-center rounded-xl border border-ink-600 bg-ink-900/90 backdrop-blur ${wake.active ? 'text-amber-300' : 'text-ink-400'}`}
                onClick={wake.toggle}
                title={wake.active ? 'Tela sempre ligada (ativado)' : 'Manter a tela ligada'}
                aria-pressed={wake.active}
              >
                {wake.active ? <Lightbulb size={20} /> : <LightbulbOff size={20} />}
              </button>
            )}
          </div>
          {fullView && (
            <div className="pointer-events-none absolute bottom-3 left-3 rounded-lg bg-ink-900/90 px-3 py-2 text-xs text-ink-300">
              Visão completa · toque numa miçanga para escolher a cor dela
            </div>
          )}
          {toast && (
            <div className="absolute inset-x-3 bottom-3 z-10 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-ink-600 bg-ink-850/95 p-3 text-sm shadow-2xl backdrop-blur" role="status">
              <span className="flex-1">{toast.text}</span>
              {toast.action && (
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    toast.action!.run();
                    setToast(null);
                  }}
                >
                  {toast.action.label}
                </button>
              )}
              <button className="btn btn-ghost px-2" onClick={() => setToast(null)} aria-label="Fechar aviso">
                <X size={16} />
              </button>
            </div>
          )}
        </div>

        {/* Painel: cor selecionada, progresso e cores */}
        <aside
          className="flex shrink-0 flex-col border-t border-ink-700 bg-ink-900 pb-[env(safe-area-inset-bottom)] landscape:w-[340px] landscape:border-t-0 landscape:border-l lg:landscape:w-[380px]"
          aria-label="Painel de montagem"
        >
          <div className="flex items-center gap-2 p-2">
            <button className="btn h-14 w-12 shrink-0 rounded-2xl px-0" onClick={() => selectColor(stepColor(ids, state.selectedColorId, -1))} aria-label="Cor anterior">
              <ChevronLeft size={28} />
            </button>
            {selColor && selProg ? (
              <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-ink-700 bg-ink-850 p-2" data-testid="selected-color">
                <span className="swatch grid h-11 w-11 shrink-0 place-items-center rounded-xl" style={{ background: selColor.hex }}>
                  {selProg.remaining === 0 && <Check size={24} className="drop-shadow" color="#4ade80" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-semibold">
                      {selIndex + 1}. {selColor.name}
                    </span>
                    <span className="text-lg leading-none font-bold tabular-nums">{fmtPct(selProg.percent)}</span>
                  </span>
                  <span className="block truncate text-xs text-ink-300">
                    {selColor.code} · {selColor.hex}
                  </span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-ink-700">
                    <span className="block h-full rounded-full bg-emerald-400 transition-all" style={{ width: `${selProg.percent}%` }} />
                  </span>
                </span>
              </div>
            ) : (
              <div className="flex-1 text-center text-sm text-ink-300">Escolha uma cor</div>
            )}
            <button className="btn h-14 w-12 shrink-0 rounded-2xl px-0" onClick={() => selectColor(stepColor(ids, state.selectedColorId, 1))} aria-label="Próxima cor">
              <ChevronRight size={28} />
            </button>
          </div>

          {selProg && (
            <div className="flex items-stretch gap-1.5 px-2 pb-2">
              <dl className="grid flex-1 grid-cols-3 gap-1 text-center" data-testid="color-stats">
                <Stat label="Total" value={selProg.total} />
                <Stat label="Montadas" value={selProg.done} accent="text-emerald-400" />
                <Stat label="Restantes" value={selProg.remaining} accent="text-cyan-300" />
              </dl>
              <button className="btn w-14 flex-col gap-0 rounded-xl px-0 text-[10px]" onClick={undo} disabled={undoCount === 0} aria-label="Desfazer">
                <Undo2 size={20} /> Desfazer
              </button>
              <button className="btn w-12 rounded-xl px-0" onClick={() => markAll(true)} disabled={selProg.remaining === 0} title="Marcar todas desta cor">
                <CheckCheck size={20} />
              </button>
              <button className="btn w-12 rounded-xl px-0" onClick={() => markAll(false)} disabled={selProg.done === 0} title="Desmarcar todas desta cor">
                <RotateCcw size={20} />
              </button>
            </div>
          )}

          {/* Painel de cores */}
          <div className="border-t border-ink-700 landscape:flex landscape:min-h-0 landscape:flex-1 landscape:flex-col">
            <div className="flex items-center justify-between px-3 pt-1.5 text-xs text-ink-400">
              <span className="flex items-center gap-1">
                <PaletteIcon size={14} /> {ids.length} cores · faltam {progress.remaining} miçangas
              </span>
              <button className="underline-offset-2 hover:underline" onClick={resetAll}>
                Reiniciar montagem
              </button>
            </div>
            <ul
              className="scrollbar-thin flex gap-1.5 overflow-x-auto px-2 pt-1.5 pb-2 landscape:grid landscape:min-h-0 landscape:flex-1 landscape:grid-cols-3 landscape:content-start landscape:overflow-x-hidden landscape:overflow-y-auto"
              data-testid="color-list"
            >
              {ids.map((id) => {
                const i = colorIndexById(grid, id);
                const c = grid.colors[i];
                const p = progress.perColor[i];
                const active = id === state.selectedColorId && !fullView;
                const complete = p.remaining === 0;
                return (
                  <li key={id} className="shrink-0">
                    <button
                      onClick={() => selectColor(id)}
                      aria-pressed={active}
                      aria-label={`${c.name}, ${p.remaining} restantes`}
                      className={`flex w-[78px] flex-col items-center gap-0.5 rounded-2xl border-2 p-1.5 text-center transition landscape:w-full ${
                        active ? 'border-violet bg-violet/15' : 'border-transparent bg-ink-850'
                      }`}
                    >
                      <span className="swatch relative grid h-10 w-10 place-items-center rounded-full" style={{ background: c.hex }}>
                        {complete && (
                          <span className="absolute -right-1 -bottom-1 grid h-5 w-5 place-items-center rounded-full bg-emerald-500">
                            <Check size={13} color="white" />
                          </span>
                        )}
                      </span>
                      <span className="w-full truncate text-xs font-medium">{c.name}</span>
                      <span className="text-[11px] text-ink-400 tabular-nums">
                        {complete ? 'completa' : `faltam ${p.remaining}`}
                      </span>
                      <span className="h-1 w-full overflow-hidden rounded-full bg-ink-700">
                        <span className="block h-full bg-emerald-400" style={{ width: `${p.percent}%` }} />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, accent = '' }: { label: string; value: number | string; accent?: string }) {
  return (
    <div className="rounded-xl bg-ink-850 px-1 py-1">
      <dt className="text-[10px] text-ink-400">{label}</dt>
      <dd className={`text-base leading-tight font-bold tabular-nums ${accent}`}>{value}</dd>
    </div>
  );
}
