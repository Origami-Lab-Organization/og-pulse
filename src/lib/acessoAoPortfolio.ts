/**
 * O que o Portfólio mostra conforme a capacidade (US-0089). Sem React e sem Supabase, para ser
 * testado isolado.
 *
 * A tela abre para todos que leem projetos. `portfolio:ler` continua sendo o alcance a todos os
 * projetos (ADR-0002) — no banco ela abre e-mails, reuniões, ritos, GPO e log de qualquer projeto —,
 * então quem não a tem vê só os projetos de que faz parte, pela mesma regra do
 * `is_project_team_member` (alocação ou membro) mais o GP. Não é proteção de dado (a policy de
 * `projects` deixa a empresa ler nome, datas e fase): é a lista certa para a pessoa.
 *
 * Os valores seguem `financeiro:ler`, a mesma regra da US-0087: sem ela, a consulta nem pede o
 * financeiro, e não há R$ 0 calculado no lugar de um valor que o banco esconde. As metas do ano são
 * da empresa e também seguem `financeiro:ler` (decisão do Victor Couto, 03/12/2026): quem lê o
 * financeiro vê as metas mesmo sem `portfolio:ler`, como a policy de `portfolio_goals`.
 */
import type { PerguntaDeCapacidade } from '@/types/acessoAoProjeto';
import type { AcessoAoPortfolio, PortfolioScope } from '@/types/portfolio';

export function acessoAoPortfolio(can: PerguntaDeCapacidade): AcessoAoPortfolio {
  const todosOsProjetos = can('portfolio:ler');
  const valores = can('financeiro:ler');
  return { todosOsProjetos, valores, metas: valores };
}

const COLUNAS_SEM_VALOR = `
  id,
  name,
  start_date,
  end_date,
  completed_date,
  is_continuous,
  portfolio_stage,
  cancelled_at,
  cancelled_by,
  cancellation_reason,
  prospect_id,
  service_line,
  manager_id,
  is_billable,
  is_internal_product,
  budget_id,
  nasceu_do_ganho,
  cnpj_de_faturamento_confirmado_em,
  client:clients(id, company_name, trading_name),
  manager:employees!projects_manager_id_fkey(id, nome, cargo)`;

const COLUNAS_DE_VALOR = `,
  financials:project_financials(total_value),
  installments:project_installments(value, status, due_date)`;

/** As colunas que o Portfólio pede: o valor do contrato e as parcelas só com `financeiro:ler`. */
export function colunasDoPortfolio(comValores: boolean): string {
  return comValores ? COLUNAS_SEM_VALOR + COLUNAS_DE_VALOR : COLUNAS_SEM_VALOR;
}

/** O filtro `or` do PostgREST: projetos que a pessoa gere ou de cuja equipe faz parte. */
export function filtroDaEquipe(employeeId: string, idsDaEquipe: string[]): string {
  const gere = `manager_id.eq.${employeeId}`;
  return idsDaEquipe.length ? `${gere},id.in.(${idsDaEquipe.join(',')})` : gere;
}

/**
 * O alcance com que a tela abre: o admin em "Todos", o GP nos próprios. Quem não tem
 * `portfolio:ler` não escolhe alcance: a lista dele já são os projetos dele.
 */
export function alcanceInicial(acesso: AcessoAoPortfolio, isAdmin: boolean): PortfolioScope {
  return !acesso.todosOsProjetos || isAdmin ? 'all' : 'mine';
}

/** O filtro de GP da consulta: só no alcance "Meus projetos" de quem pode ver todos. */
export function gerenteDoFiltro(acesso: AcessoAoPortfolio, scope: PortfolioScope, employeeId: string | undefined): string {
  return acesso.todosOsProjetos && scope === 'mine' ? employeeId ?? '' : '';
}

/** A equipe de quem a lista é recortada: a própria pessoa, sem `portfolio:ler`. */
export function equipeDoFiltro(acesso: AcessoAoPortfolio, employeeId: string | undefined): string | undefined {
  return acesso.todosOsProjetos ? undefined : employeeId;
}

/** O rótulo do alcance dos indicadores. */
export function rotuloDoAlcance(acesso: AcessoAoPortfolio, scope: PortfolioScope): string {
  return !acesso.todosOsProjetos || scope === 'mine' ? 'Meus projetos' : 'Todos os projetos';
}
