-- US-0095 (04/12/2026) — situação única do projeto: a fase manda, e Cancelado é marca.
--
-- A REGRA (Victor Couto, 25/11 e 03/12/2026)
--   - A situação do projeto é a fase (`portfolio_stage`): Planejamento, Entrega de Valor,
--     Encerramento (pela data de fim, na tela) e Concluído. Cancelado é uma MARCA, não uma fase:
--     `cancelled_at` preenchido. O projeto cancelado guarda a fase em que estava (a própria
--     `portfolio_stage`) e volta a ela quando o admin desfaz o cancelamento.
--   - Projeto em andamento = nem Concluído nem Cancelado. Uma função só no banco:
--     `projeto_em_andamento(fase, cancelled_at)`; no front, `src/lib/projetoEmAndamento.ts`.
--   - Não existe projeto pausado.
--
-- O QUE MUDA
--   1. Colunas: quem desfez o cancelamento e quando (`cancelamento_desfeito_por/_em`), com o GRANT
--      de leitura por coluna (US-0087). `cancelled_by` passa a ser a PESSOA (employees.id, com FK).
--   2. De-para dos dados: o cancelado continua cancelado, na última fase conhecida (Entrega de Valor,
--      porque a fase não era guardada; Concluído se tinha data de conclusão); `cancelled_by` passa do
--      login para a pessoa; o status de todos passa a seguir a fase.
--   3. CHECK na fase (era texto livre) e CHECK de que o status segue a situação.
--   4. `projeto_em_andamento(fase, cancelled_at)`.
--   5. Gatilho `a_status_segue_a_situacao` (BEFORE, o primeiro da tabela pela ordem alfabética):
--      calcula o status a partir da fase e da marca; o "Marcar como cancelado" do front antigo (status
--      `cancelled` + Concluído) vira a marca sem perder a fase; quem cancelou é a pessoa logada; só
--      quem tem `projeto:reabrir` tira a marca (UPDATE direto inclusive).
--   6. Os gatilhos do cancelamento e da conclusão passam a olhar a marca (`cancelled_at`), não o
--      status: data do cancelamento (US-0088), conclusão (US-0043) e o planejado zerado depois do
--      cancelamento, que agora dispara pela marca, sem a fase ir a Concluído.
--   7. `cancelar_projeto(projeto, data, motivo, observação)`: GP do projeto ou admin
--      (`exigir_quem_gere_o_projeto`), só projeto em andamento; a data segue o gatilho da US-0088.
--      `desfazer_cancelamento_do_projeto(projeto)`: só `projeto:reabrir` (admin); o projeto volta à
--      fase guardada, sem a marca, com quem desfez e quando; o cancelamento desfeito vai para
--      `project_edit_logs`.
--   8. A regra única em quem perguntava "está ativo?": lançamento de horas
--      (`assert_project_accepts_entry`), alerta ao gestor (`alertar_gestores_da_conta`, continua fora
--      do Planejamento), e-mail salvo no projeto (`projects_for_email_save`), recálculo do custo da
--      hora (`recalculate_employee_cost_snapshots_for_active_projects`, que só olhava `active` e
--      passa a ser só do service_role: não tem tenant e ninguém o chama pela API), carteira de
--      clientes (`carteira_de_clientes`, com a fase, a marca, o fim e o contínuo do último projeto
--      para a tela mostrar a situação), concluir/reabrir e os entregáveis e a renovação (cancelado
--      não conclui, não reabre, não decide renovação nem mexe em entregável).
--   9. A linha de base (US-0094, 20261203200000) olha a marca: o gatilho que a fixa ao concluir o
--      Planejamento não dispara no cancelado (`NEW.cancelled_at IS NULL` no lugar do status), e
--      `fixar_linha_de_base` só fixa com o projeto em andamento pela regra única, fora do Planejamento.
--
-- COMPATIBILIDADE (expandir, ADR-0026). Nada é removido. O status continua existindo, sempre igual ao
-- que a fase e a marca dizem (CHECK), então o front e as funções que ainda leem o status
-- (`fracao_do_mes_ate_o_cancelamento`, `lancamento_conta_no_cancelado`, `avisar_parcelas_da_conta`,
-- `internal_products_overview`, `exigir_financeiro_para_concluir_planejamento`) continuam certos.
-- O front antigo cancela gravando status + Concluído: o gatilho guarda a fase. A carteira ganha
-- colunas no fim; `projeto_status` continua. Fica para a contração: apagar `projects.status`, o
-- enum `project_status`, o CHECK `projects_status_segue_a_situacao` e o gatilho deste arquivo, e
-- trocar o status pela marca nas funções acima.
--
-- Rollback: supabase/rollback/20261204100000_situacao_unica_do_projeto_rollback.sql
-- Ensaio:   supabase/tests/us-0095-situacao-unica.sql

-- 1. Colunas -----------------------------------------------------------------------------------------

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS cancelamento_desfeito_em timestamptz;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS cancelamento_desfeito_por uuid
  REFERENCES public.employees(id) ON DELETE SET NULL;

-- `projects` dá SELECT por coluna desde a US-0087 (ADR-0059): coluna nova nasce com o GRANT.
GRANT SELECT (cancelamento_desfeito_em, cancelamento_desfeito_por) ON public.projects TO authenticated;

COMMENT ON COLUMN public.projects.cancelled_at IS
  'US-0095: a marca Cancelado. Preenchida = cancelado nesta data (US-0088); a fase em que estava fica em portfolio_stage.';
COMMENT ON COLUMN public.projects.cancelamento_desfeito_em IS
  'US-0095: quando o admin desfez o último cancelamento (desfazer_cancelamento_do_projeto).';

-- 2. De-para dos dados -------------------------------------------------------------------------------

-- Cancelado sem data (não há em produção em 04/12/2026): a última alteração é a melhor data.
UPDATE public.projects SET cancelled_at = updated_at
 WHERE status = 'cancelled' AND cancelled_at IS NULL;

-- A fase do cancelado: era gravada como Concluído e se perdia. A última conhecida é Entrega de Valor;
-- com data de conclusão, ele tinha concluído.
UPDATE public.projects
   SET portfolio_stage = CASE WHEN completed_date IS NOT NULL THEN 'completed' ELSE 'value_delivery' END
 WHERE status = 'cancelled' AND portfolio_stage = 'completed';

-- `cancelled_by` guardava o login (auth.uid()); passa a ser a pessoa.
UPDATE public.projects p
   SET cancelled_by = e.id
  FROM public.employees e
 WHERE p.cancelled_by IS NOT NULL
   AND e.auth_id = p.cancelled_by
   AND e.tenant_id = p.tenant_id;
UPDATE public.projects p
   SET cancelled_by = NULL
 WHERE p.cancelled_by IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM public.employees e WHERE e.id = p.cancelled_by);

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_cancelled_by_fkey;
ALTER TABLE public.projects ADD CONSTRAINT projects_cancelled_by_fkey
  FOREIGN KEY (cancelled_by) REFERENCES public.employees(id) ON DELETE SET NULL;

-- O status passa a seguir a fase e a marca.
UPDATE public.projects
   SET status = (CASE
     WHEN cancelled_at IS NOT NULL THEN 'cancelled'
     WHEN portfolio_stage = 'planning' THEN 'planning'
     WHEN portfolio_stage = 'completed' THEN 'completed'
     ELSE 'active'
   END)::public.project_status
 WHERE status IS DISTINCT FROM (CASE
     WHEN cancelled_at IS NOT NULL THEN 'cancelled'
     WHEN portfolio_stage = 'planning' THEN 'planning'
     WHEN portfolio_stage = 'completed' THEN 'completed'
     ELSE 'active'
   END)::public.project_status;

-- 3. CHECKs ------------------------------------------------------------------------------------------

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_fase_valida;
ALTER TABLE public.projects ADD CONSTRAINT projects_fase_valida CHECK (
  portfolio_stage IN ('planning', 'value_delivery', 'results_presentation', 'learning_case', 'completed'));

-- Some na contração, junto com a coluna `status`.
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_segue_a_situacao;
ALTER TABLE public.projects ADD CONSTRAINT projects_status_segue_a_situacao CHECK (
  status = (CASE
    WHEN cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN portfolio_stage = 'planning' THEN 'planning'
    WHEN portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status);

-- 4. A regra única -----------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.projeto_em_andamento(p_portfolio_stage text, p_cancelled_at timestamptz)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT p_cancelled_at IS NULL AND p_portfolio_stage IS DISTINCT FROM 'completed'
$$;

COMMENT ON FUNCTION public.projeto_em_andamento(text, timestamptz) IS
  'US-0095: projeto em andamento = nem Concluído nem Cancelado. A mesma regra do front (src/lib/projetoEmAndamento.ts) e do MCP.';

REVOKE ALL ON FUNCTION public.projeto_em_andamento(text, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_em_andamento(text, timestamptz) TO authenticated, service_role;

-- 5. O status segue a situação -----------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.status_segue_a_situacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_entrou boolean;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- Front antigo: "Marcar como cancelado" gravava status `cancelled` e a fase Concluído. Vira a marca,
    -- e a fase em que o projeto estava fica.
    IF NEW.status = 'cancelled' AND OLD.cancelled_at IS NULL THEN
      NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
      NEW.portfolio_stage := OLD.portfolio_stage;
    END IF;
    -- Só o admin desfaz o cancelamento, também por UPDATE direto.
    IF OLD.cancelled_at IS NOT NULL AND NEW.cancelled_at IS NULL AND auth.uid() IS NOT NULL
       AND NOT public.has_capability(auth.uid(), NEW.tenant_id, 'projeto:reabrir') THEN
      RAISE EXCEPTION 'Só o admin desfaz o cancelamento.' USING ERRCODE = 'PU001';
    END IF;
    v_entrou := NEW.cancelled_at IS NOT NULL AND OLD.cancelled_at IS NULL;
  ELSE
    IF NEW.status = 'cancelled' THEN
      NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
    END IF;
    v_entrou := NEW.cancelled_at IS NOT NULL;
  END IF;

  -- Quem cancelou é a pessoa: a logada; sem login (rotina), a que veio, pelo id ou pelo login.
  IF v_entrou THEN
    NEW.cancelled_by := coalesce(
      public.employee_id_for(auth.uid(), NEW.tenant_id),
      (SELECT e.id FROM public.employees e
        WHERE e.tenant_id = NEW.tenant_id AND NEW.cancelled_by IN (e.id, e.auth_id)
        ORDER BY (e.id = NEW.cancelled_by) DESC
        LIMIT 1));
  END IF;

  NEW.status := (CASE
    WHEN NEW.cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN NEW.portfolio_stage = 'planning' THEN 'planning'
    WHEN NEW.portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.status_segue_a_situacao() IS
  'US-0095: o status é calculado da fase e da marca Cancelado (cancelled_at); o cancelamento do front antigo guarda a fase; só projeto:reabrir tira a marca. Some na contração.';

REVOKE ALL ON FUNCTION public.status_segue_a_situacao() FROM PUBLIC, anon, authenticated;

-- BEFORE ROW dispara em ordem alfabética: este vem antes de todos os outros de `projects`, que já
-- veem o status e a marca acertados.
DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public.projects;
CREATE TRIGGER a_status_segue_a_situacao
BEFORE INSERT OR UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.status_segue_a_situacao();

-- 6. Os gatilhos do cancelamento e da conclusão olham a marca -----------------------------------------

-- Recriada a partir da produção (20261203140000): "já cancelado" pela marca.
CREATE OR REPLACE FUNCTION public.validar_data_do_cancelamento()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_data date;
  v_hoje date;
BEGIN
  -- Já cancelado e a data não mudou: nada a conferir (edição de outro campo).
  IF TG_OP = 'UPDATE' AND OLD.cancelled_at IS NOT NULL AND NEW.cancelled_at IS NOT DISTINCT FROM OLD.cancelled_at THEN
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
$$;

REVOKE ALL ON FUNCTION public.validar_data_do_cancelamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF status, cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.cancelled_at IS NOT NULL)
EXECUTE FUNCTION public.validar_data_do_cancelamento();

-- A função da conclusão (US-0043) não muda; o gatilho deixa de disparar para o cancelado pela marca.
DROP TRIGGER IF EXISTS validate_project_completion_on_projects ON public.projects;
CREATE TRIGGER validate_project_completion_on_projects
BEFORE INSERT OR UPDATE OF portfolio_stage, completed_date ON public.projects
FOR EACH ROW
WHEN (NEW.cancelled_at IS NULL)
EXECUTE FUNCTION public.validate_project_completion();

-- Recriada a partir da produção (20261203140000): o cancelado não vai mais a Concluído, então o
-- planejado depois do cancelamento sai quando a marca entra (ou a data muda).
CREATE OR REPLACE FUNCTION public.zerar_planejado_ao_concluir_projeto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.cancelled_at IS NOT NULL THEN
    -- US-0088/US-0095: cancelado acaba na data do cancelamento, em qualquer fase.
    PERFORM public.zerar_planejado_apos(NEW.id, NULL, (NEW.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date);
  ELSIF NEW.portfolio_stage = 'completed' THEN
    -- Sem `completed_date` o fim é hoje: projeto marcado como concluído não tem planejado
    -- futuro, e deixar de zerar por falta de uma data seria o pior dos dois mundos.
    PERFORM public.zerar_planejado_apos(NEW.id, NULL, COALESCE(NEW.completed_date, CURRENT_DATE));
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.zerar_planejado_ao_concluir_projeto() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS zerar_planejado_ao_concluir_projeto ON public.projects;
CREATE TRIGGER zerar_planejado_ao_concluir_projeto
AFTER UPDATE OF portfolio_stage, completed_date, cancelled_at ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.zerar_planejado_ao_concluir_projeto();

-- 7. Cancelar e desfazer -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.cancelar_projeto(
  p_project_id uuid,
  p_data date,
  p_motivo text,
  p_observacao text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  p public.projects%ROWTYPE;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  -- Projeto inexistente, outro tenant (42501), sem projeto:editar ou GP de outro projeto: recusa.
  PERFORM public.exigir_quem_gere_o_projeto(p.tenant_id, p.id);
  IF p.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Este projeto já está cancelado.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN
    RAISE EXCEPTION 'Projeto concluído não é cancelado.' USING ERRCODE = 'PU001';
  END IF;
  IF p_motivo IS NULL OR p_motivo NOT IN ('client_cancellation', 'scope_change', 'budget_constraint', 'strategic_decision', 'other') THEN
    RAISE EXCEPTION 'Escolha o motivo do cancelamento.' USING ERRCODE = 'PU001';
  END IF;
  IF p_data IS NULL THEN
    RAISE EXCEPTION 'Escolha a data do cancelamento.' USING ERRCODE = 'PU001';
  END IF;

  -- Meio-dia UTC do dia escolhido: o mesmo dia em São Paulo (como a tela gravava, US-0088). O
  -- gatilho `validar_data_do_cancelamento` recusa data futura, anterior ao início ou projeto que
  -- ainda não começou; o `a_status_segue_a_situacao` grava a pessoa e o status.
  UPDATE public.projects
     SET cancelled_at = (p_data::timestamp + interval '12 hours') AT TIME ZONE 'UTC',
         cancellation_reason = p_motivo,
         cancellation_notes = nullif(btrim(coalesce(p_observacao, '')), '')
   WHERE id = p.id;
END;
$$;

COMMENT ON FUNCTION public.cancelar_projeto(uuid, date, text, text) IS
  'US-0095: o GP do projeto ou o admin marca o projeto em andamento como cancelado, com a data, o motivo e a observação (US-0088). A fase fica.';

REVOKE ALL ON FUNCTION public.cancelar_projeto(uuid, date, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancelar_projeto(uuid, date, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.desfazer_cancelamento_do_projeto(p_project_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  p public.projects%ROWTYPE;
  v_quem uuid;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id FOR UPDATE;
  IF p.id IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(p.tenant_id);
  IF NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:reabrir') THEN
    RAISE EXCEPTION 'Só o admin desfaz o cancelamento.' USING ERRCODE = 'PU001';
  END IF;
  IF p.cancelled_at IS NULL THEN
    RAISE EXCEPTION 'Este projeto não está cancelado.' USING ERRCODE = 'PU001';
  END IF;

  v_quem := public.employee_id_for(auth.uid(), p.tenant_id);

  -- O cancelamento desfeito fica no registro de edições do projeto.
  INSERT INTO public.project_edit_logs (project_id, edited_by, justification, changes_summary)
  VALUES (
    p.id, auth.uid(), 'Cancelamento desfeito',
    format('Cancelado em %s (motivo: %s; observação: %s; por: %s). Desfeito por %s.',
      to_char((p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, 'DD/MM/YYYY'),
      coalesce(p.cancellation_reason, '—'),
      coalesce(p.cancellation_notes, '—'),
      coalesce((SELECT e.nome FROM public.employees e WHERE e.id = p.cancelled_by), '—'),
      coalesce((SELECT e.nome FROM public.employees e WHERE e.id = v_quem), '—')));

  -- Sem a marca, o projeto volta à fase guardada em `portfolio_stage`.
  UPDATE public.projects
     SET cancelled_at = NULL,
         cancelled_by = NULL,
         cancellation_reason = NULL,
         cancellation_notes = NULL,
         cancelamento_desfeito_em = now(),
         cancelamento_desfeito_por = v_quem
   WHERE id = p.id;
END;
$$;

COMMENT ON FUNCTION public.desfazer_cancelamento_do_projeto(uuid) IS
  'US-0095: só o admin (projeto:reabrir) desfaz o cancelamento; o projeto volta à fase em que estava, com quem desfez e quando.';

REVOKE ALL ON FUNCTION public.desfazer_cancelamento_do_projeto(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.desfazer_cancelamento_do_projeto(uuid) TO authenticated;

-- 8. A regra única em quem perguntava "está ativo?" ---------------------------------------------------
-- Todas recriadas a partir da produção de 04/12/2026, só com a regra trocada (marcado "US-0095").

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

  SELECT start_date, end_date, is_continuous, portfolio_stage, cancelled_at, tenant_id
    INTO p
    FROM public.projects
   WHERE id = _project_id;

  -- Projeto apagado no mesmo comando (cascade): nada a proteger.
  IF NOT FOUND THEN
    RETURN;
  END IF;

  -- US-0095: concluído ou cancelado (a regra única) não aceita lançamento, menos do admin.
  IF NOT public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at)
     AND NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:gerir-qualquer') THEN
    IF p.cancelled_at IS NOT NULL THEN
      RAISE EXCEPTION 'Este projeto está cancelado e não aceita lançamentos. Se precisar corrigir algo, fale com um administrador.'
        USING ERRCODE = 'PU001';
    END IF;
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
$function$;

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
        -- US-0095: em andamento (a regra única) e, como antes, fora do Planejamento.
        AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at)
        AND p.portfolio_stage <> 'planning'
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
$function$;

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
  -- US-0095: a regra única de projeto em andamento.
  WHERE public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at)
    AND (
      me.manages_any
      OR p.manager_id = me.employee_id
      OR public.is_project_team_member(auth.uid(), p.id)
    )
  ORDER BY p.name;
$function$;

-- Nunca foi para o visitante: só a pessoa logada salva e-mail no projeto.
REVOKE ALL ON FUNCTION public.projects_for_email_save() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projects_for_email_save() TO authenticated;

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
  -- US-0095: projeto em andamento pela regra única (antes, só status `active`, que quase ninguém tinha).
  UPDATE public.project_member_months pmm
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(
    p.tenant_id, pm.employee_id,
    (date_trunc('month', p.start_date)::date + ((pmm.month_number - 1) * interval '1 month'))::date
  )
  FROM public.project_members pm
  JOIN public.projects p ON p.id = pm.project_id
  WHERE pmm.project_member_id = pm.id
    AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at);
  GET DIAGNOSTICS v_member_months = ROW_COUNT;

  UPDATE public.project_role_allocations pra
  SET cost_per_hour = public.calculate_employee_hourly_cost_for_month(
    pra.tenant_id, pra.employee_id, make_date(pra.year, pra.month, 1)
  )
  FROM public.projects p
  WHERE pra.project_id = p.id
    AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at);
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
    AND public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at);
  GET DIAGNOSTICS v_timesheets = ROW_COUNT;

  RETURN QUERY SELECT v_member_months, v_role_allocations, v_timesheets;
END;
$function$;

-- Sem tenant e para todas as contas: nunca foi para a API (ninguém a chama do app; ADR-0021).
REVOKE ALL ON FUNCTION public.recalculate_employee_cost_snapshots_for_active_projects() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recalculate_employee_cost_snapshots_for_active_projects() TO service_role;

-- A carteira ganha, no fim, o que a tela precisa para mostrar a situação do último projeto (a fase,
-- a marca, o fim e o contínuo). `projeto_status` continua para o front antigo. Mudar o retorno exige
-- DROP.
DROP FUNCTION IF EXISTS public.carteira_de_clientes(uuid);
CREATE FUNCTION public.carteira_de_clientes(p_tenant uuid)
 RETURNS TABLE(client_id uuid, empresa_id uuid, nome text, razao_social text, cnpj text, cidade text, estado text, relacao text, projetos_ativos integer, projetos integer, projeto_id uuid, projeto_nome text, projeto_status text, projeto_data date, ganho_id uuid, ganho_titulo text, ganho_responsavel uuid, ganho_em date, parceiro boolean, antes_do_pulse smallint, projeto_fase text, projeto_cancelado boolean, projeto_fim date, projeto_continuo boolean)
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
      (coalesce(pr.total, 0) > 0 OR gan.id IS NOT NULL OR mc.cnpj_raiz IS NOT NULL) AS entra,
      ult.portfolio_stage AS projeto_fase,
      (ult.cancelled_at IS NOT NULL) AS projeto_cancelado,
      ult.end_date AS projeto_fim,
      ult.is_continuous AS projeto_continuo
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
      -- US-0095: a regra única de projeto em andamento.
      SELECT count(*) FILTER (WHERE public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at))::integer AS ativos,
             count(*)::integer AS total
        FROM public.projects p
       WHERE p.client_id = c.id
    ) pr ON true
    LEFT JOIN LATERAL (
      SELECT p.id, p.name, p.status, p.portfolio_stage, p.cancelled_at, p.end_date, p.is_continuous,
             CASE WHEN public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN p.start_date
                  ELSE coalesce(p.completed_date, (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, p.end_date, p.start_date) END AS data
        FROM public.projects p
       WHERE p.client_id = c.id
       ORDER BY public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) DESC,
                coalesce(p.completed_date, (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date, p.end_date, p.start_date) DESC NULLS LAST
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
         cl.ganho_id, cl.ganho_titulo, cl.ganho_responsavel, cl.ganho_em, cl.parceiro, cl.antes_do_pulse,
         cl.projeto_fase, cl.projeto_cancelado, cl.projeto_fim, cl.projeto_continuo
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
         m.parceiro, m.cliente_antes_do_pulse,
         NULL::text, NULL::boolean, NULL::date, NULL::boolean
    FROM marcas m
   WHERE NOT EXISTS (SELECT 1 FROM clientes cl WHERE cl.raiz = m.cnpj_raiz)
   ORDER BY 3;
END;
$function$;

REVOKE ALL ON FUNCTION public.carteira_de_clientes(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.carteira_de_clientes(uuid) TO authenticated, service_role;

-- Concluir (US-0043): cancelado não conclui; o status sai da escrita (o gatilho calcula).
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
  -- US-0095: o cancelado não é concluído.
  IF p.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Projeto cancelado não é concluído.' USING ERRCODE = 'PU001';
  END IF;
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
     SET portfolio_stage = 'completed', completed_date = p_data
   WHERE id = p.id;
END;
$function$;

-- Reabrir (US-0043): o cancelado se desfaz, não se reabre; a marca no lugar do status.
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
  IF p.portfolio_stage IS DISTINCT FROM 'completed' OR p.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Só projeto concluído pode ser reaberto.' USING ERRCODE = 'PU001';
  END IF;

  -- `results_presentation` é mostrada como Encerramento; o gatilho apaga a data de conclusão.
  UPDATE public.projects
     SET portfolio_stage = 'results_presentation'
   WHERE id = p.id;
END;
$function$;

-- Entregáveis de encerramento (US-0043): o cancelado não mexe.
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
  -- US-0095: cancelado é a marca, em qualquer fase.
  IF p.cancelled_at IS NOT NULL THEN
    RAISE EXCEPTION 'Projeto cancelado: os entregáveis de encerramento não mudam.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'completed' THEN
    RAISE EXCEPTION 'Projeto concluído: reabra o projeto para mudar os entregáveis.' USING ERRCODE = 'PU001';
  END IF;
  IF p.portfolio_stage = 'planning' THEN
    RAISE EXCEPTION 'Os entregáveis de encerramento vêm depois do planejamento.' USING ERRCODE = 'PU001';
  END IF;
  RETURN p;
END;
$function$;

-- Renovação (US-0043): só com o projeto em andamento, pela regra única.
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
  -- US-0095: em andamento (nem concluído nem cancelado) e fora do Planejamento.
  IF p.portfolio_stage = 'planning' OR NOT public.projeto_em_andamento(p.portfolio_stage, p.cancelled_at) THEN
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
$function$;

-- 9. A linha de base (US-0094) olha a marca ----------------------------------------------------------

-- Concluir o Planejamento do projeto sem orçamento fixa a linha de base; o cancelado não fixa.
DROP TRIGGER IF EXISTS trg_projects_linha_de_base_ao_concluir_planejamento ON public.projects;
CREATE TRIGGER trg_projects_linha_de_base_ao_concluir_planejamento
  AFTER UPDATE OF portfolio_stage ON public.projects
  FOR EACH ROW
  WHEN (OLD.portfolio_stage = 'planning'
        AND NEW.portfolio_stage IS DISTINCT FROM 'planning'
        AND NEW.cancelled_at IS NULL)
  EXECUTE FUNCTION public.linha_de_base_ao_concluir_planejamento();

-- Já em andamento sem linha de base: fixa sem voltar a fase. Em andamento pela regra única.
CREATE OR REPLACE FUNCTION public.fixar_linha_de_base(p_project_id uuid)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_projeto record;
BEGIN
  SELECT p.id, p.tenant_id, p.portfolio_stage, p.cancelled_at INTO v_projeto FROM public.projects p WHERE p.id = p_project_id;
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
  -- US-0095: em andamento (nem concluído nem cancelado) e fora do Planejamento.
  IF v_projeto.portfolio_stage = 'planning'
     OR NOT public.projeto_em_andamento(v_projeto.portfolio_stage, v_projeto.cancelled_at) THEN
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
