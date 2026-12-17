import { useMemo, useState } from 'react';
import { Plus, Replace, Trash2, X } from 'lucide-react';
import type { BeadColor, BeadGrid } from '../core/types';
import { countMaterials } from '../lib/materials';
import { removeColor, replaceColor } from '../lib/gridEdit';
import { isValidHex, normalizeHex } from '../lib/color';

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
        <button className="btn" onClick={() => setAdding((v) => !v)}>
          <Plus size={16} /> Adicionar cor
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

      <ul className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
        {grid.colors.map((c, i) => (
          <li key={c.id + i}>
            <div
              className={`flex items-center gap-2 rounded-xl border p-2 ${i === paintIndex ? 'border-violet bg-violet/10' : 'border-ink-700 bg-ink-800/50'}`}
            >
              <button className="flex min-w-0 flex-1 items-center gap-2 text-left" onClick={() => onSelect(i)} title="Usar para pintar">
                <span className="swatch h-7 w-7" style={{ background: c.hex }} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">
                    {i + 1}. {c.name}
                  </span>
                  <span className="block text-xs text-ink-400">
                    {c.code} · {c.hex} · {counts.get(i) ?? 0} un.
                  </span>
                </span>
              </button>
              <button className="btn btn-ghost px-2" title="Substituir por outra cor" onClick={() => setReplacing(i)}>
                <Replace size={15} />
              </button>
              <button
                className="btn btn-ghost px-2 text-red-300"
                title="Remover cor (miçangas passam para a cor mais parecida)"
                disabled={grid.colors.length <= 1}
                onClick={() => onCommit(removeColor(grid, i))}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </li>
        ))}
      </ul>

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
