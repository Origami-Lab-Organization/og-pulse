import { emAndamento } from '@/lib/projetoEmAndamento';
import {
  type EvidenciaConfirmada,
  type FormularioDaQualificada,
  type PedidoDaQualificada,
  type ProjetoDaExtensao,
  TipoDaPorta,
} from '@/types/oportunidadeDoCliente';

/**
 * Regras da Oportunidade de quem já é cliente (US-0101). O banco confere tudo de novo
 * (`abrir_oportunidade_do_cliente` e `abrir_extensao_do_projeto`); aqui só decide o que a tela mostra.
 */

export const LIMITE_DO_NOME = 200;

const preenchido = (texto: string) => texto.trim().length > 0;

/** Confirmado pede o que sabemos e a fonte (decisão 3): indício não basta. */
export const evidenciaCompleta = (e: EvidenciaConfirmada) => preenchido(e.texto) && preenchido(e.fonte);

/** "Abrir Oportunidade" só com serviço, responsável e Budget e Timing confirmados (cenário 4). */
export function formularioCompleto(f: FormularioDaQualificada): boolean {
  return !!f.servicoId && !!f.ownerId && evidenciaCompleta(f.budget) && evidenciaCompleta(f.timing);
}

/** O nome que a extensão já traz (decisão 6), trocável. */
export const nomeDaExtensao = (projeto: string) => `Extensão — ${projeto}`.slice(0, LIMITE_DO_NOME);

/** O projeto abre extensão: de cliente, faturável, fora de produto interno, nem concluído nem cancelado (cenário 8). */
export function projetoAbreExtensao(projeto: ProjetoDaExtensao): boolean {
  if (!projeto.client_id || projeto.is_billable === false || projeto.is_internal_product) return false;
  return emAndamento({ portfolio_stage: projeto.portfolio_stage ?? null, cancelled_at: projeto.cancelled_at ?? null });
}

/** A sugestão de serviço só vale se ele está entre os que dá para escolher, ativo. */
export function servicoQueDaParaEscolher(id: string | null | undefined, opcoes: ReadonlyArray<{ id: string; desativado?: boolean }>): string {
  return id && opcoes.some((o) => o.id === id && !o.desativado) ? id : '';
}

/** O serviço que já vem na página da empresa (cenário 5): o do projeto mais recente; sem ele, o de maior fit. */
export const servicoSugeridoDoCliente = (doProjeto: string, deMaiorFit: string) => doProjeto || deMaiorFit;

/** Os parâmetros das duas funções do banco, que têm a mesma assinatura depois do primeiro. */
export function parametrosDaQualificada({ porta, formulario: f }: PedidoDaQualificada) {
  const comum = {
    p_service_id: f.servicoId,
    p_owner_id: f.ownerId || null,
    p_titulo: f.nome.trim() || null,
    p_budget_texto: f.budget.texto.trim(),
    p_budget_fonte: f.budget.fonte.trim(),
    p_timing_texto: f.timing.texto.trim(),
    p_timing_fonte: f.timing.fonte.trim(),
  };
  return porta.tipo === TipoDaPorta.EMPRESA
    ? { funcao: 'abrir_oportunidade_do_cliente' as const, args: { p_company_id: porta.companyId, ...comum } }
    : { funcao: 'abrir_extensao_do_projeto' as const, args: { p_project_id: porta.projectId, ...comum } };
}
