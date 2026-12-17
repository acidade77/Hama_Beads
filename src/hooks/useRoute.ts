import { useEffect, useState } from 'react';

export type RouteName = 'home' | 'editor' | 'materials' | 'export' | 'guided';
export interface Route {
  name: RouteName;
  projectId: string | null;
}

function parse(hash: string): Route {
  const [, name, id] = hash.replace(/^#/, '').split('/');
  const valid: RouteName[] = ['editor', 'materials', 'export', 'guided'];
  if (valid.includes(name as RouteName) && id) return { name: name as RouteName, projectId: decodeURIComponent(id) };
  return { name: 'home', projectId: null };
}

/** Roteamento por hash: funciona em qualquer hospedagem estática. */
export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(name: RouteName, projectId?: string | null): void {
  window.location.hash = name === 'home' || !projectId ? '#/' : `#/${name}/${encodeURIComponent(projectId)}`;
}
