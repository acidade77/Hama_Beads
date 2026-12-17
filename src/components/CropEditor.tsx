import { useEffect, useRef, useState } from 'react';
import type { CropRect } from '../core/types';

interface Props {
  /** Imagem já girada. */
  source: HTMLCanvasElement;
  crop: CropRect;
  onChange: (c: CropRect) => void;
  /** Proporção (largura/altura em pixels) travada, ou null para livre. */
  lockAspect: number | null;
}

type Drag = { mode: 'move' | 'nw' | 'ne' | 'sw' | 'se'; startX: number; startY: number; start: CropRect };

const MIN = 0.04;

/** Recorte/enquadramento interativo sobre a imagem original (mouse e toque). */
export function CropEditor({ source, crop, onChange, lockAspect }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState('');
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    setUrl(source.toDataURL('image/png'));
  }, [source]);

  // Aspecto normalizado: (w_norm * W) / (h_norm * H) = lockAspect.
  const normAspect = lockAspect ? lockAspect / (source.width / source.height) : null;

  const constrain = (c: CropRect, anchor?: 'nw' | 'ne' | 'sw' | 'se'): CropRect => {
    let { x, y, w, h } = c;
    w = Math.max(MIN, Math.min(1, w));
    h = Math.max(MIN, Math.min(1, h));
    if (normAspect) {
      // Ajusta pela dimensão que mais cabe.
      if (w / h > normAspect) w = h * normAspect;
      else h = w / normAspect;
      if (w > 1) { w = 1; h = w / normAspect; }
      if (h > 1) { h = 1; w = h * normAspect; }
      if (anchor === 'nw') { x = c.x + c.w - w; y = c.y + c.h - h; }
      else if (anchor === 'ne') { y = c.y + c.h - h; }
      else if (anchor === 'sw') { x = c.x + c.w - w; }
    }
    x = Math.max(0, Math.min(1 - w, x));
    y = Math.max(0, Math.min(1 - h, y));
    return { x, y, w, h };
  };

  const onDown = (mode: Drag['mode']) => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, startX: e.clientX, startY: e.clientY, start: crop };
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = boxRef.current;
    if (!d || !box) return;
    const r = box.getBoundingClientRect();
    const dx = (e.clientX - d.startX) / r.width;
    const dy = (e.clientY - d.startY) / r.height;
    const s = d.start;
    let c: CropRect;
    switch (d.mode) {
      case 'move':
        c = { ...s, x: s.x + dx, y: s.y + dy };
        break;
      case 'nw':
        c = { x: Math.min(s.x + dx, s.x + s.w - MIN), y: Math.min(s.y + dy, s.y + s.h - MIN), w: s.w - dx, h: s.h - dy };
        if (c.x < 0) { c.w += c.x; c.x = 0; }
        if (c.y < 0) { c.h += c.y; c.y = 0; }
        break;
      case 'ne':
        c = { x: s.x, y: Math.min(s.y + dy, s.y + s.h - MIN), w: Math.min(1 - s.x, s.w + dx), h: s.h - dy };
        if (c.y < 0) { c.h += c.y; c.y = 0; }
        break;
      case 'sw':
        c = { x: Math.min(s.x + dx, s.x + s.w - MIN), y: s.y, w: s.w - dx, h: Math.min(1 - s.y, s.h + dy) };
        if (c.x < 0) { c.w += c.x; c.x = 0; }
        break;
      default:
        c = { x: s.x, y: s.y, w: Math.min(1 - s.x, s.w + dx), h: Math.min(1 - s.y, s.h + dy) };
    }
    onChange(constrain(c, d.mode === 'move' ? undefined : d.mode));
  };

  const onUp = () => {
    drag.current = null;
  };

  const handle = (pos: 'nw' | 'ne' | 'sw' | 'se') => {
    const style: React.CSSProperties = {
      left: pos.includes('w') ? -10 : undefined,
      right: pos.includes('e') ? -10 : undefined,
      top: pos.includes('n') ? -10 : undefined,
      bottom: pos.includes('s') ? -10 : undefined,
    };
    return (
      <div
        key={pos}
        onPointerDown={onDown(pos)}
        style={style}
        className="absolute h-5 w-5 touch-none rounded-full border-2 border-white bg-violet shadow"
        aria-label={`Alça de recorte ${pos}`}
      />
    );
  };

  return (
    <div className="flex justify-center">
      <div
        ref={boxRef}
        className="relative inline-block max-w-full touch-none overflow-hidden rounded-lg select-none"
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {url && <img src={url} alt="Imagem original" className="checker block max-h-72 max-w-full rounded-lg" draggable={false} />}
        <div
          className="absolute cursor-move border-2 border-electric-400 shadow-[0_0_0_9999px_rgba(7,8,15,0.6)]"
          style={{ left: `${crop.x * 100}%`, top: `${crop.y * 100}%`, width: `${crop.w * 100}%`, height: `${crop.h * 100}%` }}
          onPointerDown={onDown('move')}
        >
          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
            {Array.from({ length: 9 }).map((_, i) => (
              <div key={i} className="border border-white/15" />
            ))}
          </div>
          {(['nw', 'ne', 'sw', 'se'] as const).map(handle)}
        </div>
      </div>
    </div>
  );
}

/** Maior recorte centralizado com a proporção desejada. */
export function centeredCrop(sourceAspect: number, targetAspect: number): CropRect {
  const na = targetAspect / sourceAspect;
  let w = 1, h = 1;
  if (na < 1) w = na;
  else h = 1 / na;
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
}
