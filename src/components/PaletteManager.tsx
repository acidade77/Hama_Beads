import { useState } from 'react';
import { Copy, Plus, Trash2, X, Check } from 'lucide-react';
import type { Palette } from '../core/types';
import { uid } from '../core/project';
import { isValidHex, normalizeHex } from '../lib/color';

interface Props {
  palettes: Palette[];
  onSave: (p: Palette) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  onUse: (id: string) => void;
  onClose: () => void;
}

/** Criação e edição de paletas personalizadas (salvas localmente). */
export function PaletteManager({ palettes, onSave, onRemove, onUse, onClose }: Props) {
  const custom = palettes.filter((p) => p.source === 'custom');
  const [editingId, setEditingId] = useState<string | null>(custom[0]?.id ?? null);
  const editing = custom.find((p) => p.id === editingId) ?? null;
  const [hex, setHex] = useState('#3B82F6');
  const [name, setName] = useState('');

  const createFrom = async (base: Palette | null) => {
    const p: Palette = {
      id: `custom-${uid()}`,
      name: base ? `${base.name.replace(/\s*\(.*\)$/, '')} (cópia)` : 'Minha paleta',
      source: 'custom',
      colors: base ? base.colors.map((c) => ({ ...c })) : [],
    };
    await onSave(p);
    setEditingId(p.id);
  };

  const addColor = async () => {
    if (!editing || !isValidHex(hex)) return;
    const n = editing.colors.length + 1;
    const code = `C${String(n).padStart(2, '0')}`;
    const color = { id: `${code}-${uid().slice(0, 6)}`, code, name: name.trim() || `Cor ${n}`, hex: normalizeHex(hex) };
    await onSave({ ...editing, colors: [...editing.colors, color] });
    setName('');
  };

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={onClose}>
      <div className="card flex max-h-[90vh] w-full max-w-2xl flex-col p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-lg font-semibold">Paletas personalizadas</h3>
          <button className="btn btn-ghost px-2" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        <div className="mb-3 flex flex-wrap gap-2">
          <button className="btn" onClick={() => void createFrom(null)}>
            <Plus size={16} /> Nova paleta vazia
          </button>
          {palettes
            .filter((p) => p.source === 'builtin')
            .map((p) => (
              <button key={p.id} className="btn" onClick={() => void createFrom(p)}>
                <Copy size={16} /> Copiar “{p.name}”
              </button>
            ))}
        </div>
        {custom.length > 0 && (
          <div className="mb-3 flex flex-wrap gap-1.5">
            {custom.map((p) => (
              <button key={p.id} className={`chip ${p.id === editingId ? 'chip-on' : ''}`} onClick={() => setEditingId(p.id)}>
                {p.name} ({p.colors.length})
              </button>
            ))}
          </div>
        )}
        {editing ? (
          <div className="flex min-h-0 flex-col gap-3">
            <div className="flex gap-2">
              <input
                className="input"
                key={editing.id}
                defaultValue={editing.name}
                aria-label="Nome da paleta"
                onBlur={(e) => e.target.value.trim() && void onSave({ ...editing, name: e.target.value.trim() })}
              />
              <button
                className="btn btn-primary whitespace-nowrap"
                disabled={editing.colors.length === 0}
                onClick={() => {
                  onUse(editing.id);
                  onClose();
                }}
              >
                <Check size={16} /> Usar no projeto
              </button>
              <button
                className="btn btn-danger"
                onClick={async () => {
                  if (!window.confirm(`Excluir a paleta "${editing.name}"?`)) return;
                  await onRemove(editing.id);
                  setEditingId(null);
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-ink-700 p-2">
              <input type="color" className="h-9 w-12 rounded" value={isValidHex(hex) ? normalizeHex(hex) : '#000000'} onChange={(e) => setHex(e.target.value.toUpperCase())} />
              <input className="input w-28" value={hex} onChange={(e) => setHex(e.target.value)} aria-label="HEX" />
              <input className="input flex-1" placeholder="Nome da cor" value={name} onChange={(e) => setName(e.target.value)} />
              <button className="btn" disabled={!isValidHex(hex)} onClick={() => void addColor()}>
                <Plus size={16} /> Adicionar cor
              </button>
            </div>
            <ul className="grid min-h-0 grid-cols-2 gap-1.5 overflow-y-auto scrollbar-thin sm:grid-cols-3">
              {editing.colors.map((c) => (
                <li key={c.id} className="flex items-center gap-2 rounded-lg border border-ink-700 p-1.5 text-xs">
                  <span className="swatch h-6 w-6" style={{ background: c.hex }} />
                  <span className="min-w-0 flex-1 truncate">
                    {c.code} · {c.name}
                    <span className="block text-ink-400">{c.hex}</span>
                  </span>
                  <button
                    className="btn btn-ghost px-1.5"
                    aria-label={`Remover ${c.name}`}
                    onClick={() => void onSave({ ...editing, colors: editing.colors.filter((x) => x.id !== c.id) })}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-ink-300">Crie uma paleta vazia ou copie uma paleta pronta para personalizar.</p>
        )}
      </div>
    </div>
  );
}
