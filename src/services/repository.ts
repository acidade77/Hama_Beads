import type { BeadProject, Palette } from '../core/types';
import { STORES, dbDelete, dbGet, dbGetAll, dbPut } from './db';

/**
 * Contrato de armazenamento de projetos. Hoje só existe a implementação local
 * (IndexedDB). Uma implementação em nuvem (ex.: `CloudProjectRepository`) pode
 * ser criada no futuro sem alterar as telas, que dependem apenas desta interface.
 */
export interface ProjectRepository {
  list(): Promise<BeadProject[]>;
  get(id: string): Promise<BeadProject | undefined>;
  save(project: BeadProject): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface PaletteRepository {
  list(): Promise<Palette[]>;
  save(palette: Palette): Promise<void>;
  remove(id: string): Promise<void>;
}

export class LocalProjectRepository implements ProjectRepository {
  async list() {
    const all = await dbGetAll<BeadProject>(STORES.projects);
    return all.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  get(id: string) {
    return dbGet<BeadProject>(STORES.projects, id);
  }
  save(project: BeadProject) {
    return dbPut(STORES.projects, project);
  }
  remove(id: string) {
    return dbDelete(STORES.projects, id);
  }
}

export class LocalPaletteRepository implements PaletteRepository {
  list() {
    return dbGetAll<Palette>(STORES.palettes);
  }
  save(palette: Palette) {
    return dbPut(STORES.palettes, palette);
  }
  remove(id: string) {
    return dbDelete(STORES.palettes, id);
  }
}

export const projectRepository: ProjectRepository = new LocalProjectRepository();
export const paletteRepository: PaletteRepository = new LocalPaletteRepository();
