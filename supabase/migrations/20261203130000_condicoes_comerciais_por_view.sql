-- US-0087 (cenário 2, parte 1 de 2: EXPANDIR) — as condições comerciais do projeto ganham uma porta
-- própria, só para quem lê o financeiro. Nada é removido aqui: o front de hoje continua lendo
-- `projects` como sempre.
--
-- POR QUÊ. Decisão de 02/12/2026 (Victor): a taxa de sucesso, o número de parcelas e a forma de
-- pagamento do projeto (`success_fee_percent`, `installments_count`, `payment_method`) são dado
-- comercial e só chegam a quem tem `financeiro:ler` — como o valor do contrato, que já mora em
-- `project_financials`. Hoje as três estão em `projects`, que a empresa inteira lê (nome, datas,
-- fase: Meus Projetos, timesheet, atividades), e a RLS é por linha.
--
-- COMO (o padrão da US-0086, ADR-0059, revisão da US-0087): a linha continua legível; sai a COLUNA.
-- Na migration seguinte (20261203131000) o SELECT das três é revogado de `authenticated`. Antes
-- disso, quem lê as condições precisa de outro caminho — esta view.
--
-- A VIEW. Só as três colunas, com o id e o tenant do projeto; dono da migration como dono
-- (`security_invoker` desligado: lê as colunas que `authenticated` deixará de ler) e o filtro de
-- quem pode no próprio WHERE, com o MESMO predicado da leitura de `project_financials`
-- (`has_capability(auth.uid(), p.tenant_id, 'financeiro:ler')`, 20260902230000). O predicado é
-- avaliado por tenant (subconsulta em conjunto), não por linha (ADR-0046); `security_barrier`
-- impede que filtro do cliente rode antes do da view.
--
-- A escrita não muda: o GP continua gravando as três em `projects` (UPDATE/INSERT seguem a policy
-- de hoje, `projeto:editar` + `can_manage_project`); só a leitura passa pela view.
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO: só acrescenta uma view.
--
-- Rollback: supabase/rollback/20261203130000_condicoes_comerciais_por_view_rollback.sql

CREATE OR REPLACE VIEW public.projects_condicoes_comerciais
WITH (security_barrier = true) AS
SELECT p.id AS project_id,
       p.tenant_id,
       p.payment_method,
       p.installments_count,
       p.success_fee_percent
  FROM public.projects p
 WHERE p.tenant_id IN (
   SELECT t.id FROM public.tenants t
    WHERE public.has_capability(auth.uid(), t.id, 'financeiro:ler')
 );

COMMENT ON VIEW public.projects_condicoes_comerciais IS
  'Taxa de sucesso, número de parcelas e forma de pagamento do projeto, só para financeiro:ler (US-0087, ADR-0059). A tabela projects não entrega as três colunas a authenticated.';

REVOKE ALL ON public.projects_condicoes_comerciais FROM PUBLIC, anon;
GRANT SELECT ON public.projects_condicoes_comerciais TO authenticated;

-- O PostgREST relê o schema (view nova).
NOTIFY pgrst, 'reload schema';
