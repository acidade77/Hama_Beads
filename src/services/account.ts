/**
 * Preparação para contas e planos (não implementado no MVP).
 * O aplicativo funciona 100% localmente; quando houver backend, este módulo
 * passa a expor o usuário autenticado e os recursos do plano.
 */
export type PlanTier = 'free' | 'premium';

export interface AccountInfo {
  userId: string | null;
  plan: PlanTier;
}

export function currentAccount(): AccountInfo {
  return { userId: null, plan: 'free' };
}

/** Recursos condicionados ao plano — hoje todos liberados localmente. */
export function canUse(_feature: 'cloud-sync' | 'share' | 'catalogs'): boolean {
  return false;
}
