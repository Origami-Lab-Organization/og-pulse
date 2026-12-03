import { excecaoVigente } from '@/lib/configuracoes/pessoasDosPerfis';
import type { UserCapabilityOverrideDB } from '@/types/accessProfile';
import type { AlteracoesDaMatriz, CelulasDaMatriz } from '@/types/configuracaoTelas';

/**
 * Regras da matriz de Perfis de acesso (US-0069). Sem I/O: a tela guarda as alterações e o
 * banco continua sendo a barreira (policy de admin e a invariante do último administrador).
 */

/** O valor da célula: a alteração pendente, se houver; senão, o que está gravado. */
export function marcado(gravado: CelulasDaMatriz, alteracoes: AlteracoesDaMatriz, roleId: string, capability: string): boolean {
  const pendente = alteracoes[roleId]?.[capability];
  return pendente ?? !!gravado.get(roleId)?.has(capability);
}

/** Alterna uma célula. Voltar ao valor gravado tira a alteração, para "Salvar" sumir sozinho. */
export function alternar(
  gravado: CelulasDaMatriz,
  alteracoes: AlteracoesDaMatriz,
  roleId: string,
  capability: string,
): AlteracoesDaMatriz {
  const novo = !marcado(gravado, alteracoes, roleId, capability);
  const doPerfil = { ...(alteracoes[roleId] ?? {}) };
  if (novo === !!gravado.get(roleId)?.has(capability)) delete doPerfil[capability];
  else doPerfil[capability] = novo;
  const resto = { ...alteracoes };
  if (Object.keys(doPerfil).length) resto[roleId] = doPerfil;
  else delete resto[roleId];
  return resto;
}

/** O que gravar, por perfil: só as capacidades que mudaram. */
export function entradasPorPerfil(alteracoes: AlteracoesDaMatriz): { roleId: string; entries: { capability: string; enabled: boolean }[] }[] {
  return Object.entries(alteracoes).map(([roleId, caps]) => ({
    roleId,
    entries: Object.entries(caps).map(([capability, enabled]) => ({ capability, enabled })),
  }));
}

/**
 * Quantos perfis ficariam com a capacidade, já contando as alterações. A tela usa para não
 * deixar desmarcar a do último perfil que gere perfis — o banco recusaria de qualquer jeito.
 */
export function perfisCom(gravado: CelulasDaMatriz, alteracoes: AlteracoesDaMatriz, roleIds: readonly string[], capability: string): number {
  return roleIds.filter((id) => marcado(gravado, alteracoes, id, capability)).length;
}

type ExcecaoDoSuperAdmin = Pick<UserCapabilityOverrideDB, 'capability' | 'enabled' | 'valid_until'>;

/**
 * Capacidades que o super-admin tem pela regra comum de `has_capability` (exceção dentro do prazo
 * primeiro, depois o perfil). Vale para as que o atalho dele não dá (20261202215000). Na prática é o
 * perfil: a tela de Exceções não oferece o super-admin; as exceções dele que existem (na Origami,
 * `prospeccao:gerar-insights`, de 20261127160000) foram gravadas por migration e continuam valendo.
 */
export function capacidadesDoSuperAdmin(
  doPerfil: ReadonlySet<string>,
  excecoes: readonly ExcecaoDoSuperAdmin[],
  hoje: string,
): Set<string> {
  const resultado = new Set(doPerfil);
  for (const e of excecoes) {
    if (!excecaoVigente(e.valid_until, hoje)) continue;
    if (e.enabled) resultado.add(e.capability);
    else resultado.delete(e.capability);
  }
  return resultado;
}
