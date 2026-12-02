/**
 * Regras das atividades internas na tela (US-0079). O banco tem a mesma regra e é quem decide
 * (gatilho `trg_activity_types_guarda_padrao`, 20261202212000); a tela só não oferece o que ele
 * recusaria.
 */
import { AbaDasAtividades, ChaveAtividadePadrao } from '@/types/atividadeInterna';
import type {
  AcoesDaAtividade,
  ActivityType,
  AtividadesSeparadas,
  UpdateActivityTypeInput,
} from '@/types/atividadeInterna';

/** Ordem da tela e nome de cada padrão (o mesmo de `public.atividades_padrao()`). */
export const ATIVIDADES_PADRAO: ReadonlyArray<{ chave: ChaveAtividadePadrao; nome: string }> = [
  { chave: ChaveAtividadePadrao.ADMINISTRATIVO, nome: 'Administrativo' },
  { chave: ChaveAtividadePadrao.COMERCIAL, nome: 'Comercial' },
  { chave: ChaveAtividadePadrao.MARKETING, nome: 'Marketing' },
  { chave: ChaveAtividadePadrao.ATESTADO_MEDICO, nome: 'Atestado médico' },
  { chave: ChaveAtividadePadrao.FERIAS, nome: 'Férias' },
];

/** Sem diferenciar maiúsculas, acentos nem espaços sobrando (como `normalizar_nome_de_atividade`). */
export function normalizarNomeDeAtividade(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/** A padrão que tem este nome, se houver: "férias" e "FERIAS" são Férias. */
export function padraoComONome(nome: string): ChaveAtividadePadrao | null {
  const alvo = normalizarNomeDeAtividade(nome);
  return ATIVIDADES_PADRAO.find((p) => normalizarNomeDeAtividade(p.nome) === alvo)?.chave ?? null;
}

export function nomeDaPadrao(chave: ChaveAtividadePadrao): string {
  return ATIVIDADES_PADRAO.find((p) => p.chave === chave)?.nome ?? '';
}

export function ehAtividadePadrao(atividade: Pick<ActivityType, 'atividade_padrao'>): boolean {
  return Boolean(atividade.atividade_padrao);
}

const ORDEM_DA_PADRAO = new Map(ATIVIDADES_PADRAO.map((p, i) => [p.chave, i]));

/** As padrão na ordem do Pulse; as da empresa na ordem em que vieram (ativas primeiro, por nome). */
export function separarAtividades(atividades: ActivityType[]): AtividadesSeparadas {
  const padrao = atividades
    .filter(ehAtividadePadrao)
    .sort((a, b) => (ORDEM_DA_PADRAO.get(a.atividade_padrao!) ?? 0) - (ORDEM_DA_PADRAO.get(b.atividade_padrao!) ?? 0));
  const daEmpresa = atividades.filter((a) => !ehAtividadePadrao(a));
  return { padrao, daEmpresa };
}

/** Padrão: liga, muda o centro e quem lança; não renomeia nem exclui. Da empresa: tudo. */
export function acoesDaAtividade(atividade: Pick<ActivityType, 'atividade_padrao'>): AcoesDaAtividade {
  const daEmpresa = !ehAtividadePadrao(atividade);
  return { renomear: daEmpresa, excluir: daEmpresa, ligar: true, mudarCentro: true, mudarQuemLanca: true };
}

/** O que vai para o banco ao salvar: na padrão, só o centro e quem lança (o nome é fixo). */
export function camposDaAtualizacao(input: UpdateActivityTypeInput, agora: string): Record<string, unknown> {
  const fixos = { cost_center_id: input.cost_center_id, applies_to_all: input.applies_to_all, updated_at: agora };
  if (input.padrao) return fixos;
  return { ...fixos, name: input.name, description: input.description || null };
}

/** A aba vem de `?aba=`. Sem o parâmetro, ou com valor estranho, abre em Padrão do Pulse. */
export function lerAbaDasAtividades(params: URLSearchParams): AbaDasAtividades {
  return params.get('aba') === AbaDasAtividades.DA_EMPRESA ? AbaDasAtividades.DA_EMPRESA : AbaDasAtividades.PADRAO;
}

/** Os parâmetros de uma aba; Padrão do Pulse é a padrão e não aparece na URL. */
export function parametrosDaAbaDasAtividades(aba: AbaDasAtividades): URLSearchParams {
  const params = new URLSearchParams();
  if (aba === AbaDasAtividades.DA_EMPRESA) params.set('aba', aba);
  return params;
}
