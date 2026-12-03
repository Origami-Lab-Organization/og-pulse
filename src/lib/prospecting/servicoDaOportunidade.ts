import { rotuloDoServico, servicoDisponivel, type OpcaoSimples } from '@/lib/catalogo';
import { servicoEmDestaque } from '@/lib/prospecting/fit';
import { PROSPECT_TERMINAL_STAGES, type ProspectStage } from '@/types/prospect';
import type { CompanyFit } from '@/types/receita';
import type { Service } from '@/types/service';
import type { ServiceLine } from '@/types/serviceLine';

/**
 * O serviço da Oportunidade (US-0091): escolhido ao qualificar, obrigatório em Oportunidade
 * qualificada, Proposta (US-0092) e Ganho. As regras de verdade moram no banco (20261203170000); aqui ficam as mesmas
 * contas para a tela e o MCP mostrarem a escolha certa antes de o banco recusar.
 */

/** Etapas em que a Oportunidade não fica sem serviço. */
export const ETAPAS_COM_SERVICO: readonly ProspectStage[] = ['qualificado', 'proposta', 'ganho'];

/**
 * Ir para `destino` pede o serviço: entrar em Oportunidade qualificada, Proposta ou Ganho sem ele.
 * Voltar de Ganho ou Perda é correção e não pede, como o BANT (US-0038).
 */
export function pedeServico(origem: ProspectStage, destino: ProspectStage, servicoId: string | null | undefined): boolean {
  if (servicoId || origem === destino) return false;
  return ETAPAS_COM_SERVICO.includes(destino) && !PROSPECT_TERMINAL_STAGES.includes(origem);
}

/** Os serviços que se escolhem: ativos em linha ativa, "Linha › Serviço"; o atual, mesmo desativado. */
export function servicosParaEscolher(
  services: readonly Service[],
  lines: readonly ServiceLine[],
  atual: string | null = null,
): OpcaoSimples[] {
  return services
    .filter((s) => servicoDisponivel(s, lines) || s.id === atual)
    .map((s) => ({ id: s.id, rotulo: rotuloDoServico(s, lines), desativado: !servicoDisponivel(s, lines) }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, 'pt-BR'));
}

/**
 * O serviço que já vem escolhido ao qualificar: o de maior nota de fit da empresa, entre os
 * serviços do catálogo (`fitsDoCatalogo`, que já deixa só os disponíveis). Sem nota que se
 * destaque (`FIT_QUE_DESTACA`, ADR-0055), vem vazio.
 */
export function servicoSugerido(fitsDoCatalogo: CompanyFit[] | null): string {
  return servicoEmDestaque(fitsDoCatalogo)?.serviceId ?? '';
}

/** "Linha › Serviço" do serviço da Oportunidade; nulo sem serviço ou fora do catálogo. */
export function rotuloDoServicoDaOportunidade(
  servicoId: string | null | undefined,
  services: readonly Service[],
  lines: readonly ServiceLine[],
): string | null {
  const servico = servicoId ? services.find((s) => s.id === servicoId) : undefined;
  return servico ? rotuloDoServico(servico, lines) : null;
}

/** Estados em que o orçamento já saiu para o cliente: Enviado, Vencido e Aceito (e os de antes da US-0058). */
const ORCAMENTO_QUE_SAIU = new Set(['sent', 'expired', 'approved', 'active', 'proposal', 'negotiation']);

/**
 * O serviço da Oportunidade não troca: um orçamento dela já saiu com serviço. Os de antes do
 * catálogo, sem serviço, não travam (o banco também não).
 */
export function servicoTravadoPeloOrcamento(orcamentos: ReadonlyArray<{ status: string; service_id?: string | null }>): boolean {
  return orcamentos.some((o) => ORCAMENTO_QUE_SAIU.has(o.status) && !!o.service_id);
}
