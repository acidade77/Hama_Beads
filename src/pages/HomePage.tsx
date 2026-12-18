import { useEffect, useRef, useState } from 'react';
import { FolderOpen, Hand, ImagePlus, Plus, Sparkles, Trash2, Grid3x3, Printer, ListChecks } from 'lucide-react';
import type { BeadProject } from '../core/types';
import { nameFromFile, newProject } from '../core/project';
import { projectRepository } from '../services/repository';
import { navigate } from '../hooks/useRoute';
import { Logo } from '../components/Logo';
import { validateImageFile } from '../lib/imageLoader';
import { computeProgress } from '../lib/guided';
import { formatNumber } from '../lib/materials';

export function HomePage() {
  const [projects, setProjects] = useState<BeadProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => projectRepository.list().then(setProjects).catch(() => setProjects([]));
  useEffect(() => {
    void load();
  }, []);

  const create = async (file?: File) => {
    const p = newProject(file ? nameFromFile(file.name) : `Projeto ${new Date().toLocaleDateString('pt-BR')}`);
    if (file) {
      const err = validateImageFile(file);
      if (err) return setError(err);
      p.sourceImage = file;
      p.sourceName = file.name;
    }
    await projectRepository.save(p);
    navigate('editor', p.id);
  };

  const remove = async (p: BeadProject) => {
    if (!window.confirm(`Excluir o projeto "${p.name}"? Esta ação não pode ser desfeita.`)) return;
    await projectRepository.remove(p.id);
    void load();
  };

  const recent = projects?.slice(0, 3) ?? [];

  return (
    <div
      className="min-h-full"
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        const f = e.dataTransfer.files[0];
        if (f) void create(f);
      }}
    >
      <header className="mx-auto flex max-w-6xl items-center gap-3 px-5 pt-6">
        <Logo />
        <span className="text-lg font-semibold">Bead Pixel Studio</span>
      </header>

      <section className="mx-auto max-w-6xl px-5 pt-12 pb-10">
        <div className="relative overflow-hidden rounded-3xl border border-ink-700 bg-gradient-to-br from-ink-850 via-ink-900 to-[#1a1240] p-8 sm:p-12">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-violet/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-electric/20 blur-3xl" />
          <p className="chip mb-4 border-violet/40 text-violet-400">
            <Sparkles size={14} /> Pixel Art para miçangas
          </p>
          <h1 className="max-w-2xl text-3xl leading-tight font-bold sm:text-5xl">
            Transforme qualquer imagem em um <span className="gradient-text">molde de miçangas</span>
          </h1>
          <p className="mt-4 max-w-xl text-ink-300">
            Converta fotos em grades de Hama / Perler Beads, conte as miçangas por cor, exporte o molde em PDF e
            monte com o celular ou tablet ao lado da placa. Tudo roda no seu dispositivo: nenhuma imagem é enviada para servidores.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button className="btn btn-primary btn-lg" onClick={() => void create()}>
              <Plus size={20} /> Novo projeto
            </button>
            <button className="btn btn-lg" onClick={() => fileRef.current?.click()}>
              <ImagePlus size={20} /> Começar com uma imagem
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void create(f);
                e.target.value = '';
              }}
            />
          </div>
          {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
          {drag && <p className="mt-4 text-sm text-electric-400">Solte a imagem para criar um projeto…</p>}
          <div className="mt-10 grid gap-3 text-sm sm:grid-cols-4">
            {[
              [ImagePlus, 'Envie', 'JPG, PNG ou WEBP'],
              [Grid3x3, 'Converta', 'Grade, paleta e dithering'],
              [Printer, 'Exporte', 'PNG e PDF com legenda'],
              [Hand, 'Monte', 'Modo guiado por cor'],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof ImagePlus;
              return (
                <div key={t as string} className="flex items-center gap-3 rounded-xl bg-ink-800/60 p-3">
                  <I size={20} className="text-electric-400" />
                  <div>
                    <div className="font-medium">{t as string}</div>
                    <div className="text-xs text-ink-300">{d as string}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {recent.length > 0 && (
        <section className="mx-auto max-w-6xl px-5 pb-8">
          <h2 className="mb-3 text-lg font-semibold">Projetos recentes</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {recent.map((p) => (
              <button
                key={p.id}
                className="card flex items-center gap-3 p-3 text-left hover:border-electric/50"
                onClick={() => navigate('editor', p.id)}
              >
                <Thumb p={p} size={56} />
                <div className="min-w-0">
                  <div className="truncate font-medium">{p.name}</div>
                  <div className="text-xs text-ink-300">{new Date(p.updatedAt).toLocaleString('pt-BR')}</div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-6xl px-5 pb-16">
        <h2 className="mb-3 text-lg font-semibold">Galeria de projetos</h2>
        {projects === null ? (
          <p className="text-ink-300">Carregando…</p>
        ) : projects.length === 0 ? (
          <div className="card grid place-items-center gap-2 p-10 text-center text-ink-300">
            <FolderOpen size={32} />
            <p>Nenhum projeto ainda. Crie o primeiro ou arraste uma imagem para esta página.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {projects.map((p) => {
              const prog = p.grid && p.guided ? computeProgress(p.grid, p.guided) : null;
              return (
                <article key={p.id} className="card overflow-hidden">
                  <button className="block w-full" onClick={() => navigate('editor', p.id)} aria-label={`Abrir ${p.name}`}>
                    <div className="grid aspect-square place-items-center bg-ink-800">
                      <Thumb p={p} size={0} />
                    </div>
                  </button>
                  <div className="p-3">
                    <div className="truncate font-medium">{p.name}</div>
                    <div className="text-xs text-ink-300">
                      {p.grid ? `${p.grid.width} × ${p.grid.height} · ${p.grid.colors.length} cores` : 'Sem imagem'}
                    </div>
                    {prog && prog.done > 0 && (
                      <div className="mt-2">
                        <div className="h-1.5 overflow-hidden rounded bg-ink-700">
                          <div className="h-full bg-gradient-to-r from-electric to-violet" style={{ width: `${prog.percent}%` }} />
                        </div>
                        <div className="mt-1 text-[11px] text-ink-300">Montagem: {formatNumber(prog.percent)}%</div>
                      </div>
                    )}
                    <div className="mt-3 flex gap-2">
                      <button className="btn flex-1 px-2" disabled={!p.grid} onClick={() => navigate('guided', p.id)}>
                        <ListChecks size={16} /> Montar
                      </button>
                      <button className="btn btn-danger px-2.5" onClick={() => void remove(p)} aria-label={`Excluir ${p.name}`}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Thumb({ p, size }: { p: BeadProject; size: number }) {
  const style = size ? { width: size, height: size } : undefined;
  if (p.thumbnail)
    return (
      <img
        src={p.thumbnail}
        alt=""
        style={{ ...style, imageRendering: 'pixelated' }}
        className={size ? 'rounded-lg object-contain bg-ink-800' : 'h-full w-full object-contain p-3'}
      />
    );
  return (
    <div style={style} className={`grid place-items-center text-ink-400 ${size ? 'rounded-lg bg-ink-800' : 'h-full w-full'}`}>
      <Grid3x3 size={size ? 24 : 40} />
    </div>
  );
}
