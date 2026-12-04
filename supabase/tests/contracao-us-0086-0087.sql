-- CONTRAÇÃO das US-0086 e US-0087 — ensaio em produção, numa transação desfeita (nada fica gravado).
--
-- As duas migrations da contração estão coladas inteiras abaixo (sem `\i`), entre os marcadores
-- "migration: início" e "migration: fim"; os dois rollbacks, no fim, entre "rollback: início" e
-- "rollback: fim". As tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa
-- em `request.jwt.claims`; pessoas e projetos são escolhidos por consulta; o que o ensaio cria
-- (Oportunidade, orçamento, projetos S e H, exceções de capacidade) some no ROLLBACK.
--
-- O QUE PROVA
--   Catálogo (depois das duas migrations)
--     k1 projects: SELECT nas 3 condições / na tabela / em name / em nasceu_do_ganho; UPDATE ... f f f f t t t
--     k2 projects: as colunas sem SELECT para authenticated .............................. só as 3
--     k3 as 4 tabelas de hora: as colunas sem SELECT para authenticated .................. só a de custo
--     k4 anon sem SELECT em coluna nenhuma das 5 tabelas ........................................ nenhuma
--     k5 função invoker (da API ou de gatilho) que cita coluna revogada e uma das 5 tabelas ... só a simulação de margem (lê a view)
--     k6 função invoker (da API ou de gatilho) com %ROWTYPE, `select *` ou tipo-linha das 5 .... nenhuma
--     k7 view `security_invoker` sobre as 5 tabelas ........................................... nenhuma
--     k8 policy que cita coluna revogada ou `tabela.*` ........................................ nenhuma
--   A — US-0086 (casos do ensaio de 02/12, `us-0086-membro.sql`) e os caminhos de hoje do membro
--     M  = alocado no projeto X, sem financeiro:ler, alocacao:ler, gerir-qualquer nem portfolio:ler
--     m1–m5   custo/hora nas 4 tabelas, inclusive o próprio, e `select *` ............. recusa 42501
--     m6–m9   as views *_com_custo ......................................................... 0 linhas
--     m10–m13 horas de colega pelas RPCs ....................................................... 0
--     m14     equipe_do_projeto sem coluna de hora nem custo ..................................... true
--     m15–m19 as próprias horas (tabela, RPCs, minhas_horas) e a equipe ......................... lê
--     m20     simular margem sem gerir ......................................................... recusa P0001
--     m21     timesheet do colaborador: upsert, como o PostgREST, num dia sem lançamento (insere) e
--             de novo no mesmo dia (ON CONFLICT DO UPDATE confere a linha existente) ........... grava
--     m22–m24 a tela do membro: projeção do projeto, vínculos e alocações dele ................... lê
--     m25     a alocação dele (get_allocation_employee_detail, invoker) .......................... lê
--     m26     a lista do Portfólio de quem não tem portfolio:ler (as colunas do front) .............. 1
--     GP de X: g1–g7 (custo pelas views, horas da equipe, simulação, coluna direto dá 42501);
--              g8–g11 KPIs e detalhe da alocação (invoker), gravar alocação (upsert) e desalocar
--     F (lê o financeiro): f1–f4
--   B — US-0087 (casos do ensaio de 03/12, `us-0087-condicoes-comerciais.sql`)
--     n1–n11, g1–g8, o1–o4, a1–a5, p1–p4, com a lista de colunas do front de HOJE (`COLUNAS_DO_PROJETO`,
--     com as colunas das US-0093 e US-0095) e mais: n12 a lista do Portfólio sem valores e g9 com valores
--   C — caminhos novos desde 03/12 (US-0093 a US-0095), depois da revogação
--     c1      o comercial (sem projeto:editar) registra o Ganho que cria o projeto G ......... grava
--     c2–c8   G aberto pelo GP (lista do front, condições pela view, vínculo e custo do papel pela
--             view), a coluna direto dá 42501, o Colaborador não lê o custo do papel, o comercial abre G
--     c9      o GP conclui o planejamento de G (com orçamento) .................................. grava
--     l1–l4   S (sem orçamento): o GP conclui o planejamento e a linha de base fica fixada; o GP lê;
--             fixar de novo recusa PU001
--     x1–x5   H: o GP cancela (cancelar_projeto); o Colaborador lê a marca e a lista dos Cancelados;
--             o admin desfaz; H volta sem a marca
--   Rollback (colado e provado)
--     z1 authenticated volta a ter SELECT na tabela inteira, nas 5 .......................... t t t t t
--     z2 anon continua sem SELECT ........................................................... f f f f f
--     z3 o membro volta a ler o próprio cost_per_hour e `select *` ............................... lê
--     z4 sem financeiro:ler, payment_method volta a ser legível na tabela .......................... lê
--     z5 os comentários das 3 colunas voltam a nulo ............................................. nulos
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica as duas
-- migrations dentro dela, faz as provas, aplica os rollbacks, termina num único SELECT com o
-- resultado (`situacao` ok/FALHOU) e desfaz tudo (ROLLBACK).
--   npx supabase db query --linked -f supabase/tests/contracao-us-0086-0087.sql
-- Depois de aplicadas as migrations, apague os blocos de migration e de rollback e rode o resto.

BEGIN;

-- ════════════ migration: início — 20261204110000_custo_hora_fora_do_alcance_do_membro.sql ════════════
-- US-0086 (cenário 4, parte 2 de 2: CONTRAIR) — ninguém lê custo/hora direto das tabelas, nem o
-- próprio. Quem lê o financeiro lê pelas views *_com_custo (20261203121000).
--
-- O QUE MUDA. O SELECT de `authenticated` (e de `anon`) nas quatro tabelas deixa de valer para a
-- tabela inteira e passa a valer por coluna, para todas MENOS a de custo:
--   project_timesheets.cost_per_hour
--   project_member_months.cost_per_hour
--   project_role_allocations.cost_per_hour
--   project_members.hourly_rate
-- As policies (linhas) não mudam: o membro continua lendo e gravando as próprias linhas — o upsert
-- do timesheet confere a policy de SELECT na linha existente —, só não recebe a coluna de custo.
-- INSERT/UPDATE/DELETE seguem como estão (os gatilhos que gravam o custo são definer).
--
-- A lista de colunas vem do catálogo, não daqui: coluna que exista em produção e não no
-- repositório continua legível. Coluna NOVA nestas tabelas nasce sem SELECT para `authenticated`
-- e precisa de GRANT próprio na migration que a cria (ADR-0059); a varredura
-- `src/test/us-0086.sem-custo-nas-tabelas.test.ts` barra a migration que esquecer.
--
-- NÚMERO. Escrita em 03/12/2026 como 20261203122000 e nunca aplicada; renumerada para depois da
-- última migration de produção (20261204100000), porque o `db push` recusa versão anterior à
-- última aplicada (ai-review-checklist).
--
-- ORDEM DE DEPLOY (expandir/contrair, ADR-0026). A expansão (20261203120000 e 20261203121000) e o
-- front que lê as views e lista as colunas estão no ar desde o PR #167. O front anterior a ele
-- quebraria com esta migration (`select('*')`/`.select()` nas quatro tabelas e a coluna de custo
-- nas análises dariam 42501); o de hoje não pede nada disso — inventário de 04/12/2026 na
-- história e ensaio `supabase/tests/contracao-us-0086-0087.sql`.
--
-- Rollback: supabase/rollback/20261204110000_custo_hora_fora_do_alcance_do_membro_rollback.sql

DO $$
DECLARE
  alvo record;
  colunas text;
BEGIN
  FOR alvo IN
    SELECT * FROM (VALUES
      ('project_timesheets', 'cost_per_hour'),
      ('project_member_months', 'cost_per_hour'),
      ('project_role_allocations', 'cost_per_hour'),
      ('project_members', 'hourly_rate')
    ) AS t(tabela, custo)
  LOOP
    SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
      INTO colunas
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = alvo.tabela
       AND c.column_name <> alvo.custo;

    EXECUTE format('REVOKE SELECT ON public.%I FROM anon, authenticated', alvo.tabela);
    EXECUTE format('GRANT SELECT (%s) ON public.%I TO authenticated', colunas, alvo.tabela);
  END LOOP;
END;
$$;

-- O PostgREST relê o schema (privilégios por coluna).
NOTIFY pgrst, 'reload schema';
-- ════════════ migration: fim ════════════

-- ════════════ migration: início — 20261204110500_condicoes_comerciais_fora_do_alcance.sql ════════════
-- US-0087 (cenário 2, parte 2 de 2: CONTRAIR) — quem não tem `financeiro:ler` não lê, pela API, a
-- taxa de sucesso, o número de parcelas nem a forma de pagamento do projeto. Quem tem lê pela view
-- `projects_condicoes_comerciais` (20261203130000).
--
-- O QUE MUDA. O SELECT de `authenticated` (e de `anon`) em `projects` deixa de valer para a tabela
-- inteira e passa a valer por coluna, para todas MENOS:
--   projects.success_fee_percent
--   projects.installments_count
--   projects.payment_method
-- As policies (linhas) não mudam: a empresa inteira continua lendo nome, datas, fase, GP e cliente
-- (Meus Projetos, timesheet, atividades, portfólio). INSERT/UPDATE/DELETE seguem como estão: o GP
-- continua gravando as três (UPDATE não exige SELECT da coluna que grava). Funções definer, views
-- (dono da migration) e a service role (Edge Functions, MCP de servidor) não são afetadas.
--
-- A lista de colunas vem do catálogo, não daqui: coluna que exista em produção e não no
-- repositório continua legível — inclusive as sete que as US-0093 e US-0095 criaram já com
-- `GRANT SELECT (coluna)` (nasceu_do_ganho, forma_de_receita, cnpj_de_faturamento*,
-- cancelamento_desfeito_*). Coluna NOVA em `projects` nasce sem SELECT para `authenticated` e
-- precisa de `GRANT SELECT (coluna) ON public.projects TO authenticated` na migration que a cria —
-- a varredura `src/test/us-0087.condicoes-comerciais.test.ts` barra a migration que esquecer.
--
-- NÚMERO. Escrita em 03/12/2026 como 20261203131000 e nunca aplicada; renumerada para depois da
-- última migration de produção (20261204100000) e da contração da US-0086 (20261204110000),
-- porque o `db push` recusa versão anterior à última aplicada (ai-review-checklist).
--
-- ORDEM DE DEPLOY (expandir/contrair, ADR-0026). A expansão (20261203130000, 20261203130500) e o
-- front que lê a view e lista as colunas (`COLUNAS_DO_PROJETO`) estão no ar desde o PR #169. O
-- front anterior a ele quebraria (`select('*')` e `.select()` em `projects` dariam 42501); o de
-- hoje não pede nada disso — inventário de 04/12/2026 na história e ensaio
-- `supabase/tests/contracao-us-0086-0087.sql`.
--
-- Rollback: supabase/rollback/20261204110500_condicoes_comerciais_fora_do_alcance_rollback.sql

DO $$
DECLARE
  colunas text;
BEGIN
  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
    INTO colunas
    FROM information_schema.columns c
   WHERE c.table_schema = 'public'
     AND c.table_name = 'projects'
     AND c.column_name NOT IN ('success_fee_percent', 'installments_count', 'payment_method');

  REVOKE SELECT ON public.projects FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.projects TO authenticated', colunas);
END;
$$;

COMMENT ON COLUMN public.projects.success_fee_percent IS
  'Condição comercial: sem SELECT para authenticated; lida pela view projects_condicoes_comerciais, só com financeiro:ler (US-0087).';
COMMENT ON COLUMN public.projects.installments_count IS
  'Condição comercial: sem SELECT para authenticated; lida pela view projects_condicoes_comerciais, só com financeiro:ler (US-0087).';
COMMENT ON COLUMN public.projects.payment_method IS
  'Condição comercial: sem SELECT para authenticated; lida pela view projects_condicoes_comerciais, só com financeiro:ler (US-0087).';

-- O PostgREST relê o schema (privilégios por coluna).
NOTIFY pgrst, 'reload schema';
-- ════════════ migration: fim ════════════

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois das migrations)
-- ════════════════════════════════════════════════════════════════════════════════════════════

CREATE TEMP TABLE ctr_ensaio (ordem serial, bloco text, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;

-- Uma tentativa como a pessoa, pelo papel `authenticated`, numa subtransação. Leitura (SELECT/WITH):
-- o valor; escrita: 'grava' ou '0 linhas' (a RLS filtra sem erro); erro: 'recusa <SQLSTATE>' (a frase
-- vai no detalhe). Com p_esperado = 'grava', uma chamada de função que não falha conta como 'grava'.
-- p_desfaz (padrão): a subtransação é desfeita na hora (P0099); senão o efeito fica, e p_guarda
-- guarda o valor lido numa configuração da transação.
CREATE FUNCTION pg_temp.tenta(p_bloco text, p_prova text, p_uid uuid, p_esperado text, p_sql text,
                              p_desfaz boolean DEFAULT true, p_guarda text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  v text;
  n bigint;
  r text;
  d text;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    IF p_sql ~* '^\s*(select|with)\M' THEN
      EXECUTE p_sql INTO v;
      r := CASE WHEN p_esperado = 'grava' THEN 'grava' ELSE coalesce(v, '(nulo)') END;
    ELSE
      EXECUTE p_sql;
      GET DIAGNOSTICS n = ROW_COUNT;
      r := CASE WHEN n = 0 THEN '0 linhas' ELSE 'grava' END;
    END IF;
    IF p_desfaz THEN
      RAISE EXCEPTION USING ERRCODE = 'P0099', MESSAGE = r;
    END IF;
    RESET ROLE;
    PERFORM set_config('request.jwt.claims', '', true);
    IF p_guarda IS NOT NULL THEN
      PERFORM set_config(p_guarda, coalesce(v, ''), true);
    END IF;
  EXCEPTION
    WHEN SQLSTATE 'P0099' THEN
      r := SQLERRM;
    WHEN OTHERS THEN
      r := 'recusa ' || SQLSTATE;
      d := SQLERRM;
  END;
  INSERT INTO ctr_ensaio (bloco, prova, esperado, resultado, detalhe) VALUES (p_bloco, p_prova, p_esperado, r, d);
END $f$;

-- Uma prova lida como postgres (catálogo, conferência do que ficou gravado).
CREATE FUNCTION pg_temp.prova(p_bloco text, p_prova text, p_esperado text, p_resultado text, p_detalhe text DEFAULT NULL)
RETURNS void LANGUAGE sql AS $f$
  INSERT INTO ctr_ensaio (bloco, prova, esperado, resultado, detalhe)
  VALUES (p_bloco, p_prova, p_esperado, coalesce(p_resultado, '(nulo)'), p_detalhe)
$f$;

SELECT set_config('ctr.hoje', ((now() AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);

-- As colunas que o front pede hoje (constantes do código, sem os embeds):
--   COLUNAS_DO_PROJETO (src/services/condicoesComerciaisService.ts) — getById, getAll, busca, retorno de criar/editar
SELECT set_config('ctr.colunas_do_projeto',
  'id, tenant_id, name, description, client_id, manager_id, budget_id, prospect_id, service_line, '
  'service_revenue_model_id, start_date, end_date, completed_date, duration_months, is_continuous, '
  'renewal_date, first_invoice_date, due_day, status, portfolio_stage, is_billable, is_internal_product, '
  'cost_center_id, value_book_url, nf_emission_lead_days, onedrive_drive_id, onedrive_root_item_id, '
  'onedrive_root_path, onedrive_linked_at, onedrive_linked_by, cancellation_reason, cancellation_notes, '
  'cancelled_at, cancelled_by, created_at, updated_at, nasceu_do_ganho, forma_de_receita, cnpj_de_faturamento, '
  'cnpj_de_faturamento_confirmado_em, cnpj_de_faturamento_confirmado_por, cancelamento_desfeito_em, '
  'cancelamento_desfeito_por', true);
--   COLUNAS_DO_PROJETO_PARA_O_MEMBRO (src/services/projectService.ts) — a tela do membro
SELECT set_config('ctr.colunas_do_membro',
  'p.id, p.tenant_id, p.name, p.description, p.start_date, p.end_date, p.duration_months, p.is_continuous, '
  'p.status, p.portfolio_stage, p.service_line, p.manager_id, p.client_id, p.is_billable, p.is_internal_product, '
  'p.cancelled_at, p.created_at, p.updated_at', true);
--   COLUNAS_SEM_VALOR (src/lib/acessoAoPortfolio.ts) — a lista do Portfólio e a aba Cancelados
SELECT set_config('ctr.colunas_do_portfolio',
  'p.id, p.name, p.start_date, p.end_date, p.completed_date, p.is_continuous, p.portfolio_stage, p.cancelled_at, '
  'p.cancelled_by, p.cancellation_reason, p.prospect_id, p.service_line, p.manager_id, p.is_billable, '
  'p.is_internal_product, p.budget_id, p.nasceu_do_ganho, p.cnpj_de_faturamento_confirmado_em, p.client_id', true);
--   COLUNAS_DO_VINCULO (projectService) e COLUNAS_DO_LANCAMENTO (useProjectTimesheets)
SELECT set_config('ctr.colunas_do_vinculo', 'id, project_id, employee_id, role, seniority, hours_per_month, budget_role_id, created_at', true);
SELECT set_config('ctr.colunas_do_lancamento', 'id, project_id, project_member_id, work_date, hours, description, created_at, created_by', true);

-- ════════════ catálogo (como postgres) ════════════

SELECT pg_temp.prova('catálogo', 'k1 projects: SELECT nas 3 condições / na tabela / em name / em nasceu_do_ganho; UPDATE na tabela',
  'f f f f t t t',
  concat_ws(' ',
    has_column_privilege('authenticated', 'public.projects', 'payment_method', 'SELECT'),
    has_column_privilege('authenticated', 'public.projects', 'installments_count', 'SELECT'),
    has_column_privilege('authenticated', 'public.projects', 'success_fee_percent', 'SELECT'),
    has_table_privilege('authenticated', 'public.projects', 'SELECT'),
    has_column_privilege('authenticated', 'public.projects', 'name', 'SELECT'),
    has_column_privilege('authenticated', 'public.projects', 'nasceu_do_ganho', 'SELECT'),
    has_table_privilege('authenticated', 'public.projects', 'UPDATE')));
UPDATE ctr_ensaio SET resultado = replace(replace(resultado, 'true', 't'), 'false', 'f') WHERE prova LIKE 'k1 %';

SELECT pg_temp.prova('catálogo', 'k2 projects: as colunas sem SELECT para authenticated',
  'installments_count, payment_method, success_fee_percent',
  (SELECT string_agg(c.column_name, ', ' ORDER BY c.column_name) FROM information_schema.columns c
    WHERE c.table_schema = 'public' AND c.table_name = 'projects'
      AND NOT has_column_privilege('authenticated', 'public.projects', c.column_name, 'SELECT')));

SELECT pg_temp.prova('catálogo', 'k3 as 4 tabelas de hora: as colunas sem SELECT para authenticated (e nenhuma com SELECT na tabela inteira)',
  'project_member_months.cost_per_hour, project_members.hourly_rate, project_role_allocations.cost_per_hour, project_timesheets.cost_per_hour | 0',
  (SELECT string_agg(c.table_name || '.' || c.column_name, ', ' ORDER BY c.table_name, c.column_name) FROM information_schema.columns c
    WHERE c.table_schema = 'public'
      AND c.table_name IN ('project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members')
      AND NOT has_column_privilege('authenticated', format('public.%I', c.table_name), c.column_name, 'SELECT'))
  || ' | ' ||
  (SELECT count(*) FROM unnest(ARRAY['project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members']) t
    WHERE has_table_privilege('authenticated', format('public.%I', t), 'SELECT'))::text);

SELECT pg_temp.prova('catálogo', 'k4 anon com SELECT em alguma coluna das 5 tabelas', 'nenhuma',
  coalesce((SELECT string_agg(t, ', ') FROM unnest(ARRAY['projects', 'project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members']) t
             WHERE has_any_column_privilege('anon', format('public.%I', t), 'SELECT')), 'nenhuma'));

-- Funções que rodam como a pessoa: invoker e executáveis por authenticated, ou de gatilho. O corpo
-- sem NEW./OLD. (a linha do gatilho não passa pelo privilégio) e sem as views *_com_custo.
CREATE TEMP TABLE ctr_funcoes ON COMMIT DROP AS
SELECT p.oid, p.proname,
       regexp_replace(regexp_replace(pg_get_functiondef(p.oid), '(NEW|OLD)\.\w+', '', 'gi'), '\w+_com_custo', '', 'gi') AS corpo,
       pg_get_function_identity_arguments(p.oid) || ' -> ' || pg_get_function_result(p.oid) AS assinatura
  FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace JOIN pg_language l ON l.oid = p.prolang
 WHERE ns.nspname = 'public' AND p.prokind = 'f' AND NOT p.prosecdef AND l.lanname IN ('plpgsql', 'sql')
   AND (has_function_privilege('authenticated', p.oid, 'EXECUTE') OR EXISTS (SELECT 1 FROM pg_trigger t WHERE t.tgfoid = p.oid));

SELECT pg_temp.prova('catálogo', 'k5 função invoker (da API ou de gatilho) que cita coluna revogada e uma das 5 tabelas',
  'simulate_allocation_margin_impact',
  coalesce((SELECT string_agg(f.proname, ', ' ORDER BY f.proname) FROM ctr_funcoes f
             WHERE f.corpo ~* '\m(success_fee_percent|installments_count|payment_method|cost_per_hour|hourly_rate)\M'
               AND f.corpo ~* '\m(projects|project_timesheets|project_member_months|project_role_allocations|project_members)\M'), 'nenhuma'),
  'simulate_allocation_margin_impact lê o custo da alocação pela view project_role_allocations_com_custo (pra.cost_per_hour) e o do orçamento em budget_roles (br.hourly_rate); de projects, só tenant_id e budget_id — provada em g6 e g10');

SELECT pg_temp.prova('catálogo', 'k6 função invoker (da API ou de gatilho) com %ROWTYPE, select * ou tipo-linha das 5 tabelas', 'nenhuma',
  coalesce((SELECT string_agg(f.proname, ', ' ORDER BY f.proname) FROM ctr_funcoes f
             WHERE f.corpo ~* '(projects|project_timesheets|project_member_months|project_role_allocations|project_members)%rowtype'
                OR f.corpo ~* 'select\s+(\w+\.)?\*\s+(into\s+\S+\s+)?from\s+(public\.)?(projects|project_timesheets|project_member_months|project_role_allocations|project_members)\M'
                OR f.assinatura ~* '\m(projects|project_timesheets|project_member_months|project_role_allocations|project_members)\M'), 'nenhuma'));

SELECT pg_temp.prova('catálogo', 'k7 view security_invoker sobre as 5 tabelas', 'nenhuma',
  coalesce((SELECT string_agg(c.relname, ', ' ORDER BY c.relname) FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
             WHERE ns.nspname = 'public' AND c.relkind IN ('v', 'm')
               AND coalesce(array_to_string(c.reloptions, ','), '') ~* 'security_invoker=(true|on|1)'
               AND pg_get_viewdef(c.oid) ~* '\m(projects|project_timesheets|project_member_months|project_role_allocations|project_members)\M'), 'nenhuma'));

SELECT pg_temp.prova('catálogo', 'k8 policy que cita coluna revogada ou tabela.*', 'nenhuma',
  coalesce((SELECT string_agg(tablename || '.' || policyname, ', ') FROM pg_policies
             WHERE (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~* '\m(success_fee_percent|installments_count|payment_method|cost_per_hour|hourly_rate)\M'
                OR (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~* '\m(projects|project_timesheets|project_member_months|project_role_allocations|project_members)\.\*'), 'nenhuma'));

-- ════════════ A — US-0086: o membro, o GP e o financeiro ════════════

-- Elenco (como postgres): o projeto com lançamento do membro E de algum colega, o de lançamento mais recente.
CREATE TEMP TABLE ctr_alvo_a ON COMMIT DROP AS
WITH candidatos AS (
  SELECT p.id AS projeto, p.tenant_id, p.manager_id, e.id AS membro, e.auth_id AS membro_auth, pm.id AS vinculo,
         (SELECT max(t.work_date) FROM public.project_timesheets t WHERE t.project_member_id = pm.id) AS ultimo_lancamento
    FROM public.projects p
    JOIN public.project_members pm ON pm.project_id = p.id
    JOIN public.employees e ON e.id = pm.employee_id
   WHERE e.auth_id IS NOT NULL
     AND e.status IS DISTINCT FROM 'desligado'
     AND e.id IS DISTINCT FROM p.manager_id
     AND p.cancelled_at IS NULL AND p.portfolio_stage NOT IN ('planning', 'completed')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'financeiro:ler')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'alocacao:ler')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'projeto:gerir-qualquer')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'portfolio:ler')
     AND EXISTS (SELECT 1 FROM public.project_timesheets t WHERE t.project_member_id = pm.id)
     AND EXISTS (SELECT 1 FROM public.project_timesheets t
                   JOIN public.project_members o ON o.id = t.project_member_id
                  WHERE t.project_id = p.id AND o.employee_id <> e.id)
)
SELECT c.projeto, c.tenant_id, c.membro, c.membro_auth, c.vinculo,
       gp.auth_id AS gp_auth,
       coalesce((SELECT x.auth_id FROM public.employees x
                  WHERE x.tenant_id = c.tenant_id AND x.auth_id IS NOT NULL
                    AND x.status IS DISTINCT FROM 'desligado' AND x.id <> c.manager_id
                    AND public.has_capability(x.auth_id, c.tenant_id, 'financeiro:ler')
                  ORDER BY x.nome LIMIT 1), gp.auth_id) AS fin_auth
  FROM candidatos c
  JOIN public.employees gp ON gp.id = c.manager_id AND gp.auth_id IS NOT NULL
 ORDER BY (SELECT max(t.work_date) FROM public.project_timesheets t WHERE t.project_id = c.projeto) DESC NULLS LAST,
          c.ultimo_lancamento DESC NULLS LAST
 LIMIT 1;

SELECT set_config('ctr.a_projeto', projeto::text, true), set_config('ctr.a_tenant', tenant_id::text, true),
       set_config('ctr.a_membro', membro::text, true), set_config('ctr.a_membro_uid', membro_auth::text, true),
       set_config('ctr.a_vinculo', vinculo::text, true), set_config('ctr.a_gp_uid', gp_auth::text, true),
       set_config('ctr.a_fin_uid', fin_auth::text, true)
  FROM ctr_alvo_a;

-- O GP de X lê o financeiro e a alocação do tenant (as views pedem isso); só nesta transação.
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT a.gp_auth, a.tenant_id, c, true, 'ensaio da contração US-0086/0087 (transação desfeita)'
  FROM ctr_alvo_a a, unnest(ARRAY['financeiro:ler', 'alocacao:ler']) c
 WHERE NOT public.has_capability(a.gp_auth, a.tenant_id, c)
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = true, valid_until = NULL;

SELECT pg_temp.prova('A', 'preparo: achou membro, GP e financeiro', 'ok',
  CASE WHEN current_setting('ctr.a_membro_uid', true) > '' AND current_setting('ctr.a_gp_uid', true) > ''
            AND current_setting('ctr.a_fin_uid', true) > '' THEN 'ok' ELSE 'nenhum projeto com membro sem financeiro e lançamento de colega' END,
  (SELECT format('projeto=%s membro=%s', p.name, e.nome) FROM public.projects p, public.employees e
    WHERE p.id::text = current_setting('ctr.a_projeto', true) AND e.id::text = current_setting('ctr.a_membro', true)));

-- ---------- MEMBRO ----------
-- O dia do lançamento do ensaio: o mais recente do mês, até hoje, sem lançamento dele (dia útil
-- primeiro); o lançamento já enviado fica travado (is_locked) e a policy de UPDATE o recusa.
SELECT set_config('ctr.a_dia', coalesce((
  SELECT d::date::text FROM generate_series(date_trunc('month', current_setting('ctr.hoje')::date), current_setting('ctr.hoje')::date, interval '1 day') d
   WHERE NOT EXISTS (SELECT 1 FROM public.project_timesheets t WHERE t.project_member_id::text = current_setting('ctr.a_vinculo') AND t.work_date = d::date)
   ORDER BY extract(isodow FROM d) > 5, d DESC LIMIT 1), (current_setting('ctr.hoje')::date + 1)::text), true);

SELECT pg_temp.tenta('A membro', 'm1 próprio cost_per_hour em project_timesheets', current_setting('ctr.a_membro_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(t.cost_per_hour)::text FROM public.project_timesheets t JOIN public.project_members pm ON pm.id = t.project_member_id
     WHERE pm.employee_id = %L$q$, current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm2 próprio cost_per_hour em project_member_months', current_setting('ctr.a_membro_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(mm.cost_per_hour)::text FROM public.project_member_months mm JOIN public.project_members pm ON pm.id = mm.project_member_id
     WHERE pm.employee_id = %L$q$, current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm3 próprio cost_per_hour em project_role_allocations', current_setting('ctr.a_membro_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(cost_per_hour)::text FROM public.project_role_allocations WHERE employee_id = %L$q$, current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm4 hourly_rate em project_members', current_setting('ctr.a_membro_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(hourly_rate)::text FROM public.project_members WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A membro', 'm5 select * na própria linha de project_timesheets', current_setting('ctr.a_membro_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(*)::text FROM (SELECT t.* FROM public.project_timesheets t WHERE t.project_member_id = %L) x$q$, current_setting('ctr.a_vinculo')));
SELECT pg_temp.tenta('A membro', 'm6 view project_timesheets_com_custo vazia', current_setting('ctr.a_membro_uid')::uuid, '0',
  format($q$SELECT count(*)::text FROM public.project_timesheets_com_custo WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A membro', 'm7 view project_member_months_com_custo vazia', current_setting('ctr.a_membro_uid')::uuid, '0',
  $q$SELECT count(*)::text FROM public.project_member_months_com_custo$q$);
SELECT pg_temp.tenta('A membro', 'm8 view project_role_allocations_com_custo vazia', current_setting('ctr.a_membro_uid')::uuid, '0',
  $q$SELECT count(*)::text FROM public.project_role_allocations_com_custo$q$);
SELECT pg_temp.tenta('A membro', 'm9 view project_members_com_custo vazia', current_setting('ctr.a_membro_uid')::uuid, '0',
  $q$SELECT count(*)::text FROM public.project_members_com_custo$q$);
SELECT pg_temp.tenta('A membro', 'm10 get_member_actual_hours: linhas de colega', current_setting('ctr.a_membro_uid')::uuid, '0',
  format($q$SELECT count(*)::text FROM public.get_member_actual_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = %1$L)) g
     JOIN public.project_members pm ON pm.id = g.project_member_id WHERE pm.employee_id <> %2$L$q$, current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm11 get_member_planned_hours: linhas de colega', current_setting('ctr.a_membro_uid')::uuid, '0',
  format($q$SELECT count(*)::text FROM public.get_member_planned_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = %1$L)) g
     JOIN public.project_members pm ON pm.id = g.project_member_id WHERE pm.employee_id <> %2$L$q$, current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm12 get_project_actual_hours = só as horas dele', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT ((SELECT coalesce(sum(hours), 0) FROM public.get_project_actual_hours(ARRAY[%1$L::uuid]))
          = (SELECT coalesce(sum(t.hours), 0) FROM public.project_timesheets t WHERE t.project_id = %1$L AND t.project_member_id = %2$L))::text$q$,
         current_setting('ctr.a_projeto'), current_setting('ctr.a_vinculo')));
SELECT pg_temp.tenta('A membro', 'm13 project_hours_by_person: linhas de colega', current_setting('ctr.a_membro_uid')::uuid, '0',
  format($q$SELECT count(*)::text FROM public.project_hours_by_person(%1$L, DATE '2000-01-01', current_date)
     WHERE employee_id IS DISTINCT FROM %2$L$q$, current_setting('ctr.a_tenant'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm14 equipe_do_projeto não tem coluna de hora nem de custo', current_setting('ctr.a_membro_uid')::uuid, 'true',
  $q$SELECT (pg_get_function_result('public.equipe_do_projeto(uuid)'::regprocedure) !~* '(hour|hora|cost|custo|rate)')::text$q$);
SELECT pg_temp.tenta('A membro', 'm15 lê as próprias horas na tabela (colunas explícitas)', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (sum(t.hours) > 0)::text FROM public.project_timesheets t WHERE t.project_member_id = %L$q$, current_setting('ctr.a_vinculo')));
SELECT pg_temp.tenta('A membro', 'm16 get_member_actual_hours: as próprias', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM public.get_member_actual_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = %L))$q$,
         current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A membro', 'm17 project_hours_by_person: a própria linha', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM public.project_hours_by_person(%1$L, DATE '2000-01-01', current_date) WHERE employee_id = %2$L$q$,
         current_setting('ctr.a_tenant'), current_setting('ctr.a_membro')));
-- m21 antes de m18: o lançamento do ensaio fica (até o ROLLBACK).
SELECT pg_temp.tenta('A membro', 'm21a timesheet do colaborador: upsert num dia sem lançamento (insere), como o PostgREST', current_setting('ctr.a_membro_uid')::uuid, 'grava',
  format($q$INSERT INTO public.project_timesheets (project_id, project_member_id, work_date, hours, description)
     VALUES (%1$L, %2$L, %3$L::date, 1, 'ensaio da contração')
     ON CONFLICT (project_member_id, work_date) DO UPDATE SET project_id = EXCLUDED.project_id, project_member_id = EXCLUDED.project_member_id,
       work_date = EXCLUDED.work_date, hours = EXCLUDED.hours, description = EXCLUDED.description
     RETURNING %4$s$q$, current_setting('ctr.a_projeto'), current_setting('ctr.a_vinculo'), current_setting('ctr.a_dia'),
     current_setting('ctr.colunas_do_lancamento')), false);
SELECT pg_temp.tenta('A membro', 'm21b timesheet do colaborador: o mesmo dia de novo (o ON CONFLICT DO UPDATE confere a linha existente)', current_setting('ctr.a_membro_uid')::uuid, 'grava',
  format($q$INSERT INTO public.project_timesheets (project_id, project_member_id, work_date, hours, description)
     VALUES (%1$L, %2$L, %3$L::date, 2, 'ensaio da contração')
     ON CONFLICT (project_member_id, work_date) DO UPDATE SET project_id = EXCLUDED.project_id, project_member_id = EXCLUDED.project_member_id,
       work_date = EXCLUDED.work_date, hours = EXCLUDED.hours, description = EXCLUDED.description
     RETURNING %4$s$q$, current_setting('ctr.a_projeto'), current_setting('ctr.a_vinculo'), current_setting('ctr.a_dia'),
     current_setting('ctr.colunas_do_lancamento')));
SELECT pg_temp.prova('A membro', 'm21c o gatilho (definer) gravou o custo do lançamento do ensaio', 'true',
  (SELECT (t.cost_per_hour IS NOT NULL)::text FROM public.project_timesheets t
    WHERE t.project_member_id::text = current_setting('ctr.a_vinculo') AND t.work_date = current_setting('ctr.a_dia')::date),
  'dia ' || current_setting('ctr.a_dia') || '; cost_per_hour lido como postgres (nulo só se a pessoa não tiver custo no mês)');
SELECT pg_temp.tenta('A membro', 'm18 minhas_horas_nos_projetos: lançado total do mês', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (lancado_total > 0)::text FROM public.minhas_horas_nos_projetos(ARRAY[%L::uuid],
       extract(year FROM %2$L::date)::int, extract(month FROM %2$L::date)::int)$q$, current_setting('ctr.a_projeto'), current_setting('ctr.hoje')));
SELECT pg_temp.tenta('A membro', 'm19 equipe_do_projeto: ele e ao menos mais alguém', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (count(*) FILTER (WHERE employee_id = %2$L) = 1 AND count(*) > 1)::text FROM public.equipe_do_projeto(%1$L)$q$,
         current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm20 simular margem do projeto (não gere)', current_setting('ctr.a_membro_uid')::uuid, 'recusa P0001',
  format($q$SELECT count(*)::text FROM public.simulate_allocation_margin_impact(%L, %L, '[]'::jsonb)$q$,
         current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm22 a tela do membro: a projeção do projeto (COLUNAS_DO_PROJETO_PARA_O_MEMBRO, com cliente e GP)', current_setting('ctr.a_membro_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s, c.company_name, g.nome FROM public.projects p
     LEFT JOIN public.clients c ON c.id = p.client_id LEFT JOIN public.employees g ON g.id = p.manager_id WHERE p.id = %L) s$q$,
         current_setting('ctr.colunas_do_membro'), current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A membro', 'm23 os vínculos do projeto (COLUNAS_DO_VINCULO)', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM (SELECT %s FROM public.project_members WHERE project_id = %L) s$q$,
         current_setting('ctr.colunas_do_vinculo'), current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A membro', 'm24 as alocações dele (colunas do allocationService)', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (count(*) >= 0)::text FROM (SELECT id, project_id, employee_id, year, month, planned_hours
     FROM public.project_role_allocations WHERE employee_id = %L) s$q$, current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm25 a alocação dele: get_allocation_employee_detail (invoker, lê as 4 tabelas)', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT (count(*) >= 0)::text FROM public.get_allocation_employee_detail(%L, extract(year FROM %L::date)::int, %L, NULL, NULL, NULL)$q$,
         current_setting('ctr.a_tenant'), current_setting('ctr.hoje'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A membro', 'm26 a lista do Portfólio sem portfolio:ler (COLUNAS_SEM_VALOR, os projetos da equipe dele)', current_setting('ctr.a_membro_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s, c.company_name, g.nome FROM public.projects p
     LEFT JOIN public.clients c ON c.id = p.client_id LEFT JOIN public.employees g ON g.id = p.manager_id
     WHERE p.tenant_id = %L AND NOT p.is_internal_product AND p.id = %L) s$q$,
         current_setting('ctr.colunas_do_portfolio'), current_setting('ctr.a_tenant'), current_setting('ctr.a_projeto')));

-- ---------- GP DO PROJETO ----------
SELECT pg_temp.tenta('A GP', 'g1 custo dos lançamentos do projeto pela view', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT (count(cost_per_hour) > 0)::text FROM public.project_timesheets_com_custo WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g2 alocações com custo pela view', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM public.project_role_allocations_com_custo WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g3 vínculos com hourly_rate pela view', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM public.project_members_com_custo WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g4 horas da equipe: linhas de colega em get_member_actual_hours', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM public.get_member_actual_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = %1$L)) g
     JOIN public.project_members pm ON pm.id = g.project_member_id WHERE pm.employee_id <> %2$L$q$, current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A GP', 'g5 total do projeto = todos os lançamentos', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT ((SELECT sum(hours) FROM public.get_project_actual_hours(ARRAY[%1$L::uuid]))
          = (SELECT sum(t.hours) FROM public.project_timesheets_com_custo t WHERE t.project_id = %1$L))::text$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g6 simula margem', current_setting('ctr.a_gp_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM public.simulate_allocation_margin_impact(%L, %L, '[]'::jsonb)$q$,
         current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));
SELECT pg_temp.tenta('A GP', 'g7 coluna de custo direto na tabela (o front lê pela view)', current_setting('ctr.a_gp_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(cost_per_hour)::text FROM public.project_timesheets WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g8 KPIs da alocação do projeto: get_allocation_type_kpis (invoker, lê as 4 tabelas)', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT (count(*) >= 0)::text FROM public.get_allocation_type_kpis(%1$L, extract(year FROM %2$L::date)::int, extract(month FROM %2$L::date)::int,
       %2$L::date, %2$L::date, NULL, %3$L, NULL)$q$, current_setting('ctr.a_tenant'), current_setting('ctr.hoje'), current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g9 detalhe da alocação do membro no projeto: get_allocation_employee_detail', current_setting('ctr.a_gp_uid')::uuid, 'true',
  format($q$SELECT (count(*) >= 0)::text FROM public.get_allocation_employee_detail(%1$L, extract(year FROM %2$L::date)::int, %3$L, NULL, %4$L, NULL)$q$,
         current_setting('ctr.a_tenant'), current_setting('ctr.hoje'), current_setting('ctr.a_membro'), current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A GP', 'g10 gravar a alocação do membro (upsert do allocationService, com RETURNING)', current_setting('ctr.a_gp_uid')::uuid, 'grava',
  format($q$INSERT INTO public.project_role_allocations (tenant_id, project_id, employee_id, budget_role_id, custom_role_name, year, month, planned_hours)
     VALUES (%1$L, %2$L, %3$L, NULL, 'ensaio', extract(year FROM %4$L::date)::int, extract(month FROM %4$L::date)::int, 8)
     ON CONFLICT (employee_id, project_id, year, month) DO UPDATE SET planned_hours = EXCLUDED.planned_hours
     RETURNING id, project_id, employee_id, year, month, planned_hours$q$,
         current_setting('ctr.a_tenant'), current_setting('ctr.a_projeto'), current_setting('ctr.a_membro'), current_setting('ctr.hoje')));
SELECT pg_temp.tenta('A GP', 'g11 desalocar o membro: deallocate_project_member (invoker)', current_setting('ctr.a_gp_uid')::uuid, 'grava',
  format($q$SELECT public.deallocate_project_member(%L, %L)$q$, current_setting('ctr.a_projeto'), current_setting('ctr.a_membro')));

-- ---------- QUEM LÊ O FINANCEIRO ----------
SELECT pg_temp.tenta('A financeiro', 'f1 custo dos lançamentos do projeto pela view', current_setting('ctr.a_fin_uid')::uuid, 'true',
  format($q$SELECT (count(cost_per_hour) > 0)::text FROM public.project_timesheets_com_custo WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A financeiro', 'f2 custo dos lançamentos do tenant (análises)', current_setting('ctr.a_fin_uid')::uuid, 'true',
  $q$SELECT (count(DISTINCT project_id) > 0)::text FROM public.project_timesheets_com_custo$q$);
SELECT pg_temp.tenta('A financeiro', 'f3 vínculos com hourly_rate pela view', current_setting('ctr.a_fin_uid')::uuid, 'true',
  format($q$SELECT (count(*) > 0)::text FROM public.project_members_com_custo WHERE project_id = %L$q$, current_setting('ctr.a_projeto')));
SELECT pg_temp.tenta('A financeiro', 'f4 horas da equipe pelo relatório por pessoa', current_setting('ctr.a_fin_uid')::uuid, 'true',
  format($q$SELECT (count(DISTINCT employee_id) > 0)::text FROM public.project_hours_by_person(%L, DATE '2000-01-01', current_date)
     WHERE project_id = %L$q$, current_setting('ctr.a_tenant'), current_setting('ctr.a_projeto')));

-- ════════════ B — US-0087: as condições comerciais e a tabela "Quem pode o quê" ════════════
--   X  = projeto em andamento (não concluído nem cancelado, sem pedido de aprovação aberto)
--   GP = o gerente de X (não é super-admin); N = alocado em X que não é o GP;
--   O  = Gerente de outro projeto (edita projetos e lê o financeiro, mas não gere X);
--   A  = admin de projetos. Cada papel exatamente como na tabela: exceções só nesta transação.

CREATE TEMP TABLE ctr_elenco_b ON COMMIT DROP AS
SELECT x.id AS x_id, x.name AS x_nome, x.tenant_id,
       gp.auth_id AS gp_uid, gp.nome AS gp_nome,
       n.auth_id AS n_uid, n.nome AS n_nome,
       o.auth_id AS o_uid, o.nome AS o_nome,
       a.auth_id AS a_uid, a.nome AS a_nome
  FROM public.projects x
  JOIN public.tenants t ON t.id = x.tenant_id
  JOIN public.employees gp ON gp.id = x.manager_id AND gp.tenant_id = x.tenant_id
   AND gp.auth_id IS NOT NULL AND gp.auth_id IS DISTINCT FROM t.super_admin_user_id
 CROSS JOIN LATERAL (
   SELECT e.auth_id, e.nome FROM public.employees e
    WHERE e.tenant_id = x.tenant_id AND e.auth_id IS NOT NULL AND e.id <> gp.id
      AND e.status IS DISTINCT FROM 'desligado'
      AND e.auth_id IS DISTINCT FROM t.super_admin_user_id
      AND (EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = x.id AND pm.employee_id = e.id)
           OR EXISTS (SELECT 1 FROM public.project_role_allocations ra WHERE ra.project_id = x.id AND ra.employee_id = e.id))
    ORDER BY public.has_capability(e.auth_id, x.tenant_id, 'financeiro:ler'), e.nome
    LIMIT 1) n
 CROSS JOIN LATERAL (
   SELECT e.auth_id, e.nome FROM public.employees e
    WHERE e.tenant_id = x.tenant_id AND e.auth_id IS NOT NULL AND e.id <> gp.id AND e.auth_id <> n.auth_id
      AND e.status IS DISTINCT FROM 'desligado'
      AND e.auth_id IS DISTINCT FROM t.super_admin_user_id
    ORDER BY (public.has_capability(e.auth_id, x.tenant_id, 'projeto:editar')
              AND public.has_capability(e.auth_id, x.tenant_id, 'financeiro:ler')
              AND NOT public.has_capability(e.auth_id, x.tenant_id, 'projeto:gerir-qualquer')) DESC, e.nome
    LIMIT 1) o
 CROSS JOIN LATERAL (
   SELECT e.auth_id, e.nome FROM public.employees e
    WHERE e.tenant_id = x.tenant_id AND e.auth_id IS NOT NULL
      AND e.status IS DISTINCT FROM 'desligado'
      AND e.auth_id NOT IN (gp.auth_id, n.auth_id, o.auth_id)
      AND public.has_capability(e.auth_id, x.tenant_id, 'projeto:editar')
      AND public.has_capability(e.auth_id, x.tenant_id, 'projeto:gerir-qualquer')
      AND public.has_capability(e.auth_id, x.tenant_id, 'financeiro:ler')
      AND public.has_capability(e.auth_id, x.tenant_id, 'planejamento:aprovar-abaixo-do-orcado')
      AND public.has_capability(e.auth_id, x.tenant_id, 'configuracao:editar')
    ORDER BY (e.auth_id = t.super_admin_user_id) DESC, e.nome
    LIMIT 1) a
 WHERE x.portfolio_stage IS DISTINCT FROM 'completed'
   AND x.cancelled_at IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.project_planning_approvals pa WHERE pa.project_id = x.id AND pa.status = 'requested')
 ORDER BY public.has_capability(gp.auth_id, x.tenant_id, 'financeiro:ler') DESC,
          NOT public.has_capability(n.auth_id, x.tenant_id, 'financeiro:ler') DESC,
          x.created_at DESC
 LIMIT 1;

SELECT set_config('ctr.b_x', x_id::text, true), set_config('ctr.b_tenant', tenant_id::text, true),
       set_config('ctr.b_gp_uid', gp_uid::text, true), set_config('ctr.b_n_uid', n_uid::text, true),
       set_config('ctr.b_o_uid', o_uid::text, true), set_config('ctr.b_a_uid', a_uid::text, true)
  FROM ctr_elenco_b;

CREATE TEMP TABLE ctr_excecoes_b ON COMMIT DROP AS
SELECT q.uid, el.tenant_id, q.capacidade, q.vale
  FROM ctr_elenco_b el
 CROSS JOIN LATERAL (VALUES
   (el.gp_uid, 'projeto:editar', true), (el.gp_uid, 'financeiro:ler', true),
   (el.gp_uid, 'projeto:gerir-qualquer', false), (el.gp_uid, 'planejamento:aprovar-abaixo-do-orcado', false),
   (el.n_uid, 'financeiro:ler', false), (el.n_uid, 'projeto:editar', false), (el.n_uid, 'pessoa:editar-papel', false),
   (el.n_uid, 'portfolio:ler', false), (el.n_uid, 'projeto:gerir-qualquer', false), (el.n_uid, 'configuracao:editar', false),
   (el.o_uid, 'projeto:editar', true), (el.o_uid, 'financeiro:ler', true),
   (el.o_uid, 'projeto:gerir-qualquer', false), (el.o_uid, 'configuracao:editar', false)
 ) AS q(uid, capacidade, vale)
 WHERE public.has_capability(q.uid, el.tenant_id, q.capacidade) IS DISTINCT FROM q.vale;

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT uid, tenant_id, capacidade, vale, 'ensaio da contração US-0086/0087 (transação desfeita)' FROM ctr_excecoes_b
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = EXCLUDED.enabled, valid_until = NULL;

-- Um pedido de aprovação aberto em X, para provar quem aprova abaixo do orçado.
INSERT INTO public.project_planning_approvals (tenant_id, project_id, status, planned_result, budgeted_result)
SELECT tenant_id, x_id, 'requested', 0, 1 FROM ctr_elenco_b;

SELECT pg_temp.prova('B', 'elenco: quem e onde', 'ok',
  CASE WHEN current_setting('ctr.b_x', true) > '' THEN 'ok' ELSE 'elenco não encontrado' END,
  (SELECT format('X=%s | GP=%s | N=%s | O=%s | A=%s | exceções gravadas na transação: %s',
                 x_nome, gp_nome, n_nome, o_nome, a_nome, (SELECT count(*) FROM ctr_excecoes_b)) FROM ctr_elenco_b));

-- ---------- N: alocado em X, sem financeiro:ler ----------
SELECT pg_temp.tenta('B N (membro)', 'n1 payment_method de X na tabela', current_setting('ctr.b_n_uid')::uuid, 'recusa 42501',
  format('SELECT payment_method FROM public.projects WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n2 installments_count de X na tabela', current_setting('ctr.b_n_uid')::uuid, 'recusa 42501',
  format('SELECT installments_count::text FROM public.projects WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n3 success_fee_percent de X na tabela', current_setting('ctr.b_n_uid')::uuid, 'recusa 42501',
  format('SELECT success_fee_percent::text FROM public.projects WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n4 select * de X (o select(''*'') do PostgREST)', current_setting('ctr.b_n_uid')::uuid, 'recusa 42501',
  format('SELECT count(*)::text FROM (SELECT p.* FROM public.projects p WHERE p.id = %L) s', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n5 condições de X pela view', current_setting('ctr.b_n_uid')::uuid, '0',
  format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n6 a linha de X continua legível (nome, fase, GP)', current_setting('ctr.b_n_uid')::uuid, '1',
  format('SELECT count(*)::text FROM (SELECT name, portfolio_stage, manager_id FROM public.projects WHERE id = %L) s', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n7 a lista de colunas do front de hoje (COLUNAS_DO_PROJETO)', current_setting('ctr.b_n_uid')::uuid, '1',
  format('SELECT count(*)::text FROM (SELECT %s FROM public.projects WHERE id = %L) s', current_setting('ctr.colunas_do_projeto'), current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n8 valor do contrato de X (project_financials)', current_setting('ctr.b_n_uid')::uuid, '0',
  format('SELECT count(*)::text FROM public.project_financials WHERE project_id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n9 editar os dados de X', current_setting('ctr.b_n_uid')::uuid, '0 linhas',
  format('UPDATE public.projects SET name = name WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n10 metas do portfólio', current_setting('ctr.b_n_uid')::uuid, '0',
  format('SELECT count(*)::text FROM public.portfolio_goals WHERE tenant_id = %L', current_setting('ctr.b_tenant')));
SELECT pg_temp.tenta('B N (membro)', 'n11 planejar: criar objetivo em X', current_setting('ctr.b_n_uid')::uuid, 'recusa 42501',
  format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio da contração')$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B N (membro)', 'n12 a lista do Portfólio sem valores (COLUNAS_SEM_VALOR, com cliente e GP)', current_setting('ctr.b_n_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s, c.company_name, g.nome FROM public.projects p
     LEFT JOIN public.clients c ON c.id = p.client_id LEFT JOIN public.employees g ON g.id = p.manager_id WHERE p.id = %L) s$q$,
         current_setting('ctr.colunas_do_portfolio'), current_setting('ctr.b_x')));

-- ---------- GP de X ----------
SELECT pg_temp.tenta('B GP de X', 'g1 condições de X pela view', current_setting('ctr.b_gp_uid')::uuid, '1',
  format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g2 forma de pagamento de X pela view preenchida', current_setting('ctr.b_gp_uid')::uuid, 'true',
  format('SELECT (payment_method IS NOT NULL)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g3 payment_method direto na tabela (o front lê pela view)', current_setting('ctr.b_gp_uid')::uuid, 'recusa 42501',
  format('SELECT payment_method FROM public.projects WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g4 abrir X: COLUNAS_DO_PROJETO com o valor do contrato (getById)', current_setting('ctr.b_gp_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s, f.total_value FROM public.projects p LEFT JOIN public.project_financials f ON f.project_id = p.id
     WHERE p.id = %L) s$q$, regexp_replace(current_setting('ctr.colunas_do_projeto'), '(^|, )', '\1p.', 'g'), current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g5 gravar installments_count em X (a escrita não muda)', current_setting('ctr.b_gp_uid')::uuid, 'grava',
  format('UPDATE public.projects SET installments_count = 7 WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g6 UPDATE ... RETURNING * (o .select() do front antigo)', current_setting('ctr.b_gp_uid')::uuid, 'recusa 42501',
  format('UPDATE public.projects SET name = name WHERE id = %L RETURNING *', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g6b editar X com .select(COLUNAS_DO_PROJETO) (o front de hoje)', current_setting('ctr.b_gp_uid')::uuid, 'grava',
  format('UPDATE public.projects SET name = name WHERE id = %L RETURNING %s', current_setting('ctr.b_x'), current_setting('ctr.colunas_do_projeto')));
SELECT pg_temp.tenta('B GP de X', 'g7 planejar: criar objetivo em X', current_setting('ctr.b_gp_uid')::uuid, 'grava',
  format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio da contração')$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g8 aprovar o próprio planejamento abaixo do orçado', current_setting('ctr.b_gp_uid')::uuid, 'recusa PU001',
  format($q$UPDATE public.project_planning_approvals SET status = 'approved' WHERE project_id = %L AND status = 'requested'$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP de X', 'g9 a lista do Portfólio com valores (COLUNAS_SEM_VALOR + contrato e parcelas)', current_setting('ctr.b_gp_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s, f.total_value,
       (SELECT count(*) FROM public.project_installments i WHERE i.project_id = p.id) AS parcelas
     FROM public.projects p LEFT JOIN public.project_financials f ON f.project_id = p.id WHERE p.id = %L) s$q$,
         current_setting('ctr.colunas_do_portfolio'), current_setting('ctr.b_x')));

-- ---------- O: Gerente de outro projeto ----------
SELECT pg_temp.tenta('B O (Gerente de outro projeto)', 'o1 condições de X pela view', current_setting('ctr.b_o_uid')::uuid, '1',
  format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B O (Gerente de outro projeto)', 'o2 editar os dados de X', current_setting('ctr.b_o_uid')::uuid, '0 linhas',
  format('UPDATE public.projects SET name = name WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B O (Gerente de outro projeto)', 'o3 planejar: criar objetivo em X', current_setting('ctr.b_o_uid')::uuid, 'recusa 42501',
  format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio da contração')$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B O (Gerente de outro projeto)', 'o4 definir metas do portfólio', current_setting('ctr.b_o_uid')::uuid, 'recusa 42501',
  format('INSERT INTO public.portfolio_goals (tenant_id, year, revenue_target, gross_margin_target_percent) VALUES (%L, 2099, 1, 50)', current_setting('ctr.b_tenant')));

-- ---------- A: admin de projetos ----------
SELECT pg_temp.tenta('B A (admin)', 'a1 condições de X pela view', current_setting('ctr.b_a_uid')::uuid, '1',
  format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B A (admin)', 'a2 editar os dados de X', current_setting('ctr.b_a_uid')::uuid, 'grava',
  format('UPDATE public.projects SET name = name WHERE id = %L', current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B A (admin)', 'a3 aprovar o planejamento abaixo do orçado', current_setting('ctr.b_a_uid')::uuid, 'grava',
  format($q$UPDATE public.project_planning_approvals SET status = 'approved' WHERE project_id = %L AND status = 'requested'$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B A (admin)', 'a4 planejar: criar objetivo em X', current_setting('ctr.b_a_uid')::uuid, 'grava',
  format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio da contração')$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B A (admin)', 'a5 definir metas do portfólio', current_setting('ctr.b_a_uid')::uuid, 'grava',
  format('INSERT INTO public.portfolio_goals (tenant_id, year, revenue_target, gross_margin_target_percent) VALUES (%L, 2099, 1, 50)', current_setting('ctr.b_tenant')));

-- ---------- planejar exige financeiro:ler (20261203130500) ----------
-- Preparo, como postgres: X volta ao Planejamento e o pedido aberto do preparo é cancelado.
UPDATE public.project_planning_approvals SET status = 'cancelled' WHERE project_id::text = current_setting('ctr.b_x') AND status = 'requested';
UPDATE public.projects SET portfolio_stage = 'planning' WHERE id::text = current_setting('ctr.b_x');

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
VALUES (current_setting('ctr.b_gp_uid')::uuid, current_setting('ctr.b_tenant')::uuid, 'financeiro:ler', false, 'ensaio da contração US-0086/0087 (transação desfeita)')
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false, valid_until = NULL;
SELECT pg_temp.tenta('B GP sem financeiro:ler', 'p1 concluir o planejamento de X', current_setting('ctr.b_gp_uid')::uuid, 'recusa PU001',
  format($q$UPDATE public.projects SET portfolio_stage = 'value_delivery' WHERE id = %L$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP sem financeiro:ler', 'p2 pedir aprovação abaixo do orçado', current_setting('ctr.b_gp_uid')::uuid, 'recusa 42501',
  format($q$INSERT INTO public.project_planning_approvals (tenant_id, project_id, status, planned_result, budgeted_result) VALUES (%L, %L, 'requested', 0, 1)$q$,
         current_setting('ctr.b_tenant'), current_setting('ctr.b_x')));

UPDATE public.user_capability_overrides SET enabled = true
 WHERE user_id::text = current_setting('ctr.b_gp_uid') AND tenant_id::text = current_setting('ctr.b_tenant') AND capability = 'financeiro:ler';
SELECT pg_temp.tenta('B GP com financeiro:ler', 'p3 concluir o planejamento de X', current_setting('ctr.b_gp_uid')::uuid, 'grava',
  format($q$UPDATE public.projects SET portfolio_stage = 'value_delivery' WHERE id = %L$q$, current_setting('ctr.b_x')));
SELECT pg_temp.tenta('B GP com financeiro:ler', 'p4 pedir aprovação abaixo do orçado', current_setting('ctr.b_gp_uid')::uuid, 'grava',
  format($q$INSERT INTO public.project_planning_approvals (tenant_id, project_id, status, planned_result, budgeted_result) VALUES (%L, %L, 'requested', 0, 1)$q$,
         current_setting('ctr.b_tenant'), current_setting('ctr.b_x')));

-- ════════════ C — caminhos novos desde 03/12 (US-0093 a US-0095) ════════════

SELECT set_config('ctr.c_tenant', (
  SELECT t.id::text FROM public.tenants t
   ORDER BY (SELECT count(*) FROM public.prospects p WHERE p.tenant_id = t.id) DESC, t.id LIMIT 1), true);

-- O GP: edita projeto, lê e grava o financeiro; de preferência sem gerir qualquer projeto.
SELECT set_config('ctr.c_gp_uid', x.auth_id::text, true), set_config('ctr.c_gp', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('ctr.c_tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:editar')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer'), e.nome LIMIT 1) x;
-- O comercial: edita a Prospecção e o orçamento (perde, abaixo, o financeiro e o projeto).
SELECT set_config('ctr.c_com_uid', x.auth_id::text, true), set_config('ctr.c_com', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('ctr.c_tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text <> current_setting('ctr.c_gp')
           AND public.has_capability(e.auth_id, e.tenant_id, 'prospeccao:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'orcamento:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'orcamento:registrar-resposta')
         ORDER BY e.nome LIMIT 1) x;
-- O admin: desfaz o cancelamento.
SELECT set_config('ctr.c_adm_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('ctr.c_tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('ctr.c_gp'), current_setting('ctr.c_com'))
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:reabrir')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
         ORDER BY e.nome LIMIT 1) x;
-- O Colaborador: sem projeto:editar e sem financeiro:ler (garantido abaixo).
SELECT set_config('ctr.c_col_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('ctr.c_tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('ctr.c_gp'), current_setting('ctr.c_com'))
           AND e.auth_id::text <> current_setting('ctr.c_adm_uid')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar'),
                  public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler'), e.nome LIMIT 1) x;
SELECT set_config('ctr.c_servico', coalesce((
  SELECT s.id::text FROM public.services s LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('ctr.c_tenant') AND s.is_active AND NOT s.desativado AND coalesce(l.is_active, true)
   ORDER BY s.name, s.id LIMIT 1), ''), true);
SELECT set_config('ctr.c_cliente', (
  SELECT c.id::text FROM public.clients c WHERE c.tenant_id::text = current_setting('ctr.c_tenant') ORDER BY c.created_at LIMIT 1), true);

-- Exceções só nesta transação: o GP lê o financeiro e não gere qualquer projeto; o comercial sem
-- financeiro:editar, projeto:editar, alocacao:editar e gerir qualquer projeto (como no ensaio da
-- US-0093); o Colaborador sem projeto:editar e sem financeiro:ler.
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT q.uid::uuid, current_setting('ctr.c_tenant')::uuid, q.c, q.v, 'ensaio da contração US-0086/0087 (transação desfeita)'
  FROM (VALUES (current_setting('ctr.c_gp_uid'), 'financeiro:ler', true), (current_setting('ctr.c_gp_uid'), 'projeto:gerir-qualquer', false),
               (current_setting('ctr.c_com_uid'), 'financeiro:editar', false), (current_setting('ctr.c_com_uid'), 'projeto:editar', false),
               (current_setting('ctr.c_com_uid'), 'alocacao:editar', false), (current_setting('ctr.c_com_uid'), 'projeto:gerir-qualquer', false),
               (current_setting('ctr.c_col_uid'), 'projeto:editar', false), (current_setting('ctr.c_col_uid'), 'financeiro:ler', false),
               (current_setting('ctr.c_col_uid'), 'projeto:gerir-qualquer', false)) AS q(uid, c, v)
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = EXCLUDED.enabled, valid_until = NULL;

-- Preparo: a Oportunidade G em Proposta, com o orçamento Enviado (6.000 em 3, um papel de 40 h/mês
-- por 3 meses a 100/h); S (sem orçamento, em Planejamento, começou há 5 dias) e H (Entrega de
-- Valor, começou há 60 dias), os dois do GP.
DO $prep$
DECLARE
  v_tenant uuid := current_setting('ctr.c_tenant')::uuid;
  v_hoje date := current_setting('ctr.hoje')::date;
  v_empresa uuid;
  v_prospect uuid;
  v_orc uuid;
  v_papel uuid;
  v_id uuid;
BEGIN
  INSERT INTO public.prospect_companies (tenant_id, name) VALUES (v_tenant, 'Ensaio contração G') RETURNING id INTO v_empresa;
  INSERT INTO public.prospects (tenant_id, company_id, owner_id, stage, contact_name, service_id)
  VALUES (v_tenant, v_empresa, current_setting('ctr.c_com')::uuid, 'qualificado', NULL, nullif(current_setting('ctr.c_servico'), '')::uuid)
  RETURNING id INTO v_prospect;
  PERFORM set_config('ctr.c_g', v_prospect::text, true);
  INSERT INTO public.budgets (tenant_id, budget_number, title, start_date, prospect_id, lead_name, final_total, total_with_fees,
                              billing_type, parcelas, duration_months, commission_percent)
  VALUES (v_tenant, 'ENSAIO-CTR-G', 'Ensaio contração G', current_date, v_prospect, 'Ensaio contração', 6000, 6000, 'fixed_scope', 3, 3, 0)
  RETURNING id INTO v_orc;
  PERFORM set_config('ctr.c_g1', v_orc::text, true);
  INSERT INTO public.budget_roles (budget_id, role_name, seniority, hourly_rate)
  VALUES (v_orc, 'Dev ensaio', 'pleno', 100) RETURNING id INTO v_papel;
  INSERT INTO public.budget_role_months (budget_role_id, month_number, hours) SELECT v_papel, m, 40 FROM generate_series(1, 3) m;
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets SET status = 'sent', enviado_em = now() WHERE id = v_orc;
  PERFORM set_config('pulse.orcamento_estado', 'off', true);

  INSERT INTO public.projects (tenant_id, client_id, manager_id, name, start_date, end_date, portfolio_stage, is_billable)
  VALUES (v_tenant, current_setting('ctr.c_cliente')::uuid, current_setting('ctr.c_gp')::uuid, 'Ensaio contração S',
          v_hoje - 5, v_hoje + 180, 'planning', true)
  RETURNING id INTO v_id;
  PERFORM set_config('ctr.c_s', v_id::text, true);
  INSERT INTO public.projects (tenant_id, client_id, manager_id, name, start_date, end_date, portfolio_stage, is_billable)
  VALUES (v_tenant, current_setting('ctr.c_cliente')::uuid, current_setting('ctr.c_gp')::uuid, 'Ensaio contração H',
          v_hoje - 60, v_hoje + 180, 'value_delivery', true)
  RETURNING id INTO v_id;
  PERFORM set_config('ctr.c_h', v_id::text, true);
END
$prep$;

SELECT set_config('ctr.c_datas', (
  SELECT jsonb_agg(jsonb_build_object('vencimento', vencimento, 'emissao', emissao) ORDER BY numero)::text
    FROM public.parcelas_do_ganho(current_setting('ctr.c_g1')::uuid)), true);

SELECT pg_temp.prova('C', 'preparo: GP, comercial, admin, Colaborador, serviço, cliente; G em Proposta', 'ok',
  CASE WHEN current_setting('ctr.c_gp', true) > '' AND current_setting('ctr.c_com', true) > '' AND current_setting('ctr.c_adm_uid', true) > ''
            AND current_setting('ctr.c_col_uid', true) > '' AND current_setting('ctr.c_servico', true) > '' AND current_setting('ctr.c_cliente', true) > ''
            AND (SELECT p.stage FROM public.prospects p WHERE p.id::text = current_setting('ctr.c_g')) = 'proposta'
       THEN 'ok' ELSE 'FALTA DADO' END,
  json_build_object('gp', (SELECT nome FROM public.employees WHERE id::text = current_setting('ctr.c_gp', true)),
                    'comercial', (SELECT nome FROM public.employees WHERE id::text = current_setting('ctr.c_com', true)),
                    'parcelas', current_setting('ctr.c_datas', true))::text);

-- ---------- o Ganho cria o projeto (US-0093) ----------
SELECT pg_temp.tenta('C Ganho', 'c1 o comercial (sem projeto:editar) registra o Ganho que cria o projeto G', current_setting('ctr.c_com_uid')::uuid, 'grava',
  format($q$SELECT public.registrar_ganho_com_projeto(%L, %L::date, %L, %L::jsonb, %L, NULL, false)::text$q$,
         current_setting('ctr.c_g'), current_setting('ctr.hoje'), current_setting('ctr.c_gp'), current_setting('ctr.c_datas'), current_setting('ctr.c_g1')),
  false, 'ctr.c_proj_g');
SELECT pg_temp.tenta('C Ganho', 'c2 o GP abre G: COLUNAS_DO_PROJETO com o valor do contrato (getById)', current_setting('ctr.c_gp_uid')::uuid, '1 · true · 6000.00',
  format($q$SELECT count(*)::text || ' · ' || bool_and(s.nasceu_do_ganho)::text || ' · ' || max(s.total_value)::numeric(12,2)::text
     FROM (SELECT %s, f.total_value FROM public.projects p LEFT JOIN public.project_financials f ON f.project_id = p.id WHERE p.id = %L) s$q$,
         regexp_replace(current_setting('ctr.colunas_do_projeto'), '(^|, )', '\1p.', 'g'), nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c3 o GP lê as condições de G pela view', current_setting('ctr.c_gp_uid')::uuid, 'mensal/3',
  format($q$SELECT payment_method || '/' || installments_count FROM public.projects_condicoes_comerciais WHERE project_id = %L$q$,
         nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c4 o GP pede payment_method de G direto na tabela', current_setting('ctr.c_gp_uid')::uuid, 'recusa 42501',
  format('SELECT payment_method FROM public.projects WHERE id = %L', nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c5 o GP lê o papel herdado do orçamento (COLUNAS_DO_VINCULO)', current_setting('ctr.c_gp_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s FROM public.project_members WHERE project_id = %L) s$q$,
         current_setting('ctr.colunas_do_vinculo'), nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c6 o GP lê o custo/hora do papel pela view project_members_com_custo', current_setting('ctr.c_gp_uid')::uuid, 'true',
  format($q$SELECT (hourly_rate = 100)::text FROM public.project_members_com_custo WHERE project_id = %L$q$,
         nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c7 o Colaborador pede o custo/hora do papel de G direto na tabela', current_setting('ctr.c_col_uid')::uuid, 'recusa 42501',
  format($q$SELECT count(hourly_rate)::text FROM public.project_members WHERE project_id = %L$q$, nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c8 o comercial abre G (COLUNAS_DO_PROJETO)', current_setting('ctr.c_com_uid')::uuid, '1',
  format('SELECT count(*)::text FROM (SELECT %s FROM public.projects WHERE id = %L) s', current_setting('ctr.colunas_do_projeto'),
         nullif(current_setting('ctr.c_proj_g', true), '')));
SELECT pg_temp.tenta('C Ganho', 'c9 o GP conclui o planejamento de G (com orçamento), como o concludePlanning', current_setting('ctr.c_gp_uid')::uuid, 'grava',
  format($q$UPDATE public.projects SET portfolio_stage = 'value_delivery' WHERE id = %L$q$, nullif(current_setting('ctr.c_proj_g', true), '')));

-- ---------- linha de base do projeto sem orçamento (US-0094) ----------
SELECT pg_temp.tenta('C linha de base', 'l1 o GP conclui o planejamento de S (sem orçamento), como o concludePlanning', current_setting('ctr.c_gp_uid')::uuid, 'grava',
  format($q$UPDATE public.projects SET portfolio_stage = 'value_delivery' WHERE id = %L$q$, current_setting('ctr.c_s')), false);
SELECT pg_temp.prova('C linha de base', 'l2 S ganhou a linha de base ao concluir o planejamento', 'concluir_planejamento · value_delivery/active',
  (SELECT lb.origem || ' · ' || p.portfolio_stage || '/' || p.status FROM public.projects p
     LEFT JOIN public.project_linha_de_base lb ON lb.project_id = p.id WHERE p.id::text = current_setting('ctr.c_s')));
SELECT pg_temp.tenta('C linha de base', 'l3 o GP lê a linha de base de S (colunas do linhaDeBaseService)', current_setting('ctr.c_gp_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT project_id, receita_prevista, custo_da_equipe, custos, horas, custos_por_categoria, origem, fixada_em, fixada_por_nome
     FROM public.project_linha_de_base WHERE project_id = %L) s$q$, current_setting('ctr.c_s')));
SELECT pg_temp.tenta('C linha de base', 'l4 o GP fixa a linha de base de S de novo (fixar_linha_de_base)', current_setting('ctr.c_gp_uid')::uuid, 'recusa PU001',
  format('SELECT public.fixar_linha_de_base(%L)::text', current_setting('ctr.c_s')));

-- ---------- cancelar e desfazer (US-0095) ----------
SELECT pg_temp.tenta('C cancelar', 'x1 o GP cancela H (cancelar_projeto)', current_setting('ctr.c_gp_uid')::uuid, 'grava',
  format($q$SELECT public.cancelar_projeto(%L, %L::date, 'client_cancellation', 'ensaio da contração')$q$,
         current_setting('ctr.c_h'), current_setting('ctr.hoje')), false);
SELECT pg_temp.tenta('C cancelar', 'x2 o Colaborador lê a marca, quem cancelou e o motivo de H', current_setting('ctr.c_col_uid')::uuid, 'lê',
  format($q$SELECT CASE WHEN cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL AND cancellation_reason = 'client_cancellation'
                    THEN 'lê' ELSE 'não lê' END FROM public.projects WHERE id = %L$q$, current_setting('ctr.c_h')));
SELECT pg_temp.tenta('C cancelar', 'x3 o Colaborador abre a aba Cancelados (COLUNAS_SEM_VALOR, com cliente e GP)', current_setting('ctr.c_col_uid')::uuid, '1',
  format($q$SELECT count(*)::text FROM (SELECT %s, c.company_name, g.nome FROM public.projects p
     LEFT JOIN public.clients c ON c.id = p.client_id LEFT JOIN public.employees g ON g.id = p.manager_id
     WHERE p.id = %L AND p.cancelled_at IS NOT NULL) s$q$, current_setting('ctr.colunas_do_portfolio'), current_setting('ctr.c_h')));
SELECT pg_temp.tenta('C cancelar', 'x4 o admin desfaz o cancelamento de H (desfazer_cancelamento_do_projeto)', current_setting('ctr.c_adm_uid')::uuid, 'grava',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('ctr.c_h')), false);
SELECT pg_temp.prova('C cancelar', 'x5 H volta a Entrega de Valor, sem a marca', 'value_delivery/active/sem marca',
  (SELECT p.portfolio_stage || '/' || p.status || '/' || CASE WHEN p.cancelled_at IS NULL THEN 'sem marca' ELSE 'com marca' END
     FROM public.projects p WHERE p.id::text = current_setting('ctr.c_h')));

-- ════════════ rollback: início — 20261204110000_custo_hora_fora_do_alcance_do_membro_rollback.sql ════════════
-- Rollback de 20261204110000_custo_hora_fora_do_alcance_do_membro: `authenticated` volta a ter SELECT
-- na tabela inteira (custo incluído) nas quatro tabelas, como no padrão do Supabase. Os GRANTs por
-- coluna ficam sem efeito diante do da tabela; saem para não deixar resto. `anon` não volta: não
-- precisa ler nenhuma delas. O front da US-0086 continua funcionando (lê as views e colunas
-- explícitas). Sem BEGIN/COMMIT: quem roda envolve por fora (`psql --single-transaction`).

DO $$
DECLARE
  tabela text;
  colunas text;
BEGIN
  FOREACH tabela IN ARRAY ARRAY['project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members']
  LOOP
    SELECT string_agg(quote_ident(c.column_name), ', ')
      INTO colunas
      FROM information_schema.columns c
     WHERE c.table_schema = 'public' AND c.table_name = tabela;
    EXECUTE format('REVOKE SELECT (%s) ON public.%I FROM authenticated', colunas, tabela);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', tabela);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
-- ════════════ rollback: fim ════════════

-- ════════════ rollback: início — 20261204110500_condicoes_comerciais_fora_do_alcance_rollback.sql ════════════
-- Rollback de 20261204110500_condicoes_comerciais_fora_do_alcance: `authenticated` volta a ter
-- SELECT na tabela `projects` inteira (condições comerciais incluídas), como no padrão do Supabase.
-- Os GRANTs por coluna ficam sem efeito diante do da tabela; saem para não deixar resto (os das
-- sete colunas das US-0093/0095 também: o da tabela os cobre). `anon` não volta: não lê projeto.
-- Os comentários das três colunas voltam a nulo, como antes (conferido em produção em 04/12/2026).
-- O front da US-0087 continua funcionando (lê a view e colunas explícitas).
-- Sem BEGIN/COMMIT: quem roda envolve por fora (`psql --single-transaction`).

DO $$
DECLARE
  colunas text;
BEGIN
  SELECT string_agg(quote_ident(c.column_name), ', ')
    INTO colunas
    FROM information_schema.columns c
   WHERE c.table_schema = 'public' AND c.table_name = 'projects';
  EXECUTE format('REVOKE SELECT (%s) ON public.projects FROM authenticated', colunas);
  GRANT SELECT ON public.projects TO authenticated;
END;
$$;

COMMENT ON COLUMN public.projects.success_fee_percent IS NULL;
COMMENT ON COLUMN public.projects.installments_count IS NULL;
COMMENT ON COLUMN public.projects.payment_method IS NULL;

NOTIFY pgrst, 'reload schema';
-- ════════════ rollback: fim ════════════

SELECT pg_temp.prova('rollback', 'z1 authenticated com SELECT na tabela inteira (projects e as 4)', 't t t t t',
  (SELECT string_agg(CASE WHEN has_table_privilege('authenticated', format('public.%I', t), 'SELECT') THEN 't' ELSE 'f' END, ' ')
     FROM unnest(ARRAY['projects', 'project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members']) t));
SELECT pg_temp.prova('rollback', 'z2 anon continua sem SELECT nas 5', 'f f f f f',
  (SELECT string_agg(CASE WHEN has_any_column_privilege('anon', format('public.%I', t), 'SELECT') THEN 't' ELSE 'f' END, ' ')
     FROM unnest(ARRAY['projects', 'project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members']) t));
SELECT pg_temp.tenta('rollback', 'z3 o membro volta a ler o próprio cost_per_hour e select * do lançamento', current_setting('ctr.a_membro_uid')::uuid, 'true',
  format($q$SELECT ((SELECT count(*) FROM (SELECT t.* FROM public.project_timesheets t WHERE t.project_member_id = %1$L) x) > 0
           AND (SELECT count(t.cost_per_hour) FROM public.project_timesheets t WHERE t.project_member_id = %1$L) >= 0)::text$q$,
         current_setting('ctr.a_vinculo')));
SELECT pg_temp.tenta('rollback', 'z4 sem financeiro:ler, payment_method volta a ser legível na tabela', current_setting('ctr.b_n_uid')::uuid, 'lê',
  format($q$SELECT CASE WHEN count(*) = 1 THEN 'lê' END FROM (SELECT payment_method FROM public.projects WHERE id = %L) s$q$, current_setting('ctr.b_x')));
SELECT pg_temp.prova('rollback', 'z5 os comentários das 3 colunas voltam a nulo', 'nulos',
  CASE WHEN (SELECT count(*) FROM pg_attribute a WHERE a.attrelid = 'public.projects'::regclass
              AND a.attname IN ('success_fee_percent', 'installments_count', 'payment_method')
              AND col_description(a.attrelid, a.attnum) IS NOT NULL) = 0 THEN 'nulos' ELSE 'sobrou comentário' END);

-- ---------- resultado (único SELECT final; depois, ROLLBACK) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       bloco, prova, esperado, resultado, detalhe
  FROM ctr_ensaio ORDER BY ordem;

ROLLBACK;
