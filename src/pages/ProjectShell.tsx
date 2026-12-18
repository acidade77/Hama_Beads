import { useState } from 'react';
import { ArrowLeft, Download, Hand, Layers, Package, Save } from 'lucide-react';
import { navigate, type RouteName } from '../hooks/useRoute';
import { useProject } from '../hooks/useProject';
import { Logo } from '../components/Logo';
import { EditorPage } from './EditorPage';
import { MaterialsPage } from './MaterialsPage';
import { ExportPage } from './ExportPage';
import { GuidedPage } from './GuidedPage';

export type ProjectApi = ReturnType<typeof useProject>;

const TABS: Array<{ name: RouteName; label: string; icon: typeof Layers }> = [
  { name: 'editor', label: 'Editor', icon: Layers },
  { name: 'materials', label: 'Materiais', icon: Package },
  { name: 'export', label: 'Exportação', icon: Download },
  { name: 'guided', label: 'Montagem guiada', icon: Hand },
];

export function ProjectShell({ route, projectId }: { route: RouteName; projectId: string }) {
  const api = useProject(projectId);
  const { project, loading, saving, update } = api;
  const [editingName, setEditingName] = useState(false);

  if (loading) return <div className="grid h-full place-items-center text-ink-300">Carregando projeto…</div>;
  if (!project)
    return (
      <div className="grid h-full place-items-center gap-4 text-center">
        <div>
          <p className="mb-4 text-ink-300">Projeto não encontrado.</p>
          <button className="btn" onClick={() => navigate('home')}>
            <ArrowLeft size={16} /> Voltar ao início
          </button>
        </div>
      </div>
    );

  // O modo guiado ocupa a tela inteira, sem elementos desnecessários.
  if (route === 'guided') return <GuidedPage api={api} project={project} />;

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-ink-700 bg-ink-900/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-3 px-4 py-2.5">
          <button className="flex items-center gap-2" onClick={() => navigate('home')} aria-label="Início">
            <Logo size={28} />
            <span className="hidden font-semibold sm:inline">Bead Pixel Studio</span>
          </button>
          <span className="text-ink-600">/</span>
          {editingName ? (
            <input
              autoFocus
              className="input max-w-64 py-1"
              defaultValue={project.name}
              onBlur={(e) => {
                const v = e.target.value.trim();
                if (v) update((p) => ({ ...p, name: v }));
                setEditingName(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <button className="max-w-[45vw] truncate font-medium hover:text-electric-400 sm:max-w-xs" title="Renomear" onClick={() => setEditingName(true)}>
              {project.name}
            </button>
          )}
          <span className="flex items-center gap-1 text-xs text-ink-400">
            <Save size={12} /> {saving ? 'Salvando…' : 'Salvo localmente'}
          </span>
          <nav className="ml-auto flex gap-1 overflow-x-auto">
            {TABS.map((t) => {
              const active = t.name === route;
              const disabled = t.name !== 'editor' && !project.grid;
              return (
                <button
                  key={t.name}
                  disabled={disabled}
                  onClick={() => navigate(t.name, project.id)}
                  aria-label={t.label}
                  title={t.label}
                  className={`btn whitespace-nowrap ${active ? 'btn-primary' : 'btn-ghost'}`}
                >
                  <t.icon size={16} /> <span className="hidden md:inline">{t.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1500px] flex-1 px-4 py-4">
        {route === 'editor' && <EditorPage api={api} project={project} />}
        {route === 'materials' && <MaterialsPage api={api} project={project} />}
        {route === 'export' && <ExportPage project={project} />}
      </main>
    </div>
  );
}
