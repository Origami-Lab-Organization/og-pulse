-- US-0059 — escopo fixo em parcelas (épico 3, Orçamento composto).
--
-- O valor do escopo fixo sai da composição de custos com o markup e é dividido em parcelas iguais
-- pelo número que o comercial informa. O orçamento não guarda datas: elas entram no Ganho, quando o
-- projeto abre no portfólio (épico 4). Só acrescenta; o front em produção não lê a coluna.
--
-- Rollback: supabase/rollback/20261130120000_orcamento_parcelas_rollback.sql

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS parcelas integer CHECK (parcelas IS NULL OR parcelas BETWEEN 1 AND 120);

COMMENT ON COLUMN public.budgets.parcelas IS
  'US-0059: número de parcelas iguais do escopo fixo; as datas entram no Ganho (épico 4).';
