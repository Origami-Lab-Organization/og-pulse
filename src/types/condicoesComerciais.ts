/**
 * Condições comerciais do projeto (US-0087): taxa de sucesso, número de parcelas e forma de
 * pagamento. Moram em `projects`, mas `authenticated` não lê essas três colunas na tabela: quem tem
 * `financeiro:ler` as lê pela view `projects_condicoes_comerciais` (ADR-0059, revisão da US-0087).
 */

/** A view que entrega as condições a quem lê o financeiro. Não está nos tipos gerados. */
export const VIEW_DAS_CONDICOES_COMERCIAIS = 'projects_condicoes_comerciais';

/** Uma linha da view. */
export interface CondicoesComerciaisDB {
  project_id: string;
  payment_method: string | null;
  installments_count: number | null;
  success_fee_percent: number | null;
}

/** As três colunas no formato do projeto, nulas para quem não lê o financeiro. */
export type CondicoesComerciais = Omit<CondicoesComerciaisDB, 'project_id'>;
