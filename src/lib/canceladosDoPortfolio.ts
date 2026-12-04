import type { PortfolioProject } from '@/hooks/usePortfolioProjects';
import { clientLabel, projectKindOf } from '@/lib/projectKind';
import { diaDoCancelamento, valorQueDeixouDeSerRecebido } from '@/lib/projetoCancelado';
import { estaCancelado } from '@/lib/projetoEmAndamento';
import { rotuloDoMotivo } from '@/lib/projetoRemocao.constants';
import type { LinhaDoCancelado, ResolvedoresDoCancelado } from '@/types/canceladosDoPortfolio';

/**
 * O Portfólio com a marca Cancelado (US-0095): o quadro mostra os outros; a aba "Cancelados", os
 * cancelados do ano escolhido, pela data do cancelamento. Os números do ano (recebido) leem todos.
 */

/** O quadro (sem a marca) e os cancelados, na ordem em que vieram. */
export function separarCancelados(projetos: PortfolioProject[]): { ativos: PortfolioProject[]; cancelados: PortfolioProject[] } {
  const ativos: PortfolioProject[] = [];
  const cancelados: PortfolioProject[] = [];
  projetos.forEach((projeto) => (estaCancelado(projeto) ? cancelados : ativos).push(projeto));
  return { ativos, cancelados };
}

/** Os cancelados no ano (pelo dia do cancelamento em São Paulo), do mais recente ao mais antigo. */
export function canceladosDoAno(cancelados: PortfolioProject[], ano: number): PortfolioProject[] {
  const doAno = cancelados.filter((p) => p.cancelled_at && diaDoCancelamento(p.cancelled_at).startsWith(String(ano)));
  return doAno.sort((a, b) => (b.cancelled_at ?? '').localeCompare(a.cancelled_at ?? ''));
}

const nomeDoCliente = (p: PortfolioProject) =>
  clientLabel(p.client?.trading_name || p.client?.company_name, projectKindOf(p));

/** O valor só existe com as parcelas, que vêm só para quem lê o financeiro (US-0089). */
const valorDe = (p: PortfolioProject) => (p.installments ? valorQueDeixouDeSerRecebido(p.installments) : null);

/** A linha da aba: cliente, linha e serviço pelo catálogo, a pessoa pelo diretório, o motivo pelo rótulo. */
export function linhaDoCancelado(p: PortfolioProject, r: ResolvedoresDoCancelado): LinhaDoCancelado {
  const escolha = r.linhaEServico(p.service_line ?? null);
  return {
    id: p.id,
    projeto: p.name,
    cliente: nomeDoCliente(p),
    linha: escolha?.linha?.nome ?? null,
    servico: escolha?.servico ?? null,
    data: diaDoCancelamento(p.cancelled_at ?? ''),
    quemCancelou: r.nomeDe(p.cancelled_by),
    motivo: p.cancellation_reason ? rotuloDoMotivo(p.cancellation_reason) : null,
    valorQueDeixouDeSerRecebido: valorDe(p),
  };
}

/** O total do rodapé: a soma do que deixou de ser recebido. */
export function totalQueDeixouDeSerRecebido(linhas: LinhaDoCancelado[]): number {
  return linhas.reduce((soma, linha) => soma + (linha.valorQueDeixouDeSerRecebido ?? 0), 0);
}
