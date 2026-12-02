-- US-0075 — Perfis de acesso: quem troca o perfil de quem, provado contra as policies reais.
--
-- O QUE PROVA (conta Origami, tenant 93e40db0-4946-48ba-b40f-7ee9d02734e0), com o mesmo
-- INSERT ... ON CONFLICT (user_id, tenant_id) DO UPDATE que o PostgREST monta para o
-- `accessProfileService.assignRole` da aba Pessoas:
--   r1  um admin troca o perfil de outra pessoa .......................... grava
--   r2  o admin não troca o próprio perfil .............................. RLS recusa (42501)
--   r3  o super-admin não é rebaixado (trg_guarda_perfil_do_super_admin) . recusa (42501)
--   r4  quem não tem pessoa:editar-papel não troca nada (upsert) ......... RLS recusa (42501)
--   r5  idem, por UPDATE direto: a linha nem é visível ................... 0 linhas, nada muda
--   r6  a conta não fica sem quem gere perfis (assert_tenant_keeps_profile_admin):
--       6a pelo admin, tirando a capacidade do próprio perfil na matriz .. recusa (23514)
--       6b mesmo sem RLS (service role), movendo o último que gere ...... recusa (23514)
--
-- Por que r6 tem preparação: pela aba Pessoas esse estado é inalcançável. Quem troca não
-- troca o próprio perfil (r2), então continua gerindo; e o super-admin conta sempre como
-- quem gere (`has_capability` responde sim para ele). Para a guarda ter o que guardar, a
-- preparação — como postgres, dentro desta transação — tira o super-admin da conta e
-- passa os outros admins para outro perfil. A guarda é DEFERRED (avalia no COMMIT); aqui ela
-- vira IMMEDIATE, senão nunca seria avaliada num ROLLBACK (a lição do PUL-256).
--
-- As pessoas não estão fixas no arquivo: o script escolhe, pelo dado atual, um admin ativo
-- que não é o super-admin (A), outro admin (B), um colaborador ativo sem a capacidade (C) e
-- um perfil sem a capacidade (o "outro perfil").
--
-- COMO RODAR (produção, nada fica gravado):
--   npx supabase db query --linked -f supabase/tests/us-0075-perfis.sql
--
-- O comando mostra só a última instrução, então o resultado sai como o ERRO final
-- "RES: {...}" — e esse erro é também o que garante que nada é gravado: a transação aberta
-- no BEGIN aborta ali. Todos os itens devem dizer PASSOU.

BEGIN;

SET CONSTRAINTS ALL IMMEDIATE;

-- ---------- quem é quem (como postgres, antes de assumir alguém) ----------
SELECT set_config('us0075.t', '93e40db0-4946-48ba-b40f-7ee9d02734e0', true);
SELECT set_config('us0075.sa', (SELECT super_admin_user_id::text FROM public.tenants WHERE id = current_setting('us0075.t')::uuid), true);

CREATE TEMP TABLE us0075_admins ON COMMIT DROP AS
SELECT utr.user_id, utr.role_id, row_number() OVER (ORDER BY e.nome) AS n
FROM public.user_tenant_roles utr
JOIN public.employees e ON e.auth_id = utr.user_id AND e.tenant_id = utr.tenant_id
WHERE utr.tenant_id = current_setting('us0075.t')::uuid
  AND e.status = 'ativo'
  AND utr.user_id::text <> current_setting('us0075.sa')
  AND public.has_capability(utr.user_id, utr.tenant_id, 'pessoa:editar-papel');

SELECT set_config('us0075.a', (SELECT user_id::text FROM us0075_admins WHERE n = 1), true);
SELECT set_config('us0075.b', (SELECT user_id::text FROM us0075_admins WHERE n = 2), true);
SELECT set_config('us0075.papel_admin', (SELECT role_id::text FROM us0075_admins WHERE n = 1), true);
SELECT set_config('us0075.c', (
  SELECT utr.user_id::text
  FROM public.user_tenant_roles utr
  JOIN public.employees e ON e.auth_id = utr.user_id AND e.tenant_id = utr.tenant_id
  WHERE utr.tenant_id = current_setting('us0075.t')::uuid
    AND e.status = 'ativo'
    AND NOT public.has_capability(utr.user_id, utr.tenant_id, 'pessoa:editar-papel')
  ORDER BY e.nome LIMIT 1), true);
SELECT set_config('us0075.c_papel', (SELECT role_id::text FROM public.user_tenant_roles WHERE user_id::text = current_setting('us0075.c') AND tenant_id = current_setting('us0075.t')::uuid), true);
SELECT set_config('us0075.outro', (
  SELECT r.id::text
  FROM public.tenant_roles r
  WHERE r.tenant_id = current_setting('us0075.t')::uuid
    AND r.id::text NOT IN (current_setting('us0075.papel_admin'), current_setting('us0075.c_papel'))
    AND NOT EXISTS (SELECT 1 FROM public.role_capabilities rc WHERE rc.role_id = r.id AND rc.capability = 'pessoa:editar-papel' AND rc.enabled)
  ORDER BY r.name LIMIT 1), true);

-- O mesmo upsert do PostgREST (`assignRole`), como função temporária para os itens abaixo.
CREATE FUNCTION pg_temp.trocar_perfil(_user text, _role text) RETURNS void LANGUAGE sql AS $$
  INSERT INTO public.user_tenant_roles (user_id, tenant_id, role_id, updated_at, updated_by)
  VALUES (_user::uuid, current_setting('us0075.t')::uuid, _role::uuid, now(), auth.uid())
  ON CONFLICT (user_id, tenant_id) DO UPDATE
    SET user_id = EXCLUDED.user_id, tenant_id = EXCLUDED.tenant_id, role_id = EXCLUDED.role_id,
        updated_at = EXCLUDED.updated_at, updated_by = EXCLUDED.updated_by;
$$;
GRANT EXECUTE ON FUNCTION pg_temp.trocar_perfil(text, text) TO authenticated;

-- Recusa esperada: PASSOU se o banco recusou com o código e o trecho de mensagem esperados.
CREATE FUNCTION pg_temp.esperar_recusa(_item text, _sql text, _estado text, _trecho text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE _sql;
  PERFORM set_config('us0075.' || _item, 'FALHOU: o banco aceitou', true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0075.' || _item,
    CASE WHEN SQLSTATE = _estado AND SQLERRM ILIKE '%' || _trecho || '%' THEN 'PASSOU (' || SQLSTATE || ')'
         ELSE 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM END, true);
END;
$$;
GRANT EXECUTE ON FUNCTION pg_temp.esperar_recusa(text, text, text, text) TO authenticated;

-- ---------- como o admin A ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0075.a'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$
BEGIN
  PERFORM pg_temp.trocar_perfil(current_setting('us0075.c'), current_setting('us0075.outro'));
  PERFORM set_config('us0075.r1',
    CASE WHEN (SELECT role_id::text FROM public.user_tenant_roles
               WHERE user_id::text = current_setting('us0075.c') AND tenant_id = current_setting('us0075.t')::uuid)
              = current_setting('us0075.outro')
         THEN 'PASSOU' ELSE 'FALHOU: não gravou' END, true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0075.r1', 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM, true);
END $$;

SELECT pg_temp.esperar_recusa('r2',
  format('SELECT pg_temp.trocar_perfil(%L, %L)', current_setting('us0075.a'), current_setting('us0075.outro')),
  '42501', 'row-level security');

SELECT pg_temp.esperar_recusa('r3',
  format('SELECT pg_temp.trocar_perfil(%L, %L)', current_setting('us0075.sa'), current_setting('us0075.outro')),
  '42501', 'super-admin');

-- ---------- como o colaborador C ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0075.c'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.esperar_recusa('r4',
  format('SELECT pg_temp.trocar_perfil(%L, %L)', current_setting('us0075.b'), current_setting('us0075.outro')),
  '42501', 'row-level security');

DO $$
DECLARE _n int;
BEGIN
  UPDATE public.user_tenant_roles SET role_id = current_setting('us0075.outro')::uuid
  WHERE user_id::text = current_setting('us0075.b') AND tenant_id = current_setting('us0075.t')::uuid;
  GET DIAGNOSTICS _n = ROW_COUNT;
  PERFORM set_config('us0075.r5_linhas', _n::text, true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0075.r5_linhas', 'erro ' || SQLSTATE, true);
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
SELECT set_config('us0075.r5',
  CASE WHEN current_setting('us0075.r5_linhas') = '0'
        AND (SELECT role_id::text FROM public.user_tenant_roles
             WHERE user_id::text = current_setting('us0075.b') AND tenant_id = current_setting('us0075.t')::uuid)
            = current_setting('us0075.papel_admin')
       THEN 'PASSOU (0 linhas)' ELSE 'FALHOU: ' || current_setting('us0075.r5_linhas') || ' linha(s)' END, true);

-- ---------- r6: preparação como postgres (sem claims = service role) ----------
UPDATE public.tenants SET super_admin_user_id = NULL WHERE id = current_setting('us0075.t')::uuid;
DELETE FROM public.user_capability_overrides
WHERE tenant_id = current_setting('us0075.t')::uuid AND capability = 'pessoa:editar-papel';
UPDATE public.user_tenant_roles SET role_id = current_setting('us0075.outro')::uuid
WHERE tenant_id = current_setting('us0075.t')::uuid
  AND user_id::text <> current_setting('us0075.a')
  AND public.has_capability(user_id, tenant_id, 'pessoa:editar-papel');
SELECT set_config('us0075.r6_sobrou',
  (SELECT count(*)::text FROM public.user_tenant_roles
   WHERE tenant_id = current_setting('us0075.t')::uuid
     AND public.has_capability(user_id, tenant_id, 'pessoa:editar-papel')), true);

-- 6a: o admin A, único que gere, tenta tirar a capacidade do próprio perfil pela matriz.
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0075.a'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.esperar_recusa('r6a',
  format($f$UPDATE public.role_capabilities SET enabled = false WHERE role_id = %L::uuid AND capability = 'pessoa:editar-papel'$f$,
         current_setting('us0075.papel_admin')),
  '23514', 'sem ninguem capaz de gerir perfis');

-- 6b: sem RLS, mover o último que gere para outro perfil.
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);
SELECT pg_temp.esperar_recusa('r6b',
  format('UPDATE public.user_tenant_roles SET role_id = %L::uuid WHERE user_id = %L::uuid AND tenant_id = %L::uuid',
         current_setting('us0075.outro'), current_setting('us0075.a'), current_setting('us0075.t')),
  '23514', 'sem ninguem capaz de gerir perfis');

-- ---------- resultado (e o aborto que desfaz tudo) ----------
DO $$
BEGIN
  RAISE EXCEPTION 'RES: %', json_build_object(
    'pessoas', json_build_object(
      'admin_A', current_setting('us0075.a') IS NOT NULL AND current_setting('us0075.a') <> '',
      'admin_B', current_setting('us0075.b') IS NOT NULL AND current_setting('us0075.b') <> '',
      'colaborador_C', current_setting('us0075.c') IS NOT NULL AND current_setting('us0075.c') <> '',
      'outro_perfil', (SELECT name FROM public.tenant_roles WHERE id::text = current_setting('us0075.outro'))),
    'r1_admin_troca_outra_pessoa', current_setting('us0075.r1'),
    'r2_admin_nao_troca_o_proprio', current_setting('us0075.r2'),
    'r3_super_admin_nao_e_rebaixado', current_setting('us0075.r3'),
    'r4_sem_capacidade_nao_troca_upsert', current_setting('us0075.r4'),
    'r5_sem_capacidade_nao_troca_update', current_setting('us0075.r5'),
    'r6_preparacao_quem_gere', current_setting('us0075.r6_sobrou'),
    'r6a_matriz_nao_deixa_sem_quem_gere', current_setting('us0075.r6a'),
    'r6b_banco_nao_deixa_sem_quem_gere', current_setting('us0075.r6b'));
END $$;

ROLLBACK;
