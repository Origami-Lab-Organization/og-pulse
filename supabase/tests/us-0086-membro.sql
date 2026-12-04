-- US-0086 — ensaio em produção da visão do membro, numa transação desfeita (nada fica gravado).
-- (04/12/2026: a contração, escrita como 20261203122000, é a 20261204110000; o ensaio da contração
-- com os caminhos de hoje é `supabase/tests/contracao-us-0086-0087.sql`.)
--
-- O QUE PROVA, com as três migrations aplicadas dentro da mesma transação:
--   membro (alocado, sem financeiro:ler, alocacao:ler nem projeto:gerir-qualquer, não é o GP):
--     m1-m5  não lê custo/hora, nem o próprio: a coluna de custo das 4 tabelas dá 42501, e select *
--            também;
--     m6-m9  as views *_com_custo voltam vazias para ele;
--     m10-m14 não lê horas de colega pelas RPCs (get_member_*, total do projeto, relatório);
--     m15-m19 lê as próprias horas (tabela com colunas explícitas, RPCs, minhas_horas) e a equipe;
--   GP do projeto e quem lê o financeiro:
--     g/f    continuam lendo custo pelas views, as horas da equipe pelas RPCs e simulam margem;
--            na tabela, a coluna de custo dá 42501 também para eles (o front lê pela view).
--
-- Pessoas e projeto escolhidos por consulta, sem id fixo: o projeto com lançamento do membro E de
-- algum colega, de preferência o de lançamento mais recente.
--
-- COMO RODAR (da raiz do repositório; o arquivo abre e desfaz a transação sozinho):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/us-0086-membro.sql
-- Os \i abaixo leem as migrations, que não têm BEGIN/COMMIT próprio (ai-review-checklist). Sem
-- psql, cole o conteúdo das três no lugar dos \i. A saída que importa é o último SELECT: todas as
-- linhas com ok = true.

BEGIN;

\i supabase/migrations/20261203120000_horas_so_da_propria_pessoa.sql
\i supabase/migrations/20261203121000_custo_hora_por_views.sql
\i supabase/migrations/20261204110000_custo_hora_fora_do_alcance_do_membro.sql

-- ---------- quem é quem (como postgres) ----------
CREATE TEMP TABLE ensaio_alvo AS
WITH candidatos AS (
  SELECT p.id AS projeto, p.tenant_id, p.manager_id, e.id AS membro, e.auth_id AS membro_auth,
         (SELECT max(t.work_date) FROM public.project_timesheets t
            JOIN public.project_members v ON v.id = t.project_member_id
           WHERE t.project_id = p.id AND v.employee_id = e.id) AS ultimo_lancamento
    FROM public.projects p
    JOIN public.project_members pm ON pm.project_id = p.id
    JOIN public.employees e ON e.id = pm.employee_id
   WHERE e.auth_id IS NOT NULL
     AND e.status IS DISTINCT FROM 'desligado'
     AND e.id IS DISTINCT FROM p.manager_id
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'financeiro:ler')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'alocacao:ler')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'projeto:gerir-qualquer')
     AND NOT public.has_capability(e.auth_id, p.tenant_id, 'portfolio:ler')
     AND EXISTS (SELECT 1 FROM public.project_timesheets t WHERE t.project_member_id = pm.id)
     AND EXISTS (SELECT 1 FROM public.project_timesheets t
                   JOIN public.project_members o ON o.id = t.project_member_id
                  WHERE t.project_id = p.id AND o.employee_id <> e.id)
)
SELECT DISTINCT ON (c.projeto, c.membro)
       c.projeto, c.tenant_id, c.membro, c.membro_auth,
       gp.auth_id AS gp_auth,
       coalesce((SELECT x.auth_id FROM public.employees x
                  WHERE x.tenant_id = c.tenant_id AND x.auth_id IS NOT NULL
                    AND x.status IS DISTINCT FROM 'desligado' AND x.id <> c.manager_id
                    AND public.has_capability(x.auth_id, c.tenant_id, 'financeiro:ler')
                  ORDER BY x.nome LIMIT 1), gp.auth_id) AS fin_auth
  FROM candidatos c
  JOIN public.employees gp ON gp.id = c.manager_id
 WHERE gp.auth_id IS NOT NULL
 ORDER BY c.projeto, c.membro, c.ultimo_lancamento DESC;

DELETE FROM ensaio_alvo WHERE (projeto, membro) <> (
  SELECT a.projeto, a.membro FROM ensaio_alvo a
   ORDER BY (SELECT max(t.work_date) FROM public.project_timesheets t WHERE t.project_id = a.projeto) DESC NULLS LAST
   LIMIT 1);

CREATE TEMP TABLE ensaio_resultado (
  ordem     serial,
  quem      text,
  tentativa text,
  esperado  text,
  obtido    text,
  ok        boolean
);
GRANT SELECT ON ensaio_alvo TO authenticated;
GRANT ALL ON ensaio_resultado TO authenticated;
GRANT USAGE ON SEQUENCE ensaio_resultado_ordem_seq TO authenticated;

-- Executa a consulta como o papel da vez (invoker) e registra: o valor, ou erro:<SQLSTATE>.
-- esperado: 'erro:42501', '=0', '=1', '=true' ou '>0'.
CREATE FUNCTION pg_temp.tentar(p_quem text, p_tentativa text, p_sql text, p_esperado text)
RETURNS void LANGUAGE plpgsql AS $f$
DECLARE
  v text;
BEGIN
  BEGIN
    EXECUTE p_sql INTO v;
    v := coalesce(v, 'null');
  EXCEPTION WHEN OTHERS THEN
    v := 'erro:' || SQLSTATE;
  END;
  INSERT INTO ensaio_resultado (quem, tentativa, esperado, obtido, ok)
  VALUES (p_quem, p_tentativa, p_esperado, v, coalesce(CASE
    WHEN p_esperado LIKE 'erro:%' THEN v = p_esperado
    WHEN p_esperado = '>0' THEN v ~ '^[0-9]+(\.[0-9]+)?$' AND v::numeric > 0
    WHEN p_esperado LIKE '=%' THEN v = substr(p_esperado, 2)
  END, false));
END;
$f$;
GRANT EXECUTE ON FUNCTION pg_temp.tentar(text, text, text, text) TO authenticated;

INSERT INTO ensaio_resultado (quem, tentativa, esperado, obtido, ok)
SELECT 'preparo', 'achou membro, GP e financeiro', 'membro, gp e fin preenchidos',
       coalesce((SELECT format('projeto=%s membro=%s gp=%s fin=%s', projeto, membro, gp_auth IS NOT NULL, fin_auth IS NOT NULL) FROM ensaio_alvo),
                'nenhum projeto com membro sem financeiro e lançamento de colega'),
       coalesce((SELECT membro_auth IS NOT NULL AND gp_auth IS NOT NULL AND fin_auth IS NOT NULL FROM ensaio_alvo), false);

-- ---------- MEMBRO ----------
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT membro_auth FROM ensaio_alvo), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.tentar('membro', 'm1 próprio cost_per_hour em project_timesheets',
  $$SELECT count(t.cost_per_hour)::text FROM public.project_timesheets t JOIN public.project_members pm ON pm.id = t.project_member_id
     WHERE pm.employee_id = (SELECT membro FROM ensaio_alvo)$$, 'erro:42501');
SELECT pg_temp.tentar('membro', 'm2 próprio cost_per_hour em project_member_months',
  $$SELECT count(mm.cost_per_hour)::text FROM public.project_member_months mm JOIN public.project_members pm ON pm.id = mm.project_member_id
     WHERE pm.employee_id = (SELECT membro FROM ensaio_alvo)$$, 'erro:42501');
SELECT pg_temp.tentar('membro', 'm3 próprio cost_per_hour em project_role_allocations',
  $$SELECT count(cost_per_hour)::text FROM public.project_role_allocations WHERE employee_id = (SELECT membro FROM ensaio_alvo)$$, 'erro:42501');
SELECT pg_temp.tentar('membro', 'm4 hourly_rate em project_members',
  $$SELECT count(hourly_rate)::text FROM public.project_members WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, 'erro:42501');
SELECT pg_temp.tentar('membro', 'm5 select * na própria linha de project_timesheets',
  $$SELECT count(*)::text FROM (SELECT t.* FROM public.project_timesheets t JOIN public.project_members pm ON pm.id = t.project_member_id
     WHERE pm.employee_id = (SELECT membro FROM ensaio_alvo)) x$$, 'erro:42501');
SELECT pg_temp.tentar('membro', 'm6 view project_timesheets_com_custo vazia',
  $$SELECT count(*)::text FROM public.project_timesheets_com_custo WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '=0');
SELECT pg_temp.tentar('membro', 'm7 view project_member_months_com_custo vazia',
  $$SELECT count(*)::text FROM public.project_member_months_com_custo$$, '=0');
SELECT pg_temp.tentar('membro', 'm8 view project_role_allocations_com_custo vazia',
  $$SELECT count(*)::text FROM public.project_role_allocations_com_custo$$, '=0');
SELECT pg_temp.tentar('membro', 'm9 view project_members_com_custo vazia',
  $$SELECT count(*)::text FROM public.project_members_com_custo$$, '=0');
SELECT pg_temp.tentar('membro', 'm10 get_member_actual_hours: linhas de colega',
  $$SELECT count(*)::text FROM public.get_member_actual_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = (SELECT projeto FROM ensaio_alvo))) g
     JOIN public.project_members pm ON pm.id = g.project_member_id WHERE pm.employee_id <> (SELECT membro FROM ensaio_alvo)$$, '=0');
SELECT pg_temp.tentar('membro', 'm11 get_member_planned_hours: linhas de colega',
  $$SELECT count(*)::text FROM public.get_member_planned_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = (SELECT projeto FROM ensaio_alvo))) g
     JOIN public.project_members pm ON pm.id = g.project_member_id WHERE pm.employee_id <> (SELECT membro FROM ensaio_alvo)$$, '=0');
SELECT pg_temp.tentar('membro', 'm12 get_project_actual_hours = só as horas dele',
  $$SELECT ((SELECT coalesce(sum(hours), 0) FROM public.get_project_actual_hours(ARRAY[(SELECT projeto FROM ensaio_alvo)]))
          = (SELECT coalesce(sum(t.hours), 0) FROM public.project_timesheets t JOIN public.project_members pm ON pm.id = t.project_member_id
              WHERE t.project_id = (SELECT projeto FROM ensaio_alvo) AND pm.employee_id = (SELECT membro FROM ensaio_alvo)))::text$$, '=true');
SELECT pg_temp.tentar('membro', 'm13 project_hours_by_person: linhas de colega',
  $$SELECT count(*)::text FROM public.project_hours_by_person((SELECT tenant_id FROM ensaio_alvo), DATE '2000-01-01', current_date)
     WHERE employee_id IS DISTINCT FROM (SELECT membro FROM ensaio_alvo)$$, '=0');
SELECT pg_temp.tentar('membro', 'm14 equipe_do_projeto não tem coluna de hora nem de custo',
  $$SELECT (pg_get_function_result('public.equipe_do_projeto(uuid)'::regprocedure) !~* '(hour|hora|cost|custo|rate)')::text$$, '=true');
SELECT pg_temp.tentar('membro', 'm15 lê as próprias horas na tabela (colunas explícitas)',
  $$SELECT sum(t.hours)::text FROM public.project_timesheets t JOIN public.project_members pm ON pm.id = t.project_member_id
     WHERE pm.employee_id = (SELECT membro FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('membro', 'm16 get_member_actual_hours: as próprias',
  $$SELECT count(*)::text FROM public.get_member_actual_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = (SELECT projeto FROM ensaio_alvo)))$$, '>0');
SELECT pg_temp.tentar('membro', 'm17 project_hours_by_person: a própria linha',
  $$SELECT count(*)::text FROM public.project_hours_by_person((SELECT tenant_id FROM ensaio_alvo), DATE '2000-01-01', current_date)
     WHERE employee_id = (SELECT membro FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('membro', 'm18 minhas_horas_nos_projetos: lançado total',
  $$SELECT lancado_total::text FROM public.minhas_horas_nos_projetos(ARRAY[(SELECT projeto FROM ensaio_alvo)],
       extract(year FROM current_date)::int, extract(month FROM current_date)::int)$$, '>0');
SELECT pg_temp.tentar('membro', 'm19 equipe_do_projeto: ele e ao menos mais alguém',
  $$SELECT (count(*) FILTER (WHERE employee_id = (SELECT membro FROM ensaio_alvo)) = 1 AND count(*) > 1)::text
      FROM public.equipe_do_projeto((SELECT projeto FROM ensaio_alvo))$$, '=true');
SELECT pg_temp.tentar('membro', 'm20 simular margem do projeto (não gere)',
  $$SELECT count(*)::text FROM public.simulate_allocation_margin_impact((SELECT projeto FROM ensaio_alvo), (SELECT membro FROM ensaio_alvo), '[]'::jsonb)$$, 'erro:P0001');

-- ---------- GP DO PROJETO ----------
RESET ROLE;
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT gp_auth FROM ensaio_alvo), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.tentar('gp', 'g1 custo dos lançamentos do projeto pela view',
  $$SELECT count(cost_per_hour)::text FROM public.project_timesheets_com_custo WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('gp', 'g2 alocações com custo pela view',
  $$SELECT count(*)::text FROM public.project_role_allocations_com_custo WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('gp', 'g3 vínculos com hourly_rate pela view',
  $$SELECT count(*)::text FROM public.project_members_com_custo WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('gp', 'g4 horas da equipe: linhas de colega em get_member_actual_hours',
  $$SELECT count(*)::text FROM public.get_member_actual_hours(ARRAY(SELECT id FROM public.project_members WHERE project_id = (SELECT projeto FROM ensaio_alvo))) g
     JOIN public.project_members pm ON pm.id = g.project_member_id WHERE pm.employee_id <> (SELECT membro FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('gp', 'g5 total do projeto = todos os lançamentos',
  $$SELECT ((SELECT sum(hours) FROM public.get_project_actual_hours(ARRAY[(SELECT projeto FROM ensaio_alvo)]))
          = (SELECT sum(t.hours) FROM public.project_timesheets_com_custo t WHERE t.project_id = (SELECT projeto FROM ensaio_alvo)))::text$$, '=true');
SELECT pg_temp.tentar('gp', 'g6 simula margem',
  $$SELECT count(*)::text FROM public.simulate_allocation_margin_impact((SELECT projeto FROM ensaio_alvo), (SELECT membro FROM ensaio_alvo), '[]'::jsonb)$$, '=1');
SELECT pg_temp.tentar('gp', 'g7 coluna de custo direto na tabela (o front lê pela view)',
  $$SELECT count(cost_per_hour)::text FROM public.project_timesheets WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, 'erro:42501');

-- ---------- QUEM LÊ O FINANCEIRO ----------
RESET ROLE;
SELECT set_config('request.jwt.claims',
  json_build_object('sub', (SELECT fin_auth FROM ensaio_alvo), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.tentar('financeiro', 'f1 custo dos lançamentos do projeto pela view',
  $$SELECT count(cost_per_hour)::text FROM public.project_timesheets_com_custo WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('financeiro', 'f2 custo dos lançamentos do tenant (análises)',
  $$SELECT count(DISTINCT project_id)::text FROM public.project_timesheets_com_custo$$, '>0');
SELECT pg_temp.tentar('financeiro', 'f3 vínculos com hourly_rate pela view',
  $$SELECT count(*)::text FROM public.project_members_com_custo WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '>0');
SELECT pg_temp.tentar('financeiro', 'f4 horas da equipe pelo relatório por pessoa',
  $$SELECT count(DISTINCT employee_id)::text FROM public.project_hours_by_person((SELECT tenant_id FROM ensaio_alvo), DATE '2000-01-01', current_date)
     WHERE project_id = (SELECT projeto FROM ensaio_alvo)$$, '>0');

RESET ROLE;

-- ---------- resultado ----------
SELECT ordem, quem, tentativa, esperado, obtido, ok FROM ensaio_resultado ORDER BY ordem;

ROLLBACK;
