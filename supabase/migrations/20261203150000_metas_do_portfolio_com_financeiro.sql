-- US-0089 (cenário 5; decisão do Victor Couto, 03/12/2026): as metas do portfólio são de quem lê o
-- financeiro.
--
-- O QUE MUDA. A policy de leitura de `portfolio_goals` (criada em 20261124120000, US-0036) pedia
-- `portfolio:ler`. As metas são a receita do ano e a margem bruta da empresa: dado financeiro. Passa a
-- pedir só `financeiro:ler`, no tenant da linha:
--   - quem lê o financeiro lê as metas da empresa, mesmo sem `portfolio:ler` (o Portfólio dele mostra
--     os indicadores dos projetos de que faz parte, com as metas da empresa);
--   - `portfolio:ler` sem `financeiro:ler` deixa de ler as metas, como não lê o valor do contrato
--     (`project_financials`) nem as parcelas.
-- Escrita (INSERT/UPDATE por `configuracao:editar`) não muda; DELETE continua sem policy.
--
-- POR QUE AGORA. Com a US-0089 o Portfólio abre para todos (`projeto:ler`) e a tela decide os valores
-- e as metas por `financeiro:ler`. `portfolio:ler` continua sendo o alcance a todos os projetos
-- (ADR-0002: e-mails, reuniões, ritos, GPO e log de qualquer projeto), mas não decide mais as metas.
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO: hoje todo `portfolio:ler` tem `financeiro:ler` (levantamento de
-- 03/12/2026: nos três tenants, Admin e Gerente têm as duas; Colaborador, DP e RH, nenhuma; nenhuma
-- exceção individual muda isso). Ninguém que lê as metas hoje deixa de ler, e ninguém passa a ler (não
-- há `financeiro:ler` sem `portfolio:ler`). O front de hoje trata "sem linha" como "meta não definida".
--
-- Rollback: supabase/rollback/20261203150000_metas_do_portfolio_com_financeiro_rollback.sql

DROP POLICY IF EXISTS "Portfolio readers can view portfolio goals" ON public.portfolio_goals;
DROP POLICY IF EXISTS "Financial readers can view portfolio goals" ON public.portfolio_goals;

CREATE POLICY "Financial readers can view portfolio goals"
  ON public.portfolio_goals FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));

COMMENT ON POLICY "Financial readers can view portfolio goals" ON public.portfolio_goals IS
  'Metas do portfólio (receita do ano e margem bruta da empresa): financeiro:ler no tenant (US-0089, Victor Couto, 03/12/2026).';
