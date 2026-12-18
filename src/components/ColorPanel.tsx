import { useMemo, useState } from 'react';
import { Plus, Replace, Trash2, X } from 'lucide-react';
import type { BeadColor, BeadGrid } from '../core/types';
import { countMaterials } from '../lib/materials';
import { removeColor, replaceColor } from '../lib/gridEdit';
import { contrastText, isValidHex, normalizeHex } from '../lib/color';

interface Props {
  grid: BeadGrid;
  paletteColors: BeadColor[];
  paintIndex: number;
  onSelect: (index: number) => void;
  onAdd: (c: BeadColor) => void;
  onCommit: (g: BeadGrid) => void;
}

/** Cores do projeto: seleção para pintura, substituição, remoção e adição. */
export function ColorPanel({ grid, paletteColors, paintIndex, onSelect, onAdd, onCommit }: Props) {
  const counts = useMemo(() => {
    const m = new Map<number, number>();
    countMaterials(grid).rows.forEach((r) => m.set(r.index, r.count));
    return m;
  }, [grid]);
  const [replacing, setReplacing] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [hex, setHex] = useState('#FF00AA');
  const [name, setName] = useState('');

  const pickerColors = useMemo(() => {
    const seen = new Set(grid.colors.map((c) => c.id));
    return [...grid.colors, ...paletteColors.filter((c) => !seen.has(c.id))];
  }, [grid.colors, paletteColors]);

  return (
    <section className="card p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">Cores do projeto ({grid.colors.length})</h2>
        <button className="btn px-2.5" onClick={() => setAdding((v) => !v)}>
          <Plus size={16} /> Adicionar
        </button>
      </div>

      {adding && (
        <div className="mb-3 rounded-xl border border-ink-700 p-3">
          <p className="mb-2 text-xs text-ink-300">Escolha uma cor da paleta ativa ou crie uma cor personalizada.</p>
          <div className="mb-3 flex max-h-28 flex-wrap gap-1 overflow-y-auto scrollbar-thin">
            {paletteColors.map((c) => (
              <button
                key={c.id}
                className="swatch h-7 w-7 hover:scale-110"
                style={{ background: c.hex }}
                title={`${c.code} · ${c.name}`}
                onClick={() => {
                  onAdd(c);
                  setAdding(false);
                }}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input type="color" value={isValidHex(hex) ? normalizeHex(hex) : '#000000'} onChange={(e) => setHex(e.target.value.toUpperCase())} className="h-9 w-12 rounded" />
            <input className="input w-28" value={hex} onChange={(e) => setHex(e.target.value)} aria-label="Código HEX" />
            <input className="input flex-1" placeholder="Nome da cor" value={name} onChange={(e) => setName(e.target.value)} />
            <button
              className="btn btn-primary"
              disabled={!isValidHex(hex)}
              onClick={() => {
                const n = grid.colors.filter((c) => c.id.startsWith('P')).length + 1;
                const code = `P${String(n).padStart(2, '0')}`;
                onAdd({ id: `${code}-${Date.now().toString(36)}`, code, name: name.trim() || `Personalizada ${n}`, hex: normalizeHex(hex) });
                setAdding(false);
                setName('');
              }}
            >
              Adicionar
            </button>
          </div>
        </div>
      )}

      {/* Cores em botões pequenos: toque para escolher a cor de pintura */}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-1.5" data-testid="project-colors">
        {grid.colors.map((c, i) => (
          <li key={c.id + i}>
            <button
              onClick={() => onSelect(i)}
              aria-pressed={i === paintIndex}
              aria-label={`${i + 1}. ${c.name}, ${counts.get(i) ?? 0} miçangas`}
              title={`${c.code} · ${c.name}`}
              className={`flex w-full flex-col items-center gap-0.5 rounded-xl border-2 p-1 ${
                i === paintIndex ? 'border-violet bg-violet/15' : 'border-transparent bg-ink-800/60'
              }`}
            >
              <span
                className="swatch grid h-9 w-9 place-items-center rounded-full text-xs font-bold"
                style={{ background: c.hex, color: contrastText(c.hex) }}
              >
                {i + 1}
              </span>
              <span className="text-[11px] text-ink-300 tabular-nums">{counts.get(i) ?? 0}</span>
            </button>
          </li>
        ))}
      </ul>

      {grid.colors[paintIndex] && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-800/50 p-2" data-testid="selected-project-color">
          <span className="swatch h-9 w-9 shrink-0 rounded-lg" style={{ background: grid.colors[paintIndex].hex }} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">
              {paintIndex + 1}. {grid.colors[paintIndex].name}
            </span>
            <span className="block truncate text-xs text-ink-400">
              {grid.colors[paintIndex].code} · {grid.colors[paintIndex].hex} · {counts.get(paintIndex) ?? 0} un.
            </span>
          </span>
          <button className="btn px-2.5" title="Substituir por outra cor" aria-label="Substituir cor" onClick={() => setReplacing(paintIndex)}>
            <Replace size={16} />
          </button>
          <button
            className="btn px-2.5 text-red-300"
            title="Remover cor (miçangas passam para a cor mais parecida)"
            aria-label="Remover cor"
            disabled={grid.colors.length <= 1}
            onClick={() => onCommit(removeColor(grid, paintIndex))}
          >
            <Trash2 size={16} />
          </button>
        </div>
      )}

      {replacing !== null && grid.colors[replacing] && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={() => setReplacing(null)}>
          <div className="card w-full max-w-lg p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-semibold">
                Substituir “{grid.colors[replacing].name}” ({counts.get(replacing) ?? 0} miçangas) por:
              </h3>
              <button className="btn btn-ghost px-2" onClick={() => setReplacing(null)} aria-label="Fechar">
                <X size={16} />
              </button>
            </div>
            <div className="grid max-h-80 grid-cols-2 gap-1.5 overflow-y-auto scrollbar-thin sm:grid-cols-3">
              {pickerColors
                .filter((c) => c.id !== grid.colors[replacing].id)
                .map((c) => (
                  <button
                    key={c.id}
                    className="flex items-center gap-2 rounded-lg border border-ink-700 p-1.5 text-left text-xs hover:border-electric"
                    onClick={() => {
                      onCommit(replaceColor(grid, replacing, c));
                      setReplacing(null);
                    }}
                  >
                    <span className="swatch h-6 w-6" style={{ background: c.hex }} />
                    <span className="truncate">
                      {c.code} · {c.name}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
