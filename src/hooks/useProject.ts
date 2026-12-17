import { useCallback, useEffect, useRef, useState } from 'react';
import type { BeadGrid, BeadProject } from '../core/types';
import { projectRepository } from '../services/repository';
import { gridThumbnail } from '../lib/thumbnail';

const HISTORY_LIMIT = 60;

/**
 * Carrega um projeto e salva automaticamente (com atraso curto) a cada mudança.
 * Mantém também o histórico de desfazer/refazer das alterações da grade.
 */
export function useProject(id: string | null) {
  const [project, setProject] = useState<BeadProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [history, setHistory] = useState<{ past: BeadGrid[]; future: BeadGrid[] }>({ past: [], future: [] });
  const saveTimer = useRef<number | undefined>(undefined);
  const latest = useRef<BeadProject | null>(null);
  const historyRef = useRef<{ past: BeadGrid[]; future: BeadGrid[] }>({ past: [], future: [] });

  useEffect(() => {
    let alive = true;
    setLoading(true);
    historyRef.current = { past: [], future: [] };
    setHistory(historyRef.current);
    if (!id) {
      setProject(null);
      setLoading(false);
      return;
    }
    projectRepository.get(id).then((p) => {
      if (!alive) return;
      latest.current = p ?? null;
      setProject(p ?? null);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  const flush = useCallback(async () => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    if (latest.current) {
      setSaving(true);
      await projectRepository.save(latest.current);
      setSaving(false);
    }
  }, []);

  useEffect(() => {
    const onHide = () => {
      if (saveTimer.current !== undefined) void flush();
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onHide);
      if (saveTimer.current !== undefined) void flush();
    };
  }, [flush]);

  const update = useCallback(
    (fn: (p: BeadProject) => BeadProject, opts: { touch?: boolean } = {}) => {
      const cur = latest.current;
      if (!cur) return;
      let next = fn(cur);
      if (next === cur) return;
      if (opts.touch !== false) next = { ...next, updatedAt: Date.now() };
      if (next.grid && next.grid !== cur.grid) next = { ...next, thumbnail: gridThumbnail(next.grid) };
      latest.current = next;
      setProject(next);
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => void flush(), 400);
    },
    [flush],
  );

  /** Substitui a grade registrando no histórico (desfazer/refazer). */
  const commitGrid = useCallback(
    (grid: BeadGrid, extra: Partial<BeadProject> = {}) => {
      const prev = latest.current?.grid;
      if (prev) {
        const h = historyRef.current;
        historyRef.current = { past: [...h.past, prev].slice(-HISTORY_LIMIT), future: [] };
        setHistory(historyRef.current);
      }
      update((p) => ({ ...p, ...extra, grid }));
    },
    [update],
  );

  const undo = useCallback(() => {
    const h = historyRef.current;
    const prev = h.past[h.past.length - 1];
    const cur = latest.current?.grid;
    if (!prev || !cur) return;
    historyRef.current = { past: h.past.slice(0, -1), future: [cur, ...h.future] };
    setHistory(historyRef.current);
    update((p) => ({ ...p, grid: prev }));
  }, [update]);

  const redo = useCallback(() => {
    const h = historyRef.current;
    const next = h.future[0];
    const cur = latest.current?.grid;
    if (!next || !cur) return;
    historyRef.current = { past: [...h.past, cur], future: h.future.slice(1) };
    setHistory(historyRef.current);
    update((p) => ({ ...p, grid: next }));
  }, [update]);

  return {
    project,
    loading,
    saving,
    update,
    commitGrid,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    historySize: history.past.length,
    flush,
  };
}
