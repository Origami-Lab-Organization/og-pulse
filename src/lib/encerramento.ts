import { addDays, boardColumnOf } from '@/lib/portfolioBoard';
import {
  CORTE_DO_RESULTADO_CHAVE,
  ENTREGAVEIS_DE_ENCERRAMENTO,
  FUSO_DA_EMPRESA,
  JANELA_DA_RENOVACAO_DIAS,
  PORTFOLIOS_COM_EPICO_PROPRIO,
  PRAZO_DOS_ENTREGAVEIS_DIAS,
} from '@/lib/encerramento.constants';
import type { PortfolioDaLinha } from '@/lib/catalogo.constants';
import { emAndamento } from '@/lib/projetoEmAndamento';
import { PORTFOLIO_STAGE, type PortfolioAlert, type PortfolioStage } from '@/types/portfolio';
import {
  FaseDoProjeto,
  type EncerramentoDoProjeto,
  type EntregavelFeito,
  type ProjetoNoEncerramento,
  type TipoDeEntregavel,
} from '@/types/encerramento';

/**
 * Encerramento do projeto (US-0043): quando o GP decide a renovação, quando os entregáveis viram
 * pendência e quando o projeto pode ser concluído. Datas `yyyy-MM-dd` comparadas como texto, como em
 * `portfolioBoard`.
 */

const dataBr = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;

/**
 * Segue a linha Projetos: toda linha que não está marcada Governo nem Fomento, inclusive linha antiga
 * e projeto sem linha no catálogo (sem portfólio).
 */
export function segueALinhaProjetos(portfolioDaLinha: PortfolioDaLinha | null | undefined): boolean {
  return !portfolioDaLinha || !PORTFOLIOS_COM_EPICO_PROPRIO.includes(portfolioDaLinha);
}

/**
 * Entra no encerramento com renovação e entregáveis: projeto de cliente que segue a linha Projetos,
 * com data de fim. Contínuo, interno e produto interno (ADR-0049) ficam fora — mesma regra de
 * `projeto_no_encerramento_com_renovacao` no banco.
 */
export function entraNoEncerramentoComRenovacao(projeto: ProjetoNoEncerramento, portfolioDaLinha: PortfolioDaLinha | null | undefined): boolean {
  if (projeto.is_billable === false || projeto.is_internal_product || projeto.is_continuous) return false;
  return Boolean(projeto.end_date) && segueALinhaProjetos(portfolioDaLinha);
}

/** A fase das quatro do cabeçalho: a mesma coluna do quadro (Encerramento pela data, US-0035). */
export function faseDoProjeto(projeto: ProjetoNoEncerramento, hoje: string): FaseDoProjeto {
  const coluna = boardColumnOf(
    {
      portfolio_stage: (projeto.portfolio_stage || PORTFOLIO_STAGE.PLANNING) as PortfolioStage,
      end_date: projeto.end_date ?? null,
      is_continuous: Boolean(projeto.is_continuous),
    },
    hoje,
  );
  return coluna as FaseDoProjeto;
}

const EM_ANDAMENTO: readonly string[] = [
  PORTFOLIO_STAGE.VALUE_DELIVERY,
  PORTFOLIO_STAGE.RESULTS_PRESENTATION,
  PORTFOLIO_STAGE.LEARNING_CASE,
];

/**
 * Em Entrega de Valor ou Encerramento: em andamento pela regra única (nem concluído nem cancelado,
 * US-0095) e fora do planejamento.
 */
export const estaEmAndamento = (projeto: ProjetoNoEncerramento) =>
  emAndamento(projeto) && EM_ANDAMENTO.includes(projeto.portfolio_stage ?? '');

/**
 * Faltam 45 dias ou menos para a data de fim (cenário 2). Projeto com menos de 45 dias do início
 * ao fim já está na janela desde antes do início (cenário 3).
 */
export function naJanelaDaRenovacao(projeto: ProjetoNoEncerramento, hoje: string): boolean {
  if (!projeto.end_date || !estaEmAndamento(projeto)) return false;
  return addDays(hoje, JANELA_DA_RENOVACAO_DIAS) >= projeto.end_date;
}

/** O bloco "Este projeto vai ter continuidade?" aparece (com ou sem decisão). */
export function mostraBlocoDeRenovacao(projeto: ProjetoNoEncerramento, portfolioDaLinha: PortfolioDaLinha | null | undefined, hoje: string): boolean {
  return entraNoEncerramentoComRenovacao(projeto, portfolioDaLinha) && naJanelaDaRenovacao(projeto, hoje);
}

/** Prazo dos entregáveis: uma semana depois da data de fim. */
export const prazoDosEntregaveis = (dataDeFim: string) => addDays(dataDeFim, PRAZO_DOS_ENTREGAVEIS_DIAS);

/** Os entregáveis que ainda faltam, na ordem da tela. */
export function entregaveisQueFaltam(feitos: readonly Pick<EntregavelFeito, 'tipo'>[]): TipoDeEntregavel[] {
  const prontos = new Set(feitos.map((feito) => feito.tipo));
  return ENTREGAVEIS_DE_ENCERRAMENTO.map((e) => e.tipo).filter((tipo) => !prontos.has(tipo));
}

/** O que falta para concluir: os entregáveis, só no projeto que entra no encerramento com renovação. */
export function oQueFaltaParaConcluir(entra: boolean, feitos: readonly Pick<EntregavelFeito, 'tipo'>[]): string[] {
  if (!entra) return [];
  const faltam = new Set(entregaveisQueFaltam(feitos));
  return ENTREGAVEIS_DE_ENCERRAMENTO.filter((e) => faltam.has(e.tipo)).map((e) => e.rotulo);
}

/** Projeto criado a partir de 24/11/2026 (no fuso da empresa) precisa de resultado-chave (cenário 8a). */
export function exigeResultadoChave(criadoEm: string | null | undefined): boolean {
  if (!criadoEm) return true;
  const dia = new Date(criadoEm).toLocaleDateString('sv-SE', { timeZone: FUSO_DA_EMPRESA });
  return dia >= CORTE_DO_RESULTADO_CHAVE;
}

/** A data de conclusão fica entre o início do projeto e hoje (cenário 11). Null = válida. */
export function erroDaDataDeConclusao(data: string, inicio: string, hoje: string): string | null {
  if (!data) return 'Escolha a data de conclusão.';
  if (data > hoje) return 'A data de conclusão não pode ser futura.';
  if (data < inicio) return 'A data de conclusão não pode ser anterior ao início do projeto.';
  return null;
}

function pendenciaDeRenovacao(projeto: ProjetoNoEncerramento, encerramento: EncerramentoDoProjeto): PortfolioAlert[] {
  if (encerramento.decisao || !projeto.end_date) return [];
  return [{ level: 'attention', text: `Decidir a renovação: o projeto termina em ${dataBr(projeto.end_date)}` }];
}

function pendenciaDeEntregaveis(projeto: ProjetoNoEncerramento, encerramento: EncerramentoDoProjeto, hoje: string): PortfolioAlert[] {
  if (!projeto.end_date || faseDoProjeto(projeto, hoje) !== FaseDoProjeto.ENCERRAMENTO) return [];
  if (!entregaveisQueFaltam(encerramento.entregaveis).length) return [];
  const prazo = prazoDosEntregaveis(projeto.end_date);
  return [{ level: hoje > prazo ? 'late' : 'attention', text: `Entregáveis de encerramento até ${dataBr(prazo)}` }];
}

/**
 * Pendências do encerramento no sino do card e na Visão Geral (US-0037): decidir a renovação na
 * janela dos 45 dias, e os entregáveis no Encerramento — atrasados depois do prazo (cenário 10).
 */
export function pendenciasDeEncerramento(
  projeto: ProjetoNoEncerramento,
  portfolioDaLinha: PortfolioDaLinha | null | undefined,
  encerramento: EncerramentoDoProjeto,
  hoje: string,
): PortfolioAlert[] {
  if (!entraNoEncerramentoComRenovacao(projeto, portfolioDaLinha) || !estaEmAndamento(projeto)) return [];
  const renovacao = naJanelaDaRenovacao(projeto, hoje) ? pendenciaDeRenovacao(projeto, encerramento) : [];
  return [...renovacao, ...pendenciaDeEntregaveis(projeto, encerramento, hoje)];
}
