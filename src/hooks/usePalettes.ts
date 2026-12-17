import { useCallback, useEffect, useState } from 'react';
import type { Palette } from '../core/types';
import { BUILTIN_PALETTES } from '../core/palettes';
import { paletteRepository } from '../services/repository';

export function usePalettes() {
  const [custom, setCustom] = useState<Palette[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(
    () =>
      paletteRepository
        .list()
        .then(setCustom)
        .catch(() => setCustom([]))
        .finally(() => setLoaded(true)),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  const save = useCallback(async (p: Palette) => {
    await paletteRepository.save(p);
    await reload();
  }, [reload]);
  const remove = useCallback(async (id: string) => {
    await paletteRepository.remove(id);
    await reload();
  }, [reload]);
  return { palettes: [...BUILTIN_PALETTES, ...custom], custom, loaded, save, remove };
}
