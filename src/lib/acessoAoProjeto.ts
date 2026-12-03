/**
 * O que a tela do projeto mostra conforme a capacidade (US-0087). Sem React e sem Supabase, para
 * ser testado isolado. A regra é a do banco: valor do contrato, parcelas, custos, comissão e as
 * condições comerciais (`projects_condicoes_comerciais`) só chegam a quem tem `financeiro:ler`.
 */
import { PLANNING_TABS } from '@/lib/projectPlanning.constants';
import {
  AbaFinanceiraDoProjeto,
  TelaDoProjeto,
  type AcessoAsParcelas,
  type PerguntaDeCapacidade,
} from '@/types/acessoAoProjeto';
import type { CreateProjectInput } from '@/types/project';
import type { PlanningChecklist, PlanningCta, PlanningItemKey } from '@/types/projectPlanning';

const ABAS_FINANCEIRAS = new Set<string>(Object.values(AbaFinanceiraDoProjeto));
const ABA_DE_CUSTOS_DO_PLANEJAMENTO: PlanningItemKey = 'costs';

/** Abas Custos e Financeiro, o olho de ocultar valores e os cartões de valor. */
export function podeVerValoresDoProjeto(can: PerguntaDeCapacidade): boolean {
  return can('financeiro:ler');
}

/**
 * A tela completa é de quem edita projetos, gere perfis ou lê o financeiro (este, só leitura,
 * com Custos e Financeiro). Sem nenhuma das três, a tela do membro (US-0086).
 */
export function telaDoProjeto(can: PerguntaDeCapacidade): TelaDoProjeto {
  const completa = can('pessoa:editar-papel') || can('projeto:editar') || can('financeiro:ler');
  return completa ? TelaDoProjeto.COMPLETA : TelaDoProjeto.DO_MEMBRO;
}

/**
 * Parcelas do projeto, com a pergunta das policies de `project_installments` (20261203100000):
 * criar e apagar é `financeiro:editar` + gerir o projeto; o UPDATE (NF emitida, recebimento) aceita
 * também `financeiro:editar` + `conciliacao:receber`, sem gerir — o financeiro registra o que o
 * cliente pagou em qualquer projeto. `gereOProjeto` já traz o projeto concluído (só leitura).
 */
export function acessoAsParcelas(can: PerguntaDeCapacidade, gereOProjeto: boolean): AcessoAsParcelas {
  const editaFinanceiro = can('financeiro:editar');
  const gerir = gereOProjeto && editaFinanceiro;
  return { gerir, registrar: gerir || (editaFinanceiro && can('conciliacao:receber')) };
}

/** O link `?tab=costs` ou `?tab=financial` de quem não lê o financeiro abre a Visão Geral. */
export function abaPermitida(aba: string, podeVerValores: boolean): string {
  return !podeVerValores && ABAS_FINANCEIRAS.has(aba) ? 'overview' : aba;
}

/** As abas do planejamento: sem `financeiro:ler`, sem Custos (é opcional no checklist). */
export function abasDoPlanejamento(podeVerValores: boolean) {
  return podeVerValores ? PLANNING_TABS : PLANNING_TABS.filter((aba) => aba.key !== ABA_DE_CUSTOS_DO_PLANEJAMENTO);
}

/** O checklist sem o item de Custos para quem não o vê; os obrigatórios não mudam. */
export function checklistVisivel(checklist: PlanningChecklist, podeVerValores: boolean): PlanningChecklist {
  if (podeVerValores) return checklist;
  return { ...checklist, items: checklist.items.filter((item) => item.key !== ABA_DE_CUSTOS_DO_PLANEJAMENTO) };
}

/**
 * Planejar exige `financeiro:ler` (Victor Couto, 02/12/2026): sem ela, concluir, pedir a aprovação e
 * aprovar viram o botão de concluir desabilitado — o mesmo do checklist incompleto. Quem só lê
 * continua só lendo. No banco: gatilho de `projects` e policy do pedido (20261203130500).
 */
export function ctaDoPlanejamento(cta: PlanningCta, podeVerValores: boolean): PlanningCta {
  if (podeVerValores || cta === 'read_only') return cta;
  return 'blocked';
}

/**
 * Edição de quem não lê o financeiro: o formulário não mostrou valor, condições nem parcelas, então
 * não os manda — senão o padrão do formulário ('mensal', 1 parcela) gravaria por cima do contrato.
 */
export function semCamposFinanceiros(input: CreateProjectInput): Partial<CreateProjectInput> {
  const {
    totalValue: _valor,
    paymentMethod: _forma,
    installmentsCount: _parcelas,
    firstInvoiceDate: _primeiraNota,
    dueDay: _vencimento,
    successFeePercent: _sucesso,
    customInstallments: _parcelasDoOrcamento,
    ...resto
  } = input;
  return resto;
}

/**
 * Edição do projeto que nasceu do Ganho (US-0093): o contrato herdado muda só por aditivo, então o
 * formulário não manda valor, condições, parcelas, a continuidade e a renovação (que refazem as
 * parcelas) nem o modelo de receita — o banco recusaria (`trg_projects_trava_do_ganho`).
 */
export function semCamposDoContratoDoGanho(input: CreateProjectInput): Partial<CreateProjectInput> {
  const {
    isContinuous: _continuo,
    renewalDate: _renovacao,
    serviceRevenueModelId: _modelo,
    ...resto
  } = semCamposFinanceiros(input);
  return resto;
}

/** O que a edição do projeto grava, pela origem do projeto e pelo acesso ao financeiro. */
export function camposDaEdicaoDoProjeto(
  input: CreateProjectInput,
  podeVerValores: boolean,
  nasceuDoGanho: boolean,
): Partial<CreateProjectInput> {
  if (nasceuDoGanho) return semCamposDoContratoDoGanho(input);
  return podeVerValores ? input : semCamposFinanceiros(input);
}

/** A aba Financeiro do formulário: some sem `financeiro:ler` e no projeto do Ganho (US-0093). */
export function financeiroNaEdicao(podeVerValores: boolean, nasceuDoGanho: boolean | null | undefined): boolean {
  return podeVerValores && !nasceuDoGanho;
}
