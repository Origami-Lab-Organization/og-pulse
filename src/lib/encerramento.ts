import { addDays, boardColumnOf } from '@/lib/portfolioBoard';
import {
  CORTE_DO_RESULTADO_CHAVE,
  ENTREGAVEIS_DE_ENCERRAMENTO,
  FUSO_DA_EMPRESA,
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
  type LinhaDoProjeto,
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

/** Projeto de cliente com data de fim: contínuo, interno e produto interno (ADR-0049) ficam fora. */
function projetoDeClienteComFim(projeto: ProjetoNoEncerramento): boolean {
  if (projeto.is_billable === false || projeto.is_internal_product || projeto.is_continuous) return false;
  return Boolean(projeto.end_date);
}

/**
 * Entra nos entregáveis de encerramento: projeto de cliente que segue a linha Projetos, com data de
 * fim — mesma regra de `projeto_no_encerramento_com_renovacao` no banco. A renovação tem regra própria
 * desde a US-0098 (`entraNaRenovacao`).
 */
export function entraNoEncerramentoComRenovacao(projeto: ProjetoNoEncerramento, portfolioDaLinha: PortfolioDaLinha | null | undefined): boolean {
  return projetoDeClienteComFim(projeto) && segueALinhaProjetos(portfolioDaLinha);
}

/**
 * Entra na renovação (US-0098): projeto de cliente com data de fim e com prazo de renovação (a regra
 * da linha ou do serviço ligada) — mesma regra de `prazo_da_renovacao` no banco. Vale também para
 * Governo e Fomento quando o admin liga.
 */
export function entraNaRenovacao(projeto: ProjetoNoEncerramento, prazoDaRenovacao: number | null): boolean {
  return prazoDaRenovacao !== null && projetoDeClienteComFim(projeto);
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
 * Faltam o prazo da renovação ou menos dias para a data de fim (US-0098; antes, 45 dias fixos).
 * Projeto mais curto que o prazo já está na janela desde antes do início. Sem prazo, nunca.
 */
export function naJanelaDaRenovacao(projeto: ProjetoNoEncerramento, hoje: string, prazoDaRenovacao: number | null): boolean {
  if (prazoDaRenovacao === null || !projeto.end_date || !estaEmAndamento(projeto)) return false;
  return addDays(hoje, prazoDaRenovacao) >= projeto.end_date;
}

/** O bloco "Este projeto vai ter continuidade?" aparece (com ou sem decisão). */
export function mostraBlocoDeRenovacao(projeto: ProjetoNoEncerramento, prazoDaRenovacao: number | null, hoje: string): boolean {
  return entraNaRenovacao(projeto, prazoDaRenovacao) && naJanelaDaRenovacao(projeto, hoje, prazoDaRenovacao);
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
 * janela do prazo da regra (US-0098), e os entregáveis no Encerramento, só na linha Projetos —
 * atrasados depois do prazo (cenário 10 da US-0043).
 */
export function pendenciasDeEncerramento(
  projeto: ProjetoNoEncerramento,
  linha: LinhaDoProjeto,
  encerramento: EncerramentoDoProjeto,
  hoje: string,
): PortfolioAlert[] {
  if (!estaEmAndamento(projeto)) return [];
  const renovacao = mostraBlocoDeRenovacao(projeto, linha.prazoDaRenovacao, hoje) ? pendenciaDeRenovacao(projeto, encerramento) : [];
  const entregaveis = entraNoEncerramentoComRenovacao(projeto, linha.portfolio) ? pendenciaDeEntregaveis(projeto, encerramento, hoje) : [];
  return [...renovacao, ...entregaveis];
}
