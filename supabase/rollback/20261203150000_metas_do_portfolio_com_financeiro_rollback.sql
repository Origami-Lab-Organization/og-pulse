-- Rollback de 20261203150000_metas_do_portfolio_com_financeiro.sql: a leitura das metas do
-- portfólio volta a pedir só `portfolio:ler` (como em 20261124120000).
-- Sem BEGIN/COMMIT próprio: rode com `psql --single-transaction` (ai-review-checklist).

DROP POLICY IF EXISTS "Financial readers can view portfolio goals" ON public.portfolio_goals;
DROP POLICY IF EXISTS "Portfolio readers can view portfolio goals" ON public.portfolio_goals;

CREATE POLICY "Portfolio readers can view portfolio goals"
  ON public.portfolio_goals FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'portfolio:ler'));
