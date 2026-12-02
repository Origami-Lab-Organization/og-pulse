-- US-0079 — Atividades internas padrão do Pulse e personalizadas da conta.
--
-- Decisões do Victor (02/12/2026):
--   * Toda conta tem as 5 atividades padrão do Pulse: Administrativo, Comercial, Marketing,
--     Atestado médico e Férias. Nome fixo; não se excluem nem se renomeiam. O admin pode ligar e
--     desligar, mudar o centro de custo e quem lança horas nelas.
--   * As demais são da empresa: criar, editar e excluir como antes.
--   * A atividade que já existe com o nome de uma padrão (sem diferenciar maiúsculas nem acentos)
--     vira a padrão e mantém as horas lançadas. A que falta é criada.
--
-- Modelo: o feriado nacional da US-0066 (coluna-chave `company_holidays.feriado_nacional` e o
-- gatilho `trg_company_holidays_guarda_nacional`, em 20261201170000).
--
-- O backfill só MARCA a coluna nova nas atividades que já existem e CRIA as que faltam: não muda
-- nome, centro, ligado, quem lança nem hora lançada, e não apaga nada. Com duas atividades de
-- mesmo nome numa conta (não há nenhuma em 02/12/2026), vira padrão a com mais lançamentos e a
-- outra continua da empresa.
--
-- A extensão `unaccent` não está instalada: a normalização do nome tira os acentos do português
-- com `translate`.
--
-- Rollback: supabase/rollback/20261202212000_atividades_padrao_rollback.sql

-- ---------------------------------------------------------------------------------------------
-- 1. A coluna-chave
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.activity_types
  ADD COLUMN IF NOT EXISTS atividade_padrao text;

ALTER TABLE public.activity_types
  DROP CONSTRAINT IF EXISTS activity_types_atividade_padrao_valida;
ALTER TABLE public.activity_types
  ADD CONSTRAINT activity_types_atividade_padrao_valida
  CHECK (atividade_padrao IS NULL OR atividade_padrao IN ('administrativo', 'comercial', 'marketing', 'atestado_medico', 'ferias'));

CREATE UNIQUE INDEX IF NOT EXISTS activity_types_uma_padrao_por_conta
  ON public.activity_types (tenant_id, atividade_padrao)
  WHERE atividade_padrao IS NOT NULL;

COMMENT ON COLUMN public.activity_types.atividade_padrao IS
  'Chave da atividade padrão do Pulse (US-0079); nula = atividade da empresa. Na padrão o nome é fixo e não se exclui; mudam ativa, centro de custo e quem lança.';

-- ---------------------------------------------------------------------------------------------
-- 2. As padrão e a normalização do nome
-- ---------------------------------------------------------------------------------------------

-- As 5 padrão, na ordem da tela, com o centro de custo preferido para criar a que falta.
CREATE OR REPLACE FUNCTION public.atividades_padrao()
RETURNS TABLE (chave text, nome text, centro text, ordem int)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT a.chave, a.nome, a.centro, a.ordem
  FROM (VALUES
    ('administrativo', 'Administrativo', 'Administrativo', 1),
    ('comercial', 'Comercial', 'Comercial', 2),
    ('marketing', 'Marketing', 'Comercial', 3),
    ('atestado_medico', 'Atestado médico', 'Ausências', 4),
    ('ferias', 'Férias', 'Ausências', 5)
  ) AS a(chave, nome, centro, ordem)
$$;

-- Sem diferenciar maiúsculas, acentos nem espaços sobrando: "  Atestado  Médico " = "atestado medico".
CREATE OR REPLACE FUNCTION public.normalizar_nome_de_atividade(_nome text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(
    lower(btrim(translate(
      coalesce(_nome, ''),
      'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
      'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'))),
    '\s+', ' ', 'g')
$$;

-- Quem mexe no que o Pulse controla: o próprio Pulse (marca de sessão), sessão direta no banco e
-- service role (como em `eh_mexida_interna_em_feriado`).
CREATE OR REPLACE FUNCTION public.eh_mexida_interna_em_atividade()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(current_setting('pulse.atividade_padrao', true), '') = 'on'
      OR coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') IN ('', 'service_role')
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. A guarda: a padrão não se exclui nem se renomeia, e só o Pulse cria
-- ---------------------------------------------------------------------------------------------

-- A atividade da empresa não usa o nome de uma padrão (seria a mesma atividade duas vezes).
CREATE OR REPLACE FUNCTION public.atividade_conferir_nome_livre(_nova public.activity_types)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  _padrao text;
BEGIN
  SELECT p.nome INTO _padrao
  FROM public.atividades_padrao() p
  WHERE public.normalizar_nome_de_atividade(p.nome) = public.normalizar_nome_de_atividade(_nova.name);
  IF _padrao IS NOT NULL THEN
    RAISE EXCEPTION '% já é uma atividade padrão do Pulse.', _padrao USING ERRCODE = 'PU001';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.atividade_conferir_criacao(_nova public.activity_types)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF _nova.atividade_padrao IS NOT NULL THEN
    RAISE EXCEPTION 'Atividade padrão só o Pulse cria.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.atividade_conferir_nome_livre(_nova);
END;
$$;

CREATE OR REPLACE FUNCTION public.atividade_conferir_mudanca(_antes public.activity_types, _depois public.activity_types)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF _antes.atividade_padrao IS NULL AND _depois.atividade_padrao IS NULL THEN
    IF _depois.name IS DISTINCT FROM _antes.name THEN
      PERFORM public.atividade_conferir_nome_livre(_depois);
    END IF;
    RETURN;
  END IF;
  IF _depois.atividade_padrao IS DISTINCT FROM _antes.atividade_padrao OR _depois.tenant_id IS DISTINCT FROM _antes.tenant_id THEN
    RAISE EXCEPTION 'Só o Pulse marca uma atividade como padrão.' USING ERRCODE = 'PU001';
  END IF;
  IF _depois.name IS DISTINCT FROM _antes.name OR _depois.description IS DISTINCT FROM _antes.description THEN
    RAISE EXCEPTION 'O nome da atividade padrão do Pulse não muda. Nela mudam só o ligado, o centro de custo e quem lança.'
      USING ERRCODE = 'PU001';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.activity_types_guarda_padrao()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF public.eh_mexida_interna_em_atividade() THEN
    RETURN COALESCE(NEW, OLD);
  END IF;
  IF TG_OP = 'DELETE' THEN
    IF OLD.atividade_padrao IS NOT NULL THEN
      RAISE EXCEPTION 'Atividade padrão do Pulse não se exclui. Desligue-a se a empresa não usa.' USING ERRCODE = 'PU001';
    END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    PERFORM public.atividade_conferir_mudanca(OLD, NEW);
  ELSE
    PERFORM public.atividade_conferir_criacao(NEW);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_activity_types_guarda_padrao ON public.activity_types;
CREATE TRIGGER trg_activity_types_guarda_padrao
  BEFORE INSERT OR UPDATE OR DELETE ON public.activity_types
  FOR EACH ROW EXECUTE FUNCTION public.activity_types_guarda_padrao();

-- ---------------------------------------------------------------------------------------------
-- 4. Garantir as 5 numa conta (conta nova e backfill)
-- ---------------------------------------------------------------------------------------------

-- 1º a que já existe com o nome da padrão vira a padrão (a mais usada, se houver duas); 2º a que
-- falta entra ligada, para todos, no centro de mesmo nome, senão no preferido, senão no
-- Administrativo, senão no mais antigo. Sem centro ativo na conta, não entra (o centro é obrigatório).
CREATE OR REPLACE FUNCTION public.garantir_atividades_padrao(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM set_config('pulse.atividade_padrao', 'on', true);

  UPDATE public.activity_types a
  SET atividade_padrao = p.chave
  FROM public.atividades_padrao() p
  WHERE a.tenant_id = _tenant_id
    AND NOT EXISTS (
      SELECT 1 FROM public.activity_types x WHERE x.tenant_id = _tenant_id AND x.atividade_padrao = p.chave
    )
    AND a.id = (
      SELECT y.id FROM public.activity_types y
      WHERE y.tenant_id = _tenant_id AND y.atividade_padrao IS NULL
        AND public.normalizar_nome_de_atividade(y.name) = public.normalizar_nome_de_atividade(p.nome)
      ORDER BY (SELECT count(*) FROM public.activity_timesheets t WHERE t.activity_type_id = y.id) DESC,
        y.is_active DESC, y.created_at, y.id
      LIMIT 1
    );

  INSERT INTO public.activity_types (tenant_id, name, is_active, applies_to_all, cost_center_id, atividade_padrao)
  SELECT _tenant_id, p.nome, true, true, c.id, p.chave
  FROM public.atividades_padrao() p
  CROSS JOIN LATERAL (
    SELECT cc.id FROM public.cost_centers cc
    WHERE cc.tenant_id = _tenant_id AND cc.is_active
    ORDER BY (lower(cc.name) = lower(p.nome)) DESC, (lower(cc.name) = lower(p.centro)) DESC,
      (lower(cc.name) = 'administrativo') DESC, cc.created_at
    LIMIT 1
  ) AS c
  WHERE NOT EXISTS (
    SELECT 1 FROM public.activity_types x WHERE x.tenant_id = _tenant_id AND x.atividade_padrao = p.chave
  )
  ORDER BY p.ordem;

  PERFORM set_config('pulse.atividade_padrao', 'off', true);
END;
$$;

REVOKE ALL ON FUNCTION public.garantir_atividades_padrao(uuid) FROM PUBLIC, anon, authenticated;

-- A conta nova nasce com as 5 padrão (seed_tenant_defaults chama esta função).
CREATE OR REPLACE FUNCTION public.seed_tenant_activity_types(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.garantir_atividades_padrao(_tenant_id);
END;
$$;

REVOKE ALL ON FUNCTION public.seed_tenant_activity_types(uuid) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 5. Backfill: as contas atuais
-- ---------------------------------------------------------------------------------------------

DO $do$
DECLARE
  _t uuid;
BEGIN
  FOR _t IN SELECT id FROM public.tenants ORDER BY created_at LOOP
    PERFORM public.garantir_atividades_padrao(_t);
  END LOOP;
END
$do$;
