-- US-0089 (cenário 5, Victor Couto, 03/12/2026): as metas do portfólio só para quem lê o financeiro.
--
-- O QUE MUDA. A policy de leitura de `portfolio_goals` (criada em 20261124120000, US-0036) pedia só
-- `portfolio:ler`. As metas são a receita do ano e a margem bruta do portfólio: dado financeiro.
-- Passa a pedir `portfolio:ler` E `financeiro:ler`, no tenant da linha. Escrita (INSERT/UPDATE por
-- `configuracao:editar`) não muda; DELETE continua sem policy.
--
-- POR QUE AGORA. Com a US-0089 o Portfólio abre para todos (`projeto:ler`) e a tela decide os valores
-- por `financeiro:ler`. `portfolio:ler` continua sendo o alcance a todos os projetos (ADR-0002); quem
-- o tiver sem `financeiro:ler` não lê as metas pela API, como não lê o valor do contrato
-- (`project_financials`) nem as parcelas.
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO: hoje todo `portfolio:ler` tem `financeiro:ler` (levantamento de
-- 03/12/2026: nos três tenants, Admin e Gerente têm as duas; Colaborador, DP e RH, nenhuma; nenhuma
-- exceção individual muda isso). Ninguém que lê as metas hoje deixa de ler. O front de hoje trata
-- "sem linha" como "meta não definida", sem erro.
--
-- Rollback: supabase/rollback/20261203150000_metas_do_portfolio_so_com_financeiro_rollback.sql

DROP POLICY IF EXISTS "Portfolio readers can view portfolio goals" ON public.portfolio_goals;

CREATE POLICY "Portfolio readers can view portfolio goals"
  ON public.portfolio_goals FOR SELECT TO authenticated
  USING (
    public.has_capability(auth.uid(), tenant_id, 'portfolio:ler')
    AND public.has_capability(auth.uid(), tenant_id, 'financeiro:ler')
  );

COMMENT ON POLICY "Portfolio readers can view portfolio goals" ON public.portfolio_goals IS
  'Metas do portfólio (receita do ano e margem bruta): portfolio:ler e financeiro:ler no tenant (US-0089).';
