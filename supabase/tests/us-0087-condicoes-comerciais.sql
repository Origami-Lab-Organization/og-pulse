-- US-0087 — ensaio em produção das condições comerciais do projeto e da tabela "Quem pode o quê",
-- numa transação desfeita (nada fica gravado).
--
-- O QUE PROVA, com as três migrations da US-0087 coladas abaixo e aplicadas dentro da transação
-- (pessoas e projeto escolhidos por consulta, sem id fixo; as tentativas rodam pelo papel
-- `authenticated`, como pelo PostgREST):
--   X  = projeto em andamento (não concluído nem cancelado, sem pedido de aprovação aberto)
--   GP = o gerente de X (não é super-admin)
--   N  = pessoa alocada em X que não é o GP (o "membro da equipe")
--   O  = Gerente de outro projeto: edita projetos e lê o financeiro, mas não gere X
--   A  = admin de projetos (gerir qualquer projeto, aprovar abaixo do orçado, configurações)
--   Para cada papel ficar exatamente como o da tabela, o preparo grava exceções em
--   `user_capability_overrides` dentro da transação (a linha "elenco" diz quantas).
--
--   catálogo  c1-c4  authenticated sem SELECT nas 3 colunas e na tabela inteira; com SELECT nas
--                    demais e UPDATE na tabela; nenhuma função invoker, view invoker ou policy
--                    lê as 3 colunas
--   N  n1-n4   payment_method, installments_count, success_fee_percent e p.* ......... 42501
--   N  n5      a view das condições ............................................... 0 linhas
--   N  n6-n7   a linha de X (nome, fase) e a lista de colunas do front ............ 1 linha
--   N  n8      valor do contrato (project_financials) ............................. 0 linhas
--   N  n9      editar os dados de X ............................................... 0 linhas
--   N  n10     metas do portfólio ................................................. 0 linhas
--   N  n11     planejar: criar objetivo em X ........................................ 42501
--   GP g1-g2   condições de X pela view (forma de pagamento preenchida) ............ lê
--   GP g3      a coluna direto na tabela (o front lê pela view) ................... 42501
--   GP g4      a lista de colunas do front .......................................... 1 linha
--   GP g5      gravar installments_count em X (escrita não muda) .................. aceito
--   GP g6      UPDATE ... RETURNING * (o .select() do front antigo) ................ 42501
--   GP g7      planejar: criar objetivo em X ....................................... aceito
--   GP g8      aprovar o próprio planejamento abaixo do orçado .................... PU001
--   O  o1      condições de X pela view (Gerente lê o financeiro do portfólio) .... 1 linha
--   O  o2      editar os dados de X (não é o GP) ................................... 0 linhas
--   O  o3      planejar: criar objetivo em X ........................................ 42501
--   O  o4      definir metas do portfólio ......................................... 42501
--   A  a1      condições de X pela view ............................................ 1 linha
--   A  a2      editar os dados de X ................................................ aceito
--   A  a3      aprovar o planejamento abaixo do orçado ............................. aceito
--   A  a4      planejar: criar objetivo em X ....................................... aceito
--   A  a5      definir metas do portfólio .......................................... aceito
--   planejar exige financeiro:ler (20261203130500; X volta ao Planejamento só nesta transação):
--   GP sem financeiro:ler (exceção que nega, na transação):
--      p1  concluir o planejamento ............................................... PU001
--      p2  pedir aprovação abaixo do orçado ...................................... 42501
--   GP com financeiro:ler:
--      p3  concluir o planejamento ............................................... aceito
--      p4  pedir aprovação abaixo do orçado ...................................... aceito
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica as três
-- migrations dentro dela, faz as provas e termina num único SELECT com o resultado, seguido de
-- ROLLBACK. Não há COMMIT. Cada escrita aceita ainda é desfeita na hora (subtransação que levanta
-- P0087 logo depois de executar).
--   npx supabase db query --linked -f supabase/tests/us-0087-condicoes-comerciais.sql
-- Depois de aplicadas as migrations, apague os blocos de migration e rode o resto (com o
-- BEGIN do topo).

BEGIN;

-- ════════════ migration: 20261203130000_condicoes_comerciais_por_view.sql ════════════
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

-- ════════════ migration: 20261203130500_planejar_exige_financeiro_ler.sql ════════════
-- US-0087 (decisão do Victor Couto, 02/12/2026): planejar exige `financeiro:ler`. Sem a capacidade, o
-- GP não conclui o planejamento nem pede a aprovação do admin — o planejamento é comparado com o
-- orçado vendido (contrato, comissão, equipe e custos), que ele não lê. Precisa de alguém com ela.
--
-- No banco, os dois caminhos são:
--   1. concluir: UPDATE de `projects` que tira `portfolio_stage` de 'planning'
--      (`concludePlanning` na tela; a policy de UPDATE de `projects` é `projeto:editar` +
--      `can_manage_project`, que também serve para editar os dados do projeto, por isso não muda).
--      Gatilho novo `trg_projects_planejamento_exige_financeiro`, BEFORE UPDATE OF portfolio_stage:
--      sair do Planejamento pede `financeiro:ler` no tenant do projeto (PU001). Fora da regra:
--      marcar como cancelado (status 'cancelled', US-0085) e a escrita sem usuário (migrations,
--      service role).
--   2. pedir aprovação: INSERT em `project_planning_approvals`. A policy "Project editors can
--      request planning approval" (20261124180000) ganha `financeiro:ler`.
-- A aprovação abaixo do orçado no banco segue sendo a TD-0032 (não muda aqui).
--
-- Versão 130500: entre a expansão (130000) e a contração (131000) da US-0087. A contração vai num
-- PR posterior; uma versão maior que a dela aplicada antes faria o `db push` recusar a 131000.
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO: o front de hoje continua concluindo e pedindo aprovação para
-- quem tem `financeiro:ler` (todo Gerente e admin no seed); para quem não tem, o banco passa a
-- recusar com a frase do PU001, que a tela mostra por `mensagemParaUsuario`.
--
-- Rollback: supabase/rollback/20261203130500_planejar_exige_financeiro_ler_rollback.sql

CREATE OR REPLACE FUNCTION public.exigir_financeiro_para_concluir_planejamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF OLD.portfolio_stage = 'planning'
     AND NEW.portfolio_stage IS DISTINCT FROM 'planning'
     AND NEW.status IS DISTINCT FROM 'cancelled'
     AND auth.uid() IS NOT NULL
     AND NOT public.has_capability(auth.uid(), OLD.tenant_id, 'financeiro:ler') THEN
    RAISE EXCEPTION 'Só quem lê o financeiro do projeto conclui o planejamento. Peça a quem tem essa permissão.'
      USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.exigir_financeiro_para_concluir_planejamento() IS
  'Sair do Planejamento pede financeiro:ler (US-0087, Victor Couto, 02/12/2026). Cancelar e escrita sem usuário não passam pela regra.';

REVOKE ALL ON FUNCTION public.exigir_financeiro_para_concluir_planejamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_projects_planejamento_exige_financeiro ON public.projects;
CREATE TRIGGER trg_projects_planejamento_exige_financeiro
  BEFORE UPDATE OF portfolio_stage ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.exigir_financeiro_para_concluir_planejamento();

DROP POLICY IF EXISTS "Project editors can request planning approval" ON public.project_planning_approvals;
CREATE POLICY "Project editors can request planning approval"
  ON public.project_planning_approvals FOR INSERT TO authenticated
  WITH CHECK (
    public.has_capability(auth.uid(), tenant_id, 'projeto:editar')
    AND public.has_capability(auth.uid(), tenant_id, 'financeiro:ler')
    AND public.can_manage_project(auth.uid(), project_id)
    AND public.project_child_tenant_matches(project_id, tenant_id)
  );

-- ════════════ migration: 20261203131000_condicoes_comerciais_fora_do_alcance.sql ════════════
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
-- repositório continua legível. Coluna NOVA em `projects` nasce sem SELECT para `authenticated` e
-- precisa de `GRANT SELECT (coluna) ON public.projects TO authenticated` na migration que a cria —
-- a varredura `src/test/us-0087.condicoes-comerciais.test.ts` barra a migration que esquecer.
--
-- NÃO É COMPATÍVEL COM O FRONT EM PRODUÇÃO ANTES DA US-0087. Com esta migration aplicada, o front
-- antigo quebra: `select('*')` em `projects` (abrir o projeto, lista de projetos, busca, projetos
-- do cliente) e `.select()` depois de criar ou editar o projeto e de mudar a fase no portfólio
-- passam a dar 42501 "permission denied". Expandir/contrair (ADR-0027, ai-review-checklist): esta
-- migration vai num deploy POSTERIOR ao do front que lê a view e lista as colunas.
--
-- Rollback: supabase/rollback/20261203131000_condicoes_comerciais_fora_do_alcance_rollback.sql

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

-- ════════════════════════════════════ PROVAS ════════════════════════════════════

CREATE TEMP TABLE us0087_ensaio (
  ordem    serial,
  quem     text,
  caso     text,
  esperado text,
  obtido   text,
  detalhe  text
) ON COMMIT DROP;

-- ---------- elenco (como postgres) ----------
CREATE TEMP TABLE us0087_elenco ON COMMIT DROP AS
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
   AND x.status IS DISTINCT FROM 'cancelled'
   AND NOT EXISTS (SELECT 1 FROM public.project_planning_approvals pa WHERE pa.project_id = x.id AND pa.status = 'requested')
 ORDER BY public.has_capability(gp.auth_id, x.tenant_id, 'financeiro:ler') DESC,
          NOT public.has_capability(n.auth_id, x.tenant_id, 'financeiro:ler') DESC,
          x.created_at DESC
 LIMIT 1;

-- ---------- cada papel exatamente como na tabela: exceções só dentro desta transação ----------
CREATE TEMP TABLE us0087_excecoes ON COMMIT DROP AS
SELECT q.uid, el.tenant_id, q.capacidade, q.vale
  FROM us0087_elenco el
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
SELECT uid, tenant_id, capacidade, vale, 'ensaio US-0087 (transação desfeita)' FROM us0087_excecoes
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = EXCLUDED.enabled, valid_until = NULL;

-- Um pedido de aprovação aberto em X, para provar quem aprova abaixo do orçado.
INSERT INTO public.project_planning_approvals (tenant_id, project_id, status, planned_result, budgeted_result)
SELECT tenant_id, x_id, 'requested', 0, 1 FROM us0087_elenco;

INSERT INTO us0087_ensaio (quem, caso, obtido)
SELECT 'elenco', 'quem e onde',
       coalesce((SELECT format('X=%s | GP=%s | N=%s | O=%s | A=%s | exceções gravadas na transação: %s',
                               x_nome, gp_nome, n_nome, o_nome, a_nome, (SELECT count(*) FROM us0087_excecoes))
                  FROM us0087_elenco),
                'elenco não encontrado: nenhum projeto em andamento com GP, membro, outro Gerente e admin');

-- ---------- catálogo (como postgres) ----------
INSERT INTO us0087_ensaio (quem, caso, esperado, obtido)
SELECT 'catálogo', 'c1 authenticated: SELECT nas 3 colunas / na tabela inteira / em name / UPDATE na tabela',
       'f f f f t t',
       concat_ws(' ',
         has_column_privilege('authenticated', 'public.projects', 'payment_method', 'SELECT'),
         has_column_privilege('authenticated', 'public.projects', 'installments_count', 'SELECT'),
         has_column_privilege('authenticated', 'public.projects', 'success_fee_percent', 'SELECT'),
         has_table_privilege('authenticated', 'public.projects', 'SELECT'),
         has_column_privilege('authenticated', 'public.projects', 'name', 'SELECT'),
         has_table_privilege('authenticated', 'public.projects', 'UPDATE'));

INSERT INTO us0087_ensaio (quem, caso, esperado, obtido)
SELECT 'catálogo', 'c2 funções invoker que leem projects inteira ou as 3 colunas (fora NEW./OLD.)', 'nenhuma',
       coalesce(string_agg(f.proname, ', ' ORDER BY f.proname), 'nenhuma')
  FROM (SELECT p.proname, regexp_replace(pg_get_functiondef(p.oid), '(NEW|OLD)\.\w+', '', 'gi') AS corpo
          FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
         WHERE ns.nspname = 'public' AND p.prokind = 'f' AND NOT p.prosecdef) f
 WHERE f.corpo ~* '\mprojects\M'
   AND (f.corpo ~* '\m(success_fee_percent|installments_count|payment_method)\M'
        OR f.corpo ~* 'projects%rowtype'
        OR f.corpo ~* 'select\s+(\w+\.)?\*\s+(into\s+\S+\s+)?from\s+(public\.)?projects\M');

INSERT INTO us0087_ensaio (quem, caso, esperado, obtido)
SELECT 'catálogo', 'c3 views security_invoker que leem projects', 'nenhuma',
       coalesce(string_agg(c.relname, ', ' ORDER BY c.relname), 'nenhuma')
  FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
 WHERE ns.nspname = 'public' AND c.relkind IN ('v', 'm')
   AND coalesce(array_to_string(c.reloptions, ','), '') ~* 'security_invoker=(true|on|1)'
   AND pg_get_viewdef(c.oid) ~* '\mprojects\M';

INSERT INTO us0087_ensaio (quem, caso, esperado, obtido)
SELECT 'catálogo', 'c4 policies que citam as 3 colunas', 'nenhuma',
       coalesce(string_agg(tablename || '.' || policyname, ', '), 'nenhuma')
  FROM pg_policies
 WHERE schemaname = 'public'
   AND (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~* '\m(success_fee_percent|installments_count|payment_method)\M';

-- ---------- uma tentativa pelo papel da API ----------
-- Leitura (SELECT ...): o valor. Escrita: 'aceito' ou '0 linhas' (a RLS filtra sem erro). Erro:
-- 'erro:<SQLSTATE>'. Tudo roda numa subtransação desfeita na hora (P0087), com o papel e o JWT.
CREATE FUNCTION pg_temp.tentar(_quem text, _uid uuid, _caso text, _esperado text, _sql text)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  _v text;
  _n bigint;
  _obtido text;
  _det text;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    IF _sql ~* '^\s*select' THEN
      EXECUTE _sql INTO _v;
      RAISE EXCEPTION USING ERRCODE = 'P0087', MESSAGE = coalesce(_v, 'null');
    END IF;
    EXECUTE _sql;
    GET DIAGNOSTICS _n = ROW_COUNT;
    RAISE EXCEPTION USING ERRCODE = 'P0087', MESSAGE = CASE WHEN _n = 0 THEN '0 linhas' ELSE 'aceito' END;
  EXCEPTION
    WHEN SQLSTATE 'P0087' THEN
      _obtido := SQLERRM;
    WHEN OTHERS THEN
      _obtido := 'erro:' || SQLSTATE;
      _det := SQLERRM;
  END;
  INSERT INTO us0087_ensaio (quem, caso, esperado, obtido, detalhe) VALUES (_quem, _caso, _esperado, _obtido, _det);
END;
$f$;

DO $prova$
DECLARE
  el us0087_elenco%ROWTYPE;
  colunas_do_front CONSTANT text := 'id, tenant_id, name, description, client_id, manager_id, budget_id, prospect_id, service_line, service_revenue_model_id, start_date, end_date, completed_date, duration_months, is_continuous, renewal_date, first_invoice_date, due_day, status, portfolio_stage, is_billable, is_internal_product, cost_center_id, value_book_url, nf_emission_lead_days, onedrive_drive_id, onedrive_root_item_id, onedrive_root_path, onedrive_linked_at, onedrive_linked_by, cancellation_reason, cancellation_notes, cancelled_at, cancelled_by, created_at, updated_at';
BEGIN
  SELECT * INTO el FROM us0087_elenco;
  IF el.x_id IS NULL THEN
    RETURN;
  END IF;

  -- ---------- N: alocado em X, sem financeiro:ler ----------
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n1 payment_method de X na tabela', 'erro:42501',
    format('SELECT payment_method FROM public.projects WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n2 installments_count de X na tabela', 'erro:42501',
    format('SELECT installments_count::text FROM public.projects WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n3 success_fee_percent de X na tabela', 'erro:42501',
    format('SELECT success_fee_percent::text FROM public.projects WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n4 select * de X (o select(''*'') do PostgREST)', 'erro:42501',
    format('SELECT count(*)::text FROM (SELECT p.* FROM public.projects p WHERE p.id = %L) s', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n5 condições de X pela view', '0',
    format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n6 a linha de X continua legível (nome, fase, GP)', '1',
    format('SELECT count(*)::text FROM (SELECT name, portfolio_stage, manager_id FROM public.projects WHERE id = %L) s', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n7 a lista de colunas do front (COLUNAS_DO_PROJETO)', '1',
    format('SELECT count(*)::text FROM (SELECT %s FROM public.projects WHERE id = %L) s', colunas_do_front, el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n8 valor do contrato de X (project_financials)', '0',
    format('SELECT count(*)::text FROM public.project_financials WHERE project_id = %L', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n9 editar os dados de X', '0 linhas',
    format('UPDATE public.projects SET name = name WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n10 metas do portfólio', '0',
    format('SELECT count(*)::text FROM public.portfolio_goals WHERE tenant_id = %L', el.tenant_id));
  PERFORM pg_temp.tentar('N (membro)', el.n_uid, 'n11 planejar: criar objetivo em X', 'erro:42501',
    format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio US-0087')$q$, el.x_id));

  -- ---------- GP de X ----------
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g1 condições de X pela view', '1',
    format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g2 forma de pagamento de X pela view preenchida', 'true',
    format('SELECT (payment_method IS NOT NULL)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g3 payment_method direto na tabela (o front lê pela view)', 'erro:42501',
    format('SELECT payment_method FROM public.projects WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g4 a lista de colunas do front (COLUNAS_DO_PROJETO)', '1',
    format('SELECT count(*)::text FROM (SELECT %s FROM public.projects WHERE id = %L) s', colunas_do_front, el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g5 gravar installments_count em X (a escrita não muda)', 'aceito',
    format('UPDATE public.projects SET installments_count = 7 WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g6 UPDATE ... RETURNING * (o .select() do front antigo)', 'erro:42501',
    format('UPDATE public.projects SET name = name WHERE id = %L RETURNING *', el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g7 planejar: criar objetivo em X', 'aceito',
    format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio US-0087')$q$, el.x_id));
  PERFORM pg_temp.tentar('GP de X', el.gp_uid, 'g8 aprovar o próprio planejamento abaixo do orçado', 'erro:PU001',
    format($q$UPDATE public.project_planning_approvals SET status = 'approved' WHERE project_id = %L AND status = 'requested'$q$, el.x_id));

  -- ---------- O: Gerente de outro projeto ----------
  PERFORM pg_temp.tentar('O (Gerente de outro projeto)', el.o_uid, 'o1 condições de X pela view', '1',
    format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', el.x_id));
  PERFORM pg_temp.tentar('O (Gerente de outro projeto)', el.o_uid, 'o2 editar os dados de X', '0 linhas',
    format('UPDATE public.projects SET name = name WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('O (Gerente de outro projeto)', el.o_uid, 'o3 planejar: criar objetivo em X', 'erro:42501',
    format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio US-0087')$q$, el.x_id));
  PERFORM pg_temp.tentar('O (Gerente de outro projeto)', el.o_uid, 'o4 definir metas do portfólio', 'erro:42501',
    format('INSERT INTO public.portfolio_goals (tenant_id, year, revenue_target, gross_margin_target_percent) VALUES (%L, 2099, 1, 50)', el.tenant_id));

  -- ---------- A: admin de projetos ----------
  PERFORM pg_temp.tentar('A (admin)', el.a_uid, 'a1 condições de X pela view', '1',
    format('SELECT count(*)::text FROM public.projects_condicoes_comerciais WHERE project_id = %L', el.x_id));
  PERFORM pg_temp.tentar('A (admin)', el.a_uid, 'a2 editar os dados de X', 'aceito',
    format('UPDATE public.projects SET name = name WHERE id = %L', el.x_id));
  PERFORM pg_temp.tentar('A (admin)', el.a_uid, 'a3 aprovar o planejamento abaixo do orçado', 'aceito',
    format($q$UPDATE public.project_planning_approvals SET status = 'approved' WHERE project_id = %L AND status = 'requested'$q$, el.x_id));
  PERFORM pg_temp.tentar('A (admin)', el.a_uid, 'a4 planejar: criar objetivo em X', 'aceito',
    format($q$INSERT INTO public.project_okrs (project_id, objective) VALUES (%L, 'ensaio US-0087')$q$, el.x_id));
  PERFORM pg_temp.tentar('A (admin)', el.a_uid, 'a5 definir metas do portfólio', 'aceito',
    format('INSERT INTO public.portfolio_goals (tenant_id, year, revenue_target, gross_margin_target_percent) VALUES (%L, 2099, 1, 50)', el.tenant_id));

  -- ---------- planejar exige financeiro:ler (20261203130500) ----------
  -- Preparo, como postgres: X volta ao Planejamento e o pedido aberto do preparo é cancelado
  -- (um pedido aberto por projeto). Tudo desfeito no ROLLBACK.
  UPDATE public.project_planning_approvals SET status = 'cancelled' WHERE project_id = el.x_id AND status = 'requested';
  UPDATE public.projects SET portfolio_stage = 'planning' WHERE id = el.x_id;

  -- O GP sem financeiro:ler (exceção que nega a capacidade, só nesta transação).
  INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
  VALUES (el.gp_uid, el.tenant_id, 'financeiro:ler', false, 'ensaio US-0087 (transação desfeita)')
  ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false, valid_until = NULL;
  PERFORM pg_temp.tentar('GP sem financeiro:ler', el.gp_uid, 'p1 concluir o planejamento de X', 'erro:PU001',
    format($q$UPDATE public.projects SET portfolio_stage = 'value_delivery', status = 'active' WHERE id = %L$q$, el.x_id));
  PERFORM pg_temp.tentar('GP sem financeiro:ler', el.gp_uid, 'p2 pedir aprovação abaixo do orçado', 'erro:42501',
    format($q$INSERT INTO public.project_planning_approvals (tenant_id, project_id, status, planned_result, budgeted_result) VALUES (%L, %L, 'requested', 0, 1)$q$, el.tenant_id, el.x_id));

  -- O mesmo GP com financeiro:ler.
  UPDATE public.user_capability_overrides SET enabled = true
   WHERE user_id = el.gp_uid AND tenant_id = el.tenant_id AND capability = 'financeiro:ler';
  PERFORM pg_temp.tentar('GP com financeiro:ler', el.gp_uid, 'p3 concluir o planejamento de X', 'aceito',
    format($q$UPDATE public.projects SET portfolio_stage = 'value_delivery', status = 'active' WHERE id = %L$q$, el.x_id));
  PERFORM pg_temp.tentar('GP com financeiro:ler', el.gp_uid, 'p4 pedir aprovação abaixo do orçado', 'aceito',
    format($q$INSERT INTO public.project_planning_approvals (tenant_id, project_id, status, planned_result, budgeted_result) VALUES (%L, %L, 'requested', 0, 1)$q$, el.tenant_id, el.x_id));
END;
$prova$;

-- ---------- resultado (o único SELECT; depois, ROLLBACK) ----------
SELECT ordem, quem, caso, esperado, obtido,
       CASE WHEN esperado IS NULL THEN '—' WHEN obtido = esperado THEN 'PASSOU' ELSE 'FALHOU' END AS confere,
       detalhe
  FROM us0087_ensaio
 ORDER BY ordem;

ROLLBACK;
