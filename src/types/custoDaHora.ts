/**
 * As views que entregam o custo/hora a quem lê o financeiro (US-0086, ADR-0059). As tabelas de
 * origem não entregam mais a coluna de custo a `authenticated`.
 */
export enum FonteComCusto {
  /** `project_timesheets` com `cost_per_hour` — financeiro:ler. */
  LANCAMENTOS = 'project_timesheets_com_custo',
  /** `project_member_months` com `cost_per_hour` — financeiro:ler. */
  PLANEJADO_LEGADO = 'project_member_months_com_custo',
  /** `project_role_allocations` com `cost_per_hour` — alocacao:ler. */
  ALOCACOES = 'project_role_allocations_com_custo',
  /** `project_members` com `hourly_rate` — financeiro:ler ou quem gere o projeto. */
  VINCULOS = 'project_members_com_custo',
}
