-- US-0061 (30/11/2026): orçamento com cobrança por hora.
--
-- Cada cargo do orçamento ganha a tarifa negociada (o valor por hora cobrado do cliente; vazia = a da
-- Tabela de preços), o piso e o teto de horas por mês. O orçamento guarda o que acontece ao bater o
-- teto, uma escolha do orçamento todo. A receita considerada é a do piso (horas do piso × tarifa, por
-- cargo e mês), calculada no app e gravada em budgets.final_total, como nas outras formas.
--
-- Acesso: as colunas novas herdam as policies de budget_roles e budgets (orcamento:ler / orcamento:editar);
-- nenhuma capacidade nova.

ALTER TABLE public.budget_roles
  ADD COLUMN IF NOT EXISTS tarifa numeric(12,2),
  ADD COLUMN IF NOT EXISTS piso_horas_mes numeric(8,2),
  ADD COLUMN IF NOT EXISTS teto_horas_mes numeric(8,2);

ALTER TABLE public.budget_roles
  DROP CONSTRAINT IF EXISTS budget_roles_tarifa_valida,
  ADD CONSTRAINT budget_roles_tarifa_valida CHECK (tarifa IS NULL OR tarifa >= 0),
  DROP CONSTRAINT IF EXISTS budget_roles_horas_da_cobranca_validas,
  ADD CONSTRAINT budget_roles_horas_da_cobranca_validas CHECK (
    (piso_horas_mes IS NULL OR piso_horas_mes >= 0)
    AND (teto_horas_mes IS NULL OR teto_horas_mes > 0)
    AND (piso_horas_mes IS NULL OR teto_horas_mes IS NULL OR piso_horas_mes <= teto_horas_mes)
  );

COMMENT ON COLUMN public.budget_roles.tarifa IS
  'US-0061: valor por hora cobrado do cliente, negociado; nulo = o da Tabela de preços (hourly_rate). Travado no aceite.';
COMMENT ON COLUMN public.budget_roles.piso_horas_mes IS
  'US-0061: horas mínimas faturadas por mês neste cargo, mesmo com menos horas lançadas.';
COMMENT ON COLUMN public.budget_roles.teto_horas_mes IS
  'US-0061: horas máximas por mês neste cargo; o que acontece ao bater fica em budgets.ao_bater_o_teto.';

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS ao_bater_o_teto text;

ALTER TABLE public.budgets
  DROP CONSTRAINT IF EXISTS budgets_ao_bater_o_teto_valido,
  ADD CONSTRAINT budgets_ao_bater_o_teto_valido CHECK (
    ao_bater_o_teto IS NULL OR ao_bater_o_teto IN ('bloquear', 'lancar_sem_faturar', 'lancar_cobrando')
  );

COMMENT ON COLUMN public.budgets.ao_bater_o_teto IS
  'US-0061: na cobrança por hora, o combinado ao bater o teto de horas: bloquear, lançar sem faturar ou lançar cobrando com consentimento.';
