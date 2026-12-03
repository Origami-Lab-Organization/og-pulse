-- US-0085 — escrita do projeto só de quem gere, provada contra o banco real, pelo papel da API.
--
-- O QUE PROVA (pessoas e projetos escolhidos por consulta, sem id fixo):
--   X  = projeto não concluído cujo GP tem financeiro:editar e projeto:editar, sem projeto:gerir-qualquer
--        (de preferência um projeto com lançamento)
--   GP = o gerente responsável por X
--   N  = Gerente da mesma conta (financeiro:editar + projeto:editar, sem projeto:gerir-qualquer) que
--        não gere X e não está alocado em X
--   A  = admin de projetos (projeto:gerir-qualquer + projeto:editar + financeiro:editar)
--   Y  = outro projeto da conta, sem lançamento
--
--   N  INSERT project_costs em X ........... recusado 42501
--   N  UPDATE project_financials de X ...... recusado (0 linhas)   (valor do contrato)
--   N  INSERT project_timesheets em X ...... recusado 42501        (não alocado)
--   N  DELETE projects X ................... recusado (0 linhas)
--   GP INSERT project_costs em X ........... aceito
--   GP UPDATE project_financials de X ...... aceito
--   GP INSERT project_timesheets em X ...... aceito                (hora de alguém da equipe)
--   GP DELETE projects X ................... recusado (0 linhas)
--   A  INSERT project_costs em X ........... aceito
--   A  UPDATE project_financials de X ...... aceito
--   A  INSERT project_timesheets em X ...... aceito
--   A  DELETE projects X ................... recusado PU001 (com lançamento) ou aceito (sem)
--   A  DELETE projects Y ................... aceito
--   N  UPDATE project_installments de X .... recusado (0 linhas)
--   N + conciliacao:receber (exceção na transação):
--      UPDATE project_installments de X .... aceito                (registrar faturada/recebida)
--      INSERT project_installments em X .... recusado 42501        (criar parcela é de quem gere)
--      INSERT project_costs em X ........... recusado 42501
--
-- NADA FICA GRAVADO, por duas travas:
--   1. cada tentativa roda numa subtransação que é SEMPRE desfeita (a escrita aceita levanta P0085
--      de propósito logo depois de executar); o resultado vai para a tabela temporária depois;
--   2. o arquivo abre BEGIN e não tem COMMIT: termina no SELECT do resultado (a ferramenta mostra
--      só o último resultado) e a transação cai no ROLLBACK quando a conexão fecha. No psql
--      interativo, digite ROLLBACK ao fim.
--
-- COMO RODAR:
--   ensaio da migration: cole a migration 20261203100000 na linha marcada abaixo;
--   depois de aplicada:  npx supabase db query --linked -f supabase/tests/us-0085-escrita-do-projeto.sql

BEGIN;

-- ---------- cole aqui a migration 20261203100000 (ensaio antes de aplicar) ----------

-- ---------- elenco (como postgres) ----------
CREATE TEMP TABLE us0085_ensaio (
  ordem serial,
  quem text,
  caso text,
  esperado text,
  resultado text,
  detalhe text
) ON COMMIT DROP;

CREATE TEMP TABLE us0085_elenco ON COMMIT DROP AS
SELECT x.id AS x_id, x.name AS x_nome, x.start_date AS x_inicio,
       public.projeto_tem_lancamento(x.id) AS x_tem_lancamento,
       (SELECT count(*) FROM public.project_installments i WHERE i.project_id = x.id) AS x_parcelas,
       x.tenant_id AS x_tenant,
       gp.auth_id AS gp_uid, gp.nome AS gp_nome,
       n.auth_id AS n_uid, n.nome AS n_nome,
       a.auth_id AS a_uid, a.nome AS a_nome,
       m.id AS membro_id, d.dia AS dia_livre,
       y.id AS y_id, y.name AS y_nome
FROM public.projects x
JOIN public.employees gp ON gp.id = x.manager_id AND gp.tenant_id = x.tenant_id AND gp.auth_id IS NOT NULL
CROSS JOIN LATERAL (
  SELECT e.id, e.auth_id, e.nome FROM public.employees e
  WHERE e.tenant_id = x.tenant_id AND e.auth_id IS NOT NULL AND e.id <> gp.id
    AND public.has_capability(e.auth_id, x.tenant_id, 'financeiro:editar')
    AND public.has_capability(e.auth_id, x.tenant_id, 'projeto:editar')
    AND NOT public.has_capability(e.auth_id, x.tenant_id, 'projeto:gerir-qualquer')
    AND NOT EXISTS (SELECT 1 FROM public.project_members pm WHERE pm.project_id = x.id AND pm.employee_id = e.id)
  ORDER BY (SELECT count(*) FROM public.projects o WHERE o.manager_id = e.id) DESC, e.nome
  LIMIT 1) n
CROSS JOIN LATERAL (
  SELECT e.auth_id, e.nome FROM public.employees e
  WHERE e.tenant_id = x.tenant_id AND e.auth_id IS NOT NULL
    AND public.has_capability(e.auth_id, x.tenant_id, 'projeto:gerir-qualquer')
    AND public.has_capability(e.auth_id, x.tenant_id, 'projeto:editar')
    AND public.has_capability(e.auth_id, x.tenant_id, 'financeiro:editar')
  ORDER BY e.nome
  LIMIT 1) a
CROSS JOIN LATERAL (
  SELECT pm.id FROM public.project_members pm
  WHERE pm.project_id = x.id AND pm.employee_id IS NOT NULL
  ORDER BY pm.id
  LIMIT 1) m
CROSS JOIN LATERAL (
  SELECT g.dia::date AS dia
  FROM generate_series(
         x.start_date,
         CASE WHEN coalesce(x.is_continuous, false) OR x.end_date IS NULL THEN x.start_date + 365 ELSE x.end_date END,
         interval '1 day') AS g(dia)
  WHERE NOT EXISTS (SELECT 1 FROM public.project_timesheets t
                    WHERE t.project_member_id = m.id AND t.work_date = g.dia::date)
  ORDER BY g.dia
  LIMIT 1) d
LEFT JOIN LATERAL (
  SELECT p2.id, p2.name FROM public.projects p2
  WHERE p2.tenant_id = x.tenant_id AND p2.id <> x.id AND NOT public.projeto_tem_lancamento(p2.id)
  ORDER BY p2.created_at DESC
  LIMIT 1) y ON true
WHERE x.portfolio_stage <> 'completed'
  AND x.start_date IS NOT NULL
  AND public.has_capability(gp.auth_id, x.tenant_id, 'financeiro:editar')
  AND public.has_capability(gp.auth_id, x.tenant_id, 'projeto:editar')
  AND NOT public.has_capability(gp.auth_id, x.tenant_id, 'projeto:gerir-qualquer')
ORDER BY public.projeto_tem_lancamento(x.id) DESC,
         EXISTS (SELECT 1 FROM public.project_installments i WHERE i.project_id = x.id) DESC,
         x.created_at DESC
LIMIT 1;

INSERT INTO us0085_ensaio (quem, caso, resultado)
SELECT 'elenco', 'quem e onde',
       coalesce((SELECT format('X=%s (lançamento: %s, parcelas: %s) | GP=%s | N=%s | A=%s | Y=%s | dia livre=%s',
                               x_nome, x_tem_lancamento, x_parcelas, gp_nome, n_nome, a_nome, coalesce(y_nome, '—'), dia_livre)
                 FROM us0085_elenco), 'elenco não encontrado: nenhum projeto com GP, Gerente de fora e admin');

INSERT INTO us0085_ensaio (quem, caso, resultado)
SELECT 'catálogo', 'policies de escrita em project_timesheets',
       string_agg(policyname || ' (' || cmd || ')', ' | ' ORDER BY policyname)
FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'project_timesheets' AND cmd <> 'SELECT';

INSERT INTO us0085_ensaio (quem, caso, resultado)
SELECT 'catálogo', 'gatilho trg_projects_guarda_exclusao',
       CASE WHEN EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.projects'::regclass
                          AND tgname = 'trg_projects_guarda_exclusao') THEN 'presente' ELSE 'AUSENTE' END;

-- Uma tentativa pelo papel da API. A escrita aceita é desfeita na hora (P0085); a recusa por RLS
-- em UPDATE/DELETE não dá erro, filtra: 0 linhas.
CREATE FUNCTION pg_temp.tentar(_quem text, _uid uuid, _caso text, _esperado text, _sql text)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  _n bigint;
  _res text;
  _det text;
BEGIN
  BEGIN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', _uid, 'role', 'authenticated')::text, true);
    SET LOCAL ROLE authenticated;
    EXECUTE _sql;
    GET DIAGNOSTICS _n = ROW_COUNT;
    RAISE EXCEPTION USING ERRCODE = 'P0085', MESSAGE = _n::text;
  EXCEPTION
    WHEN SQLSTATE 'P0085' THEN
      _res := CASE WHEN SQLERRM = '0' THEN 'recusado (0 linhas)' ELSE 'aceito' END;
      _det := SQLERRM || ' linha(s)';
    WHEN OTHERS THEN
      _res := 'recusado ' || SQLSTATE;
      _det := SQLERRM;
  END;
  INSERT INTO us0085_ensaio (quem, caso, esperado, resultado, detalhe)
  VALUES (_quem, _caso, _esperado, _res, _det);
END;
$$;

-- ---------- Gerente que não é GP de X nem está alocado nele ----------
SELECT pg_temp.tentar('N (Gerente de outro projeto)', n_uid, 'INSERT project_costs em X', 'recusado 42501',
  format($q$INSERT INTO public.project_costs (project_id, category, description, cost_date) VALUES (%L, 'other', 'ensaio US-0085', %L)$q$, x_id, x_inicio))
FROM us0085_elenco;
SELECT pg_temp.tentar('N (Gerente de outro projeto)', n_uid, 'UPDATE project_financials (valor do contrato) de X', 'recusado (0 linhas)',
  format('UPDATE public.project_financials SET total_value = total_value WHERE project_id = %L', x_id))
FROM us0085_elenco;
SELECT pg_temp.tentar('N (Gerente de outro projeto)', n_uid, 'INSERT project_timesheets em X (não alocado)', 'recusado 42501',
  format('INSERT INTO public.project_timesheets (project_id, project_member_id, work_date, hours) VALUES (%L, %L, %L, 1)', x_id, membro_id, dia_livre))
FROM us0085_elenco;
SELECT pg_temp.tentar('N (Gerente de outro projeto)', n_uid, 'DELETE projects X', 'recusado (0 linhas)',
  format('DELETE FROM public.projects WHERE id = %L', x_id))
FROM us0085_elenco;

-- ---------- GP de X ----------
SELECT pg_temp.tentar('GP de X', gp_uid, 'INSERT project_costs em X', 'aceito',
  format($q$INSERT INTO public.project_costs (project_id, category, description, cost_date) VALUES (%L, 'other', 'ensaio US-0085', %L)$q$, x_id, x_inicio))
FROM us0085_elenco;
SELECT pg_temp.tentar('GP de X', gp_uid, 'UPDATE project_financials (valor do contrato) de X', 'aceito',
  format('UPDATE public.project_financials SET total_value = total_value WHERE project_id = %L', x_id))
FROM us0085_elenco;
SELECT pg_temp.tentar('GP de X', gp_uid, 'INSERT project_timesheets em X (hora da equipe)', 'aceito',
  format('INSERT INTO public.project_timesheets (project_id, project_member_id, work_date, hours) VALUES (%L, %L, %L, 1)', x_id, membro_id, dia_livre))
FROM us0085_elenco;
SELECT pg_temp.tentar('GP de X', gp_uid, 'DELETE projects X', 'recusado (0 linhas)',
  format('DELETE FROM public.projects WHERE id = %L', x_id))
FROM us0085_elenco;

-- ---------- admin de projetos ----------
SELECT pg_temp.tentar('A (admin)', a_uid, 'INSERT project_costs em X', 'aceito',
  format($q$INSERT INTO public.project_costs (project_id, category, description, cost_date) VALUES (%L, 'other', 'ensaio US-0085', %L)$q$, x_id, x_inicio))
FROM us0085_elenco;
SELECT pg_temp.tentar('A (admin)', a_uid, 'UPDATE project_financials (valor do contrato) de X', 'aceito',
  format('UPDATE public.project_financials SET total_value = total_value WHERE project_id = %L', x_id))
FROM us0085_elenco;
SELECT pg_temp.tentar('A (admin)', a_uid, 'INSERT project_timesheets em X', 'aceito',
  format('INSERT INTO public.project_timesheets (project_id, project_member_id, work_date, hours) VALUES (%L, %L, %L, 1)', x_id, membro_id, dia_livre))
FROM us0085_elenco;
SELECT pg_temp.tentar('A (admin)', a_uid, 'DELETE projects X', CASE WHEN x_tem_lancamento THEN 'recusado PU001' ELSE 'aceito' END,
  format('DELETE FROM public.projects WHERE id = %L', x_id))
FROM us0085_elenco;
SELECT pg_temp.tentar('A (admin)', a_uid, 'DELETE projects Y (sem lançamento)', 'aceito',
  format('DELETE FROM public.projects WHERE id = %L', y_id))
FROM us0085_elenco
WHERE y_id IS NOT NULL;

-- ---------- parcelas: quem gere ou quem confere o contas a receber ----------
SELECT pg_temp.tentar('N (Gerente de outro projeto)', n_uid, 'UPDATE project_installments de X', 'recusado (0 linhas)',
  format('UPDATE public.project_installments SET status = status WHERE project_id = %L', x_id))
FROM us0085_elenco WHERE x_parcelas > 0;

-- N ganha conciliacao:receber por exceção, só nesta transação (como o perfil do financeiro).
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT n_uid, x_tenant, 'conciliacao:receber', true, 'ensaio US-0085 (desfeito no ROLLBACK)'
FROM us0085_elenco
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = true;

SELECT pg_temp.tentar('N + conciliacao:receber', n_uid, 'UPDATE project_installments de X (registrar recebida)', 'aceito',
  format('UPDATE public.project_installments SET status = status WHERE project_id = %L', x_id))
FROM us0085_elenco WHERE x_parcelas > 0;
SELECT pg_temp.tentar('N + conciliacao:receber', n_uid, 'INSERT project_installments em X', 'recusado 42501',
  format($q$INSERT INTO public.project_installments (project_id, installment_number, value, due_date) VALUES (%L, 999, 1, %L)$q$, x_id, x_inicio))
FROM us0085_elenco;
SELECT pg_temp.tentar('N + conciliacao:receber', n_uid, 'INSERT project_costs em X', 'recusado 42501',
  format($q$INSERT INTO public.project_costs (project_id, category, description, cost_date) VALUES (%L, 'other', 'ensaio US-0085', %L)$q$, x_id, x_inicio))
FROM us0085_elenco;

-- ---------- resultado (último comando; sem COMMIT) ----------
SELECT ordem, quem, caso, esperado, resultado,
       CASE WHEN esperado IS NULL THEN '—' WHEN resultado = esperado THEN 'PASSOU' ELSE 'FALHOU' END AS confere,
       detalhe
FROM us0085_ensaio
ORDER BY ordem;
