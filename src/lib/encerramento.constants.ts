import { FaseDoProjeto, TipoDeEntregavel } from '@/types/encerramento';
import type { ProjectStatus } from '@/types/project';
import { PORTFOLIO_DA_LINHA, type PortfolioDaLinha } from '@/lib/catalogo.constants';

/**
 * Portfólios com épico próprio, fora do encerramento com renovação. Toda outra linha, inclusive linha
 * antiga e projeto sem serviço, segue a linha Projetos (Victor Couto, 02/12/2026). Lido da marca
 * `service_lines.portfolio`, não do nome, que o admin renomeia.
 */
export const PORTFOLIOS_COM_EPICO_PROPRIO: readonly PortfolioDaLinha[] = [PORTFOLIO_DA_LINHA.GOVERNO, PORTFOLIO_DA_LINHA.FOMENTO];

/** O GP decide a renovação nos últimos 45 dias corridos antes da data de fim (cenário 2). */
export const JANELA_DA_RENOVACAO_DIAS = 45;

/** Prazo dos entregáveis: uma semana depois da data de fim (cenário 7). */
export const PRAZO_DOS_ENTREGAVEIS_DIAS = 7;

/** Planejamento guiado (US-0039) em produção: daqui em diante o projeto nasce com resultado-chave (cenário 8a). */
export const CORTE_DO_RESULTADO_CHAVE = '2026-11-24';

export const TOTAL_DE_ENTREGAVEIS = 3;

/** Os três entregáveis, na ordem da tela, com o nome que a tela mostra. */
export const ENTREGAVEIS_DE_ENCERRAMENTO: readonly { tipo: TipoDeEntregavel; rotulo: string }[] = [
  { tipo: TipoDeEntregavel.RESULTADOS, rotulo: 'Apresentação dos resultados (OKRs) ao cliente' },
  { tipo: TipoDeEntregavel.VALUE_BOOK, rotulo: 'Value book do projeto' },
  { tipo: TipoDeEntregavel.CASE, rotulo: 'Case interno do projeto' },
];

export const FUSO_DA_EMPRESA = 'America/Sao_Paulo';

/** As quatro fases do cabeçalho do projeto, em ordem (cenário 1). */
export const FASES_DO_PROJETO: readonly { fase: FaseDoProjeto; rotulo: string }[] = [
  { fase: FaseDoProjeto.PLANEJAMENTO, rotulo: 'Planejamento' },
  { fase: FaseDoProjeto.ENTREGA_DE_VALOR, rotulo: 'Entrega de Valor' },
  { fase: FaseDoProjeto.ENCERRAMENTO, rotulo: 'Encerramento' },
  { fase: FaseDoProjeto.CONCLUIDO, rotulo: 'Concluído' },
];

/** Projeto arquivado (status `cancelled`): fica em Concluído, mas não é conclusão e não reabre. */
export const STATUS_ARQUIVADO: ProjectStatus = 'cancelled';
