-- Rollback de 20261204100000_situacao_unica_do_projeto.sql (US-0095).
--
-- Sem BEGIN/COMMIT próprio: rode com `psql --single-transaction` (ai-review-checklist).
--
-- Volta às definições de produção de 04/12/2026 (texto copiado de pg_get_functiondef), com os
-- mesmos GRANTs de antes, e ao jeito antigo de guardar o cancelado (status `cancelled` + fase
-- Concluído, `cancelled_by` = login). O status dos outros projetos fica como a migration deixou
-- (seguindo a fase): o antigo era incoerente e não há o que restaurar.

-- 1. Sem o gatilho que calcula o status e sem as ações novas.
DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public.projects;
DROP FUNCTION IF EXISTS public.status_segue_a_situacao();
DROP FUNCTION IF EXISTS public.cancelar_projeto(uuid, date, text, text);
DROP FUNCTION IF EXISTS public.desfazer_cancelamento_do_projeto(uuid);

-- 2. Os gatilhos do cancelamento e da conclusão voltam a olhar o status.
CREATE OR REPLACE FUNCTION public.validar_data_do_cancelamento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
DECLARE
  v_data date;
  v_hoje date;
BEGIN
  -- Já cancelado e a data não mudou: nada a conferir (edição de outro campo).
  IF TG_OP = 'UPDATE' AND OLD.status = 'cancelled' AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at THEN
    RETURN NEW;
  END IF;

  v_hoje := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  IF NEW.start_date > v_hoje THEN
    RAISE EXCEPTION 'O projeto ainda não começou e não pode ser marcado como cancelado.' USING ERRCODE = 'PU001';
  END IF;

  NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
  v_data := (NEW.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date;

  IF v_data > v_hoje THEN
    RAISE EXCEPTION 'A data do cancelamento não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;
  IF v_data < NEW.start_date THEN
    RAISE EXCEPTION 'A data do cancelamento não pode ser anterior ao início do projeto.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$function$

;

DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF status, cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.status = 'cancelled')
EXECUTE FUNCTION public.validar_data_do_cancelamento();

DROP TRIGGER IF EXISTS validate_project_completion_on_projects ON public.projects;
CREATE TRIGGER validate_project_completion_on_projects
BEFORE INSERT OR UPDATE OF portfolio_stage, completed_date ON public.projects
FOR EACH ROW
WHEN (NEW.status IS DISTINCT FROM 'cancelled')
EXECUTE FUNCTION public.validate_project_completion();

CREATE OR REPLACE FUNCTION public.zerar_planejado_ao_concluir_projeto()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.portfolio_stage = 'completed' THEN
    -- Sem `completed_date` o fim é hoje: projeto marcado como concluído não tem planejado
    -- futuro, e deixar de zerar por falta de uma data seria o pior dos dois mundos.
    -- US-0088: cancelado acaba na data do cancelamento.
    PERFORM public.zerar_planejado_apos(
      NEW.id,
      NULL,
      CASE
        WHEN NEW.status = 'cancelled' THEN coalesce((NEW.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, CURRENT_DATE)
        ELSE COALESCE(NEW.completed_date, CURRENT_DATE)
      END
    );
  END IF;
  RETURN NEW;
END;
$function$

;

GRANT EXECUTE ON FUNCTION public.zerar_planejado_ao_concluir_projeto() TO PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS zerar_planejado_ao_concluir_projeto ON public.projects;
CREATE TRIGGER zerar_planejado_ao_concluir_projeto
AFTER UPDATE OF portfolio_stage, completed_date ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.zerar_planejado_ao_concluir_projeto();

-- 3. Os dados voltam ao jeito antigo: o cancelado em Concluído e `cancelled_by` com o login.
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_segue_a_situacao;
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_fase_valida;
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_cancelled_by_fkey;

UPDATE public.projects SET status = 'cancelled', portfolio_stage = 'completed'
 WHERE cancelled_at IS NOT NULL;
UPDATE public.projects p
   SET cancelled_by = e.auth_id
  FROM public.employees e
 WHERE e.id = p.cancelled_by AND e.auth_id IS NOT NULL;

-- 4. As funções que usavam a regra única voltam à versão de produção.
CREATE OR REPLACE FUNCTION public.assert_project_accepts_entry(_project_id uuid, _entry_date date, _check_period boolean)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p record;
BEGIN
  -- Sem usuário: migration, rotina ou backfill do sistema.
  IF auth.uid() IS NULL THEN
    RETURN;
  END IF;

  SELECT start_date, end_date, is_continuous, portfolio_stage, tenant_id
    INTO p
    FROM public.projects
   WHERE id = _project_id;

  -- Projeto apagado no mesmo comando (cascade): nada a proteger.
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF p.portfolio_stage = 'completed'
     AND NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:gerir-qualquer') THEN
    RAISE EXCEPTION 'Este projeto está concluído e não aceita lançamentos. Se precisar corrigir algo, fale com um administrador.'
      USING ERRCODE = 'PU001';
  END IF;

  IF NOT _check_period OR _entry_date IS NULL THEN
    RETURN;
  END IF;

  IF _entry_date < p.start_date THEN
    RAISE EXCEPTION 'A data % é anterior ao início do projeto (%).',
      to_char(_entry_date, 'DD/MM/YYYY'), to_char(p.start_date, 'DD/MM/YYYY')
      USING ERRCODE = 'PU001';
  END IF;

  IF NOT coalesce(p.is_continuous, false) AND p.end_date IS NOT NULL AND _entry_date > p.end_date THEN
    RAISE EXCEPTION 'A data % é posterior ao fim do projeto (%). Para lançar depois do fim, o GP precisa estender a data de fim.',
      to_char(_entry_date, 'DD/MM/YYYY'), to_char(p.end_date, 'DD/MM/YYYY')
      USING ERRCODE = 'PU001';
  END IF;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.alertar_gestores_da_conta(_s timesheet_reminder_settings, _momento timestamp without time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _hoje date := _momento::date;
  _semana date := _hoje - (extract(isodow FROM _hoje)::int - 1) - 7;
  _g record;
  _t record;
  _enviados integer := 0;
BEGIN
  IF _semana < DATE '2026-11-30' THEN
    RETURN 0;
  END IF;

  FOR _g IN
    WITH pessoas AS (
      SELECT DISTINCT p.manager_id, e.id, e.nome,
             coalesce(public.horas_esperadas_na_semana(e.id, _semana), 0) AS esperadas,
             public.horas_enviadas_na_semana(e.id, _semana) AS enviadas
      FROM public.projects p
      JOIN public.project_members pm ON pm.project_id = p.id
      JOIN public.employees e ON e.id = pm.employee_id
      WHERE p.tenant_id = _s.tenant_id AND p.manager_id IS NOT NULL
        AND p.portfolio_stage NOT IN ('planning', 'completed')
        AND e.status = 'ativo' AND e.id <> p.manager_id
    ),
    situacao AS (
      SELECT manager_id, nome, enviadas - esperadas AS diferenca,
             esperadas > 0 AND enviadas = 0 AS nao_enviou,
             _s.fora_do_esperado_enabled AND enviadas > 0 AND (
               esperadas - enviadas > _s.tolerancia_abaixo_horas OR enviadas - esperadas > _s.tolerancia_acima_horas
             ) AS fora
      FROM pessoas
    )
    SELECT manager_id,
           coalesce(array_agg(nome ORDER BY nome) FILTER (WHERE nao_enviou), '{}') AS nomes,
           jsonb_agg(jsonb_build_object('nome', nome, 'diferenca', diferenca) ORDER BY nome) FILTER (WHERE fora) AS fora
    FROM situacao
    GROUP BY manager_id
    HAVING bool_or(nao_enviou) OR bool_or(fora)
  LOOP
    INSERT INTO public.lembretes_de_timesheet_enviados (tenant_id, destinatario_id, tipo, semana, momento)
    VALUES (_s.tenant_id, _g.manager_id, 'gestor', _semana, _semana::timestamp)
    ON CONFLICT DO NOTHING;
    CONTINUE WHEN NOT FOUND;

    SELECT * INTO _t FROM public.texto_do_alerta_ao_gestor(_g.nomes, _g.fora, _semana);
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, metadata)
    VALUES (
      _s.tenant_id, _g.manager_id, 'timesheet_manager_alert', 'timesheet',
      _t.titulo, _t.mensagem,
      '/analises/horas-nao-lancadas',
      jsonb_build_object('semana', _semana, 'pessoas', to_jsonb(_g.nomes), 'fora_do_esperado', coalesce(_g.fora, '[]'::jsonb))
    );
    _enviados := _enviados + 1;
  END LOOP;
  RETURN _enviados;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.projects_for_email_save()
 RETURNS TABLE(id uuid, name text, has_drive_root boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH me AS (
    SELECT e.id AS employee_id,
           e.tenant_id,
           public.has_capability(auth.uid(), e.tenant_id, 'projeto:gerir-qualquer') AS manages_any
    FROM public.employees e
    WHERE e.auth_id = auth.uid()
      AND public.has_capability(auth.uid(), e.tenant_id, 'email-projeto:salvar')
  )
  SELECT p.id,
         p.name,
         (p.onedrive_drive_id IS NOT NULL AND p.onedrive_root_item_id IS NOT NULL)
  FROM me
  JOIN public.projects p ON p.tenant_id = me.tenant_id
  WHERE p.portfolio_stage IS DISTINCT FROM 'completed'
    AND p.status IS DISTINCT FROM 'cancelled'
    AND (
      me.manages_any
      OR p.manager_id = me.employee_id
      OR public.is_project_team_member(auth.uid(), p.id)
    )
  ORDER BY p.name;
$function$

;

CREATE OR REPLACE FUNCTION public.recalculate_employee_cost_snapshots_for_active_projects()
 RETURNS TABLE(updated_member_months integer, updated_role_allocations integer, updated_timesheets integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_member_months integer;
  v_role_allocations integer;
  v_timesheets integer;
BEGIN
  UPDATE public.project_member_months pmm
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(
    p.tenant_id, pm.employee_id,
    (date_trunc('month', p.start_date)::date + ((pmm.month_number - 1) * interval '1 month'))::date
  )
  FROM public.project_members pm
  JOIN public.projects p ON p.id = pm.project_id
  WHERE pmm.project_member_id = pm.id
    AND p.status = 'active';
  GET DIAGNOSTICS v_member_months = ROW_COUNT;

  UPDATE public.project_role_allocations pra
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(
    pra.tenant_id, pra.employee_id, make_date(pra.year, pra.month, 1)
  )
  FROM public.projects p
  WHERE pra.project_id = p.id
    AND p.status = 'active';
  GET DIAGNOSTICS v_role_allocations = ROW_COUNT;

  UPDATE public.project_timesheets pt
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(
    e.tenant_id, e.id, date_trunc('month', pt.work_date)::date
  )
  FROM public.project_members pm,
       public.employees e,
       public.projects p
  WHERE pt.project_member_id = pm.id
    AND e.id = pm.employee_id
    AND p.id = pt.project_id
    AND p.status = 'active';
  GET DIAGNOSTICS v_timesheets = ROW_COUNT;

  RETURN QUERY SELECT v_member_months, v_role_allocations, v_timesheets;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.concluir_projeto(p_project_id uuid, p_data date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.portfolio_stage = 'completed' THEN
    RAISE EXCEPTION 'Este projeto já está concluído.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'planning' THEN
    RAISE EXCEPTION 'Conclua o planejamento antes de concluir o projeto.' USING ERRCODE = 'PU001';
  END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data de conclusão não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;

  -- O gatilho confere a data, o cronograma e os entregáveis.
  UPDATE public.projects
     SET portfolio_stage = 'completed', status = 'completed', completed_date = p_data
   WHERE id = p.id;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.reabrir_projeto(p_project_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(p.tenant_id);
  IF NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:reabrir') THEN
    RAISE EXCEPTION 'Só o admin reabre o projeto.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage IS DISTINCT FROM 'completed' OR p.status = 'cancelled' THEN
    RAISE EXCEPTION 'Só projeto concluído pode ser reaberto.' USING ERRCODE = 'PU001';
  END IF;

  -- `results_presentation` é mostrada como Encerramento; o gatilho apaga a data de conclusão.
  UPDATE public.projects
     SET portfolio_stage = 'results_presentation', status = 'active'
   WHERE id = p.id;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.exigir_entregavel_editavel(p_project_id uuid)
 RETURNS projects
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.portfolio_stage = 'completed' THEN
    RAISE EXCEPTION 'Projeto concluído: reabra o projeto para mudar os entregáveis.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'planning' THEN
    RAISE EXCEPTION 'Os entregáveis de encerramento vêm depois do planejamento.' USING ERRCODE = 'PU001';
  END IF;
  RETURN p;
END;
$function$

;

CREATE OR REPLACE FUNCTION public.decidir_renovacao(p_project_id uuid, p_decisao text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p public.projects%ROWTYPE;
  v_quem uuid;
  v_prospect uuid;
BEGIN
  -- Trava o projeto: duas decisões ao mesmo tempo esperam uma pela outra (cenário 6).
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p_decisao IS NULL OR p_decisao NOT IN ('renovacao', 'encerra') THEN
    RAISE EXCEPTION 'Escolha abrir a Oportunidade de renovação ou confirmar que encerra.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.projeto_no_encerramento_com_renovacao(p.id) THEN
    RAISE EXCEPTION 'A renovação vale para projeto de cliente com data de fim, fora de Governo e Fomento.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage IN ('planning', 'completed') THEN
    RAISE EXCEPTION 'A renovação se decide com o projeto em andamento.' USING ERRCODE = 'PU001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_renovacoes WHERE project_id = p.id AND desfeita_em IS NULL) THEN
    RAISE EXCEPTION 'A renovação deste projeto já foi decidida. Recarregue a página.' USING ERRCODE = 'PU001';
  END IF;

  v_quem := public.employee_id_for(auth.uid(), p.tenant_id);
  IF p_decisao = 'renovacao' THEN
    v_prospect := public.abrir_oportunidade_de_renovacao(p.id, v_quem);
  END IF;

  INSERT INTO public.project_renovacoes (tenant_id, project_id, decisao, prospect_id, decidida_por)
  VALUES (p.tenant_id, p.id, p_decisao, v_prospect, v_quem);
  RETURN v_prospect;
END;
$function$

;

GRANT EXECUTE ON FUNCTION public.projects_for_email_save() TO anon;
GRANT EXECUTE ON FUNCTION public.recalculate_employee_cost_snapshots_for_active_projects() TO anon, authenticated;

DROP FUNCTION IF EXISTS public.carteira_de_clientes(uuid);
CREATE FUNCTION public.carteira_de_clientes(p_tenant uuid)
 RETURNS TABLE(client_id uuid, empresa_id uuid, nome text, razao_social text, cnpj text, cidade text, estado text, relacao text, projetos_ativos integer, projetos integer, projeto_id uuid, projeto_nome text, projeto_status text, projeto_data date, ganho_id uuid, ganho_titulo text, ganho_responsavel uuid, ganho_em date, parceiro boolean, antes_do_pulse smallint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
BEGIN
  IF NOT (
    public.has_capability(auth.uid(), p_tenant, 'cliente:ler')
    OR public.has_capability(auth.uid(), p_tenant, 'prospeccao:ler')
  ) THEN
    RAISE EXCEPTION 'Sem acesso à carteira de clientes.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH marcas AS (
    SELECT m.cnpj_raiz, m.cnpj, m.empresa_nome, m.cidade, m.estado, m.parceiro, m.cliente_antes_do_pulse
      FROM public.prospect_marcas_da_empresa m
     WHERE m.tenant_id = p_tenant
       AND (m.parceiro OR m.cliente_antes_do_pulse IS NOT NULL)
  ),
  clientes AS (
    SELECT
      c.id AS client_id,
      emp.id AS empresa_id,
      coalesce(nullif(btrim(c.trading_name), ''), c.company_name) AS nome,
      c.company_name AS razao_social,
      c.cnpj,
      c.cidade,
      c.estado,
      CASE WHEN coalesce(pr.ativos, 0) > 0 THEN 'cliente_ativo'
           WHEN coalesce(pr.total, 0) > 0 OR gan.id IS NOT NULL OR mc.cliente_antes_do_pulse IS NOT NULL THEN 'ja_foi_cliente'
      END AS relacao,
      coalesce(pr.ativos, 0) AS projetos_ativos,
      coalesce(pr.total, 0) AS projetos,
      ult.id AS projeto_id,
      ult.name AS projeto_nome,
      ult.status::text AS projeto_status,
      ult.data AS projeto_data,
      gan.id AS ganho_id,
      gan.title AS ganho_titulo,
      gan.owner_id AS ganho_responsavel,
      gan.won_on AS ganho_em,
      coalesce(mc.parceiro, false) AS parceiro,
      mc.cliente_antes_do_pulse AS antes_do_pulse,
      left(nullif(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), ''), 8) AS raiz,
      (coalesce(pr.total, 0) > 0 OR gan.id IS NOT NULL OR mc.cnpj_raiz IS NOT NULL) AS entra
    FROM public.clients c
    LEFT JOIN marcas mc
      ON mc.cnpj_raiz = left(nullif(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), ''), 8)
    LEFT JOIN LATERAL (
      SELECT pc.id
        FROM public.prospect_companies pc
       WHERE pc.client_id = c.id
       ORDER BY (pc.cnpj IS NULL), pc.created_at
       LIMIT 1
    ) emp ON true
    LEFT JOIN LATERAL (
      SELECT count(*) FILTER (WHERE p.status IN ('planning', 'active', 'paused'))::integer AS ativos,
             count(*)::integer AS total
        FROM public.projects p
       WHERE p.client_id = c.id
    ) pr ON true
    LEFT JOIN LATERAL (
      SELECT p.id, p.name, p.status,
             CASE WHEN p.status IN ('planning', 'active', 'paused') THEN p.start_date
                  ELSE coalesce(p.completed_date, p.end_date, p.start_date) END AS data
        FROM public.projects p
       WHERE p.client_id = c.id
       ORDER BY (p.status IN ('planning', 'active', 'paused')) DESC,
                coalesce(p.completed_date, p.end_date, p.start_date) DESC NULLS LAST
       LIMIT 1
    ) ult ON true
    LEFT JOIN LATERAL (
      SELECT o.id, o.title, o.owner_id, o.won_on
        FROM public.prospects o
        JOIN public.prospect_companies pc ON pc.id = o.company_id
       WHERE pc.client_id = c.id
         AND o.stage = 'ganho'
       ORDER BY o.won_on DESC NULLS LAST
       LIMIT 1
    ) gan ON true
    WHERE c.tenant_id = p_tenant
  )
  SELECT cl.client_id, cl.empresa_id, cl.nome, cl.razao_social, cl.cnpj, cl.cidade, cl.estado, cl.relacao,
         cl.projetos_ativos, cl.projetos, cl.projeto_id, cl.projeto_nome, cl.projeto_status, cl.projeto_data,
         cl.ganho_id, cl.ganho_titulo, cl.ganho_responsavel, cl.ganho_em, cl.parceiro, cl.antes_do_pulse
    FROM clientes cl
   WHERE cl.entra
  UNION ALL
  SELECT NULL::uuid,
         (SELECT pc.id FROM public.prospect_companies pc
           WHERE pc.tenant_id = p_tenant AND left(pc.cnpj, 8) = m.cnpj_raiz
           ORDER BY pc.created_at LIMIT 1),
         m.empresa_nome, m.empresa_nome, m.cnpj, m.cidade, m.estado,
         CASE WHEN m.cliente_antes_do_pulse IS NOT NULL THEN 'ja_foi_cliente' END,
         0, 0, NULL::uuid, NULL::text, NULL::text, NULL::date, NULL::uuid, NULL::text, NULL::uuid, NULL::date,
         m.parceiro, m.cliente_antes_do_pulse
    FROM marcas m
   WHERE NOT EXISTS (SELECT 1 FROM clientes cl WHERE cl.raiz = m.cnpj_raiz)
   ORDER BY 3;
END;
$function$

;

REVOKE ALL ON FUNCTION public.carteira_de_clientes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.carteira_de_clientes(uuid) TO authenticated, service_role;

-- A linha de base (US-0094) volta a olhar o status: o gatilho e `fixar_linha_de_base` como a
-- 20261203200000 deixou.
DROP TRIGGER IF EXISTS trg_projects_linha_de_base_ao_concluir_planejamento ON public.projects;
CREATE TRIGGER trg_projects_linha_de_base_ao_concluir_planejamento
  AFTER UPDATE OF portfolio_stage ON public.projects
  FOR EACH ROW
  WHEN (OLD.portfolio_stage = 'planning'
        AND NEW.portfolio_stage IS DISTINCT FROM 'planning'
        AND NEW.status IS DISTINCT FROM 'cancelled')
  EXECUTE FUNCTION public.linha_de_base_ao_concluir_planejamento();

CREATE OR REPLACE FUNCTION public.fixar_linha_de_base(p_project_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_projeto record;
BEGIN
  SELECT p.id, p.tenant_id, p.portfolio_stage, p.status INTO v_projeto FROM public.projects p WHERE p.id = p_project_id;
  IF v_projeto.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(v_projeto.tenant_id);

  -- O que concluir o planejamento pede: editar o projeto que gere e ler o financeiro (US-0087).
  IF NOT (public.has_capability(auth.uid(), v_projeto.tenant_id, 'projeto:editar')
          AND public.can_manage_project(auth.uid(), p_project_id)) THEN
    RAISE EXCEPTION 'Só quem gere o projeto conclui o planejamento.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.has_capability(auth.uid(), v_projeto.tenant_id, 'financeiro:ler') THEN
    RAISE EXCEPTION 'Só quem lê o financeiro do projeto conclui o planejamento. Peça a quem tem essa permissão.'
      USING ERRCODE = 'PU001';
  END IF;

  IF NOT public.projeto_sem_orcamento(p_project_id) THEN
    RAISE EXCEPTION 'Este projeto compara com o orçamento: não tem linha de base.' USING ERRCODE = 'PU001';
  END IF;
  IF v_projeto.status = 'cancelled' OR v_projeto.portfolio_stage IN ('planning', 'completed') THEN
    RAISE EXCEPTION 'A linha de base se fixa assim só com o projeto em andamento.' USING ERRCODE = 'PU001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_linha_de_base lb WHERE lb.project_id = p_project_id) THEN
    RAISE EXCEPTION 'A linha de base deste projeto já foi fixada e não muda.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.planejamento_completo(p_project_id) THEN
    RAISE EXCEPTION 'Faltam obrigatórios do planejamento: objetivos, roadmap, equipe e stakeholders.' USING ERRCODE = 'PU001';
  END IF;

  PERFORM public._gravar_linha_de_base(p_project_id, 'fixar_linha_de_base');
  RETURN (SELECT lb.fixada_em FROM public.project_linha_de_base lb WHERE lb.project_id = p_project_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.fixar_linha_de_base(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fixar_linha_de_base(uuid) TO authenticated;

-- 5. Sem a regra única e sem as colunas de quem desfez.
DROP FUNCTION IF EXISTS public.projeto_em_andamento(text, timestamptz);
ALTER TABLE public.projects DROP COLUMN IF EXISTS cancelamento_desfeito_por;
ALTER TABLE public.projects DROP COLUMN IF EXISTS cancelamento_desfeito_em;
COMMENT ON COLUMN public.projects.cancelled_at IS NULL;
