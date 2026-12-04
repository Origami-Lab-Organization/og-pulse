-- CONTRAÇÃO da US-0095, passo 2: ensaio em produção, numa transação desfeita (nada fica gravado).
--
-- Roda sobre a produção como está depois do passo 1 (última migration 20261204120000). Cola, inteiros e
-- sem `\i`, entre marcadores:
--   1. a migration 20261204130000_situacao_unica_apaga_o_status.sql;
--   2. o rollback dela (supabase/rollback/20261204130000_situacao_unica_apaga_o_status_rollback.sql).
-- As tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa em
-- `request.jwt.claims`. Os gatilhos que a RLS esconderia rodam como postgres, com a pessoa nas claims.
-- Pessoas e projetos são escolhidos por consulta. Tudo o que o ensaio cria some no ROLLBACK: os projetos
-- A, B, E, F, G e H, o projeto do Ganho, as exceções de capacidade, os lançamentos, as parcelas e os avisos.
--
-- O QUE PROVA
--   Antes do passo 2
--     t2a  busca larga: função plpgsql que lê o status do projeto, por qualquer apelido ......... nenhuma
--     t3a  controle: toda função SQL de public recompila com a coluna ainda lá ...................... todas
--          (com uma função SQL de controle, criada só na transação, que lê `projects.status` e que a
--          trava da migration não pega: plpgsql e SQL que não citam o enum só aparecem em t2a e t3)
--   O passo 2
--     t1   a trava da migration passa (nenhuma função ainda lê o status) ........................ passou
--     t3   toda função SQL de public recompila sem a coluna e sem o enum, menos a de controle .... 42703 só nela
--     s1   coluna, enum, CHECK, ponte (gatilho e função) e auxiliares antigas fora; validar_data só em
--          cancelled_at; a guarda da marca (`cancelado_guarda_a_marca`) continua ................. apagado
--   O front de hoje (main 6b3da553)
--     f1–f2  COLUNAS_DO_PROJETO e COLUNAS_DO_PROJETO_PARA_O_MEMBRO, como o Colaborador ............. lê
--     f3     a view das condições comerciais (condicoesComerciaisService), como o admin ............ lê
--     f4     o front de antes do passo 1 (com status) dá 42703: era o motivo dos dois passos
--     b1–b6  as RPCs do front (carteira, produtos internos, horas por pessoa, detalhe, resumo e KPIs da
--            alocação), como o admin, antes e depois do passo 2 ......................................... igual
--   Cancelar e desfazer pelas RPCs
--     c1–c2  o GP cancela A (data no mês anterior): marca, fase guardada, a pessoa que cancelou
--     w1–w2  carteira: o cliente de A vira "já foi cliente"; outro tenant: 42501
--     h1–h2  horas e alocação de A: o planejado na proporção dos dias e só o lançado até a data
--     u1–u5  o GP não tira a marca (UPDATE direto: gatilho; função: PU001); o admin desfaz; A volta
--   validar_data_do_cancelamento ainda dispara
--     v1–v3  data futura, data antes do início, projeto que não começou ............................ PU001
--   Concluir e reabrir; concluir o Planejamento (US-0094)
--     e1–e4  o admin conclui E e reabre
--     l1–l5  F conclui o Planejamento e fixa a linha de base; sem financeiro:ler, G recusa; B cancelado sai
--            do Planejamento sem linha de base
--   Parcelas e avisos; produtos internos; Ganho; projeto novo
--     p0–p1  a rotina de avisos roda; do cancelado só a parcela emitida avisa
--     i1     produtos internos rodam como o admin
--     g1–g2  o Ganho cria o projeto, em Planejamento
--     n1     o front cria projeto sem status
--   Rollback (colado e provado)
--     z1   a coluna volta com o valor de antes em todo projeto de produção, sem mexer no updated_at
--     z2   em todo projeto, o status é o que a fase e a marca dizem ................................ 0
--     z3   catálogo do status igual ao de antes do passo 2 (tipo, nulo, default, privilégios, enum, CHECK,
--          gatilhos, ponte e auxiliares) ................................................................ igual
--     z4   depois do rollback, o front de antes do passo 1 lê de novo, e o GP continua sem tirar a marca
--
-- COMO RODAR (produção, nada fica gravado): o script abre a transação (BEGIN) e aplica a migration dentro
-- dela. Depois faz as provas, aplica o rollback e termina num único SELECT com o resultado (`situacao`
-- ok/FALHOU). No fim, desfaz tudo.
--   npx supabase db query --linked -f supabase/tests/contracao-us-0095-passo-2.sql

BEGIN;

CREATE TEMP TABLE c95_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON c95_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE c95_ensaio_ordem_seq TO authenticated;
CREATE TEMP TABLE c95_retrato (momento text, nome text, linhas integer, assinatura text) ON COMMIT DROP;
GRANT ALL ON c95_retrato TO authenticated;

-- Tenta um comando: 'grava' ou 'recusa <SQLSTATE>' (a mensagem vai no detalhe).
CREATE FUNCTION pg_temp.tenta(p_prova text, p_esperado text, p_sql text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE p_sql;
    INSERT INTO c95_ensaio (prova, esperado, resultado) VALUES (p_prova, p_esperado, 'grava');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO c95_ensaio (prova, esperado, resultado, detalhe) VALUES (p_prova, p_esperado, 'recusa ' || SQLSTATE, SQLERRM);
  END;
END $f$;

-- Como `tenta`, mas diz se a recusa veio pela frase esperada.
CREATE FUNCTION pg_temp.tenta_frase(p_prova text, p_esperado text, p_sql text, p_trecho text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE p_sql;
    INSERT INTO c95_ensaio (prova, esperado, resultado) VALUES (p_prova, p_esperado, 'grava');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO c95_ensaio (prova, esperado, resultado, detalhe)
    VALUES (p_prova, p_esperado,
            'recusa ' || SQLSTATE || CASE WHEN SQLERRM ILIKE '%' || p_trecho || '%' THEN ': ' || p_trecho ELSE ': outra frase' END,
            SQLERRM);
  END;
END $f$;

-- Lê o primeiro valor de uma consulta (ou 'recusa <SQLSTATE>').
CREATE FUNCTION pg_temp.le(p_prova text, p_esperado text, p_sql text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE v text;
BEGIN
  BEGIN
    EXECUTE p_sql INTO v;
    INSERT INTO c95_ensaio (prova, esperado, resultado) VALUES (p_prova, p_esperado, coalesce(v, '(nulo)'));
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO c95_ensaio (prova, esperado, resultado, detalhe) VALUES (p_prova, p_esperado, 'recusa ' || SQLSTATE, SQLERRM);
  END;
END $f$;

CREATE FUNCTION pg_temp.prova(p_prova text, p_esperado text, p_resultado text, p_detalhe text DEFAULT NULL) RETURNS void
LANGUAGE sql AS $f$
  INSERT INTO c95_ensaio (prova, esperado, resultado, detalhe) VALUES (p_prova, p_esperado, coalesce(p_resultado, '(nulo)'), p_detalhe)
$f$;

-- O retrato das RPCs que o front chama, como a pessoa das claims.
CREATE FUNCTION pg_temp.retrato(p_momento text) RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  t uuid := current_setting('c95.tenant')::uuid;
  a integer := current_setting('c95.ano')::integer;
  h date := current_setting('c95.hoje')::date;
  e uuid := current_setting('c95.emp_aloc')::uuid;
BEGIN
  INSERT INTO c95_retrato SELECT p_momento, 'carteira', count(*),
    md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), ''))
    FROM public.carteira_de_clientes(t) x;
  INSERT INTO c95_retrato SELECT p_momento, 'produtos internos', count(*),
    md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), ''))
    FROM public.internal_products_overview() x;
  INSERT INTO c95_retrato SELECT p_momento, 'horas por pessoa', count(*),
    md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), ''))
    FROM public.project_hours_by_person(t, make_date(a, 1, 1), make_date(a, 12, 31)) x;
  INSERT INTO c95_retrato SELECT p_momento, 'detalhe da alocação', count(*),
    md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), ''))
    FROM public.get_allocation_employee_detail(t, a, e) x;
  INSERT INTO c95_retrato SELECT p_momento, 'resumo da alocação', count(*),
    md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), ''))
    FROM public.get_allocation_employee_month_summary(t, a) x;
  INSERT INTO c95_retrato SELECT p_momento, 'KPIs da alocação', count(*),
    md5(coalesce(string_agg(to_jsonb(x)::text, '|' ORDER BY to_jsonb(x)::text), ''))
    FROM public.get_allocation_type_kpis(t, a, extract(month FROM h)::integer, h, h) x;
END $f$;

-- Recompila toda função SQL de public (CREATE OR REPLACE com o próprio texto, desfeito na hora). O
-- validador de LANGUAGE sql analisa o corpo, então uma coluna ou um tipo que sumiu aparece aqui (plpgsql não
-- é analisado: para essas, a busca larga t2a). Devolve as que não recompilam, com o SQLSTATE.
CREATE FUNCTION pg_temp.funcoes_sql_que_nao_recompilam() RETURNS text LANGUAGE plpgsql AS $f$
DECLARE
  r record;
  v_falhas text[] := '{}';
BEGIN
  FOR r IN SELECT p.oid FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
            WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND l.lanname = 'sql' AND p.prosqlbody IS NULL
  LOOP
    BEGIN
      EXECUTE pg_get_functiondef(r.oid);
      RAISE EXCEPTION USING ERRCODE = 'C9500';
    EXCEPTION
      WHEN SQLSTATE 'C9500' THEN NULL;
      WHEN OTHERS THEN v_falhas := v_falhas || (pg_temp.p_nome(r.oid) || ' ' || SQLSTATE);
    END;
  END LOOP;
  RETURN coalesce(array_to_string(v_falhas, ' | '), '');
END $f$;
CREATE FUNCTION pg_temp.p_nome(p_oid oid) RETURNS text LANGUAGE sql AS $f$ SELECT proname::text FROM pg_proc WHERE oid = p_oid $f$;

-- O que o catálogo diz do status (para provar que o rollback devolve o estado de antes do passo 2).
CREATE FUNCTION pg_temp.catalogo_do_status() RETURNS TABLE (item text, valor text) LANGUAGE sql AS $f$
  SELECT 'coluna', (SELECT format_type(a.atttypid, a.atttypmod) || ' notnull=' || a.attnotnull || ' default=' ||
                           coalesce(pg_get_expr(d.adbin, d.adrelid), '-') || ' acl=' || coalesce(a.attacl::text, '-')
                      FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
                     WHERE a.attrelid = 'public.projects'::regclass AND a.attname = 'status' AND NOT a.attisdropped)
  UNION ALL SELECT 'enum', (SELECT string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) FROM pg_enum e
                             WHERE e.enumtypid = to_regtype('public.project_status'))
  UNION ALL SELECT 'enum acl', (SELECT coalesce(t.typacl::text, '-') FROM pg_type t WHERE t.oid = to_regtype('public.project_status'))
  UNION ALL SELECT 'check', (SELECT pg_get_constraintdef(c.oid) FROM pg_constraint c
                              WHERE c.conrelid = 'public.projects'::regclass AND c.conname = 'projects_status_segue_a_situacao')
  UNION ALL SELECT 'gatilho ' || t.tgname, pg_get_triggerdef(t.oid) FROM pg_trigger t
             WHERE t.tgrelid = 'public.projects'::regclass AND t.tgname IN ('a_status_segue_a_situacao', 'validar_data_do_cancelamento', 'cancelado_guarda_a_marca')
  UNION ALL SELECT 'função ' || p.oid::regprocedure::text,
                   md5(pg_get_functiondef(p.oid)) || ' acl=' || coalesce(p.proacl::text, '-')
              FROM pg_proc p
             WHERE p.oid IN (to_regprocedure('public.status_segue_a_situacao()'),
                             to_regprocedure('public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer)'),
                             to_regprocedure('public.lancamento_conta_no_cancelado(text, timestamptz, date)'),
                             to_regprocedure('public.cancelado_guarda_a_marca()'),
                             to_regprocedure('public.validar_data_do_cancelamento()'))
$f$;

SELECT set_config('c95.hoje', ((now() AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);
SELECT set_config('c95.ano', extract(year FROM current_setting('c95.hoje')::date)::text, true);
-- O cancelamento de A cai no mês anterior (6 dias antes do dia 1). O lançamento 4 dias antes dele conta,
-- o do dia 1 do mês corrente não.
SELECT set_config('c95.data_canc', ((date_trunc('month', current_setting('c95.hoje')::date) - interval '6 days')::date)::text, true);

-- As colunas que o front de hoje pede (`select`), sem os embeds do PostgREST.
SELECT set_config('c95.colunas_de_hoje', 'id, tenant_id, name, description, client_id, manager_id, budget_id, prospect_id, service_line,
  service_revenue_model_id, start_date, end_date, completed_date, duration_months, is_continuous,
  renewal_date, first_invoice_date, due_day, portfolio_stage, is_billable, is_internal_product,
  cost_center_id, value_book_url, nf_emission_lead_days, onedrive_drive_id, onedrive_root_item_id,
  onedrive_root_path, onedrive_linked_at, onedrive_linked_by, cancellation_reason, cancellation_notes,
  cancelled_at, cancelled_by, created_at, updated_at, nasceu_do_ganho, forma_de_receita, cnpj_de_faturamento,
  cnpj_de_faturamento_confirmado_em, cnpj_de_faturamento_confirmado_por, cancelamento_desfeito_em,
  cancelamento_desfeito_por', true);
SELECT set_config('c95.membro_de_hoje', 'id, tenant_id, name, description, start_date, end_date, duration_months, is_continuous,
  portfolio_stage, service_line, manager_id, client_id, is_billable, is_internal_product,
  cancelled_at, created_at, updated_at', true);
-- O front de antes do passo 1 pedia `status` entre `due_day` e `portfolio_stage`.
SELECT set_config('c95.colunas_antigas', replace(current_setting('c95.colunas_de_hoje'), 'due_day, portfolio_stage', 'due_day, status, portfolio_stage'), true);

-- ---------- o estado de produção antes de tudo (como postgres) ----------
CREATE TEMP TABLE c95_status ON COMMIT DROP AS SELECT p.id, p.status::text AS status, p.updated_at FROM public.projects p;
CREATE TEMP TABLE c95_catalogo ON COMMIT DROP AS SELECT * FROM pg_temp.catalogo_do_status();

-- ---------- escolhas por consulta (como postgres) ----------
SELECT set_config('c95.tenant', (
  SELECT t.id::text FROM public.tenants t
   ORDER BY (SELECT count(*) FROM public.projects p WHERE p.tenant_id = t.id) DESC, t.id LIMIT 1), true);

-- O admin: desfaz, gere qualquer projeto, lê clientes e o financeiro.
SELECT set_config('c95.adm_uid', x.auth_id::text, true), set_config('c95.adm', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('c95.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:reabrir')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'cliente:ler')
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'produto:ler') DESC, e.nome LIMIT 1) x;

-- O GP (edita projeto; abaixo perde, só na transação, o gerir qualquer projeto e o reabrir).
SELECT set_config('c95.gp_uid', x.auth_id::text, true), set_config('c95.gp', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('c95.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text <> current_setting('c95.adm')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer'), e.nome LIMIT 1) x;

-- O Colaborador: sem projeto:editar e sem financeiro:ler (garantido abaixo, só na transação).
SELECT set_config('c95.col_uid', x.auth_id::text, true), set_config('c95.col', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('c95.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('c95.adm'), current_setting('c95.gp'))
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar'),
                  public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler'), e.nome LIMIT 1) x;

-- Admin de outra conta.
SELECT set_config('c95.out_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id::text <> current_setting('c95.tenant') AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM public.employees o WHERE o.auth_id = e.auth_id AND o.tenant_id::text = current_setting('c95.tenant'))
           AND public.has_capability(e.auth_id, e.tenant_id, 'cliente:ler')
         ORDER BY e.nome LIMIT 1) x;

-- A pessoa com mais alocação no ano (para o retrato da alocação).
SELECT set_config('c95.emp_aloc', (
  SELECT a.employee_id::text FROM public.project_role_allocations a
   WHERE a.tenant_id::text = current_setting('c95.tenant') AND a.year = current_setting('c95.ano')::integer AND a.employee_id IS NOT NULL
   GROUP BY a.employee_id ORDER BY count(*) DESC, a.employee_id LIMIT 1), true);

-- Um cliente sem projeto (só A vai nele) e outro para os demais projetos do ensaio.
SELECT set_config('c95.cliente', (
  SELECT c.id::text FROM public.clients c
   WHERE c.tenant_id::text = current_setting('c95.tenant')
   ORDER BY EXISTS (SELECT 1 FROM public.projects p WHERE p.client_id = c.id), c.created_at LIMIT 1), true);
SELECT set_config('c95.cliente2', (
  SELECT c.id::text FROM public.clients c
   WHERE c.tenant_id::text = current_setting('c95.tenant') AND c.id::text <> current_setting('c95.cliente')
   ORDER BY c.created_at LIMIT 1), true);

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT current_setting('c95.gp_uid')::uuid, current_setting('c95.tenant')::uuid, c, false, 'ensaio contração US-0095 passo 2'
  FROM unnest(ARRAY['projeto:gerir-qualquer', 'projeto:reabrir']) c
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT current_setting('c95.col_uid')::uuid, current_setting('c95.tenant')::uuid, c, false, 'ensaio contração US-0095 passo 2'
  FROM unnest(ARRAY['projeto:editar', 'financeiro:ler', 'projeto:gerir-qualquer', 'projeto:reabrir']) c
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;

-- ---------- preparo (como postgres): os projetos do ensaio, GP = gp ----------
-- A: Entrega de Valor, cliente sem outro projeto, começa 50 dias antes do cancelamento. O Colaborador está
--    na equipe, com 40 h no mês do cancelamento e 40 h no corrente, um lançamento antes do cancelamento e
--    um depois.
-- B: Planejamento, começou há 10 dias.
-- E: Entrega de Valor, sem cliente (não faturável), para concluir e reabrir.
-- F e G: Planejamento, sem orçamento, começaram há 5 dias.
-- H: Entrega de Valor, para a data do cancelamento.
DO $prep$
DECLARE
  v_tenant uuid := current_setting('c95.tenant')::uuid;
  v_gp uuid := current_setting('c95.gp')::uuid;
  v_hoje date := current_setting('c95.hoje')::date;
  v_canc date := current_setting('c95.data_canc')::date;
  v_id uuid;
  v_letra text;
  v_membro uuid;
BEGIN
  FOREACH v_letra IN ARRAY ARRAY['a', 'b', 'e', 'f', 'g', 'h'] LOOP
    INSERT INTO public.projects (tenant_id, client_id, manager_id, name, start_date, end_date, portfolio_stage, is_billable, cost_center_id)
    VALUES (v_tenant,
            CASE v_letra WHEN 'a' THEN current_setting('c95.cliente')::uuid WHEN 'e' THEN NULL ELSE current_setting('c95.cliente2')::uuid END,
            v_gp, 'Ensaio contração US-0095 passo 2 ' || upper(v_letra),
            CASE v_letra WHEN 'a' THEN v_canc - 50 WHEN 'b' THEN v_hoje - 10 WHEN 'f' THEN v_hoje - 5 WHEN 'g' THEN v_hoje - 5 ELSE v_hoje - 60 END,
            v_hoje + 180,
            CASE WHEN v_letra IN ('b', 'f', 'g') THEN 'planning' ELSE 'value_delivery' END,
            v_letra <> 'e',
            -- Projeto não faturável leva centro de custo (ADR-0035).
            CASE WHEN v_letra = 'e' THEN (SELECT cc.id FROM public.cost_centers cc WHERE cc.tenant_id = v_tenant ORDER BY cc.created_at LIMIT 1) END)
    RETURNING id INTO v_id;
    PERFORM set_config('c95.' || v_letra, v_id::text, true);
  END LOOP;

  INSERT INTO public.project_members (project_id, employee_id, role) VALUES (current_setting('c95.a')::uuid, current_setting('c95.col')::uuid, 'Consultor')
  RETURNING id INTO v_membro;

  INSERT INTO public.project_role_allocations (project_id, tenant_id, employee_id, year, month, planned_hours)
  SELECT current_setting('c95.a')::uuid, v_tenant, current_setting('c95.col')::uuid, extract(year FROM m)::int, extract(month FROM m)::int, 40
    FROM (VALUES (date_trunc('month', v_canc)::date), (date_trunc('month', v_hoje)::date)) AS t(m);

  -- E: o cronograma concluído, que concluir exige.
  INSERT INTO public.project_milestones (project_id, title, start_date, end_date, status, completed_date)
  VALUES (current_setting('c95.e')::uuid, 'Entrega', v_hoje - 60, v_hoje - 1, 'completed', v_hoje - 1);

  INSERT INTO public.project_timesheets (project_id, project_member_id, work_date, hours)
  VALUES (current_setting('c95.a')::uuid, v_membro, v_canc - 4, 3),
         (current_setting('c95.a')::uuid, v_membro, date_trunc('month', v_hoje)::date, 5);
END $prep$;

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- ANTES DO PASSO 2
-- ════════════════════════════════════════════════════════════════════════════════════════════

SELECT pg_temp.prova('t2a busca larga: função plpgsql que lê o status do projeto, por qualquer apelido', 'nenhuma',
  coalesce((SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY 1)
     FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND l.lanname <> 'sql'
      AND p.proname <> 'status_segue_a_situacao'
      AND p.oid <> ALL (array_remove(ARRAY[
            to_regprocedure('public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer)')::oid,
            to_regprocedure('public.lancamento_conta_no_cancelado(text, timestamptz, date)')::oid], NULL))
      AND (pg_get_functiondef(p.oid) ~* 'project_status|status_segue_a_situacao'
           OR (pg_get_functiondef(p.oid) ~* '\mprojects\M'
               AND pg_get_functiondef(p.oid) ~* '\m(p|pr|ps|ult|proj|projeto|projects|v_projeto|v_project)\.status\M'
               -- p = parcela, não projeto: a conciliação da Conta Azul lê o status da parcela.
               AND p.proname <> 'conta_azul_receivables_reconciliation')
           OR (p.oid IN (SELECT t.tgfoid FROM pg_trigger t WHERE t.tgrelid = 'public.projects'::regclass)
               AND pg_get_functiondef(p.oid) ~* '\m(new|old)\.status\M'))), 'nenhuma'));

-- A função de controle: SQL, lê a coluna sem citar o enum (a trava não pega; a recompilação pega).
CREATE FUNCTION public.c95_controle_le_status() RETURNS text LANGUAGE sql AS $f$ SELECT status::text FROM public.projects LIMIT 1 $f$;

SELECT pg_temp.prova('t3a controle: toda função SQL de public recompila com a coluna ainda lá', 'todas',
  coalesce(nullif(pg_temp.funcoes_sql_que_nao_recompilam(), ''), 'todas'),
  (SELECT count(*) || ' funções SQL recompiladas' FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND l.lanname = 'sql' AND p.prosqlbody IS NULL));

-- Retrato ANTES do passo 2 (como o admin).
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.retrato('antes');
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

-- ════════════ migration: início — 20261204130000_situacao_unica_apaga_o_status.sql ════════════
-- CONTRAÇÃO da US-0095, passo 2 de 2: apaga `projects.status`, o enum `project_status`, o CHECK e a ponte.
--
-- Pré-condições, todas conferidas em 04/12/2026:
--   1. O passo 1 (20261204120000_situacao_unica_sem_ler_o_status.sql, PR #192) e o front que não pede
--      `status` estão em produção. O front de antes do passo 1 pedia `status` em todo select de
--      `projects` e receberia 42703.
--   2. As Edge Functions `empresas-receita` (lia `status`) e `seed-demo-tenant` (gravava) foram
--      republicadas do main do passo 1. Elas são publicadas à parte, não pelo build.
--   3. Os MCPs instalados nas máquinas, inclusive as versões anteriores ao passo 1, não leem
--      `projects.status`.
-- Ensaio em produção sem gravar nada: supabase/tests/contracao-us-0095-passo-2.sql.
-- Rollback: supabase/rollback/20261204130000_situacao_unica_apaga_o_status_rollback.sql.
--
-- O QUE SAI
--   - o gatilho `a_status_segue_a_situacao` e `status_segue_a_situacao()` (a proteção da marca já está em
--     `cancelado_guarda_a_marca` desde o passo 1);
--   - o CHECK `projects_status_segue_a_situacao`, a coluna `projects.status` (e o GRANT de leitura dela) e o
--     enum `project_status` (com o Pausado);
--   - `fracao_do_mes_ate_o_cancelamento(text, ...)` e `lancamento_conta_no_cancelado(text, ...)`, as versões
--     com o status, sem chamador desde o passo 1.
-- O gatilho `validar_data_do_cancelamento` passa a disparar só em `UPDATE OF cancelled_at` (a coluna sai da
-- lista; a lista prende a coluna e o DROP COLUMN seria recusado).
--
-- DADO. A coluna não guarda nada próprio: desde a US-0095 o CHECK obriga o status a ser o que a fase e a marca
-- dizem. O rollback recria a coluna e a preenche a partir da fase e da marca — o mesmo valor de antes.

-- 0. Trava: nenhuma função ainda lê o status do projeto (a não ser a ponte e as auxiliares que saem aqui).
--    Chamada dentro de função só falha em runtime (ai-review-checklist): melhor parar o deploy aqui.
DO $$
DECLARE
  v_quem text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY 1) INTO v_quem
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
     AND p.proname <> 'status_segue_a_situacao'
     AND p.oid <> ALL (array_remove(ARRAY[
           to_regprocedure('public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer)')::oid,
           to_regprocedure('public.lancamento_conta_no_cancelado(text, timestamptz, date)')::oid], NULL))
     AND (pg_get_functiondef(p.oid) ~* 'project_status|status_segue_a_situacao'
          OR pg_get_functiondef(p.oid) ~* '(fracao_do_mes_ate_o_cancelamento|lancamento_conta_no_cancelado)\(\s*[a-z_]*\.?status'
          OR (p.oid IN (SELECT t.tgfoid FROM pg_trigger t WHERE t.tgrelid = 'public.projects'::regclass)
              AND pg_get_functiondef(p.oid) ~* '\m(new|old)\.status\M'));
  IF v_quem IS NOT NULL THEN
    RAISE EXCEPTION 'Ainda leem o status do projeto: %', v_quem;
  END IF;
END;
$$;

-- 1. A ponte.
DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public.projects;
DROP FUNCTION IF EXISTS public.status_segue_a_situacao();

-- 2. A data do cancelamento confere quando a marca entra ou muda (a função não muda).
DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.cancelled_at IS NOT NULL)
EXECUTE FUNCTION public.validar_data_do_cancelamento();

-- 3. O CHECK, a coluna e o enum.
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_segue_a_situacao;
ALTER TABLE public.projects DROP COLUMN IF EXISTS status;
DROP TYPE IF EXISTS public.project_status;

-- 4. As auxiliares com o status.
DROP FUNCTION IF EXISTS public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer);
DROP FUNCTION IF EXISTS public.lancamento_conta_no_cancelado(text, timestamptz, date);

-- O PostgREST relê o schema (a coluna e as assinaturas sumiram).
NOTIFY pgrst, 'reload schema';
-- ════════════ migration: fim ════════════

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS DO PASSO 2
-- ════════════════════════════════════════════════════════════════════════════════════════════

-- Se a trava tivesse recusado, a transação teria parado na migration e este SELECT não rodaria.
SELECT pg_temp.prova('t1 a trava da migration passou (nenhuma função ainda lê o status)', 'passou', 'passou');

SELECT pg_temp.prova('t3 toda função SQL de public recompila sem a coluna e sem o enum, menos a de controle', 'c95_controle_le_status 42703',
  coalesce(nullif(pg_temp.funcoes_sql_que_nao_recompilam(), ''), 'todas'),
  (SELECT count(*) || ' funções SQL recompiladas' FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
    WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND l.lanname = 'sql' AND p.prosqlbody IS NULL));
DROP FUNCTION public.c95_controle_le_status();

SELECT pg_temp.prova('s1 coluna, enum, CHECK, ponte e auxiliares antigas fora; validar_data só em cancelled_at; a guarda da marca fica', 'apagado',
  CASE WHEN NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.projects'::regclass AND attname = 'status' AND NOT attisdropped)
            AND to_regtype('public.project_status') IS NULL
            AND to_regproc('public.status_segue_a_situacao') IS NULL
            AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.projects'::regclass AND tgname = 'a_status_segue_a_situacao')
            AND NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_status_segue_a_situacao')
            AND to_regprocedure('public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer)') IS NULL
            AND to_regprocedure('public.lancamento_conta_no_cancelado(text, timestamptz, date)') IS NULL
            AND to_regprocedure('public.fracao_do_mes_ate_o_cancelamento(timestamptz, integer, integer)') IS NOT NULL
            AND to_regprocedure('public.lancamento_conta_no_cancelado(timestamptz, date)') IS NOT NULL
            AND pg_get_triggerdef((SELECT oid FROM pg_trigger WHERE tgrelid = 'public.projects'::regclass AND tgname = 'validar_data_do_cancelamento'))
                LIKE '%BEFORE INSERT OR UPDATE OF cancelled_at ON public.projects%WHEN ((new.cancelled_at IS NOT NULL))%'
            AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.projects'::regclass AND tgname = 'cancelado_guarda_a_marca' AND tgenabled = 'O')
       THEN 'apagado' ELSE 'sobrou' END,
  (SELECT string_agg(item || '=' || coalesce(valor, '∅'), ' · ' ORDER BY item) FROM pg_temp.catalogo_do_status()));

-- ---------- o front de hoje ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.col_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.le('f1 COLUNAS_DO_PROJETO de hoje, como o Colaborador', 'lê',
  format('SELECT CASE WHEN count(*) > 0 THEN %L END FROM (SELECT %s FROM public.projects) s', 'lê', current_setting('c95.colunas_de_hoje')));
SELECT pg_temp.le('f2 COLUNAS_DO_PROJETO_PARA_O_MEMBRO de hoje, como o Colaborador', 'lê',
  format('SELECT CASE WHEN count(*) > 0 THEN %L END FROM (SELECT %s FROM public.projects) s', 'lê', current_setting('c95.membro_de_hoje')));
SELECT pg_temp.le('f4 o front de antes do passo 1 (com status) quebra: por isso dois passos', 'recusa 42703',
  format('SELECT CASE WHEN count(*) > 0 THEN %L END FROM (SELECT %s FROM public.projects) s', 'lê', current_setting('c95.colunas_antigas')));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.le('f3 condições comerciais (projects_condicoes_comerciais), como o admin', 'lê',
  $q$SELECT CASE WHEN count(*) > 0 THEN 'lê' END FROM (SELECT project_id, payment_method, installments_count, success_fee_percent FROM public.projects_condicoes_comerciais) s$q$);
SELECT pg_temp.retrato('depois');
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

SELECT pg_temp.prova('b' || row_number() OVER (ORDER BY a.nome) || ' ' || a.nome || ' (como o admin): antes = depois do passo 2', 'igual',
       CASE WHEN a.assinatura = d.assinatura AND a.linhas = d.linhas THEN 'igual' ELSE 'diferente' END,
       a.linhas || ' linhas')
  FROM c95_retrato a JOIN c95_retrato d ON d.nome = a.nome AND d.momento = 'depois'
 WHERE a.momento = 'antes';

-- ---------- cancelar A (o GP, pela RPC) ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('c1 o GP cancela A pela RPC, com a data no mês anterior', 'grava',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, %L)', current_setting('c95.a'), current_setting('c95.data_canc'),
         'client_cancellation', 'ensaio'));
RESET ROLE;
SELECT pg_temp.prova('c2 A: marca na data, fase guardada, a pessoa que cancelou', 'conferido',
  (SELECT CASE WHEN (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date = current_setting('c95.data_canc')::date
                AND p.portfolio_stage = 'value_delivery' AND p.cancelled_by::text = current_setting('c95.gp')
               THEN 'conferido' ELSE 'diferente' END
     FROM public.projects p WHERE p.id = current_setting('c95.a')::uuid),
  (SELECT concat_ws(' · ', p.portfolio_stage, p.cancelled_at, p.cancelled_by) FROM public.projects p WHERE p.id = current_setting('c95.a')::uuid));

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.le('w1 carteira: o cliente de A vira "já foi cliente", pela fase e pela marca', 'ja_foi_cliente/value_delivery/true',
  format('SELECT c.relacao || %L || c.projeto_fase || %L || c.projeto_cancelado FROM public.carteira_de_clientes(%L) c WHERE c.client_id = %L',
         '/', '/', current_setting('c95.tenant'), current_setting('c95.cliente')));
-- O planejado: 40 h no mês do cancelamento, na proporção dos dias; o do mês corrente, zerado pelo cancelamento.
SELECT pg_temp.le('h1 horas por pessoa de A: o planejado até o cancelamento e só o lançado até a data', 'conta até a data',
  format($q$SELECT CASE WHEN round(sum(x.planned_hours), 2) = round(40 * extract(day FROM %2$L::date) / extract(day FROM (date_trunc('month', %2$L::date) + interval '1 month - 1 day')), 2)
                         AND sum(x.logged_hours) = 3 THEN 'conta até a data'
                         ELSE round(sum(x.planned_hours), 2) || ' / ' || sum(x.logged_hours) END
              FROM public.project_hours_by_person(%1$L, date_trunc('month', %2$L::date)::date, %3$L::date) x WHERE x.project_id = %4$L$q$,
         current_setting('c95.tenant'), current_setting('c95.data_canc'), current_setting('c95.hoje'), current_setting('c95.a')));
SELECT pg_temp.le('h2 detalhe da alocação do Colaborador em A: o mesmo corte', 'conta até a data',
  format($q$SELECT CASE WHEN round(sum(x.planned_hours), 2) = round(40 * extract(day FROM %2$L::date) / extract(day FROM (date_trunc('month', %2$L::date) + interval '1 month - 1 day')), 2)
                         AND sum(x.actual_hours) = 3 THEN 'conta até a data'
                         ELSE round(sum(x.planned_hours), 2) || ' / ' || sum(x.actual_hours) END
              FROM public.get_allocation_employee_detail(%1$L, extract(year FROM %2$L::date)::int, %3$L, NULL, %4$L) x
             WHERE x.project_id = %4$L$q$,
         current_setting('c95.tenant'), current_setting('c95.data_canc'), current_setting('c95.col'), current_setting('c95.a')));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.out_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('w2 carteira de outro tenant', 'recusa 42501',
  format('SELECT count(*) FROM public.carteira_de_clientes(%L)', current_setting('c95.tenant')));
RESET ROLE;

-- ---------- desfazer: só o admin (o gatilho guarda a marca) ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta_frase('u1 o GP tira a marca de A por UPDATE direto (gatilho cancelado_guarda_a_marca)', 'recusa PU001: Só o admin desfaz',
  format('UPDATE public.projects SET cancelled_at = NULL WHERE id = %L', current_setting('c95.a')), 'Só o admin desfaz');
SELECT pg_temp.tenta('u2 o GP desfaz pela RPC', 'recusa PU001',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('c95.a')));
RESET ROLE;
SELECT pg_temp.prova('u3 A continua cancelado depois das recusas', 'com marca',
  (SELECT CASE WHEN p.cancelled_at IS NULL THEN 'sem marca' ELSE 'com marca' END FROM public.projects p WHERE p.id = current_setting('c95.a')::uuid));

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('u4 o admin desfaz A pela RPC', 'grava',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('c95.a')));
RESET ROLE;
SELECT pg_temp.prova('u5 A volta a Entrega de Valor, sem a marca, com quem desfez', 'conferido',
  (SELECT CASE WHEN p.cancelled_at IS NULL AND p.cancelled_by IS NULL AND p.portfolio_stage = 'value_delivery'
                AND p.cancelamento_desfeito_por::text = current_setting('c95.adm') THEN 'conferido' ELSE 'diferente' END
     FROM public.projects p WHERE p.id = current_setting('c95.a')::uuid));

-- ---------- validar_data_do_cancelamento ainda dispara (UPDATE direto e INSERT, como o admin) ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta_frase('v1 H marcado com data futura (UPDATE direto)', 'recusa PU001: não pode ser futura',
  format('UPDATE public.projects SET cancelled_at = now() + interval %L WHERE id = %L', '3 days', current_setting('c95.h')), 'não pode ser futura');
SELECT pg_temp.tenta_frase('v2 H marcado antes do início (UPDATE direto)', 'recusa PU001: anterior ao início',
  format('UPDATE public.projects SET cancelled_at = (start_date - 1)::timestamptz WHERE id = %L', current_setting('c95.h')), 'anterior ao início');
SELECT pg_temp.tenta_frase('v3 projeto que não começou nasce cancelado (INSERT)', 'recusa PU001: ainda não começou',
  format('INSERT INTO public.projects (tenant_id, client_id, manager_id, name, start_date, end_date, is_billable, cancelled_at) VALUES (%L, %L, %L, %L, %L::date + 10, %L::date + 90, true, now())',
         current_setting('c95.tenant'), current_setting('c95.cliente2'), current_setting('c95.gp'), 'Ensaio contração US-0095 passo 2 futuro',
         current_setting('c95.hoje'), current_setting('c95.hoje')), 'ainda não começou');
RESET ROLE;

-- ---------- concluir e reabrir E (o admin) ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('e1 o admin conclui E', 'grava',
  format('SELECT public.concluir_projeto(%L, %L::date)', current_setting('c95.e'), current_setting('c95.hoje')));
RESET ROLE;
SELECT pg_temp.prova('e2 E: Concluído, com a data', 'completed/data',
  (SELECT p.portfolio_stage || '/' || CASE WHEN p.completed_date = current_setting('c95.hoje')::date THEN 'data' ELSE coalesce(p.completed_date::text, 'nula') END
     FROM public.projects p WHERE p.id = current_setting('c95.e')::uuid));
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('e3 o admin reabre E', 'grava', format('SELECT public.reabrir_projeto(%L)', current_setting('c95.e')));
RESET ROLE;
SELECT pg_temp.prova('e4 E: Encerramento, sem a data', 'results_presentation/nula',
  (SELECT p.portfolio_stage || '/' || coalesce(p.completed_date::text, 'nula') FROM public.projects p WHERE p.id = current_setting('c95.e')::uuid));

-- ---------- concluir o Planejamento (US-0094) ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('l1 o admin conclui o Planejamento de F (sem orçamento)', 'grava',
  format('UPDATE public.projects SET portfolio_stage = %L WHERE id = %L', 'value_delivery', current_setting('c95.f')));
SELECT pg_temp.tenta('l4a o admin cancela B, em Planejamento, pela RPC', 'grava',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('c95.b'), current_setting('c95.hoje'), 'scope_change'));
RESET ROLE;
SELECT pg_temp.prova('l2 F: a linha de base fixada ao concluir o Planejamento', 'concluir_planejamento',
  (SELECT lb.origem FROM public.projects p LEFT JOIN public.project_linha_de_base lb ON lb.project_id = p.id
    WHERE p.id = current_setting('c95.f')::uuid));
-- Sem financeiro:ler (o Colaborador; como postgres, para provar o gatilho e não a RLS).
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.col_uid'), 'role', 'authenticated')::text, true);
SELECT pg_temp.tenta_frase('l3 sem financeiro:ler, G conclui o Planejamento', 'recusa PU001: lê o financeiro',
  format('UPDATE public.projects SET portfolio_stage = %L WHERE id = %L', 'value_delivery', current_setting('c95.g')), 'lê o financeiro');
SELECT pg_temp.tenta('l4 sem financeiro:ler, B (cancelado pela marca) sai do Planejamento', 'grava',
  format('UPDATE public.projects SET portfolio_stage = %L WHERE id = %L', 'value_delivery', current_setting('c95.b')));
SELECT pg_temp.prova('l5 B, cancelado, não ganha linha de base', '0',
  (SELECT count(*)::text FROM public.project_linha_de_base lb WHERE lb.project_id = current_setting('c95.b')::uuid));
SELECT set_config('request.jwt.claims', '', true);

-- ---------- parcelas e avisos (a rotina, como postgres) ----------
INSERT INTO public.project_installments (project_id, installment_number, due_date, value, status, invoice_date)
VALUES (current_setting('c95.b')::uuid, 1, current_setting('c95.hoje')::date + 30, 1000, 'pending', current_setting('c95.hoje')::date),
       (current_setting('c95.b')::uuid, 2, current_setting('c95.hoje')::date + 30, 1000, 'invoiced', current_setting('c95.hoje')::date),
       (current_setting('c95.f')::uuid, 1, current_setting('c95.hoje')::date + 30, 1000, 'pending', current_setting('c95.hoje')::date);
SELECT pg_temp.tenta('p0 a rotina de avisos de NF roda sem a coluna', 'grava',
  format('SELECT public.avisar_parcelas_da_conta(%L, %L, %L::date, %L)', current_setting('c95.tenant'), 'nf_a_emitir', current_setting('c95.hoje'), 'America/Sao_Paulo'));
SELECT pg_temp.prova('p1 do cancelado (B) só a parcela emitida avisa; do em andamento (F), a pendente', 'só a emitida do cancelado',
  (SELECT CASE WHEN bp = 0 AND be > 0 AND be = fp THEN 'só a emitida do cancelado' ELSE format('B pendente %s · B emitida %s · F pendente %s', bp, be, fp) END
     FROM (SELECT count(*) FILTER (WHERE i.project_id = current_setting('c95.b')::uuid AND i.installment_number = 1) AS bp,
                  count(*) FILTER (WHERE i.project_id = current_setting('c95.b')::uuid AND i.installment_number = 2) AS be,
                  count(*) FILTER (WHERE i.project_id = current_setting('c95.f')::uuid) AS fp
             FROM public.notifications n JOIN public.project_installments i ON i.id = n.reference_id
            WHERE i.project_id IN (current_setting('c95.b')::uuid, current_setting('c95.f')::uuid)) x));

-- ---------- produtos internos; Ganho; projeto novo ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.le('i1 produtos internos rodam (como o admin)', 'rodam',
  $q$SELECT CASE WHEN count(*) >= 0 THEN 'rodam' END FROM public.internal_products_overview() x$q$);
SELECT pg_temp.tenta('n1 o front cria projeto sem status (como o admin)', 'grava',
  format('INSERT INTO public.projects (tenant_id, client_id, manager_id, name, start_date, end_date, is_billable) VALUES (%L, %L, %L, %L, %L::date, %L::date + 90, true)',
         current_setting('c95.tenant'), current_setting('c95.cliente2'), current_setting('c95.gp'), 'Ensaio contração US-0095 passo 2 novo',
         current_setting('c95.hoje'), current_setting('c95.hoje')));
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

-- O Ganho (a auxiliar, como postgres).
SELECT pg_temp.le('g1 o Ganho cria o projeto (_ganho_insere_projeto) sem a coluna status', 'grava',
  format($q$SELECT CASE WHEN public._ganho_insere_projeto(pr, b, %L, %L, NULL, false, '[]'::jsonb) IS NOT NULL THEN 'grava' END
              FROM public.prospects pr JOIN public.budgets b ON b.prospect_id = pr.id
             WHERE pr.tenant_id = %L AND NOT EXISTS (SELECT 1 FROM public.project_contrato pc WHERE pc.budget_id = b.id)
             ORDER BY b.created_at LIMIT 1$q$,
         current_setting('c95.cliente2'), current_setting('c95.gp'), current_setting('c95.tenant')));
SELECT pg_temp.prova('g2 o projeto do Ganho nasce em Planejamento, sem a marca', 'planning/sem marca',
  (SELECT p.portfolio_stage || '/' || CASE WHEN p.cancelled_at IS NULL THEN 'sem marca' ELSE 'com marca' END FROM public.projects p
    WHERE p.tenant_id = current_setting('c95.tenant')::uuid AND p.nasceu_do_ganho ORDER BY p.created_at DESC, p.id LIMIT 1));

-- ════════════ rollback: início — 20261204130000_situacao_unica_apaga_o_status_rollback.sql ════════════
-- Rollback de 20261204130000_situacao_unica_apaga_o_status.sql (passo 2 da contração da US-0095).
--
-- Sem BEGIN/COMMIT próprio: rode com `psql --single-transaction` (ai-review-checklist).
--
-- DADO. DROP COLUMN não se desfaz com os dados de antes; aqui a coluna é recriada e PREENCHIDA A PARTIR DA
-- FASE E DA MARCA (cancelled_at), a mesma regra do CHECK que valia desde a US-0095 — então o valor volta a
-- ser exatamente o de antes do DROP. O preenchimento vai pelo `ALTER COLUMN ... TYPE ... USING`, que
-- reescreve a tabela sem disparar gatilho nenhum (um UPDATE mexeria no `updated_at` de todos os projetos).
-- Volta ao estado do passo 1 (20261204120000): a ponte só calculando o status e a proteção da marca no
-- gatilho próprio `cancelado_guarda_a_marca`, que o passo 2 não mexe.

-- 1. O enum (com o Pausado, como era) e a coluna, preenchida pela fase e pela marca.
CREATE TYPE public.project_status AS ENUM ('planning', 'active', 'paused', 'completed', 'cancelled');

ALTER TABLE public.projects ADD COLUMN status public.project_status NOT NULL DEFAULT 'planning';
ALTER TABLE public.projects ALTER COLUMN status DROP DEFAULT;
ALTER TABLE public.projects ALTER COLUMN status TYPE public.project_status USING (CASE
    WHEN cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN portfolio_stage = 'planning' THEN 'planning'
    WHEN portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status;
ALTER TABLE public.projects ALTER COLUMN status SET DEFAULT 'planning';

-- `projects` dá SELECT por coluna desde a US-0087 (ADR-0059).
GRANT SELECT (status) ON public.projects TO authenticated;

ALTER TABLE public.projects ADD CONSTRAINT projects_status_segue_a_situacao CHECK (
  status = (CASE
    WHEN cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN portfolio_stage = 'planning' THEN 'planning'
    WHEN portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status);

-- 2. A ponte (versão do passo 1).
CREATE OR REPLACE FUNCTION public.status_segue_a_situacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Front de antes da US-0095: "Marcar como cancelado" gravava status `cancelled` e a fase Concluído. Vira a
  -- marca, e a fase em que o projeto estava fica.
  IF TG_OP = 'UPDATE' AND NEW.status = 'cancelled' AND OLD.cancelled_at IS NULL THEN
    NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
    NEW.portfolio_stage := OLD.portfolio_stage;
  ELSIF TG_OP = 'INSERT' AND NEW.status = 'cancelled' THEN
    NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
  END IF;

  NEW.status := (CASE
    WHEN NEW.cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN NEW.portfolio_stage = 'planning' THEN 'planning'
    WHEN NEW.portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.status_segue_a_situacao() IS
  'US-0095: o status é calculado da fase e da marca Cancelado; ninguém o lê. Sai no passo 2 da contração, com a coluna.';

REVOKE ALL ON FUNCTION public.status_segue_a_situacao() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public.projects;
CREATE TRIGGER a_status_segue_a_situacao
BEFORE INSERT OR UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.status_segue_a_situacao();

-- 3. A data do cancelamento volta a disparar também em UPDATE OF status.
DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF status, cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.cancelled_at IS NOT NULL)
EXECUTE FUNCTION public.validar_data_do_cancelamento();

-- 4. As auxiliares com o status (texto de produção de 04/12/2026, sem chamador).
CREATE OR REPLACE FUNCTION public.fracao_do_mes_ate_o_cancelamento(p_status text, p_cancelled_at timestamp with time zone, p_ano integer, p_mes integer)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN p_status IS DISTINCT FROM 'cancelled' THEN 1::numeric
    -- Cancelado sem data (legado): nada mais vai acontecer.
    WHEN p_cancelled_at IS NULL THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) > (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) < date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 1::numeric
    ELSE extract(day FROM p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::numeric
       / extract(day FROM date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo') + interval '1 month - 1 day')::numeric
  END
$function$;

REVOKE ALL ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lancamento_conta_no_cancelado(p_status text, p_cancelled_at timestamp with time zone, p_data date)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT p_status IS DISTINCT FROM 'cancelled'
      OR p_cancelled_at IS NULL
      OR p_data IS NULL
      OR p_data <= (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date
$function$;

REVOKE ALL ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
-- ════════════ rollback: fim ════════════

SELECT pg_temp.prova('z1 rollback: a coluna volta com o valor de antes em todo projeto de produção, sem mexer no updated_at', '0',
  (SELECT count(*)::text FROM c95_status s LEFT JOIN public.projects p ON p.id = s.id
    WHERE p.id IS NULL OR p.status::text IS DISTINCT FROM s.status OR p.updated_at IS DISTINCT FROM s.updated_at),
  (SELECT count(*) || ' projetos conferidos (' || string_agg(DISTINCT status, ', ') || ')' FROM c95_status));
SELECT pg_temp.prova('z2 em todo projeto (com os do ensaio), o status é o que a fase e a marca dizem', '0',
  (SELECT count(*)::text FROM public.projects p
    WHERE p.status::text <> CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN p.portfolio_stage = 'planning' THEN 'planning'
                                 WHEN p.portfolio_stage = 'completed' THEN 'completed' ELSE 'active' END),
  (SELECT count(*) || ' projetos' FROM public.projects));
SELECT pg_temp.prova('z3 catálogo do status igual ao de antes do passo 2', 'igual',
  coalesce((SELECT 'diferente: ' || string_agg(coalesce(a.item, d.item) || ' [antes ' || coalesce(a.valor, '∅') || ' | depois ' || coalesce(d.valor, '∅') || ']', ' · ')
              FROM c95_catalogo a FULL JOIN pg_temp.catalogo_do_status() d ON d.item = a.item
             WHERE a.valor IS DISTINCT FROM d.valor), 'igual'),
  (SELECT count(*) || ' itens' FROM c95_catalogo));

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.col_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.le('z4a depois do rollback, o front de antes do passo 1 (com status) lê de novo', 'lê',
  format('SELECT CASE WHEN count(*) > 0 THEN %L END FROM (SELECT %s FROM public.projects) s', 'lê', current_setting('c95.colunas_antigas')));
SELECT pg_temp.le('z4b depois do rollback, o front de hoje lê', 'lê',
  format('SELECT CASE WHEN count(*) > 0 THEN %L END FROM (SELECT %s FROM public.projects) s', 'lê', current_setting('c95.colunas_de_hoje')));
RESET ROLE;
-- B continua cancelado (desde l4a).
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('c95.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta_frase('z4c depois do rollback, o GP continua sem tirar a marca de B', 'recusa PU001: Só o admin desfaz',
  format('UPDATE public.projects SET cancelled_at = NULL WHERE id = %L', current_setting('c95.b')), 'Só o admin desfaz');
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

-- ---------- resultado (único SELECT final; depois, ROLLBACK) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM c95_ensaio ORDER BY ordem;

ROLLBACK;
