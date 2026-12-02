-- US-0068 — Painel da conta: a Visão geral das Configurações com a conta pronta (ADR-0058).
--
-- 1. `alteracoes_de_configuracao`: quem mudou o quê na configuração da conta, e quando. Lê quem tem
--    `configuracao:editar`; ninguém escreve pela API: só os gatilhos AFTER das tabelas de
--    configuração. O gatilho nunca quebra a escrita original (erro vira WARNING) e ignora mudança
--    sem usuário (cron, service role). Sem registro retroativo. O resumo não leva valor: nada de
--    salário, custo, preço ou percentual.
-- 2. `painel_da_conta(tenant)`: pendências do mês, adoção (último login), pessoas por perfil,
--    acesso, integrações e avisos automáticos. Exige `configuracao:editar` no tenant (ADR-0021,
--    ADR-0027). Devolve contagem, nome e data; nunca e-mail, salário ou valor.
-- 3. `painel_da_conta_do_super_admin(tenant)`: plano e quem administra. Só o super-admin.
--
-- Os avisos automáticos saem de `public.notifications` (por `type`, só do tenant), sem depender do
-- registro de execução da US-0073. "Parado" só quando dá para saber que o aviso deveria ter saído.
--
-- Rollback: supabase/rollback/20261202180000_painel_da_conta_rollback.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Registro das alterações
-- ---------------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.alteracoes_de_configuracao (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  autor_user_id     uuid,
  autor_employee_id uuid        REFERENCES public.employees(id) ON DELETE SET NULL,
  autor_nome        text,
  area              text        NOT NULL CHECK (length(area) BETWEEN 1 AND 60),
  resumo            text        NOT NULL CHECK (length(resumo) BETWEEN 1 AND 300),
  permissao         boolean     NOT NULL DEFAULT false,
  tabela            text        NOT NULL,
  operacao          text        NOT NULL CHECK (operacao IN ('INSERT', 'UPDATE', 'DELETE')),
  created_at        timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.alteracoes_de_configuracao IS
  'US-0068: alterações na configuração da conta, escritas só pelos gatilhos AFTER das tabelas de configuração.';

CREATE INDEX IF NOT EXISTS alteracoes_de_configuracao_tenant_quando_idx
  ON public.alteracoes_de_configuracao (tenant_id, created_at DESC);

ALTER TABLE public.alteracoes_de_configuracao ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Quem configura a conta le as alteracoes" ON public.alteracoes_de_configuracao;
CREATE POLICY "Quem configura a conta le as alteracoes" ON public.alteracoes_de_configuracao
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

REVOKE ALL ON public.alteracoes_de_configuracao FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.alteracoes_de_configuracao TO authenticated;

-- Resumos: um por tabela, em pt-BR, sem valor.

CREATE OR REPLACE FUNCTION public.alteracao_data_br(_d text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT to_char(_d::date, 'DD/MM/YYYY')
$$;

CREATE OR REPLACE FUNCTION public.alteracao_nome_da_pessoa(_user_id text, _tenant_id text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT e.nome FROM public.employees e
      WHERE e.auth_id = _user_id::uuid AND e.tenant_id = _tenant_id::uuid LIMIT 1),
    'Pessoa sem cadastro')
$$;

CREATE OR REPLACE FUNCTION public.alteracao_rotulo_da_capacidade(_capacidade text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce((SELECT c.label FROM public.capabilities c WHERE c.key = _capacidade), _capacidade)
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_de_capacidade_do_perfil(_antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN coalesce((_depois->>'enabled')::boolean, false) = coalesce((_antes->>'enabled')::boolean, false) THEN NULL
    ELSE format('%s %s: %s',
      coalesce((SELECT tr.name FROM public.tenant_roles tr
                 WHERE tr.id = (coalesce(_depois, _antes)->>'role_id')::uuid), 'Perfil'),
      CASE WHEN coalesce((_depois->>'enabled')::boolean, false) THEN 'passou a poder' ELSE 'deixou de poder' END,
      public.alteracao_rotulo_da_capacidade(coalesce(_depois, _antes)->>'capability'))
  END
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_de_perfil_da_pessoa(_op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _op = 'UPDATE' AND _antes->>'role_id' = _depois->>'role_id' THEN NULL
    ELSE format('%s %s %s',
      public.alteracao_nome_da_pessoa(coalesce(_depois, _antes)->>'user_id', coalesce(_depois, _antes)->>'tenant_id'),
      CASE _op WHEN 'INSERT' THEN 'entrou no perfil' WHEN 'UPDATE' THEN 'passou para o perfil' ELSE 'saiu do perfil' END,
      coalesce((SELECT tr.name FROM public.tenant_roles tr
                 WHERE tr.id = (coalesce(_depois, _antes)->>'role_id')::uuid), 'removido'))
  END
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_de_excecao(_op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT format('%s %s: %s%s',
    public.alteracao_nome_da_pessoa(coalesce(_depois, _antes)->>'user_id', coalesce(_depois, _antes)->>'tenant_id'),
    CASE
      WHEN _op = 'DELETE' THEN 'perdeu a exceção'
      WHEN (_depois->>'enabled')::boolean THEN 'pode'
      ELSE 'não pode'
    END,
    public.alteracao_rotulo_da_capacidade(coalesce(_depois, _antes)->>'capability'),
    CASE WHEN _op <> 'DELETE' AND _depois->>'valid_until' IS NOT NULL
         THEN ', até ' || public.alteracao_data_br(_depois->>'valid_until') ELSE '' END)
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_da_empresa(_antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH campos(chave, rotulo, ordem) AS (
    VALUES ('name', 'nome', 1), ('razao_social', 'razão social', 2), ('nome_fantasia', 'nome fantasia', 3),
           ('cnpj', 'CNPJ', 4), ('cep', 'endereço', 5), ('logradouro', 'endereço', 5), ('numero', 'endereço', 5),
           ('complemento', 'endereço', 5), ('bairro', 'endereço', 5), ('cidade', 'endereço', 5), ('uf', 'endereço', 5),
           ('logo_url', 'logo', 6), ('fuso_horario', 'fuso horário', 7), ('regime_tributario', 'regime tributário', 8)
  ),
  mudaram AS (
    SELECT rotulo, min(ordem) AS ordem FROM campos
    WHERE _antes->chave IS DISTINCT FROM _depois->chave
    GROUP BY rotulo
  )
  SELECT CASE
    WHEN _antes->>'super_admin_user_id' IS DISTINCT FROM _depois->>'super_admin_user_id'
      THEN 'Super-admin transferido para '
           || public.alteracao_nome_da_pessoa(_depois->>'super_admin_user_id', _depois->>'id')
    WHEN EXISTS (SELECT 1 FROM mudaram)
      THEN 'Alterado: ' || (SELECT string_agg(rotulo, ', ' ORDER BY ordem) FROM mudaram)
  END
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_de_feriado(_op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH f AS (
    SELECT coalesce(_depois, _antes) AS l
  ),
  quando AS (
    SELECT CASE
      WHEN l->>'specific_date' IS NOT NULL THEN public.alteracao_data_br(l->>'specific_date')
      ELSE lpad(l->>'fixed_day', 2, '0') || '/' || lpad(l->>'fixed_month', 2, '0')
    END AS data, l->>'name' AS nome
    FROM f
  )
  SELECT CASE
    WHEN _op = 'INSERT' THEN format('%s em %s incluído', nome, data)
    WHEN _op = 'DELETE' THEN format('%s removido', nome)
    WHEN (_antes->>'is_active')::boolean AND NOT (_depois->>'is_active')::boolean THEN format('%s desativado', nome)
    WHEN NOT (_antes->>'is_active')::boolean AND (_depois->>'is_active')::boolean THEN format('%s reativado', nome)
    WHEN _antes->>'specific_date' IS DISTINCT FROM _depois->>'specific_date'
      OR _antes->>'fixed_day' IS DISTINCT FROM _depois->>'fixed_day'
      OR _antes->>'fixed_month' IS DISTINCT FROM _depois->>'fixed_month'
      THEN format('%s movido para %s', nome, data)
    ELSE format('%s alterado', nome)
  END
  FROM quando
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_do_financeiro(_op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT format('%s de %s%s',
    CASE
      WHEN _op = 'UPDATE'
       AND (_antes - ARRAY['taxes_percent', 'updated_at']) = (_depois - ARRAY['taxes_percent', 'updated_at'])
        THEN 'alíquota de impostos da versão'
      ELSE 'versão'
    END,
    public.alteracao_data_br(coalesce(_depois, _antes)->>'effective_from'),
    CASE _op WHEN 'INSERT' THEN ' criada' WHEN 'DELETE' THEN ' removida' ELSE ' alterada' END)
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_de_alerta(_op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT format('%s %s',
    initcap(replace(coalesce(_depois, _antes)->>'aviso', '_', ' ')),
    CASE
      WHEN _op = 'DELETE' THEN 'volta ao padrão'
      WHEN (_depois->>'ligado')::boolean IS DISTINCT FROM (_antes->>'ligado')::boolean
        THEN CASE WHEN (_depois->>'ligado')::boolean THEN 'ligado' ELSE 'desligado' END
      WHEN _depois->>'horario' IS DISTINCT FROM _antes->>'horario'
        THEN 'às ' || left(_depois->>'horario', 5)
      ELSE 'alterado'
    END)
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo_do_lembrete(_antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN (_depois->>'employee_reminder_enabled') IS DISTINCT FROM (_antes->>'employee_reminder_enabled')
      THEN 'Lembrete de timesheet ' || CASE WHEN (_depois->>'employee_reminder_enabled')::boolean THEN 'ligado' ELSE 'desligado' END
    WHEN (_depois->>'manager_alert_enabled') IS DISTINCT FROM (_antes->>'manager_alert_enabled')
      THEN 'Alerta ao gestor ' || CASE WHEN (_depois->>'manager_alert_enabled')::boolean THEN 'ligado' ELSE 'desligado' END
    ELSE 'Lembretes de timesheet alterados'
  END
$$;

-- Serviço de cadastro simples: tabela de preços, atividades internas e centros de custo.
CREATE OR REPLACE FUNCTION public.alteracao_resumo_de_cadastro(_tabela text, _op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH l AS (SELECT coalesce(_depois, _antes) AS l),
  item AS (
    SELECT CASE _tabela
      WHEN 'role_rates' THEN format('Papel %s %s', l->>'role_name', initcap(l->>'seniority'))
      WHEN 'activity_types' THEN format('Atividade %s', l->>'name')
      ELSE format('Centro de custo %s', l->>'name')
    END AS nome
    FROM l
  )
  SELECT nome || ' ' || CASE
    WHEN _op = 'INSERT' THEN 'incluído'
    WHEN _op = 'DELETE' THEN 'removido'
    WHEN (_antes->>'is_active')::boolean AND NOT (_depois->>'is_active')::boolean THEN 'desativado'
    WHEN NOT (_antes->>'is_active')::boolean AND (_depois->>'is_active')::boolean THEN 'reativado'
    WHEN _antes->>'status' IS DISTINCT FROM _depois->>'status' THEN 'arquivado ou reaberto'
    ELSE 'alterado'
  END
  FROM item
$$;

CREATE OR REPLACE FUNCTION public.alteracao_resumo(_tabela text, _op text, _antes jsonb, _depois jsonb)
RETURNS text
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE _tabela
    WHEN 'role_capabilities' THEN public.alteracao_resumo_de_capacidade_do_perfil(_antes, _depois)
    WHEN 'user_tenant_roles' THEN public.alteracao_resumo_de_perfil_da_pessoa(_op, _antes, _depois)
    WHEN 'user_capability_overrides' THEN public.alteracao_resumo_de_excecao(_op, _antes, _depois)
    WHEN 'tenants' THEN public.alteracao_resumo_da_empresa(_antes, _depois)
    WHEN 'company_holidays' THEN public.alteracao_resumo_de_feriado(_op, _antes, _depois)
    WHEN 'financial_settings' THEN public.alteracao_resumo_do_financeiro(_op, _antes, _depois)
    WHEN 'alertas_da_conta' THEN public.alteracao_resumo_de_alerta(_op, _antes, _depois)
    WHEN 'timesheet_reminder_settings' THEN public.alteracao_resumo_do_lembrete(_antes, _depois)
    WHEN 'payroll_profiles' THEN 'Parâmetros da folha alterados'
    ELSE public.alteracao_resumo_de_cadastro(_tabela, _op, _antes, _depois)
  END
$$;

CREATE OR REPLACE FUNCTION public.alteracao_area(_tabela text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE _tabela
    WHEN 'financial_settings' THEN 'Financeiro'
    WHEN 'payroll_profiles' THEN 'Encargos'
    WHEN 'role_rates' THEN 'Tabela de preços'
    WHEN 'company_holidays' THEN 'Feriados'
    WHEN 'activity_types' THEN 'Atividades internas'
    WHEN 'cost_centers' THEN 'Centros de custo'
    WHEN 'tenants' THEN 'Empresa'
    WHEN 'role_capabilities' THEN 'Perfis'
    WHEN 'user_tenant_roles' THEN 'Perfis'
    WHEN 'user_capability_overrides' THEN 'Exceções'
    ELSE 'Alertas'
  END
$$;

CREATE OR REPLACE FUNCTION public.alteracao_tenant(_tabela text, _linha jsonb)
RETURNS uuid
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE _tabela
    WHEN 'tenants' THEN (_linha->>'id')::uuid
    WHEN 'role_capabilities' THEN (SELECT tr.tenant_id FROM public.tenant_roles tr WHERE tr.id = (_linha->>'role_id')::uuid)
    ELSE (_linha->>'tenant_id')::uuid
  END
$$;

CREATE OR REPLACE FUNCTION public.gravar_alteracao_de_configuracao(_tabela text, _op text, _antes jsonb, _depois jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _ruido CONSTANT text[] := ARRAY['updated_at', 'updated_by', 'created_at'];
  _tenant uuid := public.alteracao_tenant(_tabela, coalesce(_depois, _antes));
  _resumo text;
  _autor record;
BEGIN
  IF _op = 'UPDATE' AND (_antes - _ruido) = (_depois - _ruido) THEN
    RETURN;
  END IF;
  _resumo := public.alteracao_resumo(_tabela, _op, _antes, _depois);
  IF _tenant IS NULL OR _resumo IS NULL THEN
    RETURN;
  END IF;

  SELECT e.id, e.nome INTO _autor
  FROM public.employees e
  WHERE e.auth_id = auth.uid() AND e.tenant_id = _tenant
  LIMIT 1;

  INSERT INTO public.alteracoes_de_configuracao
    (tenant_id, autor_user_id, autor_employee_id, autor_nome, area, resumo, permissao, tabela, operacao)
  VALUES (
    _tenant, auth.uid(), _autor.id, _autor.nome, public.alteracao_area(_tabela), left(_resumo, 300),
    _tabela IN ('role_capabilities', 'user_tenant_roles', 'user_capability_overrides')
      OR (_tabela = 'tenants' AND _antes->>'super_admin_user_id' IS DISTINCT FROM _depois->>'super_admin_user_id'),
    _tabela, _op
  );
END;
$$;

-- O gatilho: AFTER, por linha. Mudança sem usuário (cron, service role) não entra; erro no
-- registro vira WARNING e a escrita original segue.
CREATE OR REPLACE FUNCTION public.registrar_alteracao_de_configuracao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;
  BEGIN
    PERFORM public.gravar_alteracao_de_configuracao(
      TG_TABLE_NAME, TG_OP,
      CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END,
      CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'alteracoes_de_configuracao: % em % não registrado: %', TG_OP, TG_TABLE_NAME, SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- `alertas_da_conta` nasce na US-0073: o gatilho só entra se a tabela já existir.
DO $do$
DECLARE
  _t text;
BEGIN
  FOREACH _t IN ARRAY ARRAY[
    'financial_settings', 'payroll_profiles', 'role_rates', 'company_holidays', 'activity_types',
    'cost_centers', 'role_capabilities', 'user_tenant_roles', 'user_capability_overrides',
    'alertas_da_conta', 'timesheet_reminder_settings'
  ]
  LOOP
    CONTINUE WHEN to_regclass('public.' || _t) IS NULL;
    EXECUTE format('DROP TRIGGER IF EXISTS trg_alteracao_de_configuracao ON public.%I', _t);
    EXECUTE format(
      'CREATE TRIGGER trg_alteracao_de_configuracao AFTER INSERT OR UPDATE OR DELETE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.registrar_alteracao_de_configuracao()', _t);
  END LOOP;
END
$do$;

DROP TRIGGER IF EXISTS trg_alteracao_de_configuracao ON public.tenants;
CREATE TRIGGER trg_alteracao_de_configuracao
  AFTER UPDATE ON public.tenants
  FOR EACH ROW EXECUTE FUNCTION public.registrar_alteracao_de_configuracao();

-- ---------------------------------------------------------------------------------------------
-- 2. Painel da conta (admin e super-admin)
-- ---------------------------------------------------------------------------------------------

-- Pendências: cada uma devolve um objeto ou nulo.

CREATE OR REPLACE FUNCTION public.painel_pendencia_do_das(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'tipo', 'das',
    'apuracao', (date_trunc('month', _hoje) - interval '1 month')::date,
    'vencimento', date_trunc('month', _hoje)::date + 19)
  FROM public.tenants t
  WHERE t.id = _t
    AND t.regime_tributario = 'simples'
    AND t.created_at < date_trunc('month', _hoje)
    AND NOT EXISTS (
      SELECT 1 FROM public.das_do_mes d
      WHERE d.tenant_id = _t AND d.apuracao = (date_trunc('month', _hoje) - interval '1 month')::date)
$$;

CREATE OR REPLACE FUNCTION public.painel_pendencia_da_aliquota(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object('tipo', 'aliquota', 'atualizada_em', max(greatest(f.created_at, f.updated_at))::date)
  FROM public.financial_settings f
  WHERE f.tenant_id = _t AND f.taxes_percent > 0
  HAVING max(greatest(f.created_at, f.updated_at)) < (_hoje - interval '1 month')
$$;

-- De novembro em diante, até alguém mexer nos feriados (o registro de alterações diz) ou cadastrar
-- um feriado próprio do ano seguinte.
CREATE OR REPLACE FUNCTION public.painel_pendencia_dos_feriados(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object('tipo', 'feriados', 'ano', a.ano, 'nacionais', c.nacionais, 'locais', c.locais)
  FROM (SELECT extract(year FROM _hoje)::int + 1 AS ano) a
  CROSS JOIN LATERAL (
    SELECT count(*) FILTER (WHERE h.feriado_nacional IS NOT NULL) AS nacionais,
           count(*) FILTER (WHERE h.feriado_nacional IS NULL) AS locais
    FROM public.company_holidays h
    WHERE h.tenant_id = _t AND h.is_active AND (h.reference_year = a.ano OR h.holiday_type = 'fixed')
  ) c
  WHERE extract(month FROM _hoje) >= 11
    AND NOT EXISTS (
      SELECT 1 FROM public.company_holidays x
      WHERE x.tenant_id = _t AND x.reference_year = a.ano AND x.feriado_nacional IS NULL)
    AND NOT EXISTS (
      SELECT 1 FROM public.alteracoes_de_configuracao r
      WHERE r.tenant_id = _t AND r.tabela = 'company_holidays'
        AND r.created_at >= make_date(a.ano - 1, 11, 1))
$$;

CREATE OR REPLACE FUNCTION public.painel_pendencia_dos_precos(_t uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'tipo', 'precos',
    'quantidade', count(*),
    'papeis', to_jsonb((array_agg(jsonb_build_object('papel', r.role_name, 'senioridade', r.seniority)
                        ORDER BY r.role_name, r.seniority))[1:3]))
  FROM public.role_rates r
  WHERE r.tenant_id = _t AND r.status = 'active' AND coalesce(r.hourly_rate, 0) = 0
  HAVING count(*) > 0
$$;

-- Ponto: o mês anterior teve marcação e não foi fechado.
CREATE OR REPLACE FUNCTION public.painel_pendencia_do_ponto(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object('tipo', 'ponto', 'mes', m.mes)
  FROM (SELECT (date_trunc('month', _hoje) - interval '1 month')::date AS mes) m
  WHERE EXISTS (
      SELECT 1 FROM public.time_entries te
      WHERE te.tenant_id = _t AND te.horario >= m.mes AND te.horario < m.mes + interval '1 month')
    AND NOT EXISTS (
      SELECT 1 FROM public.time_tracking_period_locks l
      WHERE l.tenant_id = _t AND l.ano = extract(year FROM m.mes) AND l.mes = extract(month FROM m.mes))
$$;

CREATE OR REPLACE FUNCTION public.painel_pendencia_das_excecoes(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'tipo', 'excecoes',
    'quantidade', count(*),
    'vence_em', min(o.valid_until),
    'pessoa', (array_agg(e.nome ORDER BY o.valid_until))[1],
    'capacidade', (array_agg(coalesce(c.label, o.capability) ORDER BY o.valid_until))[1])
  FROM public.user_capability_overrides o
  LEFT JOIN public.employees e ON e.auth_id = o.user_id AND e.tenant_id = o.tenant_id
  LEFT JOIN public.capabilities c ON c.key = o.capability
  WHERE o.tenant_id = _t AND o.valid_until BETWEEN _hoje AND _hoje + 7
  HAVING count(*) > 0
$$;

CREATE OR REPLACE FUNCTION public.painel_pendencias(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(v.p ORDER BY v.o), '[]'::jsonb)
  FROM (VALUES
    (1, public.painel_pendencia_do_das(_t, _hoje)),
    (2, public.painel_pendencia_da_aliquota(_t, _hoje)),
    (3, public.painel_pendencia_dos_feriados(_t, _hoje)),
    (4, public.painel_pendencia_dos_precos(_t)),
    (5, public.painel_pendencia_do_ponto(_t, _hoje)),
    (6, public.painel_pendencia_das_excecoes(_t, _hoje))
  ) AS v(o, p)
  WHERE v.p IS NOT NULL
$$;

-- Adoção: pessoas ativas com login e quantas entraram nos últimos 7 dias.
CREATE OR REPLACE FUNCTION public.painel_adocao(_t uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'ativos', count(*),
    'entraram', count(*) FILTER (WHERE u.last_sign_in_at >= now() - interval '7 days'))
  FROM public.employees e
  JOIN auth.users u ON u.id = e.auth_id
  WHERE e.tenant_id = _t AND e.status = 'ativo'
$$;

-- Pessoas por perfil e as áreas sensíveis (`capabilities.domain`) que cada perfil vê.
CREATE OR REPLACE FUNCTION public.painel_perfis(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'perfis', coalesce((
      SELECT jsonb_agg(p.linha ORDER BY (p.linha->>'pessoas')::int DESC, p.linha->>'perfil')
      FROM (
        SELECT jsonb_build_object(
          'perfil', tr.name,
          'pessoas', (
            SELECT count(DISTINCT e.id)
            FROM public.user_tenant_roles utr
            JOIN public.employees e ON e.auth_id = utr.user_id AND e.tenant_id = utr.tenant_id AND e.status = 'ativo'
            WHERE utr.role_id = tr.id),
          'sensiveis', coalesce((
            SELECT jsonb_agg(DISTINCT c.domain)
            FROM public.role_capabilities rc
            JOIN public.capabilities c ON c.key = rc.capability AND c.is_sensitive
            WHERE rc.role_id = tr.id AND rc.enabled), '[]'::jsonb)) AS linha
        FROM public.tenant_roles tr
        WHERE tr.tenant_id = _t
      ) p), '[]'::jsonb),
    'excecoes', (
      SELECT jsonb_build_object(
        'ativas', count(*),
        'sensiveis', count(*) FILTER (WHERE o.enabled AND c.is_sensitive))
      FROM public.user_capability_overrides o
      LEFT JOIN public.capabilities c ON c.key = o.capability
      WHERE o.tenant_id = _t AND (o.valid_until IS NULL OR o.valid_until >= _hoje)))
$$;

-- Acesso: desligado com login ativo, sem entrar há 30 dias ou mais, convite parado há mais de 3 dias.
CREATE OR REPLACE FUNCTION public.painel_acesso(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'desligados', coalesce((
      SELECT jsonb_agg(jsonb_build_object('employee_id', e.id, 'nome', e.nome, 'desde', et.termination_date)
                       ORDER BY et.termination_date DESC NULLS LAST, e.nome)
      FROM public.employees e
      JOIN auth.users u ON u.id = e.auth_id
      LEFT JOIN public.employee_terminations et ON et.id = e.termination_id
      WHERE e.tenant_id = _t
        AND (e.status = 'desligado' OR (e.status = 'em_desligamento' AND et.termination_date < _hoje))
        AND (u.banned_until IS NULL OR u.banned_until < now())), '[]'::jsonb),
    'sem_acesso', coalesce((
      SELECT jsonb_agg(jsonb_build_object('employee_id', e.id, 'nome', e.nome, 'ultimo_acesso', u.last_sign_in_at)
                       ORDER BY u.last_sign_in_at NULLS FIRST, e.nome)
      FROM public.employees e
      JOIN auth.users u ON u.id = e.auth_id
      JOIN public.tenants t ON t.id = e.tenant_id
      WHERE e.tenant_id = _t AND e.status = 'ativo'
        AND e.auth_id IS DISTINCT FROM t.super_admin_user_id
        AND e.auth_id IS DISTINCT FROM auth.uid()
        AND coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'), '[]'::jsonb),
    'convites', coalesce((
      SELECT jsonb_agg(jsonb_build_object('employee_id', e.id, 'nome', e.nome, 'convidado_em', coalesce(e.invited_at, e.created_at))
                       ORDER BY coalesce(e.invited_at, e.created_at))
      FROM public.employees e
      WHERE e.tenant_id = _t AND e.status = 'aguardando_confirmacao'
        AND coalesce(e.invited_at, e.created_at) < now() - interval '3 days'), '[]'::jsonb))
$$;

CREATE OR REPLACE FUNCTION public.painel_integracoes(_t uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'conta_azul', (
      SELECT jsonb_build_object('status', c.status, 'sincronizou_em', c.last_sync_at, 'erro', c.last_error)
      FROM public.conta_azul_connections c
      WHERE c.tenant_id = _t
      ORDER BY c.updated_at DESC
      LIMIT 1),
    'onedrive', (
      SELECT jsonb_build_object('pasta', o.caminho, 'ligada_em', o.ligada_em)
      FROM public.onedrive_do_comercial o
      WHERE o.tenant_id = _t),
    'teams', (
      SELECT jsonb_build_object(
        'reunioes', count(*),
        'verificou_em', max(m.last_checked_at),
        'erro', (
          SELECT m2.last_error FROM public.project_online_meetings m2
          WHERE m2.tenant_id = _t AND m2.last_checked_at IS NOT NULL
          ORDER BY m2.last_checked_at DESC
          LIMIT 1))
      FROM public.project_online_meetings m
      WHERE m.tenant_id = _t
      HAVING count(*) > 0))
$$;

-- Avisos: o de timesheet se liga e desliga por conta; os outros não se configuram (US-0073 ainda não).
CREATE OR REPLACE FUNCTION public.painel_aviso_ligado(_t uuid, _aviso text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _aviso = 'timesheet' THEN coalesce((
      SELECT s.employee_reminder_enabled OR s.manager_alert_enabled
      FROM public.timesheet_reminder_settings s WHERE s.tenant_id = _t), false)
    ELSE true
  END
$$;

-- Diário (NF, pagamento, ponto): sem envio há mais de 3 dias E algo deveria ter saído nos crons de
-- anteontem e ontem (UTC, como os crons). Sem como saber, não destaca.
CREATE OR REPLACE FUNCTION public.painel_aviso_diario_deveria_sair(_t uuid, _aviso text)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE _aviso
    WHEN 'nf' THEN EXISTS (
      SELECT 1 FROM public.project_installments pi
      JOIN public.projects p ON p.id = pi.project_id
      WHERE p.tenant_id = _t AND pi.status <> 'received'
        AND (pi.invoice_date BETWEEN current_date - 2 AND current_date - 1
             OR pi.invoice_date BETWEEN current_date + 1 AND current_date + 2))
    WHEN 'pagamento' THEN EXISTS (
      SELECT 1 FROM public.project_installments pi
      JOIN public.projects p ON p.id = pi.project_id
      WHERE p.tenant_id = _t AND pi.status <> 'received' AND p.manager_id IS NOT NULL
        AND pi.payment_date BETWEEN current_date - 2 AND current_date - 1)
    -- O cron do ponto atualiza o lembrete em aberto em vez de criar outro: só dá para afirmar que
    -- parou quando há ajuste pendente velho e nenhum lembrete em aberto.
    WHEN 'ponto' THEN EXISTS (
      SELECT 1 FROM public.time_adjustment_requests r
      WHERE r.tenant_id = _t AND r.status = 'pendente' AND r.created_at <= now() - interval '5 days')
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.tenant_id = _t AND n.type = 'time_adjustment_stale_reminder' AND NOT coalesce(n.is_resolved, false))
    ELSE false
  END
$$;

-- Timesheet: ligado, a última sexta foi dia útil depois do início dos lembretes (30/11/2026), havia
-- quem lembrar e nada saiu desde aquela sexta.
CREATE OR REPLACE FUNCTION public.painel_timesheet_parado(_t uuid, _ultimo timestamptz, _hoje date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT s.employee_reminder_enabled
     AND s.employee_reminder_day <= 5
     AND x.sexta >= DATE '2026-12-04'
     AND public.eh_dia_util_da_conta(_t, x.sexta)
     AND coalesce(_ultimo < (x.sexta::timestamp AT TIME ZONE t.fuso_horario), true)
     AND EXISTS (
       SELECT 1 FROM public.employees e
       WHERE e.tenant_id = _t AND e.status = 'ativo' AND e.auth_id IS NOT NULL AND coalesce(e.jornada_diaria, 0) > 0)
  FROM public.timesheet_reminder_settings s
  JOIN public.tenants t ON t.id = s.tenant_id
  CROSS JOIN (SELECT _hoje - ((extract(isodow FROM _hoje)::int + 1) % 7 + 1) AS sexta) x
  WHERE s.tenant_id = _t
$$;

CREATE OR REPLACE FUNCTION public.painel_aviso_parado(_t uuid, _aviso text, _ultimo timestamptz, _hoje date)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN _aviso IN ('nf', 'pagamento', 'ponto') THEN
      coalesce(_ultimo < now() - interval '3 days', true) AND public.painel_aviso_diario_deveria_sair(_t, _aviso)
    WHEN _aviso = 'timesheet' THEN coalesce(public.painel_timesheet_parado(_t, _ultimo, _hoje), false)
    ELSE false
  END
$$;

CREATE OR REPLACE FUNCTION public.painel_avisos(_t uuid, _hoje date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH tipos(aviso, ordem, tipo) AS (
    VALUES ('nf', 1, 'installment_nf_alert'), ('nf', 1, 'installment_nf_alert_3d'),
           ('pagamento', 2, 'installment_payment_alert'),
           ('ponto', 3, 'time_tracking_closing_reminder'), ('ponto', 3, 'time_adjustment_stale_reminder'),
           ('timesheet', 4, 'timesheet_reminder'), ('timesheet', 4, 'timesheet_manager_alert'),
           ('retomar', 5, 'prospeccao_retomar'),
           ('acompanhada', 6, 'prospeccao_gatilho')
  ),
  envios AS (
    SELECT t.aviso, t.ordem,
           max(n.created_at) AS ultimo,
           count(n.id) FILTER (WHERE n.created_at >= now() - interval '7 days') AS semana
    FROM tipos t
    LEFT JOIN public.notifications n ON n.tenant_id = _t AND n.type = t.tipo
    GROUP BY t.aviso, t.ordem
  )
  SELECT jsonb_agg(jsonb_build_object(
           'aviso', e.aviso,
           'ultimo_envio', e.ultimo,
           'na_semana', e.semana,
           'ligado', public.painel_aviso_ligado(_t, e.aviso),
           'parado', public.painel_aviso_ligado(_t, e.aviso) AND public.painel_aviso_parado(_t, e.aviso, e.ultimo, _hoje))
         ORDER BY e.ordem)
  FROM envios e
$$;

CREATE OR REPLACE FUNCTION public.painel_da_conta(_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _hoje date;
BEGIN
  PERFORM public.assert_tenant_access(_tenant_id);
  IF NOT public.has_capability(auth.uid(), _tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para ver o painel da conta.' USING ERRCODE = '42501';
  END IF;

  SELECT (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date INTO _hoje
  FROM public.tenants t WHERE t.id = _tenant_id;

  RETURN jsonb_build_object(
    'hoje', _hoje,
    'pendencias', public.painel_pendencias(_tenant_id, _hoje),
    'adocao', public.painel_adocao(_tenant_id),
    'perfis', public.painel_perfis(_tenant_id, _hoje),
    'acesso', public.painel_acesso(_tenant_id, _hoje),
    'integracoes', public.painel_integracoes(_tenant_id),
    'avisos', public.painel_avisos(_tenant_id, _hoje)
  );
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Primeira linha: só o super-admin
-- ---------------------------------------------------------------------------------------------

-- Quem administra: o super-admin e quem tem `configuracao:editar`, ativos e com login.
CREATE OR REPLACE FUNCTION public.painel_administradores(_t uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'user_id', e.auth_id,
           'nome', e.nome,
           'perfil', tr.name,
           'super_admin', e.auth_id = t.super_admin_user_id)
         ORDER BY (e.auth_id = t.super_admin_user_id) DESC, e.nome), '[]'::jsonb)
  FROM public.employees e
  JOIN public.tenants t ON t.id = e.tenant_id
  LEFT JOIN public.user_tenant_roles utr ON utr.user_id = e.auth_id AND utr.tenant_id = e.tenant_id
  LEFT JOIN public.tenant_roles tr ON tr.id = utr.role_id
  WHERE e.tenant_id = _t AND e.status = 'ativo' AND e.auth_id IS NOT NULL
    AND public.has_capability(e.auth_id, _t, 'configuracao:editar')
$$;

CREATE OR REPLACE FUNCTION public.painel_da_conta_do_super_admin(_tenant_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_tenant_access(_tenant_id);
  IF NOT public.eh_super_admin(auth.uid(), _tenant_id) THEN
    RAISE EXCEPTION 'Só o super-admin vê o plano e quem administra a conta.' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'plano', t.plan,
      'fim_do_teste', t.trial_ends_at,
      'plano_desde', t.plan_changed_at,
      'pessoas_ativas', (SELECT count(*) FROM public.employees e WHERE e.tenant_id = _tenant_id AND e.status = 'ativo'),
      'administradores', public.painel_administradores(_tenant_id))
    FROM public.tenants t
    WHERE t.id = _tenant_id
  );
END;
$$;

-- ---------------------------------------------------------------------------------------------
-- 4. Privilégios: só as duas RPCs saem para o cliente
-- ---------------------------------------------------------------------------------------------

REVOKE ALL ON FUNCTION public.alteracao_data_br(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_nome_da_pessoa(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_rotulo_da_capacidade(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_de_capacidade_do_perfil(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_de_perfil_da_pessoa(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_de_excecao(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_da_empresa(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_de_feriado(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_do_financeiro(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_de_alerta(text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_do_lembrete(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo_de_cadastro(text, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_resumo(text, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_area(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.alteracao_tenant(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gravar_alteracao_de_configuracao(text, text, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.registrar_alteracao_de_configuracao() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencia_do_das(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencia_da_aliquota(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencia_dos_feriados(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencia_dos_precos(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencia_do_ponto(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencia_das_excecoes(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_pendencias(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_adocao(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_perfis(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_acesso(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_integracoes(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_aviso_ligado(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_aviso_diario_deveria_sair(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_timesheet_parado(uuid, timestamptz, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_aviso_parado(uuid, text, timestamptz, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_avisos(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.painel_administradores(uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.painel_da_conta(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.painel_da_conta(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.painel_da_conta_do_super_admin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.painel_da_conta_do_super_admin(uuid) TO authenticated;
