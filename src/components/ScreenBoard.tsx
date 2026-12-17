import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, CheckCheck, ChevronLeft, ChevronRight, Lock, LogOut, Move, Ruler, Unlock,
} from 'lucide-react';
import type { BeadGrid, GuidedState, GuidedViewMode } from '../core/types';
import { BeadCanvas, type DisplayOptions, type GuidedRender } from './BeadCanvas';
import { ScreenCalibration } from './ScreenCalibration';
import { boardWindow, cellsInSection, clampSection, loadPxPerMm, savePxPerMm } from '../lib/screenBoard';
import { colorIndexById, isMarked, stepColor } from '../lib/guided';
import { useWakeLock } from '../hooks/useWakeLock';
import { formatNumber } from '../lib/materials';

interface Props {
  grid: BeadGrid;
  state: GuidedState;
  ids: string[];
  beadMm: number;
  setGuided: (fn: (s: GuidedState) => GuidedState) => void;
  onExit: () => void;
}

const VIEW: Array<{ id: GuidedViewMode; label: string }> = [
  { id: 'grayscale', label: 'Cinza' },
  { id: 'white', label: 'Branco' },
  { id: 'outline', label: 'Contorno' },
];

const UNLOCK_MS = 1200;

/**
 * "Placa sobre a tela": a grade aparece em tamanho real para a placa transparente
 * ser apoiada sobre o celular/tablet. Enquanto travada, a tela ignora toques
 * (da placa, das miçangas e dos dedos); destrava segurando o cadeado.
 */
export function ScreenBoard({ grid, state, ids, beadMm, setGuided, onExit }: Props) {
  const [pxPerMm, setPxPerMm] = useState<number | null>(() => loadPxPerMm());
  const [calibrating, setCalibrating] = useState(pxPerMm === null);
  const [locked, setLocked] = useState(false);
  const [unlockProgress, setUnlockProgress] = useState(0);
  const [stepMode, setStepMode] = useState<'section' | 'bead'>('section');
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  const lockLayer = useRef<HTMLDivElement>(null);
  const holdTimer = useRef<number | undefined>(undefined);
  const holdStart = useRef(0);
  const wake = useWakeLock(true);

  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => {
      window.removeEventListener('resize', on);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    };
  }, []);

  // Com a tela travada, nenhum toque chega ao navegador (nem rolagem, nem zoom).
  useEffect(() => {
    const el = lockLayer.current;
    if (!el || !locked) return;
    const block = (e: Event) => e.preventDefault();
    el.addEventListener('touchstart', block, { passive: false });
    el.addEventListener('touchmove', block, { passive: false });
    el.addEventListener('gesturestart', block as EventListener, { passive: false } as AddEventListenerOptions);
    return () => {
      el.removeEventListener('touchstart', block);
      el.removeEventListener('touchmove', block);
      el.removeEventListener('gesturestart', block as EventListener);
    };
  }, [locked]);

  const win = useMemo(() => boardWindow(size.w, size.h, beadMm, pxPerMm ?? 4), [size, beadMm, pxPerMm]);
  const board = state.board ?? { col: 0, row: 0, nudgeX: 0, nudgeY: 0 };
  const sec = clampSection(board.col, board.row, grid.width, grid.height, win);
  const selIndex = colorIndexById(grid, state.selectedColorId);
  const selColor = selIndex >= 0 ? grid.colors[selIndex] : null;

  const sectionCells = useMemo(
    () => (selIndex >= 0 ? cellsInSection(grid, selIndex, sec.col, sec.row, win) : []),
    [grid, selIndex, sec.col, sec.row, win],
  );
  const sectionDone = sectionCells.filter((c) => isMarked(grid, state, c)).length;

  const viewport = useMemo(
    () => ({ zoom: win.cellPx, panX: -sec.col * win.cellPx + board.nudgeX, panY: -sec.row * win.cellPx + board.nudgeY }),
    [win.cellPx, sec.col, sec.row, board.nudgeX, board.nudgeY],
  );

  const guidedRender: GuidedRender = useMemo(
    () => ({ selectedIndex: selIndex, viewMode: state.viewMode, isMarked: (c) => isMarked(grid, state, c), version: state.updatedAt }),
    [selIndex, state, grid],
  );
  const display: DisplayOptions = useMemo(() => ({ showGrid: true, showCoords: false, showColors: true, showNumbers: false }), []);

  const setBoard = (patch: Partial<typeof board>) =>
    setGuided((s) => {
      const b = { ...(s.board ?? { col: 0, row: 0, nudgeX: 0, nudgeY: 0 }), ...patch };
      const c = clampSection(b.col, b.row, grid.width, grid.height, win);
      return { ...s, board: { ...b, ...c }, updatedAt: Date.now() };
    });

  const move = (dx: number, dy: number) => {
    const sx = stepMode === 'section' ? win.cols : 1;
    const sy = stepMode === 'section' ? win.rows : 1;
    setBoard({ col: sec.col + dx * sx, row: sec.row + dy * sy });
  };

  const markSection = () => {
    if (!selColor) return;
    setGuided((s) => {
      const marks = { ...s.marks };
      const allDone = sectionCells.every((c) => marks[c] === selColor.id);
      for (const c of sectionCells) {
        if (allDone) delete marks[c];
        else marks[c] = selColor.id;
      }
      return { ...s, marks, updatedAt: Date.now() };
    });
  };

  const startHold = () => {
    holdStart.current = performance.now();
    const tick = () => {
      const p = Math.min(1, (performance.now() - holdStart.current) / UNLOCK_MS);
      setUnlockProgress(p);
      if (p >= 1) {
        setLocked(false);
        setUnlockProgress(0);
        navigator.vibrate?.(30);
        return;
      }
      holdTimer.current = requestAnimationFrame(tick);
    };
    holdTimer.current = requestAnimationFrame(tick);
  };
  const cancelHold = () => {
    if (holdTimer.current) cancelAnimationFrame(holdTimer.current);
    setUnlockProgress(0);
  };

  if (calibrating || pxPerMm === null) {
    return (
      <ScreenCalibration
        initial={pxPerMm}
        beadMm={beadMm}
        onSave={(v) => {
          savePxPerMm(v);
          setPxPerMm(v);
          setCalibrating(false);
        }}
        onCancel={pxPerMm === null ? onExit : () => setCalibrating(false)}
      />
    );
  }

  const lastCol = Math.min(grid.width, sec.col + win.cols);
  const lastRow = Math.min(grid.height, sec.row + win.rows);

  return (
    <div className="fixed inset-0 z-50 touch-none overflow-hidden bg-black select-none" data-testid="screen-board">
      <BeadCanvas
        grid={grid}
        display={display}
        guided={guidedRender}
        viewport={viewport}
        onViewportChange={() => undefined}
        interactive={false}
        roundBeads
        className="absolute inset-0"
        ariaLabel="Grade em tamanho real"
      />

      {locked ? (
        <div ref={lockLayer} className="absolute inset-0" data-testid="lock-layer" onContextMenu={(e) => e.preventDefault()}>
          <button
            className="absolute right-2 bottom-2 grid h-14 w-14 place-items-center rounded-full bg-ink-900/80 text-ink-300"
            style={{ background: `conic-gradient(#8b5cf6 ${unlockProgress * 360}deg, rgba(11,13,23,0.85) 0)` }}
            onPointerDown={startHold}
            onPointerUp={cancelHold}
            onPointerLeave={cancelHold}
            onPointerCancel={cancelHold}
            aria-label="Segure para destravar"
            title="Segure para destravar"
          >
            <span className="grid h-11 w-11 place-items-center rounded-full bg-ink-900">
              <Lock size={20} />
            </span>
          </button>
        </div>
      ) : (
        <div className="absolute inset-x-0 bottom-0 max-h-[75vh] overflow-y-auto rounded-t-3xl border-t border-ink-600 bg-ink-900/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-slate-100 shadow-2xl backdrop-blur">
          <div className="flex items-center gap-2">
            <button className="btn h-12 w-12 px-0" onClick={() => setGuided((s) => ({ ...s, selectedColorId: stepColor(ids, s.selectedColorId, -1), updatedAt: Date.now() }))} aria-label="Cor anterior">
              <ChevronLeft size={24} />
            </button>
            <div className="flex min-w-0 flex-1 items-center gap-2">
              {selColor && <span className="swatch h-10 w-10 shrink-0 rounded-full" style={{ background: selColor.hex }} />}
              <div className="min-w-0">
                <div className="truncate font-semibold">{selColor ? `${selIndex + 1}. ${selColor.name}` : 'Escolha uma cor'}</div>
                <div className="text-xs text-ink-300" data-testid="section-info">
                  Neste trecho: {sectionDone}/{sectionCells.length} montadas
                </div>
              </div>
            </div>
            <button className="btn h-12 w-12 px-0" onClick={() => setGuided((s) => ({ ...s, selectedColorId: stepColor(ids, s.selectedColorId, 1), updatedAt: Date.now() }))} aria-label="Próxima cor">
              <ChevronRight size={24} />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-[auto_1fr] items-center gap-3">
            <div className="grid grid-cols-3 gap-1" aria-label="Mover trecho">
              <span />
              <button className="btn h-11 w-11 px-0" onClick={() => move(0, -1)} aria-label="Trecho acima" disabled={sec.row === 0}>
                <ArrowUp size={20} />
              </button>
              <span />
              <button className="btn h-11 w-11 px-0" onClick={() => move(-1, 0)} aria-label="Trecho à esquerda" disabled={sec.col === 0}>
                <ArrowLeft size={20} />
              </button>
              <button
                className={`btn h-11 w-11 px-0 text-[10px] ${stepMode === 'bead' ? 'btn-primary' : ''}`}
                onClick={() => setStepMode((m) => (m === 'section' ? 'bead' : 'section'))}
                title="Alternar passo: trecho inteiro ou 1 miçanga"
                aria-label="Alternar passo"
              >
                {stepMode === 'section' ? 'Trecho' : '1 mi.'}
              </button>
              <button className="btn h-11 w-11 px-0" onClick={() => move(1, 0)} aria-label="Trecho à direita" disabled={lastCol >= grid.width}>
                <ArrowRight size={20} />
              </button>
              <span />
              <button className="btn h-11 w-11 px-0" onClick={() => move(0, 1)} aria-label="Trecho abaixo" disabled={lastRow >= grid.height}>
                <ArrowDown size={20} />
              </button>
              <span />
            </div>
            <div className="text-sm">
              <div className="font-medium" data-testid="section-range">
                Colunas {sec.col + 1}–{lastCol} · Linhas {sec.row + 1}–{lastRow}
              </div>
              <div className="text-xs text-ink-300">
                Cabem {win.cols} × {win.rows} miçangas de {formatNumber(beadMm)} mm nesta tela (grade {grid.width} × {grid.height}).
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {VIEW.map((m) => (
                  <button
                    key={m.id}
                    className={`chip ${state.viewMode === m.id ? 'chip-on' : ''}`}
                    onClick={() => setGuided((s) => ({ ...s, viewMode: m.id, updatedAt: Date.now() }))}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-ink-300">
            <Move size={14} /> Ajuste fino:
            <button className="btn px-2 py-1" onClick={() => setBoard({ nudgeX: board.nudgeX - 1 })} aria-label="Ajuste para a esquerda">←</button>
            <button className="btn px-2 py-1" onClick={() => setBoard({ nudgeX: board.nudgeX + 1 })} aria-label="Ajuste para a direita">→</button>
            <button className="btn px-2 py-1" onClick={() => setBoard({ nudgeY: board.nudgeY - 1 })} aria-label="Ajuste para cima">↑</button>
            <button className="btn px-2 py-1" onClick={() => setBoard({ nudgeY: board.nudgeY + 1 })} aria-label="Ajuste para baixo">↓</button>
            <span className="tabular-nums">({board.nudgeX}, {board.nudgeY}) px</span>
            <button className="btn ml-auto px-2 py-1" onClick={() => setCalibrating(true)}>
              <Ruler size={14} /> Calibrar
            </button>
          </div>

          <div className="mt-3 grid grid-cols-[1fr_auto_auto] gap-2">
            <button className="btn btn-primary btn-lg" onClick={() => setLocked(true)}>
              <Lock size={20} /> Travar e montar
            </button>
            <button className="btn btn-lg px-3" onClick={markSection} disabled={!sectionCells.length} aria-label="Trecho montado" title="Marcar (ou desmarcar) as miçangas desta cor neste trecho">
              <CheckCheck size={20} /> <span className="hidden sm:inline">Trecho montado</span>
            </button>
            <button className="btn btn-lg px-3" onClick={onExit} aria-label="Sair do modo placa sobre a tela">
              <LogOut size={20} />
            </button>
          </div>
          <p className="mt-2 flex items-center gap-1 text-[11px] text-ink-400">
            <Unlock size={12} /> Trave a tela, encaixe o canto da placa no canto superior esquerdo e posicione as miçangas sobre as cores.
            Para destravar, segure o cadeado por 1 segundo. {wake.active ? 'A tela ficará ligada.' : ''} Use o brilho no máximo.
          </p>
        </div>
      )}
    </div>
  );
}
