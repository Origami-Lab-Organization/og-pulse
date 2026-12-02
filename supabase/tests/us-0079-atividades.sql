-- US-0079 — Atividades internas padrão do Pulse e da empresa, provadas contra o banco real.
--
-- O QUE PROVA (com a guarda `trg_activity_types_guarda_padrao` presente):
--   backfill  por conta: quantas padrão, quantas viraram padrão (já existiam), quantas foram
--             criadas, e que nenhuma atividade, lançamento ou hora sumiu ou mudou
--   r1  renomear uma padrão ................................... recusa (PU001)
--   r2  excluir uma padrão .................................... recusa (PU001)
--   r3  desligar e religar uma padrão ......................... grava
--   r4  mudar o centro de custo e quem lança numa padrão ...... grava
--   r5  criar, editar e excluir uma da empresa ................ grava
--   r6  criar da empresa com o nome de uma padrão ("férias") .. recusa (PU001)
--   r7  renomear uma da empresa para o nome de uma padrão ..... recusa (PU001)
--   r8  criar uma atividade já marcada como padrão ............ recusa (PU001)
--   r9  desmarcar uma padrão .................................. recusa (PU001)
--   r10 conta nova nasce com as 5 padrão
--   r11 normalização do nome (maiúsculas, acentos, espaços)
-- r1 a r9 rodam como o admin da Origami pelo papel `authenticated`, o mesmo caminho do PostgREST:
-- a recusa vale pela API, não só pela tela.
--
-- COMO RODAR (produção, nada fica gravado):
--   npx supabase db query --linked -f supabase/tests/us-0079-atividades.sql
-- O comando mostra só a última instrução: o resultado sai como o ERRO final "RES: {...}", e esse
-- erro também garante que nada é gravado (a transação aberta no BEGIN aborta ali).
--
-- ENSAIO DA MIGRATION: o mesmo arquivo com a migration colada na linha marcada abaixo
-- ("depois da migration"). Aí o retrato "antes" é de antes da migration, e o backfill mostra o que
-- ela marcou e criou. Rodado depois de aplicada, o retrato é o de agora: "criadas" dá 0.

BEGIN;

-- ---------- retrato de antes (como postgres) ----------
CREATE TEMP TABLE IF NOT EXISTS us0079_atividades_antes ON COMMIT DROP AS
SELECT a.id, a.tenant_id FROM public.activity_types a;

CREATE TEMP TABLE IF NOT EXISTS us0079_contas_antes ON COMMIT DROP AS
SELECT t.id AS tenant_id,
  (SELECT count(*) FROM public.activity_types a WHERE a.tenant_id = t.id) AS atividades,
  (SELECT count(*) FROM public.activity_timesheets x WHERE x.tenant_id = t.id) AS lancamentos,
  (SELECT coalesce(sum(x.hours), 0) FROM public.activity_timesheets x WHERE x.tenant_id = t.id) AS horas,
  (SELECT md5(coalesce(string_agg(x.id::text || x.activity_type_id::text || x.hours::text, ',' ORDER BY x.id), ''))
     FROM public.activity_timesheets x WHERE x.tenant_id = t.id) AS assinatura
FROM public.tenants t;

-- ---------- depois da migration ----------

SELECT set_config('us0079.t', '93e40db0-4946-48ba-b40f-7ee9d02734e0', true);
SELECT set_config('us0079.gatilho', (
  SELECT count(*)::text FROM pg_trigger
  WHERE tgrelid = 'public.activity_types'::regclass AND tgname = 'trg_activity_types_guarda_padrao'), true);

SELECT set_config('us0079.backfill', (
  SELECT json_object_agg(t.name, json_build_object(
    'padrao', (SELECT count(*) FROM public.activity_types a WHERE a.tenant_id = t.id AND a.atividade_padrao IS NOT NULL),
    'viraram_padrao', (SELECT count(*) FROM public.activity_types a JOIN us0079_atividades_antes b ON b.id = a.id
                       WHERE a.tenant_id = t.id AND a.atividade_padrao IS NOT NULL),
    'criadas', (SELECT count(*) FROM public.activity_types a
                WHERE a.tenant_id = t.id AND a.atividade_padrao IS NOT NULL
                  AND NOT EXISTS (SELECT 1 FROM us0079_atividades_antes b WHERE b.id = a.id)),
    'nomes', (SELECT string_agg(a.name, ', ' ORDER BY p.ordem) FROM public.activity_types a
              JOIN public.atividades_padrao() p ON p.chave = a.atividade_padrao WHERE a.tenant_id = t.id),
    'atividades', h.atividades || ' -> ' || (SELECT count(*) FROM public.activity_types a WHERE a.tenant_id = t.id),
    'sumiram', (SELECT count(*) FROM us0079_atividades_antes b
                WHERE b.tenant_id = t.id AND NOT EXISTS (SELECT 1 FROM public.activity_types a WHERE a.id = b.id)),
    'lancamentos', h.lancamentos || ' -> ' || (SELECT count(*) FROM public.activity_timesheets x WHERE x.tenant_id = t.id),
    'horas', h.horas || ' -> ' || (SELECT coalesce(sum(x.hours), 0) FROM public.activity_timesheets x WHERE x.tenant_id = t.id),
    'horas_intactas', h.assinatura = (
      SELECT md5(coalesce(string_agg(x.id::text || x.activity_type_id::text || x.hours::text, ',' ORDER BY x.id), ''))
      FROM public.activity_timesheets x WHERE x.tenant_id = t.id)
  ) ORDER BY t.name)
  FROM public.tenants t JOIN us0079_contas_antes h ON h.tenant_id = t.id)::text, true);

-- Ingredientes de r4 e r5 (como postgres): outro centro ativo e uma pessoa ativa da conta.
SELECT set_config('us0079.adm', (
  SELECT id::text FROM public.activity_types
  WHERE tenant_id = current_setting('us0079.t')::uuid AND atividade_padrao = 'administrativo'), true);
SELECT set_config('us0079.outro_centro', (
  SELECT cc.id::text FROM public.cost_centers cc
  WHERE cc.tenant_id = current_setting('us0079.t')::uuid AND cc.is_active
    AND cc.id <> (SELECT cost_center_id FROM public.activity_types WHERE id::text = current_setting('us0079.adm'))
  ORDER BY cc.name LIMIT 1), true);
SELECT set_config('us0079.pessoa', (
  SELECT e.id::text FROM public.employees e
  WHERE e.tenant_id = current_setting('us0079.t')::uuid AND e.status = 'ativo' ORDER BY e.nome LIMIT 1), true);

-- Recusa esperada: PASSOU se o banco recusou com o código e o trecho de mensagem esperados.
CREATE FUNCTION pg_temp.esperar_recusa(_item text, _sql text, _estado text, _trecho text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE _sql;
  PERFORM set_config('us0079.' || _item, 'FALHOU: o banco aceitou', true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0079.' || _item,
    CASE WHEN SQLSTATE = _estado AND SQLERRM ILIKE '%' || _trecho || '%' THEN 'PASSOU (' || SQLSTATE || ': ' || SQLERRM || ')'
         ELSE 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM END, true);
END;
$$;
GRANT EXECUTE ON FUNCTION pg_temp.esperar_recusa(text, text, text, text) TO authenticated;

-- ---------- como o admin da Origami, pelo papel da API ----------
SELECT set_config('request.jwt.claims', '{"sub":"181b9c3c-b82a-4152-bc63-fce44e6e2252","role":"authenticated"}', true);
SET LOCAL ROLE authenticated;

SELECT pg_temp.esperar_recusa('r1',
  format('UPDATE public.activity_types SET name = %L WHERE id = %L::uuid', 'Administração', current_setting('us0079.adm')),
  'PU001', 'nome da atividade padrão');

SELECT pg_temp.esperar_recusa('r2',
  format('DELETE FROM public.activity_types WHERE id = %L::uuid', current_setting('us0079.adm')),
  'PU001', 'não se exclui');

DO $$
DECLARE
  _n int;
  _m int;
BEGIN
  UPDATE public.activity_types SET is_active = false, updated_at = now() WHERE id = current_setting('us0079.adm')::uuid;
  GET DIAGNOSTICS _n = ROW_COUNT;
  UPDATE public.activity_types SET is_active = true, updated_at = now() WHERE id = current_setting('us0079.adm')::uuid;
  GET DIAGNOSTICS _m = ROW_COUNT;
  PERFORM set_config('us0079.r3', CASE WHEN _n = 1 AND _m = 1 THEN 'PASSOU' ELSE 'FALHOU: ' || _n || '/' || _m || ' linhas' END, true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0079.r3', 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM, true);
END $$;

DO $$
DECLARE
  _ok boolean;
BEGIN
  UPDATE public.activity_types
  SET cost_center_id = current_setting('us0079.outro_centro')::uuid, applies_to_all = false, updated_at = now()
  WHERE id = current_setting('us0079.adm')::uuid;
  DELETE FROM public.activity_type_employees WHERE activity_type_id = current_setting('us0079.adm')::uuid;
  INSERT INTO public.activity_type_employees (activity_type_id, employee_id)
  VALUES (current_setting('us0079.adm')::uuid, current_setting('us0079.pessoa')::uuid);
  SELECT a.cost_center_id::text = current_setting('us0079.outro_centro') AND NOT a.applies_to_all
     AND EXISTS (SELECT 1 FROM public.activity_type_employees e WHERE e.activity_type_id = a.id)
  INTO _ok FROM public.activity_types a WHERE a.id = current_setting('us0079.adm')::uuid;
  PERFORM set_config('us0079.r4', CASE WHEN _ok THEN 'PASSOU' ELSE 'FALHOU: não gravou' END, true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0079.r4', 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM, true);
END $$;

DO $$
DECLARE
  _id uuid;
  _nome text;
  _n int;
BEGIN
  INSERT INTO public.activity_types (tenant_id, name, cost_center_id, applies_to_all)
  VALUES (current_setting('us0079.t')::uuid, 'Atividade de teste US-0079', current_setting('us0079.outro_centro')::uuid, true)
  RETURNING id INTO _id;
  UPDATE public.activity_types SET name = 'Atividade de teste US-0079 (editada)', description = 'teste' WHERE id = _id;
  SELECT name INTO _nome FROM public.activity_types WHERE id = _id;
  PERFORM set_config('us0079.empresa_id', _id::text, true);
  DELETE FROM public.activity_types WHERE id = _id;
  GET DIAGNOSTICS _n = ROW_COUNT;
  PERFORM set_config('us0079.r5',
    CASE WHEN _nome = 'Atividade de teste US-0079 (editada)' AND _n = 1 THEN 'PASSOU' ELSE 'FALHOU: ' || coalesce(_nome, '-') || ' / ' || _n END, true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0079.r5', 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM, true);
END $$;

SELECT pg_temp.esperar_recusa('r6',
  format('INSERT INTO public.activity_types (tenant_id, name, cost_center_id) VALUES (%L::uuid, %L, %L::uuid)',
         current_setting('us0079.t'), '  férias ', current_setting('us0079.outro_centro')),
  'PU001', 'já é uma atividade padrão');

SELECT pg_temp.esperar_recusa('r7',
  format('UPDATE public.activity_types SET name = %L WHERE tenant_id = %L::uuid AND atividade_padrao IS NULL AND id = (SELECT id FROM public.activity_types WHERE tenant_id = %L::uuid AND atividade_padrao IS NULL ORDER BY name LIMIT 1)',
         'MARKETING', current_setting('us0079.t'), current_setting('us0079.t')),
  'PU001', 'já é uma atividade padrão');

SELECT pg_temp.esperar_recusa('r8',
  format('INSERT INTO public.activity_types (tenant_id, name, cost_center_id, atividade_padrao) VALUES (%L::uuid, %L, %L::uuid, %L)',
         current_setting('us0079.t'), 'Outra', current_setting('us0079.outro_centro'), 'ferias'),
  'PU001', 'só o Pulse cria');

SELECT pg_temp.esperar_recusa('r9',
  format('UPDATE public.activity_types SET atividade_padrao = NULL WHERE id = %L::uuid', current_setting('us0079.adm')),
  'PU001', 'Só o Pulse marca');

-- ---------- conta nova (como o autocadastro: sem usuário na sessão) ----------
RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

DO $$
DECLARE
  _t uuid;
  _nomes text;
BEGIN
  INSERT INTO public.tenants (name) VALUES ('Conta de teste US-0079') RETURNING id INTO _t;
  SELECT string_agg(a.name || CASE WHEN a.is_active AND a.applies_to_all AND a.cost_center_id IS NOT NULL THEN '' ELSE '(?)' END,
                    ', ' ORDER BY p.ordem)
  INTO _nomes
  FROM public.activity_types a JOIN public.atividades_padrao() p ON p.chave = a.atividade_padrao
  WHERE a.tenant_id = _t;
  PERFORM set_config('us0079.r10',
    CASE WHEN _nomes = 'Administrativo, Comercial, Marketing, Atestado médico, Férias' THEN 'PASSOU (' || _nomes || ')'
         ELSE 'FALHOU: ' || coalesce(_nomes, 'nenhuma') END, true);
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('us0079.r10', 'FALHOU: ' || SQLSTATE || ' ' || SQLERRM, true);
END $$;

SELECT set_config('us0079.r11',
  CASE WHEN public.normalizar_nome_de_atividade('  Atestado   MÉDICO ') = 'atestado medico'
        AND public.normalizar_nome_de_atividade('FÉRIAS') = 'ferias'
        AND public.normalizar_nome_de_atividade('comercial') = public.normalizar_nome_de_atividade('Comercial')
       THEN 'PASSOU' ELSE 'FALHOU' END, true);

-- ---------- resultado (e o aborto que desfaz tudo) ----------
DO $$
BEGIN
  RAISE EXCEPTION 'RES: %', json_build_object(
    'gatilho_presente', current_setting('us0079.gatilho') = '1',
    'backfill', current_setting('us0079.backfill')::json,
    'r1_renomear_padrao', current_setting('us0079.r1'),
    'r2_excluir_padrao', current_setting('us0079.r2'),
    'r3_desligar_religar_padrao', current_setting('us0079.r3'),
    'r4_centro_e_quem_lanca_na_padrao', current_setting('us0079.r4'),
    'r5_crud_da_empresa', current_setting('us0079.r5'),
    'r6_criar_com_nome_de_padrao', current_setting('us0079.r6'),
    'r7_renomear_para_nome_de_padrao', current_setting('us0079.r7'),
    'r8_criar_marcada_como_padrao', current_setting('us0079.r8'),
    'r9_desmarcar_padrao', current_setting('us0079.r9'),
    'r10_conta_nova_recebe_as_5', current_setting('us0079.r10'),
    'r11_normalizacao', current_setting('us0079.r11'));
END $$;

ROLLBACK;
