-- US-0073 — Alertas configuráveis.
--
-- Cada aviso automático da conta ganha ligado, horário (no fuso da empresa) e quem recebe: o
-- responsável do contexto, que pode ser desligado, e perfis de acesso a mais. Sem linha em
-- `alertas_da_conta` vale o padrão, que reproduz quem recebe hoje.
--
-- Os avisos de NF, pagamento e ponto saem das Edge Functions (`notify-installment-alerts`,
-- `notify-time-tracking-reminders`) e viram funções SQL chamadas pelo pg_cron a cada 15 minutos,
-- no fuso de cada conta, como o lembrete de timesheet. "Empresa para retomar" passa ao fuso da
-- conta. Os crons antigos saem nesta mesma migration, e o dia de hoje fica marcado como já rodado
-- para quem já recebeu pelo cron antigo, para nada sair duas vezes.
--
-- "Mudança em empresa acompanhada" continua na Edge Function `company-watch`; o ligado e quem
-- recebe valem por um gatilho BEFORE INSERT em `notifications` só para o type `prospeccao_gatilho`.
-- Os demais types passam sem alteração (o gatilho nem dispara para eles).
--
-- Rollback: supabase/rollback/20261202100000_alertas_configuraveis_rollback.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Configuração por conta
-- ---------------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.alertas_da_conta (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  aviso text NOT NULL CHECK (aviso IN (
    'nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
    'empresa_para_retomar', 'empresa_acompanhada'
  )),
  ligado boolean NOT NULL DEFAULT true,
  horario time,
  responsavel boolean NOT NULL DEFAULT true,
  perfis uuid[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  PRIMARY KEY (tenant_id, aviso),
  CONSTRAINT alertas_da_conta_horario CHECK ((aviso = 'empresa_acompanhada') = (horario IS NULL))
);

COMMENT ON TABLE public.alertas_da_conta IS
  'Avisos automáticos da conta (US-0073): ligado, horário no fuso da empresa e quem recebe. Sem linha vale o padrão (alerta_padrao).';
COMMENT ON COLUMN public.alertas_da_conta.perfis IS 'tenant_roles.id que recebem além do responsável do contexto.';

ALTER TABLE public.alertas_da_conta ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS alertas_da_conta_ler ON public.alertas_da_conta;
CREATE POLICY alertas_da_conta_ler ON public.alertas_da_conta
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

DROP POLICY IF EXISTS alertas_da_conta_gravar ON public.alertas_da_conta;
CREATE POLICY alertas_da_conta_gravar ON public.alertas_da_conta
  FOR INSERT TO authenticated
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

DROP POLICY IF EXISTS alertas_da_conta_alterar ON public.alertas_da_conta;
CREATE POLICY alertas_da_conta_alterar ON public.alertas_da_conta
  FOR UPDATE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'))
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

DROP POLICY IF EXISTS alertas_da_conta_apagar ON public.alertas_da_conta;
CREATE POLICY alertas_da_conta_apagar ON public.alertas_da_conta
  FOR DELETE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.alertas_da_conta TO authenticated;

-- Registro do que já rodou: cada aviso uma vez por conta e dia (dia local da conta).
CREATE TABLE IF NOT EXISTS public.alertas_rodados (
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  aviso text NOT NULL,
  dia date NOT NULL,
  rodou_em timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, aviso, dia)
);

ALTER TABLE public.alertas_rodados ENABLE ROW LEVEL SECURITY;
-- Sem policy: só as funções definer abaixo leem e escrevem.

-- Padrão de cada aviso: horário e a capacidade cujos perfis recebem a mais (nulo = só o responsável).
CREATE OR REPLACE FUNCTION public.alerta_padrao(_aviso text)
RETURNS TABLE (horario time, capacidade text)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT p.horario, p.capacidade
  FROM (VALUES
    ('nf_a_emitir', time '05:00', 'configuracao:editar'),
    ('pagamento_previsto', time '05:00', NULL),
    ('fechamento_do_ponto', time '06:00', 'ponto:ler-terceiro'),
    ('ajuste_de_ponto_parado', time '06:00', 'ponto:aprovar'),
    ('empresa_para_retomar', time '08:00', NULL),
    ('empresa_acompanhada', NULL::time, NULL)
  ) AS p(aviso, horario, capacidade)
  WHERE p.aviso = _aviso
$$;

-- O que vale para o aviso na conta: a linha gravada ou o padrão.
CREATE OR REPLACE FUNCTION public.alerta_efetivo(_tenant_id uuid, _aviso text)
RETURNS TABLE (ligado boolean, horario time, responsavel boolean, perfis uuid[], padrao boolean)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT coalesce(a.ligado, true),
         CASE WHEN a.tenant_id IS NULL THEN p.horario ELSE a.horario END,
         coalesce(a.responsavel, true),
         coalesce(a.perfis, (
           SELECT coalesce(array_agg(r.id ORDER BY r.name), '{}')
           FROM public.tenant_roles r
           JOIN public.role_capabilities rc ON rc.role_id = r.id AND rc.enabled AND rc.capability = p.capacidade
           WHERE r.tenant_id = _tenant_id
         )),
         a.tenant_id IS NULL
  FROM public.alerta_padrao(_aviso) p
  LEFT JOIN public.alertas_da_conta a ON a.tenant_id = _tenant_id AND a.aviso = _aviso
$$;

-- Quem recebe: o responsável do contexto (se ligado) e as pessoas ativas dos perfis a mais.
CREATE OR REPLACE FUNCTION public.destinatarios_do_alerta(_tenant_id uuid, _aviso text, _responsavel uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH c AS (SELECT * FROM public.alerta_efetivo(_tenant_id, _aviso))
  SELECT e.id
  FROM c, public.employees e
  WHERE c.responsavel AND e.id = _responsavel AND e.tenant_id = _tenant_id
  UNION
  SELECT e.id
  FROM c, public.employees e
  JOIN public.user_tenant_roles u ON u.user_id = e.auth_id AND u.tenant_id = e.tenant_id
  WHERE e.tenant_id = _tenant_id AND e.status = 'ativo' AND u.role_id = ANY (c.perfis)
$$;

REVOKE ALL ON FUNCTION public.alerta_efetivo(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.destinatarios_do_alerta(uuid, text, uuid) FROM PUBLIC, anon, authenticated;

-- A tela lê o que vale, com o padrão já resolvido (perfis com a capacidade do padrão).
CREATE OR REPLACE FUNCTION public.alertas_efetivos_da_conta(p_tenant_id uuid)
RETURNS TABLE (aviso text, ligado boolean, horario time, responsavel boolean, perfis uuid[], padrao boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_tenant_access(p_tenant_id);
  IF NOT public.has_capability(auth.uid(), p_tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para ver os alertas da conta.' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT a.aviso, c.ligado, c.horario, c.responsavel, c.perfis, c.padrao
  FROM unnest(ARRAY['nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
                    'empresa_para_retomar', 'empresa_acompanhada']) AS a(aviso)
  CROSS JOIN LATERAL public.alerta_efetivo(p_tenant_id, a.aviso) c;
END;
$$;

REVOKE ALL ON FUNCTION public.alertas_efetivos_da_conta(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.alertas_efetivos_da_conta(uuid) TO authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. Os avisos, por conta (substituem as Edge Functions)
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.reais(_valor numeric)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT 'R$ ' || translate(to_char(coalesce(_valor, 0), 'FM999,999,999,990.00'), ',.', '.,')
$$;

-- NF a emitir em 3 dias e no dia, e pagamento previsto no dia: as mesmas parcelas, textos e
-- dedup (pessoa + type + parcela no dia) da Edge Function antiga.
CREATE OR REPLACE FUNCTION public.avisar_parcelas_da_conta(_tenant_id uuid, _aviso text, _hoje date, _fuso text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _p record;
  _n integer;
  _total integer := 0;
BEGIN
  FOR _p IN
    SELECT i.id, i.installment_number AS num, i.value, i.invoice_date, pr.id AS projeto, pr.name AS nome, pr.manager_id,
           CASE
             WHEN _aviso = 'pagamento_previsto' THEN 'installment_payment_alert'
             WHEN i.invoice_date = _hoje THEN 'installment_nf_alert'
             ELSE 'installment_nf_alert_3d'
           END AS tipo
    FROM public.project_installments i
    JOIN public.projects pr ON pr.id = i.project_id
    WHERE pr.tenant_id = _tenant_id
      AND i.status <> 'received'
      AND ((_aviso = 'nf_a_emitir' AND i.invoice_date IN (_hoje, _hoje + 3))
        OR (_aviso = 'pagamento_previsto' AND i.payment_date = _hoje))
  LOOP
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, title, message,
                                      reference_id, action_type, action_url, metadata)
    SELECT _tenant_id, d, _p.tipo, 'projeto', 'high',
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN 'Emissão de NF em 3 dias — ' || _p.nome
             WHEN 'installment_nf_alert' THEN 'Emissão de NF hoje — ' || _p.nome
             ELSE 'Pagamento de NF previsto hoje — ' || _p.nome
           END,
           CASE _p.tipo
             WHEN 'installment_nf_alert_3d' THEN format('Parcela %s (%s) está prevista para emissão de NF em %s.',
               _p.num, public.reais(_p.value), to_char(_p.invoice_date, 'DD/MM/YYYY'))
             WHEN 'installment_nf_alert' THEN format('Parcela %s (%s) está prevista para emissão de NF hoje.',
               _p.num, public.reais(_p.value))
             ELSE format('Parcela %s (%s) tem pagamento previsto para hoje.', _p.num, public.reais(_p.value))
           END,
           _p.id, 'navigate', '/projects/' || _p.projeto,
           jsonb_build_object('installment_number', _p.num, 'value', _p.value, 'project_name', _p.nome)
             || CASE WHEN _p.tipo = 'installment_nf_alert_3d' THEN jsonb_build_object('invoice_date', _p.invoice_date) ELSE '{}'::jsonb END
    FROM public.destinatarios_do_alerta(_tenant_id, _aviso, _p.manager_id) AS d
    WHERE NOT EXISTS (
      SELECT 1 FROM public.notifications n
      WHERE n.recipient_id = d AND n.type = _p.tipo AND n.reference_id = _p.id
        AND (n.created_at AT TIME ZONE _fuso)::date = _hoje
    );
    GET DIAGNOSTICS _n = ROW_COUNT;
    _total := _total + _n;
  END LOOP;
  RETURN _total;
END;
$$;

-- Aviso de ponto que fica um por pessoa enquanto não resolvido: se já existe, só sobe de novo.
CREATE OR REPLACE FUNCTION public.avisar_ponto_por_pessoa(
  _tenant_id uuid, _aviso text, _tipo text, _prioridade text, _titulo text, _mensagem text, _url text, _meta jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _n integer;
BEGIN
  UPDATE public.notifications n
     SET created_at = now(), title = _titulo, message = _mensagem
   WHERE n.tenant_id = _tenant_id AND n.type = _tipo AND NOT n.is_resolved
     AND n.recipient_id IN (SELECT public.destinatarios_do_alerta(_tenant_id, _aviso, NULL));

  INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, action_type, action_url,
                                    title, message, metadata, is_read, is_resolved)
  SELECT _tenant_id, d, _tipo, 'jornada', _prioridade, 'navigate', _url, _titulo, _mensagem, _meta, false, false
  FROM public.destinatarios_do_alerta(_tenant_id, _aviso, NULL) AS d
  WHERE NOT EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.recipient_id = d AND n.type = _tipo AND NOT n.is_resolved
  );
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n;
END;
$$;

-- Fechamento do ponto: nos 3 últimos dias do mês, enquanto o mês não foi travado.
CREATE OR REPLACE FUNCTION public.avisar_fechamento_do_ponto(_tenant_id uuid, _hoje date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _ano int := extract(year FROM _hoje)::int;
  _mes int := extract(month FROM _hoje)::int;
BEGIN
  IF (date_trunc('month', _hoje) + interval '1 month - 1 day')::date - _hoje > 2
     OR EXISTS (SELECT 1 FROM public.time_tracking_period_locks l WHERE l.tenant_id = _tenant_id AND l.ano = _ano AND l.mes = _mes) THEN
    RETURN 0;
  END IF;
  RETURN public.avisar_ponto_por_pessoa(
    _tenant_id, 'fechamento_do_ponto', 'time_tracking_closing_reminder', 'normal',
    format('Fechamento de jornada pendente — %s/%s', _mes, _ano),
    format('O período de %s/%s ainda não foi fechado. Revise as marcações e ajustes pendentes antes do fechamento mensal.', _mes, _ano),
    '/jornada/relatorios', jsonb_build_object('ano', _ano, 'mes', _mes));
END;
$$;

-- Ajuste de ponto parado há mais de 2 dias; sem pendência antiga, resolve os avisos anteriores.
CREATE OR REPLACE FUNCTION public.avisar_ajuste_de_ponto_parado(_tenant_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _qtd integer;
BEGIN
  SELECT count(*) INTO _qtd
  FROM public.time_adjustment_requests r
  WHERE r.tenant_id = _tenant_id AND r.status = 'pendente' AND r.created_at <= now() - interval '2 days';

  IF _qtd = 0 THEN
    UPDATE public.notifications SET is_resolved = true
     WHERE tenant_id = _tenant_id AND type = 'time_adjustment_stale_reminder' AND NOT is_resolved;
    RETURN 0;
  END IF;
  RETURN public.avisar_ponto_por_pessoa(
    _tenant_id, 'ajuste_de_ponto_parado', 'time_adjustment_stale_reminder', 'high',
    format('%s solicitação(ões) de jornada aguardando decisão', _qtd),
    format('Há %s solicitação(ões) de ajuste de ponto/hora extra pendentes há mais de 2 dias. Acesse Aprovações para decidir.', _qtd),
    '/jornada/aprovacoes', jsonb_build_object('count', _qtd));
END;
$$;

-- Empresa para retomar: no dia marcado em "Não agora", no fuso da conta.
CREATE OR REPLACE FUNCTION public.avisar_empresas_para_retomar_da_conta(_tenant_id uuid, _hoje date)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _total integer := 0;
BEGIN
  WITH devidas AS (
    UPDATE public.prospect_decisoes_da_base d
       SET avisada_em = now()
     WHERE d.tenant_id = _tenant_id
       AND d.decisao = 'nao_agora'
       AND d.desfeita_em IS NULL
       AND d.avisada_em IS NULL
       AND d.voltar_em <= _hoje
    RETURNING d.*
  ),
  novas AS (
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, reference_id)
    SELECT d.tenant_id, dest,
           'prospeccao_retomar',
           'comercial',
           'Hora de retomar ' || d.empresa_nome,
           'Marcada como "Não agora" em ' || to_char(d.decidida_em AT TIME ZONE t.fuso_horario, 'DD/MM/YYYY')
             || '. Veja se agora é o momento de qualificar.',
           '/comercial/empresas?cnpj=' || d.cnpj,
           d.id
      FROM devidas d
      JOIN public.tenants t ON t.id = d.tenant_id
      LEFT JOIN public.prospects p ON p.id = d.prospect_id
      CROSS JOIN LATERAL public.destinatarios_do_alerta(d.tenant_id, 'empresa_para_retomar', coalesce(p.owner_id, d.decidida_por)) AS dest
    RETURNING 1
  )
  SELECT count(*) INTO _total FROM novas;
  RETURN _total;
END;
$$;

CREATE OR REPLACE FUNCTION public.rodar_alerta(_tenant_id uuid, _aviso text, _agora timestamp, _fuso text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN CASE _aviso
    WHEN 'fechamento_do_ponto' THEN public.avisar_fechamento_do_ponto(_tenant_id, _agora::date)
    WHEN 'ajuste_de_ponto_parado' THEN public.avisar_ajuste_de_ponto_parado(_tenant_id)
    WHEN 'empresa_para_retomar' THEN public.avisar_empresas_para_retomar_da_conta(_tenant_id, _agora::date)
    ELSE public.avisar_parcelas_da_conta(_tenant_id, _aviso, _agora::date, _fuso)
  END;
END;
$$;

-- O cron chama a cada 15 minutos. Em cada conta ativa, na hora local, roda uma vez por dia cada
-- aviso ligado cujo horário já passou. Falha numa conta não para as outras.
CREATE OR REPLACE FUNCTION public.enviar_alertas_da_conta()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _t record;
  _a record;
  _agora timestamp;
  _total integer := 0;
BEGIN
  FOR _t IN SELECT id, coalesce(fuso_horario, 'America/Sao_Paulo') AS fuso FROM public.tenants WHERE public.tenant_is_active(id) LOOP
    _agora := now() AT TIME ZONE _t.fuso;
    FOR _a IN
      SELECT a.aviso
      FROM unnest(ARRAY['nf_a_emitir', 'pagamento_previsto', 'fechamento_do_ponto', 'ajuste_de_ponto_parado',
                        'empresa_para_retomar']) AS a(aviso)
      CROSS JOIN LATERAL public.alerta_efetivo(_t.id, a.aviso) c
      WHERE c.ligado AND c.horario <= _agora::time
    LOOP
      BEGIN
        INSERT INTO public.alertas_rodados (tenant_id, aviso, dia) VALUES (_t.id, _a.aviso, _agora::date)
        ON CONFLICT DO NOTHING;
        CONTINUE WHEN NOT FOUND;
        _total := _total + public.rodar_alerta(_t.id, _a.aviso, _agora, _t.fuso);
      EXCEPTION WHEN OTHERS THEN
        RAISE WARNING 'alerta % da conta % falhou: %', _a.aviso, _t.id, SQLERRM;
      END;
    END LOOP;
  END LOOP;
  RETURN _total;
END;
$$;

REVOKE ALL ON FUNCTION public.avisar_parcelas_da_conta(uuid, text, date, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.avisar_ponto_por_pessoa(uuid, text, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.avisar_fechamento_do_ponto(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.avisar_ajuste_de_ponto_parado(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.avisar_empresas_para_retomar_da_conta(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rodar_alerta(uuid, text, timestamp, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enviar_alertas_da_conta() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Mudança em empresa acompanhada (company-watch): ligado e quem recebe ao gravar
-- ---------------------------------------------------------------------------------------------

-- Só dispara para `prospeccao_gatilho` (WHEN do gatilho). Desligado: não grava. Perfis a mais:
-- grava uma cópia para cada pessoa, sem repetir a mesma mudança no dia. Responsável desligado:
-- a linha original (para o responsável) não entra.
CREATE OR REPLACE FUNCTION public.notifications_filtra_empresa_acompanhada()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _c record;
BEGIN
  IF NEW.type IS DISTINCT FROM 'prospeccao_gatilho' OR coalesce(current_setting('pulse.alerta_copia', true), '') = 'on' THEN
    RETURN NEW;
  END IF;
  SELECT * INTO _c FROM public.alerta_efetivo(NEW.tenant_id, 'empresa_acompanhada');
  IF NOT _c.ligado THEN
    RETURN NULL;
  END IF;

  PERFORM set_config('pulse.alerta_copia', 'on', true);
  INSERT INTO public.notifications (tenant_id, recipient_id, type, category, priority, title, message,
                                    reference_id, action_type, action_url, metadata)
  SELECT NEW.tenant_id, s.d, NEW.type, NEW.category, NEW.priority, NEW.title, NEW.message,
         NEW.reference_id, NEW.action_type, NEW.action_url, NEW.metadata
  FROM (
    SELECT DISTINCT e.id
    FROM public.user_tenant_roles u
    JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = u.tenant_id AND e.status = 'ativo'
    WHERE u.tenant_id = NEW.tenant_id AND u.role_id = ANY (_c.perfis)
  ) AS s(d)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.recipient_id = s.d AND n.type = NEW.type AND n.reference_id IS NOT DISTINCT FROM NEW.reference_id
      AND n.title = NEW.title AND n.created_at > now() - interval '20 hours'
  );
  PERFORM set_config('pulse.alerta_copia', 'off', true);

  IF NOT _c.responsavel OR EXISTS (
    SELECT 1 FROM public.notifications n
    WHERE n.recipient_id = NEW.recipient_id AND n.type = NEW.type AND n.reference_id IS NOT DISTINCT FROM NEW.reference_id
      AND n.title = NEW.title AND n.created_at > now() - interval '20 hours'
  ) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_filtra_empresa_acompanhada ON public.notifications;
CREATE TRIGGER trg_notifications_filtra_empresa_acompanhada
  BEFORE INSERT ON public.notifications
  FOR EACH ROW
  WHEN (NEW.type = 'prospeccao_gatilho')
  EXECUTE FUNCTION public.notifications_filtra_empresa_acompanhada();

-- ---------------------------------------------------------------------------------------------
-- 4. Agendamento: sai o cron antigo, entra o de 15 minutos; hoje não repete o que já saiu
-- ---------------------------------------------------------------------------------------------

INSERT INTO public.alertas_rodados (tenant_id, aviso, dia)
SELECT t.id, a.aviso, (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::date
FROM public.tenants t
CROSS JOIN (VALUES
  ('nf_a_emitir', time '05:00'), ('pagamento_previsto', time '05:00'),
  ('fechamento_do_ponto', time '06:00'), ('ajuste_de_ponto_parado', time '06:00'),
  ('empresa_para_retomar', time '08:00')
) AS a(aviso, horario)
WHERE (now() AT TIME ZONE coalesce(t.fuso_horario, 'America/Sao_Paulo'))::time >= a.horario
ON CONFLICT DO NOTHING;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(j.jobname)
    FROM cron.job j
    WHERE j.jobname IN ('notify-installment-alerts-daily', 'notify-time-tracking-reminders-daily',
                        'prospeccao-avisar-retomadas-daily', 'enviar-alertas-da-conta');
    PERFORM cron.schedule('enviar-alertas-da-conta', '*/15 * * * *', 'select public.enviar_alertas_da_conta()');
  END IF;
END
$do$;
