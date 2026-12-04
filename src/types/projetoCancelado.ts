/**
 * Projeto cancelado nos números (US-0088): o realizado até a data do cancelamento conta; o previsto
 * não recebido e a alocação a partir dela, não. Regras em `src/lib/projetoCancelado.ts`.
 */

/** O mínimo do projeto para saber se e quando foi cancelado. */
export interface ProjetoComCancelamento {
  id: string;
  /** A marca Cancelado (US-0095): timestamp gravado em `projects.cancelled_at`; vale a data (dia) dele. */
  cancelled_at?: string | null;
}

/** O corte de um projeto cancelado. Projeto não cancelado não tem corte (`null`). */
export interface CorteDoCancelamento {
  /** `yyyy-MM-dd`. Nulo: cancelado sem data registrada (legado) — o realizado fica, o previsto sai. */
  data: string | null;
}

/** O corte de cada projeto, pelo id; `null` = não cancelado. */
export type CorteDe = (projectId: string) => CorteDoCancelamento | null;

/** Um mês do calendário: ano e índice do mês (0 = janeiro). */
export interface MesDoCalendario {
  ano: number;
  mes: number;
}

/** Valor por mês relativo do projeto (fornecedor, custo recorrente). */
export interface ValorNoMesDoProjeto {
  month_number: number;
  value: number | null;
}

/** Fornecedor com realizado, saldo em aberto e plano cheio por mês do projeto. */
export interface FornecedorPorMes {
  project_id: string;
  actuals?: ValorNoMesDoProjeto[];
  plannedMonths?: ValorNoMesDoProjeto[];
  plannedMonthsFull?: ValorNoMesDoProjeto[];
}

/** Material: realizado ou previsto, no mês relativo do projeto. */
export interface MaterialPorMes {
  project_id: string;
  month_number: number | null;
  value: number;
  is_realized: boolean;
}

/** Comissão: paga (pela data do pagamento) ou prevista (pelo vencimento da parcela). */
export interface ComissaoDoProjeto {
  project_id: string;
  planned_value: number | null;
  is_paid?: boolean | null;
  paid_date?: string | null;
  installment?: { due_date: string | null } | { due_date: string | null }[] | null;
}

/** Hora planejada por pessoa e mês do calendário (`project_role_allocations`). */
export interface AlocacaoNoMes {
  project_id: string;
  year: number;
  month: number;
  planned_hours: number | null;
}

/** Custo por categoria já reconhecido no mês (0–11) do ano. */
export interface CustoNoMesDoAno {
  project_id: string;
  monthIndex: number;
  value: number;
}
