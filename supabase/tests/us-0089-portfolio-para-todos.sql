-- US-0089 — ensaio em produção do Portfólio para todos, numa transação desfeita (nada fica gravado).
--
-- O QUE PROVA, com a migration da US-0089 colada abaixo e aplicada dentro da transação (pessoas e
-- projetos escolhidos por consulta, sem id fixo; as tentativas rodam pelo papel `authenticated`,
-- como pelo PostgREST):
--   C  = Colaborador: `projeto:ler`, sem `portfolio:ler` e sem `financeiro:ler`, na equipe de ao
--        menos um projeto (alocado ou membro)
--   Y  = projeto do mesmo tenant de que C não faz parte (nem é o GP), o com mais registro de e-mail,
--        reunião, rito, GPO e log
--   G  = Gerente: `portfolio:ler` e `financeiro:ler`, não é super-admin
--   P  = o mesmo G com uma exceção que nega `financeiro:ler` (gravada só nesta transação)
--   F  = o mesmo G com exceções que negam `portfolio:ler` e mantêm `financeiro:ler` (só nesta
--        transação): quem lê o financeiro sem o alcance a todos os projetos
--   Para C ficar exatamente como o Colaborador da história, o preparo grava exceções em
--   `user_capability_overrides` dentro da transação (a linha "elenco" diz quantas).
--
--   catálogo  k1   a policy de leitura de portfolio_goals pede só financeiro:ler (sem portfolio:ler)
--   C  c1      metas do portfólio ...................................................... 0
--   C  c2-c10  de Y: e-mails, reuniões, ritos, ocorrências de rito, relatórios, ações e revisões
--              do GPO, log de edição .................................................. 0 cada
--   C  c11     Y está entre os ids de e-mail e de reunião que ele lê ....................... f f
--   C  c12     os projetos da equipe dele (alocações + membros, como o front monta) ...... o total
--   C  c13     a lista do Portfólio dele: nome, fase e datas, só os dele ................. o total
--   C  c14     clientes desses projetos (o card mostra o cliente) ....................... o total
--   C  c15     valor do contrato desses projetos (project_financials) ......................... 0
--   G  g1      metas do portfólio ........................................................ o total
--   G  g2-g4   ritos, log de edição e e-mails de Y (alcance a todos com portfolio:ler) .. o total
--   P  p1      metas do portfólio (portfolio:ler sem financeiro:ler) ............................ 0
--   P  p2      ritos de Y (portfolio:ler continua o alcance a todos) .................... o total
--   P  p3      relatórios do GPO de Y .................................................... o total
--   F  f1      metas do portfólio (financeiro:ler sem portfolio:ler: as metas da empresa) .. o total
--   F  f2      ritos de Y (sem portfolio:ler não há alcance a todos) ..... 0 (o total se F é da equipe de Y)
--   ("o total" = a contagem feita como postgres, sem RLS, gravada no caso.)
--   Preparo: uma meta de 2099 no tenant, um e-mail e um log de edição em Y, só nesta transação, para
--   o "0" de C e de P ser recusa e não ausência de linha.
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica a migration
-- dentro dela, faz as provas e termina num único SELECT com o resultado, seguido de ROLLBACK. Não há
-- COMMIT. Cada tentativa roda numa subtransação desfeita na hora (P0089).
--   npx supabase db query --linked -f supabase/tests/us-0089-portfolio-para-todos.sql
-- Depois de aplicada a migration, apague o bloco da migration e rode o resto (com o BEGIN do topo).

BEGIN;

-- ════════════ migration: 20261203150000_metas_do_portfolio_com_financeiro.sql ════════════
DROP POLICY IF EXISTS "Portfolio readers can view portfolio goals" ON public.portfolio_goals;
DROP POLICY IF EXISTS "Financial readers can view portfolio goals" ON public.portfolio_goals;

CREATE POLICY "Financial readers can view portfolio goals"
  ON public.portfolio_goals FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));

COMMENT ON POLICY "Financial readers can view portfolio goals" ON public.portfolio_goals IS
  'Metas do portfólio (receita do ano e margem bruta da empresa): financeiro:ler no tenant (US-0089, Victor Couto, 03/12/2026).';
-- ════════════ fim da migration ════════════

CREATE TEMP TABLE us0089_ensaio (
  ordem    serial,
  quem     text,
  caso     text,
  esperado text,
  obtido   text,
  detalhe  text
) ON COMMIT DROP;

-- ---------- elenco (como postgres) ----------
CREATE TEMP TABLE us0089_elenco ON COMMIT DROP AS
SELECT t.id AS tenant_id,
       c.id AS c_emp, c.auth_id AS c_uid, c.nome AS c_nome,
       y.id AS y_id, y.name AS y_nome,
       g.id AS g_emp, g.auth_id AS g_uid, g.nome AS g_nome
  FROM public.tenants t
 CROSS JOIN LATERAL (
   SELECT e.id, e.auth_id, e.nome FROM public.employees e
    WHERE e.tenant_id = t.id AND e.auth_id IS NOT NULL
      AND e.status IS DISTINCT FROM 'desligado'
      AND e.auth_id IS DISTINCT FROM t.super_admin_user_id
      AND public.has_capability(e.auth_id, t.id, 'projeto:ler')
      AND NOT public.has_capability(e.auth_id, t.id, 'portfolio:ler')
      AND NOT public.has_capability(e.auth_id, t.id, 'financeiro:ler')
      AND (EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.employee_id = e.id)
           OR EXISTS (SELECT 1 FROM public.project_role_allocations ra WHERE ra.employee_id = e.id))
    ORDER BY (SELECT count(*) FROM public.project_role_allocations ra WHERE ra.employee_id = e.id) DESC, e.nome
    LIMIT 1) c
 CROSS JOIN LATERAL (
   SELECT p.id, p.name FROM public.projects p
    WHERE p.tenant_id = t.id
      AND p.manager_id IS DISTINCT FROM c.id
      AND NOT EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = p.id AND pm.employee_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM public.project_role_allocations ra WHERE ra.project_id = p.id AND ra.employee_id = c.id)
    ORDER BY (SELECT count(*) FROM public.project_emails x WHERE x.project_id = p.id)
           + (SELECT count(*) FROM public.meeting_transcriptions x WHERE x.project_id = p.id)
           + (SELECT count(*) FROM public.project_ritos x WHERE x.project_id = p.id)
           + (SELECT count(*) FROM public.project_gpo_reports x WHERE x.project_id = p.id)
           + (SELECT count(*) FROM public.project_edit_logs x WHERE x.project_id = p.id) DESC,
             p.created_at DESC
    LIMIT 1) y
 CROSS JOIN LATERAL (
   SELECT e.id, e.auth_id, e.nome FROM public.employees e
    WHERE e.tenant_id = t.id AND e.auth_id IS NOT NULL AND e.id <> c.id
      AND e.status IS DISTINCT FROM 'desligado'
      AND e.auth_id IS DISTINCT FROM t.super_admin_user_id
      AND public.has_capability(e.auth_id, t.id, 'portfolio:ler')
      AND public.has_capability(e.auth_id, t.id, 'financeiro:ler')
    ORDER BY public.has_capability(e.auth_id, t.id, 'projeto:gerir-qualquer'), e.nome
    LIMIT 1) g
 ORDER BY (SELECT count(*) FROM public.portfolio_goals pg WHERE pg.tenant_id = t.id) DESC, t.created_at
 LIMIT 1;

-- ---------- C exatamente como o Colaborador da história: exceções só dentro desta transação ----------
CREATE TEMP TABLE us0089_excecoes ON COMMIT DROP AS
SELECT q.uid, el.tenant_id, q.capacidade, q.vale
  FROM us0089_elenco el
 CROSS JOIN LATERAL (VALUES
   (el.c_uid, 'projeto:ler', true), (el.c_uid, 'portfolio:ler', false), (el.c_uid, 'financeiro:ler', false),
   (el.c_uid, 'projeto:gerir-qualquer', false)
 ) AS q(uid, capacidade, vale)
 WHERE public.has_capability(q.uid, el.tenant_id, q.capacidade) IS DISTINCT FROM q.vale;

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT uid, tenant_id, capacidade, vale, 'ensaio US-0089 (transação desfeita)' FROM us0089_excecoes
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = EXCLUDED.enabled, valid_until = NULL;

-- ---------- preparo (como postgres, desfeito no ROLLBACK) ----------
-- Produção não tem meta nem log de edição, e Y pode não ter e-mail: sem linha, o "0" de C não
-- provaria nada. Uma meta de 2099 no tenant, um e-mail e um log de edição em Y, só nesta transação.
-- (Reunião não se grava aqui: os gatilhos dela avisam pessoas. O c11 prova o predicado delas.)
INSERT INTO public.portfolio_goals (tenant_id, year, revenue_target, gross_margin_target_percent)
SELECT tenant_id, 2099, 1, 50 FROM us0089_elenco
ON CONFLICT (tenant_id, year) DO NOTHING;

INSERT INTO public.project_emails (tenant_id, project_id, internet_message_id, subject, received_at, saved_by, attachments)
SELECT el.tenant_id, el.y_id, '<ensaio-us-0089@pulse>', 'ensaio US-0089', now(), e.id, '[]'::jsonb
  FROM us0089_elenco el
  JOIN public.employees e ON e.auth_id = el.g_uid AND e.tenant_id = el.tenant_id;

INSERT INTO public.project_edit_logs (project_id, edited_by, justification)
SELECT y_id, g_uid, 'ensaio US-0089' FROM us0089_elenco;

INSERT INTO us0089_ensaio (quem, caso, obtido)
SELECT 'elenco', 'quem e onde',
       coalesce((SELECT format('C=%s | Y=%s | G=%s | exceções gravadas na transação: %s | metas no tenant: %s',
                               c_nome, y_nome, g_nome, (SELECT count(*) FROM us0089_excecoes),
                               (SELECT count(*) FROM public.portfolio_goals pg WHERE pg.tenant_id = el.tenant_id))
                  FROM us0089_elenco el),
                'elenco não encontrado: nenhum tenant com Colaborador na equipe, projeto alheio e Gerente');

-- ---------- catálogo (como postgres) ----------
INSERT INTO us0089_ensaio (quem, caso, esperado, obtido)
SELECT 'catálogo', 'k1 policy de leitura das metas: só financeiro:ler (portfolio:ler? financeiro:ler?)', 'f t',
       concat_ws(' ', qual ~ 'portfolio:ler', qual ~ 'financeiro:ler')
  FROM pg_policies
 WHERE schemaname = 'public' AND tablename = 'portfolio_goals' AND cmd = 'SELECT';

-- ---------- uma leitura pelo papel da API ----------
-- O valor do SELECT (ou 'erro:<SQLSTATE>'), numa subtransação desfeita na hora (P0089).
CREATE FUNCTION pg_temp.tentar(_quem text, _uid uuid, _caso text, _esperado text, _sql text)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  _v text;
  _obtido text;
  _det text;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    EXECUTE _sql INTO _v;
    RAISE EXCEPTION USING ERRCODE = 'P0089', MESSAGE = coalesce(_v, 'null');
  EXCEPTION
    WHEN SQLSTATE 'P0089' THEN
      _obtido := SQLERRM;
    WHEN OTHERS THEN
      _obtido := 'erro:' || SQLSTATE;
      _det := SQLERRM;
  END;
  RESET ROLE;
  INSERT INTO us0089_ensaio (quem, caso, esperado, obtido, detalhe) VALUES (_quem, _caso, _esperado, _obtido, _det);
END;
$f$;

/** Contagem como postgres (sem RLS), para o esperado e para o detalhe. */
CREATE FUNCTION pg_temp.contar(_sql text)
RETURNS text LANGUAGE plpgsql AS $f$
DECLARE
  _v text;
BEGIN
  EXECUTE _sql INTO _v;
  RETURN _v;
END;
$f$;

DO $prova$
DECLARE
  el us0089_elenco%ROWTYPE;
  q text;
  existe text;
  f_na_equipe boolean;
  da_equipe text;
  lista_do_front text;
BEGIN
  SELECT * INTO el FROM us0089_elenco;
  IF el.c_uid IS NULL THEN
    RETURN;
  END IF;

  -- Os projetos da equipe de C: alocações e membros (o que `idsDaEquipe` lê no front).
  da_equipe := format(
    'SELECT project_id FROM public.project_role_allocations WHERE employee_id = %L
     UNION SELECT project_id FROM public.project_members WHERE employee_id = %L', el.c_emp, el.c_emp);
  -- A lista do Portfólio sem valores: as colunas que o hook pede, os filtros dele e "só os dele".
  lista_do_front := format(
    'SELECT p.id, p.name, p.start_date, p.end_date, p.completed_date, p.is_continuous, p.portfolio_stage,
            p.prospect_id, p.service_line, p.manager_id, p.is_billable, p.is_internal_product, p.client_id
       FROM public.projects p
      WHERE p.tenant_id = %L AND p.is_internal_product = false AND p.status <> ''cancelled''
        AND (p.manager_id = %L OR p.id IN (%s))', el.tenant_id, el.c_emp, da_equipe);

  -- ---------- C: Colaborador ----------
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c1 metas do portfólio', '0',
    format('SELECT count(*)::text FROM public.portfolio_goals WHERE tenant_id = %L', el.tenant_id));

  q := format('SELECT count(*)::text FROM public.project_emails WHERE project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c2 e-mails de Y (existem %s)', existe), '0', q);

  q := format('SELECT count(*)::text FROM public.meeting_transcriptions WHERE project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c3 reuniões de Y (existem %s)', existe), '0', q);

  q := format('SELECT count(*)::text FROM public.project_ritos WHERE project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c4 ritos de Y (existem %s)', existe), '0', q);

  q := format('SELECT count(*)::text FROM public.project_rito_occurrences o JOIN public.project_ritos r ON r.id = o.project_rito_id WHERE r.project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c5 ocorrências de rito de Y (existem %s)', existe), '0',
    format('SELECT count(*)::text FROM public.project_rito_occurrences o WHERE o.project_rito_id IN (SELECT id FROM public.project_ritos WHERE project_id = %L)', el.y_id));

  q := format('SELECT count(*)::text FROM public.project_gpo_reports WHERE project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c6 relatórios do GPO de Y (existem %s)', existe), '0', q);

  q := format('SELECT count(*)::text FROM public.project_gpo_actions a WHERE a.source_report_id IN (SELECT id FROM public.project_gpo_reports WHERE project_id = %L)', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c7 ações do GPO de Y (existem %s)', existe), '0', q);

  q := format('SELECT count(*)::text FROM public.project_gpo_action_reviews v WHERE v.report_id IN (SELECT id FROM public.project_gpo_reports WHERE project_id = %L)', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c8 revisões de ação do GPO de Y (existem %s)', existe), '0', q);

  q := format('SELECT count(*)::text FROM public.project_edit_logs WHERE project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, format('c9 log de edição de Y (existem %s)', existe), '0', q);

  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c10 a linha de Y (nome e fase: a empresa toda lê, o front não pede)', '1',
    format('SELECT count(*)::text FROM (SELECT name, portfolio_stage FROM public.projects WHERE id = %L) s', el.y_id));

  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c11 Y entre os ids de e-mail / de reunião que ele lê', 'f f',
    format('SELECT concat_ws('' '', %L::uuid IN (SELECT public.email_readable_project_ids()), %L::uuid IN (SELECT public.transcription_readable_project_ids()))', el.y_id, el.y_id));

  q := format('SELECT count(*)::text FROM (%s) s', da_equipe);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c12 os projetos da equipe dele (alocações + membros)', pg_temp.contar(q), q);

  q := format('SELECT count(*)::text FROM (%s) s', lista_do_front);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c13 a lista do Portfólio dele (nome, fase, datas; só os dele)', pg_temp.contar(q), q);

  q := format('SELECT count(*)::text FROM public.clients c WHERE c.id IN (SELECT client_id FROM (%s) s)', lista_do_front);
  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c14 clientes desses projetos', pg_temp.contar(q), q);

  PERFORM pg_temp.tentar('C (Colaborador)', el.c_uid, 'c15 valor do contrato desses projetos (project_financials)', '0',
    format('SELECT count(*)::text FROM public.project_financials f WHERE f.project_id IN (SELECT id FROM (%s) s)', lista_do_front));

  -- ---------- G: Gerente, com portfolio:ler e financeiro:ler ----------
  q := format('SELECT count(*)::text FROM public.portfolio_goals WHERE tenant_id = %L', el.tenant_id);
  PERFORM pg_temp.tentar('G (Gerente)', el.g_uid, 'g1 metas do portfólio', pg_temp.contar(q), q);

  q := format('SELECT count(*)::text FROM public.project_ritos WHERE project_id = %L', el.y_id);
  PERFORM pg_temp.tentar('G (Gerente)', el.g_uid, 'g2 ritos de Y', pg_temp.contar(q), q);

  q := format('SELECT count(*)::text FROM public.project_edit_logs WHERE project_id = %L', el.y_id);
  PERFORM pg_temp.tentar('G (Gerente)', el.g_uid, 'g3 log de edição de Y', pg_temp.contar(q), q);

  q := format('SELECT count(*)::text FROM public.project_emails WHERE project_id = %L', el.y_id);
  PERFORM pg_temp.tentar('G (Gerente)', el.g_uid, 'g4 e-mails de Y', pg_temp.contar(q), q);

  -- ---------- P: o mesmo G com portfolio:ler e sem financeiro:ler (exceção só nesta transação) ----------
  INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
  VALUES (el.g_uid, el.tenant_id, 'financeiro:ler', false, 'ensaio US-0089 (transação desfeita)')
  ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false, valid_until = NULL;

  PERFORM pg_temp.tentar('P (portfolio:ler sem financeiro:ler)', el.g_uid, 'p1 metas do portfólio', '0',
    format('SELECT count(*)::text FROM public.portfolio_goals WHERE tenant_id = %L', el.tenant_id));

  q := format('SELECT count(*)::text FROM public.project_ritos WHERE project_id = %L', el.y_id);
  PERFORM pg_temp.tentar('P (portfolio:ler sem financeiro:ler)', el.g_uid, 'p2 ritos de Y (o alcance a todos continua)', pg_temp.contar(q), q);

  q := format('SELECT count(*)::text FROM public.project_gpo_reports WHERE project_id = %L', el.y_id);
  PERFORM pg_temp.tentar('P (portfolio:ler sem financeiro:ler)', el.g_uid, 'p3 relatórios do GPO de Y', pg_temp.contar(q), q);

  -- ---------- F: o mesmo G com financeiro:ler e sem portfolio:ler (exceções só nesta transação) ----------
  INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
  VALUES (el.g_uid, el.tenant_id, 'financeiro:ler', true, 'ensaio US-0089 (transação desfeita)'),
         (el.g_uid, el.tenant_id, 'portfolio:ler', false, 'ensaio US-0089 (transação desfeita)')
  ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = EXCLUDED.enabled, valid_until = NULL;

  q := format('SELECT count(*)::text FROM public.portfolio_goals WHERE tenant_id = %L', el.tenant_id);
  PERFORM pg_temp.tentar('F (financeiro:ler sem portfolio:ler)', el.g_uid,
    format('f1 metas do portfólio (capacidades: portfolio:ler=%s, financeiro:ler=%s)',
           public.has_capability(el.g_uid, el.tenant_id, 'portfolio:ler'),
           public.has_capability(el.g_uid, el.tenant_id, 'financeiro:ler')),
    pg_temp.contar(q), q);

  SELECT EXISTS (SELECT 1 FROM public.projects p WHERE p.id = el.y_id AND p.manager_id = el.g_emp)
      OR EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = el.y_id AND pm.employee_id = el.g_emp)
      OR EXISTS (SELECT 1 FROM public.project_role_allocations ra WHERE ra.project_id = el.y_id AND ra.employee_id = el.g_emp)
    INTO f_na_equipe;
  q := format('SELECT count(*)::text FROM public.project_ritos WHERE project_id = %L', el.y_id);
  existe := pg_temp.contar(q);
  PERFORM pg_temp.tentar('F (financeiro:ler sem portfolio:ler)', el.g_uid,
    format('f2 ritos de Y (existem %s; F na equipe de Y: %s)', existe, f_na_equipe),
    CASE WHEN f_na_equipe THEN existe ELSE '0' END, q);
END;
$prova$;

-- ---------- resultado (o único SELECT; depois, ROLLBACK) ----------
SELECT ordem, quem, caso, esperado, obtido,
       CASE WHEN esperado IS NULL THEN '—' WHEN obtido = esperado THEN 'PASSOU' ELSE 'FALHOU' END AS confere,
       detalhe
  FROM us0089_ensaio
 ORDER BY ordem;

ROLLBACK;
