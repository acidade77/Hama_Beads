import { useCallback, useEffect, useRef } from 'react';
import type { BeadGrid, GuidedViewMode, Viewport } from '../core/types';
import { contrastText, hexToRgb, luma, rgbToHex } from '../lib/color';

export interface DisplayOptions {
  showGrid: boolean;
  showCoords: boolean;
  showColors: boolean;
  showNumbers: boolean;
}

export interface GuidedRender {
  selectedIndex: number;
  viewMode: GuidedViewMode;
  /** Retorna true se a célula está marcada como concluída. */
  isMarked: (cell: number) => boolean;
  /** Versão das marcações, para forçar novo desenho. */
  version: number;
}

interface Props {
  grid: BeadGrid;
  display: DisplayOptions;
  guided?: GuidedRender | null;
  viewport: Viewport | null;
  onViewportChange: (v: Viewport) => void;
  onCellTap?: (cell: number, x: number, y: number) => void;
  /** Mude este número para reenquadrar a grade na tela. */
  fitSignal?: number;
  selectedCell?: number | null;
  className?: string;
  ariaLabel?: string;
  /** Espaço reservado no topo (ex.: barra flutuante) ao enquadrar. */
  topInset?: number;
  /** Disposição dos botões de zoom. */
  zoomLayout?: 'column' | 'row';
  /** false = sem gestos e sem botões (ex.: placa apoiada sobre a tela). */
  interactive?: boolean;
  /** Desenha as miçangas como círculos (aparência de miçanga real). */
  roundBeads?: boolean;
}

const RULER = 22;
const MIN_ZOOM = 2;
const MAX_ZOOM = 120;

/**
 * Grade de miçangas desenhada em <canvas>, com zoom (roda do mouse ou pinça),
 * movimentação com o dedo/mouse e toque em células. Usada no editor e no modo guiado.
 */
export function BeadCanvas({
  grid,
  display,
  guided,
  viewport,
  onViewportChange,
  onCellTap,
  fitSignal = 0,
  selectedCell = null,
  className = '',
  ariaLabel = 'Grade de miçangas',
  topInset = 0,
  zoomLayout = 'column',
  interactive = true,
  roundBeads = false,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const vpRef = useRef<Viewport | null>(viewport);
  const sizeRef = useRef({ w: 0, h: 0 });
  const rafRef = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number; sx: number; sy: number }>());
  const gesture = useRef<{ moved: boolean; pinchDist: number; pinchZoom: number; mid: { x: number; y: number } } | null>(null);
  const propsRef = useRef({ grid, display, guided, selectedCell, onCellTap, onViewportChange, topInset, roundBeads });
  propsRef.current = { grid, display, guided, selectedCell, onCellTap, onViewportChange, topInset, roundBeads };

  const margin = () => (propsRef.current.display.showCoords ? RULER : 0);

  const fit = useCallback(() => {
    const { w, h } = sizeRef.current;
    if (!w || !h) return;
    const m = margin();
    const top = Math.max(m, propsRef.current.topInset);
    const g = propsRef.current.grid;
    const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min((w - m - 16) / g.width, (h - top - 16) / g.height)));
    const v = {
      zoom,
      panX: m + (w - m - g.width * zoom) / 2,
      panY: top + (h - top - g.height * zoom) / 2,
    };
    vpRef.current = v;
    propsRef.current.onViewportChange(v);
    schedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draw = useCallback(() => {
    rafRef.current = 0;
    const canvas = canvasRef.current;
    const vp = vpRef.current;
    if (!canvas || !vp) return;
    const { grid: g, display: d, guided: gd, selectedCell: sel } = propsRef.current;
    const dpr = window.devicePixelRatio || 1;
    const { w, h } = sizeRef.current;
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const whiteBoard = gd?.viewMode === 'white';
    ctx.fillStyle = whiteBoard ? '#e9ebf2' : '#0f1221';
    ctx.fillRect(0, 0, w, h);

    const z = vp.zoom;
    const x0 = Math.max(0, Math.floor(-vp.panX / z));
    const y0 = Math.max(0, Math.floor(-vp.panY / z));
    const x1 = Math.min(g.width, Math.ceil((w - vp.panX) / z));
    const y1 = Math.min(g.height, Math.ceil((h - vp.panY) / z));

    // Fundo da placa.
    ctx.fillStyle = whiteBoard ? '#ffffff' : '#1a1e33';
    ctx.fillRect(vp.panX, vp.panY, g.width * z, g.height * z);

    const grayCache = new Map<number, string>();
    const gray = (ci: number) => {
      let v = grayCache.get(ci);
      if (!v) {
        const { r, g: gg, b } = hexToRgb(g.colors[ci].hex);
        const l = luma(r, gg, b);
        const t = 90 + (l / 255) * 110; // faixa clara de cinzas
        v = rgbToHex({ r: t, g: t, b: t });
        grayCache.set(ci, v);
      }
      return v;
    };

    const pad = z >= 6 && d.showGrid ? Math.max(0.5, z * 0.06) : 0;
    const remaining: Array<[number, number]> = [];
    const done: Array<[number, number]> = [];

    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const cell = y * g.width + x;
        const ci = g.cells[cell];
        if (ci < 0) continue;
        const px = vp.panX + x * z;
        const py = vp.panY + y * z;
        let fill: string | null;
        if (gd && gd.selectedIndex >= 0) {
          if (ci === gd.selectedIndex) {
            fill = g.colors[ci].hex;
            if (gd.isMarked(cell)) done.push([px, py]);
            else remaining.push([px, py]);
          } else if (gd.viewMode === 'grayscale') {
            fill = gray(ci);
          } else if (gd.viewMode === 'white') {
            fill = '#ffffff';
          } else {
            fill = null;
            if (z >= 5) {
              ctx.strokeStyle = 'rgba(170,180,220,0.5)';
              ctx.lineWidth = 1;
              ctx.strokeRect(px + pad + 0.5, py + pad + 0.5, z - pad * 2 - 1, z - pad * 2 - 1);
            }
          }
        } else {
          fill = d.showColors ? g.colors[ci].hex : '#ffffff';
          if (gd && gd.isMarked(cell)) done.push([px, py]);
        }
        if (fill) {
          ctx.fillStyle = fill;
          if (propsRef.current.roundBeads && z >= 6) {
            ctx.beginPath();
            ctx.arc(px + z / 2, py + z / 2, z * 0.44, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(px + pad, py + pad, z - pad * 2, z - pad * 2);
          }
        }
      }
    }

    // Linhas da grade (contorno individual de cada miçanga).
    if (d.showGrid && z >= 4) {
      ctx.beginPath();
      for (let x = x0; x <= x1; x++) {
        const px = Math.round(vp.panX + x * z) + 0.5;
        ctx.moveTo(px, vp.panY + y0 * z);
        ctx.lineTo(px, vp.panY + y1 * z);
      }
      for (let y = y0; y <= y1; y++) {
        const py = Math.round(vp.panY + y * z) + 0.5;
        ctx.moveTo(vp.panX + x0 * z, py);
        ctx.lineTo(vp.panX + x1 * z, py);
      }
      ctx.strokeStyle = whiteBoard ? 'rgba(40,50,90,0.18)' : 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Linhas de referência a cada 10 miçangas.
      ctx.beginPath();
      for (let x = Math.ceil(x0 / 10) * 10; x <= x1; x += 10) {
        const px = Math.round(vp.panX + x * z) + 0.5;
        ctx.moveTo(px, vp.panY + y0 * z);
        ctx.lineTo(px, vp.panY + y1 * z);
      }
      for (let y = Math.ceil(y0 / 10) * 10; y <= y1; y += 10) {
        const py = Math.round(vp.panY + y * z) + 0.5;
        ctx.moveTo(vp.panX + x0 * z, py);
        ctx.lineTo(vp.panX + x1 * z, py);
      }
      ctx.strokeStyle = 'rgba(139,92,246,0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Números de identificação.
    if (d.showNumbers && z >= 14 && !(gd && gd.selectedIndex >= 0)) {
      ctx.font = `600 ${Math.min(14, Math.floor(z * 0.42))}px Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const ci = g.cells[y * g.width + x];
          if (ci < 0) continue;
          ctx.fillStyle = d.showColors ? contrastText(g.colors[ci].hex) : '#111111';
          ctx.fillText(String(ci + 1), vp.panX + x * z + z / 2, vp.panY + y * z + z / 2 + 0.5);
        }
      }
    }

    // Destaque das posições que faltam montar (modo guiado).
    if (remaining.length) {
      const lw = Math.max(1.5, Math.min(4, z * 0.12));
      ctx.lineWidth = lw;
      ctx.strokeStyle = whiteBoard ? '#7c3aed' : '#22d3ee';
      ctx.beginPath();
      for (const [px, py] of remaining) ctx.rect(px + lw / 2 + 0.5, py + lw / 2 + 0.5, z - lw - 1, z - lw - 1);
      ctx.stroke();
      if (z >= 10) {
        ctx.fillStyle = contrastText(g.colors[gd!.selectedIndex].hex);
        for (const [px, py] of remaining) {
          ctx.beginPath();
          ctx.arc(px + z / 2, py + z / 2, Math.max(1.5, z * 0.09), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Indicador de concluída: véu escuro + marca de verificação.
    if (done.length) {
      ctx.fillStyle = gd && gd.selectedIndex >= 0 ? 'rgba(8,10,20,0.45)' : 'rgba(8,10,20,0.15)';
      for (const [px, py] of done) ctx.fillRect(px, py, z, z);
      if (z >= 7) {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(1.5, z * 0.12);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (const [px, py] of done) {
          ctx.moveTo(px + z * 0.25, py + z * 0.52);
          ctx.lineTo(px + z * 0.43, py + z * 0.7);
          ctx.lineTo(px + z * 0.76, py + z * 0.3);
        }
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
    }

    if (sel !== null && sel !== undefined && sel >= 0) {
      const sx = sel % g.width;
      const sy = Math.floor(sel / g.width);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.strokeRect(vp.panX + sx * z - 1, vp.panY + sy * z - 1, z + 2, z + 2);
    }

    // Réguas de coordenadas (fixas nas bordas).
    if (d.showCoords) {
      ctx.fillStyle = whiteBoard ? 'rgba(233,235,242,0.96)' : 'rgba(11,13,23,0.94)';
      ctx.fillRect(0, 0, w, RULER);
      ctx.fillRect(0, 0, RULER, h);
      ctx.fillStyle = whiteBoard ? '#334' : '#a5b4fc';
      ctx.font = '600 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const step = z >= 22 ? 1 : z >= 11 ? 2 : z >= 5 ? 5 : 10;
      for (let x = x0; x < x1; x++) {
        if ((x + 1) % step !== 0 && x !== 0) continue;
        const cx = vp.panX + x * z + z / 2;
        if (cx > RULER) ctx.fillText(String(x + 1), cx, RULER / 2);
      }
      for (let y = y0; y < y1; y++) {
        if ((y + 1) % step !== 0 && y !== 0) continue;
        const cy = vp.panY + y * z + z / 2;
        if (cy > RULER) ctx.fillText(String(y + 1), RULER / 2, cy);
      }
    }
  }, []);

  const schedule = useCallback(() => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(draw);
  }, [draw]);

  // Redimensionamento.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const ro = new ResizeObserver(() => {
      const r = wrap.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: r.width, h: r.height };
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      canvas.style.width = `${r.width}px`;
      canvas.style.height = `${r.height}px`;
      if (!vpRef.current) fit();
      else schedule();
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [fit, schedule]);

  // Viewport externo (ex.: restaurado do armazenamento).
  useEffect(() => {
    if (viewport && viewport !== vpRef.current) {
      vpRef.current = viewport;
      schedule();
    }
  }, [viewport, schedule]);

  useEffect(() => {
    if (fitSignal > 0) fit();
  }, [fitSignal, fit]);

  useEffect(() => {
    schedule();
  }, [grid, display, guided, guided?.version, guided?.selectedIndex, guided?.viewMode, selectedCell, roundBeads, schedule]);

  const setVp = (v: Viewport) => {
    vpRef.current = v;
    schedule();
    propsRef.current.onViewportChange(v);
  };

  const zoomAt = (factor: number, cx: number, cy: number) => {
    const vp = vpRef.current;
    if (!vp) return;
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, vp.zoom * factor));
    const k = z / vp.zoom;
    setVp({ zoom: z, panX: cx - (cx - vp.panX) * k, panY: cy - (cy - vp.panY) * k });
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPointerDown = (e: React.PointerEvent) => {
    canvasRef.current!.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, { x: p.x, y: p.y, sx: p.x, sy: p.y });
    if (pointers.current.size === 1) {
      gesture.current = { moved: false, pinchDist: 0, pinchZoom: 0, mid: p };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = {
        moved: true,
        pinchDist: Math.hypot(a.x - b.x, a.y - b.y),
        pinchZoom: vpRef.current?.zoom ?? 1,
        mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
      };
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    const g = gesture.current;
    const vp = vpRef.current;
    if (!prev || !g || !vp) return;
    const p = local(e);
    if (pointers.current.size === 1) {
      if (!g.moved && Math.hypot(p.x - prev.sx, p.y - prev.sy) > 8) g.moved = true;
      if (g.moved) setVp({ ...vp, panX: vp.panX + (p.x - prev.x), panY: vp.panY + (p.y - prev.y) });
      pointers.current.set(e.pointerId, { ...prev, x: p.x, y: p.y });
    } else if (pointers.current.size === 2) {
      pointers.current.set(e.pointerId, { ...prev, x: p.x, y: p.y });
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (g.pinchZoom * dist) / Math.max(1, g.pinchDist)));
      const k = z / vp.zoom;
      setVp({
        zoom: z,
        panX: mid.x - (g.mid.x - vp.panX) * k,
        panY: mid.y - (g.mid.y - vp.panY) * k,
      });
      g.mid = mid;
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId);
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (pointers.current.size === 0) {
      if (g && !g.moved && prev) handleTap(prev.x, prev.y);
      gesture.current = null;
    } else if (pointers.current.size === 1 && g) {
      // Saiu da pinça: continua apenas movendo, sem gerar toque.
      const [rest] = [...pointers.current.values()];
      g.moved = true;
      g.mid = { x: rest.x, y: rest.y };
    }
  };

  const handleTap = (x: number, y: number) => {
    const vp = vpRef.current;
    const { grid: g, onCellTap: tap } = propsRef.current;
    if (!vp || !tap) return;
    if (margin() && (x < RULER || y < RULER)) return;
    const cx = Math.floor((x - vp.panX) / vp.zoom);
    const cy = Math.floor((y - vp.panY) / vp.zoom);
    if (cx < 0 || cy < 0 || cx >= g.width || cy >= g.height) return;
    tap(cy * g.width + cx, cx, cy);
  };

  const zoomButtons = (factor: number) => {
    const { w, h } = sizeRef.current;
    zoomAt(factor, w / 2, h / 2);
  };

  return (
    <div ref={wrapRef} className={`${className.includes('absolute') ? '' : 'relative '}overflow-hidden touch-none select-none ${className}`}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={ariaLabel}
        className={`absolute inset-0 ${interactive ? 'cursor-crosshair' : 'pointer-events-none'}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      />
      {interactive && <div className={`absolute right-3 bottom-3 flex gap-2 ${zoomLayout === 'row' ? 'flex-row' : 'flex-col'}`}>
        <button type="button" className="zoom-btn" aria-label="Aproximar" onClick={() => zoomButtons(1.3)}>+</button>
        <button type="button" className="zoom-btn" aria-label="Afastar" onClick={() => zoomButtons(1 / 1.3)}>−</button>
        <button type="button" className="zoom-btn text-xs" aria-label="Enquadrar" onClick={fit}>⤢</button>
      </div>}
    </div>
  );
}
