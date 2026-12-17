import { useMemo } from 'react';
import { FileDown, FileSpreadsheet, Package, Ruler } from 'lucide-react';
import type { BeadProject } from '../core/types';
import type { ProjectApi } from './ProjectShell';
import { countMaterials, formatNumber, materialsCsv, physicalSize } from '../lib/materials';
import { downloadBlob } from '../lib/exportPng';
import { makePdf, safeFileName } from '../lib/pdfLayout';
import { BeadSizePicker } from './EditorPage';

export function MaterialsPage({ api, project }: { api: ProjectApi; project: BeadProject }) {
  const grid = project.grid!;
  const mats = useMemo(() => countMaterials(grid), [grid]);
  const size = physicalSize(grid, project.beadSize);
  const base = safeFileName(project.name);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-ink-700 p-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Package size={18} className="text-electric-400" /> Lista de materiais
          </h2>
          <div className="ml-auto flex gap-2">
            <button className="btn" onClick={() => downloadBlob(new Blob([materialsCsv(grid, project.beadSize, project.name)], { type: 'text/csv;charset=utf-8' }), `${base}-materiais.csv`)}>
              <FileSpreadsheet size={16} /> CSV
            </button>
            <button
              className="btn btn-primary"
              onClick={async () => (await makePdf(project, { cover: false, legend: true, pattern: false, realSize: false, maxCols: 30, maxRows: 40 })).save(`${base}-materiais.pdf`)}
            >
              <FileDown size={16} /> PDF
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-ink-800/60 text-left text-xs text-ink-300 uppercase">
              <tr>
                <th className="px-3 py-2">Nº</th>
                <th className="px-3 py-2">Cor</th>
                <th className="hidden px-3 py-2 sm:table-cell">Identificação</th>
                <th className="hidden px-3 py-2 sm:table-cell">HEX</th>
                <th className="px-3 py-2 text-right">Quantidade</th>
                <th className="px-3 py-2">Utilização</th>
              </tr>
            </thead>
            <tbody>
              {mats.rows.map((r) => (
                <tr key={r.color.id} className="border-t border-ink-700/70">
                  <td className="px-3 py-2 text-ink-300">{r.index + 1}</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <span className="swatch h-6 w-6" style={{ background: r.color.hex }} />
                      <span>
                        {r.color.name}
                        <span className="block font-mono text-[11px] text-ink-400 sm:hidden">
                          {r.color.code} · {r.color.hex}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="hidden px-3 py-2 font-mono text-xs sm:table-cell">{r.color.code}</td>
                  <td className="hidden px-3 py-2 font-mono text-xs sm:table-cell">{r.color.hex}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatNumber(r.count, 0)} un.</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="hidden h-2 w-24 overflow-hidden rounded bg-ink-700 sm:block">
                        <div className="h-full bg-gradient-to-r from-electric to-violet" style={{ width: `${r.percent}%` }} />
                      </div>
                      <span className="text-xs text-ink-300 tabular-nums">{formatNumber(r.percent, 1)}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-ink-600 font-semibold">
                <td className="px-3 py-3" colSpan={2}>
                  <span className="sm:hidden">Total ({mats.rows.length} cores)</span>
                </td>
                <td className="hidden px-3 py-3 sm:table-cell" colSpan={4}>
                  Total geral ({mats.rows.length} cores)
                </td>
                <td className="px-3 py-3 text-right tabular-nums" data-testid="total-beads">
                  {formatNumber(mats.total, 0)} un.
                </td>
                <td className="px-3 py-3 text-xs text-ink-300">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        <section className="card p-4">
          <h2 className="mb-3 flex items-center gap-2 font-semibold">
            <Ruler size={18} className="text-electric-400" /> Dimensões físicas
          </h2>
          <BeadSizePicker project={project} update={api.update} />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <Stat label="Grade" value={`${grid.width} × ${grid.height}`} />
            <Stat label="Miçangas" value={formatNumber(mats.total, 0)} />
            <Stat label="Largura" value={`${formatNumber(size.widthCm)} cm`} />
            <Stat label="Altura" value={`${formatNumber(size.heightCm)} cm`} />
          </dl>
          {mats.empty > 0 && <p className="mt-3 text-xs text-ink-400">{mats.empty} posições ficam vazias (áreas transparentes).</p>}
          <p className="mt-3 text-xs text-ink-400">
            Medidas aproximadas, desconsiderando pequenas variações entre fabricantes e espaçamentos.
          </p>
        </section>
      </aside>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink-800/70 p-3">
      <dt className="text-xs text-ink-400">{label}</dt>
      <dd className="text-lg font-semibold">{value}</dd>
    </div>
  );
}
