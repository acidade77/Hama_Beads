import type { Palette } from './types';

/**
 * Ponto de extensão para catálogos oficiais de fabricantes (Hama, Perler, Artkal…).
 * Hoje nenhuma implementação é registrada: não inventamos nomes ou códigos comerciais.
 * Uma implementação futura pode buscar os dados de um arquivo licenciado ou de uma API.
 */
export interface CatalogProvider {
  id: string;
  manufacturer: string;
  /** Diâmetros de miçanga suportados, em mm. */
  beadSizes: number[];
  loadPalette(): Promise<Palette>;
}

const providers: CatalogProvider[] = [];

export function registerCatalog(provider: CatalogProvider): void {
  if (!providers.some((p) => p.id === provider.id)) providers.push(provider);
}

export function listCatalogs(): CatalogProvider[] {
  return [...providers];
}
