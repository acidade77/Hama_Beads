import { useState } from 'react';
import { FileDown, FileImage, Grid3x3, Printer, FileSpreadsheet, Loader2 } from 'lucide-react';
import type { BeadProject } from '../core/types';
import { downloadBlob, gridPng, pixelArtPng } from '../lib/exportPng';
import { DEFAULT_PDF, makePdf, safeFileName, splitTiles, type PdfOptions } from '../lib/pdfLayout';
import { formatNumber, materialsCsv, physicalSize } from '../lib/materials';

export function ExportPage({ project }: { project: BeadProject }) {
  const grid = project.grid!;
  const base = safeFileName(project.name);
  const [scale, setScale] = useState(20);
  const [numbers, setNumbers] = useState(true);
  const [opts, setOpts] = useState<PdfOptions>(DEFAULT_PDF);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const size = physicalSize(grid, project.beadSize);

  const run = async (key: string, fn: () => unknown) => {
    setBusy(key);
    setMsg(null);
    try {
      await new Promise((r) => setTimeout(r, 20));
      await fn();
    } catch (e) {
      setMsg(`Erro: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  const pages = (() => {
    if (!opts.pattern) return 0;
    if (opts.realSize) {
      const cell = project.beadSize.mm;
      return splitTiles(grid.width, grid.height, Math.floor((210 - 32) / cell), Math.floor((297 - 52) / cell)).length;
    }
    return splitTiles(grid.width, grid.height, Math.min(opts.maxCols, grid.width), Math.min(opts.maxRows, grid.height)).length;
  })();

  const Btn = ({ k, icon: Icon, label, onClick, primary }: { k: string; icon: typeof FileDown; label: string; onClick: () => void; primary?: boolean }) => (
    <button className={`btn btn-lg w-full justify-start ${primary ? 'btn-primary' : ''}`} disabled={busy !== null} onClick={onClick}>
      {busy === k ? <Loader2 size={18} className="animate-spin" /> : <Icon size={18} />} {label}
    </button>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <FileImage size={18} className="text-electric-400" /> Imagens PNG
        </h2>
        <p className="mb-4 text-sm text-ink-300">Pixel Art pura (fundo transparente) ou com grade e coordenadas.</p>
        <label className="mb-3 block text-sm">
          Pixels por miçanga: <b>{scale}</b>
          <input type="range" min={4} max={40} value={scale} onChange={(e) => setScale(+e.target.value)} className="w-full" />
        </label>
        <label className="mb-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={numbers} onChange={(e) => setNumbers(e.target.checked)} /> Números das cores na imagem com grade
        </label>
        <div className="grid gap-2">
          <Btn k="png" icon={FileImage} label="Baixar PNG da Pixel Art" onClick={() => run('png', async () => downloadBlob(await pixelArtPng(grid, scale), `${base}-pixel-art.png`))} />
          <Btn k="pngg" icon={Grid3x3} label="Baixar PNG com grade" onClick={() => run('pngg', async () => downloadBlob(await gridPng(grid, Math.max(scale, 12), numbers), `${base}-grade.png`))} />
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-1 flex items-center gap-2 font-semibold">
          <FileDown size={18} className="text-electric-400" /> Molde em PDF (A4)
        </h2>
        <p className="mb-4 text-sm text-ink-300">Título, imagem de referência, grade numerada, legenda e quantidades.</p>
        <div className="mb-3 grid grid-cols-2 gap-2 text-sm">
          {(
            [
              ['cover', 'Capa com referência e dimensões'],
              ['legend', 'Legenda e lista de materiais'],
              ['pattern', 'Grade numerada (molde)'],
              ['realSize', `Tamanho real (${formatNumber(project.beadSize.mm)} mm)`],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={opts[k]} onChange={(e) => setOpts((o) => ({ ...o, [k]: e.target.checked }))} /> {label}
            </label>
          ))}
        </div>
        {!opts.realSize && (
          <label className="mb-3 block text-sm">
            Miçangas por página (máx.): <b>{opts.maxCols} × {opts.maxRows}</b>
            <input
              type="range"
              min={10}
              max={60}
              value={opts.maxCols}
              onChange={(e) => setOpts((o) => ({ ...o, maxCols: +e.target.value, maxRows: Math.round((+e.target.value * 4) / 3) }))}
              className="w-full"
            />
          </label>
        )}
        <p className="mb-4 text-xs text-ink-400">
          {opts.pattern ? `O molde será dividido em ${pages} página(s).` : 'Molde desativado.'}{' '}
          {opts.realSize && `Montagem impressa em ${formatNumber(size.widthCm)} × ${formatNumber(size.heightCm)} cm — imprima em escala 100% (sem “ajustar à página”).`}
        </p>
        <div className="grid gap-2">
          <Btn k="pdf" primary icon={FileDown} label="Baixar PDF do molde" onClick={() => run('pdf', async () => (await makePdf(project, opts)).save(`${base}-molde.pdf`))} />
          <Btn
            k="print"
            icon={Printer}
            label="Imprimir molde"
            onClick={() =>
              run('print', async () => {
                // Abre a janela já no clique (evita bloqueio de pop-up) e carrega o PDF depois.
                const w = window.open('', '_blank');
                const doc = await makePdf(project, opts);
                doc.autoPrint();
                const url = String(doc.output('bloburl'));
                if (w) w.location.href = url;
                else setMsg('Permita pop-ups para imprimir, ou baixe o PDF e imprima pelo leitor.');
              })
            }
          />
          <Btn
            k="legend"
            icon={FileDown}
            label="PDF somente com legenda de cores"
            onClick={() => run('legend', async () => (await makePdf(project, { ...opts, cover: true, legend: true, pattern: false })).save(`${base}-legenda.pdf`))}
          />
          <Btn
            k="csv"
            icon={FileSpreadsheet}
            label="Baixar lista de materiais (CSV)"
            onClick={() => run('csv', () => downloadBlob(new Blob([materialsCsv(grid, project.beadSize, project.name)], { type: 'text/csv;charset=utf-8' }), `${base}-materiais.csv`))}
          />
        </div>
        {msg && <p className="mt-3 text-sm text-amber-300">{msg}</p>}
      </section>
    </div>
  );
}
