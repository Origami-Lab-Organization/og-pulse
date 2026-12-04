-- US-0095 — situação única do projeto, provada contra o banco real (ensaio da migration
-- 20261204100000, colada abaixo entre os marcadores "migration: início" e "migration: fim", e do
-- rollback, colado no fim entre "rollback: início" e "rollback: fim").
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa em
-- `request.jwt.claims`; as pessoas são escolhidas por consulta; os projetos A, B, C, D e F são
-- criados aqui e somem no ROLLBACK):
--   Cenário 8 — os dados que já existem
--     d1 o cancelado existente continua cancelado, na fase Entrega de Valor ...... cancelled/value_delivery
--     d2 o cancelled_by dele aponta para a pessoa ................................ pessoa
--     d3 todo projeto com o status igual ao que a fase e a marca dizem ........... 0 divergentes
--     d4 nenhum em Entrega de Valor com status "Em planejamento"; Concluído = completed ... 0
--     d5 nenhum pausado ............................................................ 0
--     d6 fase fora da lista (CHECK) ................................................ recusa 23514
--   Cenário 2 — uma regra só de projeto em andamento
--     r1 projeto_em_andamento: Planejamento/EV sim; Concluído e Cancelado não ..... t,t,f,f
--     r2 as funções que perguntavam "está ativo?" usam a regra .................... todas
--     r3 o recálculo do custo da hora sai da API ................................... recusa 42501
--   Cenário 3 — o GP ou o admin cancela
--     c1 o GP de outro projeto cancela B ............................................ recusa PU001
--     c2 sem projeto:editar cancela F ............................................... recusa PU001
--     c3 outro tenant cancela A ..................................................... recusa 42501
--     c4 data futura / antes do início / sem motivo ................................ recusa PU001 ×3
--     c5 projeto que ainda não começou (C) .......................................... recusa PU001
--     c6 projeto concluído ......................................................... recusa PU001
--     c7 o GP cancela A ............................................................. grava
--     c8 A: marca, fase guardada, status, a PESSOA que cancelou, motivo e observação  conferido
--     c9 A: planejado depois do mês do cancelamento zerado; o do mês fica .......... 0 / 40
--     c10 A de novo ................................................................. recusa PU001
--     c11 o admin cancela B, em Planejamento ....................................... fica em Planejamento
--     c12 o GP não lança hora no cancelado; o admin lança ......................... PU001 / passa
--     c13 o e-mail não oferece o cancelado; oferece o em andamento ................. 0 / 1
--     c14 carteira: o cliente de A vira "já foi cliente", com a fase e a marca ..... conferido
--     c15 concluir e reabrir o cancelado ........................................... recusa PU001 ×2
--   Cenário 4 — leitura da aba Cancelados
--     a1 o Colaborador lê a marca, a data, quem cancelou e o motivo ............... lê
--     a2 o Colaborador não lê as parcelas (valor que deixou de ser recebido) ...... 0 linhas
--   Cenário 6 — só o admin desfaz
--     u1 o GP desfaz pela função ................................................... recusa PU001
--     u2 o GP tira a marca por UPDATE direto ....................................... recusa PU001
--     u3 outro tenant desfaz ........................................................ recusa 42501
--     u4 o admin desfaz A ........................................................... grava
--     u5 A volta a Entrega de Valor, sem a marca, com quem desfez e quando, no log . conferido
--     u6 desfazer A de novo ......................................................... recusa PU001
--   Front antigo na janela do deploy
--     f1 "Marcar como cancelado" antigo (status + Concluído + login) em D ......... marca, fase EV, pessoa
--     f2 "Concluir planejamento" antigo (fase + status active) em F ............... active
--     f3 edição antiga que manda status "planning" num projeto em EV .............. fica active
--     f4 o filtro antigo do Portfólio (status <> cancelled) tira A, B e D ......... 0
--   A linha de base da US-0094 com a marca
--     l1 concluir o Planejamento de F (sem orçamento) fixa a linha de base ......... concluir_planejamento
--     l2 B, cancelado em Planejamento, sai da fase: não ganha linha de base ........ 0
--     l3 fixar_linha_de_base em A, cancelado .................................... recusa PU001 (em andamento)
--     l4 A, desfeito: passa da regra e para nos obrigatórios ...................... recusa PU001 (obrigatórios)
--     l5 o gatilho e a função olham a marca; GRANT só a authenticated ............. marca
--   Rollback
--     z1 o rollback tira as funções e o gatilho e volta o cancelado a Concluído com o login
--     z2 o rollback devolve a linha de base da US-0094 (status no gatilho e na função)
--   Baseline (us-0077-baseline.sql)
--     b1 md5 do corpo novo de recalculate_employee_cost_snapshots_for_active_projects (detalhe)
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica a migration
-- dentro dela, faz as provas e termina num único SELECT com o resultado. NÃO há COMMIT: a sessão
-- fecha sem gravar (ROLLBACK).
--   npx supabase db query --linked -f supabase/tests/us-0095-situacao-unica.sql
-- Depois, confira que nada ficou: `to_regproc('public.projeto_em_andamento')` é nulo.

BEGIN;

-- O que havia antes da migration: os cancelados, com o login que os cancelou.
CREATE TEMP TABLE us0095_antes ON COMMIT DROP AS
  SELECT p.id, p.tenant_id, p.cancelled_by AS login, p.portfolio_stage AS fase
    FROM public.projects p
   WHERE p.status = 'cancelled';


-- ════════════ migration: início — 20261204100000_situacao_unica_do_projeto.sql ════════════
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
-- ════════════ migration: fim ════════════

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois da migration)
-- ════════════════════════════════════════════════════════════════════════════════════════════

CREATE TEMP TABLE us0095_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0095_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE us0095_ensaio_ordem_seq TO authenticated;

-- Tenta um comando: 'grava' ou 'recusa <SQLSTATE>' (a mensagem vai no detalhe).
CREATE FUNCTION pg_temp.tenta(p_prova text, p_esperado text, p_sql text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE p_sql;
    INSERT INTO us0095_ensaio (prova, esperado, resultado) VALUES (p_prova, p_esperado, 'grava');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO us0095_ensaio (prova, esperado, resultado, detalhe) VALUES (p_prova, p_esperado, 'recusa ' || SQLSTATE, SQLERRM);
  END;
END $f$;

-- Como `tenta`, mas diz se a recusa veio pela frase esperada (o trecho vai no resultado).
CREATE FUNCTION pg_temp.tenta_frase(p_prova text, p_esperado text, p_sql text, p_trecho text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  BEGIN
    EXECUTE p_sql;
    INSERT INTO us0095_ensaio (prova, esperado, resultado) VALUES (p_prova, p_esperado, 'grava');
  EXCEPTION WHEN OTHERS THEN
    INSERT INTO us0095_ensaio (prova, esperado, resultado, detalhe)
    VALUES (p_prova, p_esperado,
            'recusa ' || SQLSTATE || CASE WHEN SQLERRM ILIKE '%' || p_trecho || '%' THEN ': ' || p_trecho ELSE ': outra frase' END,
            SQLERRM);
  END;
END $f$;

CREATE FUNCTION pg_temp.prova(p_prova text, p_esperado text, p_resultado text, p_detalhe text DEFAULT NULL) RETURNS void
LANGUAGE sql AS $f$
  INSERT INTO us0095_ensaio (prova, esperado, resultado, detalhe) VALUES (p_prova, p_esperado, coalesce(p_resultado, '(nulo)'), p_detalhe)
$f$;

SELECT set_config('us0095.hoje', ((now() AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);

-- ---------- escolhas por consulta (como postgres) ----------
SELECT set_config('us0095.tenant', (
  SELECT t.id::text FROM public.tenants t
   ORDER BY (SELECT count(*) FROM public.projects p WHERE p.tenant_id = t.id) DESC, t.id LIMIT 1), true);

-- O admin: desfaz, gere qualquer projeto, lê clientes e salva e-mail no projeto.
SELECT set_config('us0095.adm_uid', x.auth_id::text, true), set_config('us0095.adm', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0095.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:reabrir')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'cliente:ler')
           AND public.has_capability(e.auth_id, e.tenant_id, 'email-projeto:salvar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler')
         ORDER BY e.nome LIMIT 1) x;

-- Dois GPs (editam projeto; abaixo perdem, só na transação, o gerir qualquer projeto e o reabrir).
SELECT set_config('us0095.gp_uid', x.auth_id::text, true), set_config('us0095.gp', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0095.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text <> current_setting('us0095.adm')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer'), e.nome LIMIT 1) x;
SELECT set_config('us0095.gp2_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0095.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('us0095.adm'), current_setting('us0095.gp'))
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer'), e.nome LIMIT 1) x;

-- O Colaborador: sem projeto:editar e sem financeiro:ler (garantido abaixo, só na transação).
SELECT set_config('us0095.col_uid', x.auth_id::text, true), set_config('us0095.col', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0095.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('us0095.adm'), current_setting('us0095.gp'))
           AND e.auth_id::text <> current_setting('us0095.gp2_uid')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar'),
                  public.has_capability(e.auth_id, e.tenant_id, 'financeiro:ler'), e.nome LIMIT 1) x;

-- Admin de outra conta.
SELECT set_config('us0095.out_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id::text <> current_setting('us0095.tenant') AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM public.employees o WHERE o.auth_id = e.auth_id AND o.tenant_id::text = current_setting('us0095.tenant'))
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:reabrir')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
         ORDER BY e.nome LIMIT 1) x;

-- Um cliente sem projeto (para a carteira) e um projeto concluído da conta.
SELECT set_config('us0095.cliente', (
  SELECT c.id::text FROM public.clients c
   WHERE c.tenant_id::text = current_setting('us0095.tenant')
   ORDER BY EXISTS (SELECT 1 FROM public.projects p WHERE p.client_id = c.id), c.created_at LIMIT 1), true);
-- Os outros projetos do ensaio vão para outro cliente: na carteira, o de A só tem A.
SELECT set_config('us0095.cliente2', (
  SELECT c.id::text FROM public.clients c
   WHERE c.tenant_id::text = current_setting('us0095.tenant') AND c.id::text <> current_setting('us0095.cliente')
   ORDER BY c.created_at LIMIT 1), true);
SELECT set_config('us0095.concluido', (
  SELECT p.id::text FROM public.projects p
   WHERE p.tenant_id::text = current_setting('us0095.tenant') AND p.portfolio_stage = 'completed' AND p.cancelled_at IS NULL
   ORDER BY p.name LIMIT 1), true);

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT u::uuid, current_setting('us0095.tenant')::uuid, c, false, 'ensaio US-0095'
  FROM unnest(ARRAY[current_setting('us0095.gp_uid'), current_setting('us0095.gp2_uid')]) u,
       unnest(ARRAY['projeto:gerir-qualquer', 'projeto:reabrir']) c
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT current_setting('us0095.col_uid')::uuid, current_setting('us0095.tenant')::uuid, c, false, 'ensaio US-0095'
  FROM unnest(ARRAY['projeto:editar', 'financeiro:ler', 'projeto:gerir-qualquer', 'projeto:reabrir']) c
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;

-- ---------- preparo: os projetos do ensaio (GP = gp) ----------
-- A: Entrega de Valor, começou há 60 dias, com 40 h no mês e no seguinte e uma parcela pendente.
-- B: Planejamento, começou há 10 dias. C: Planejamento, começa daqui a 30 dias.
-- D: Entrega de Valor (o cancelamento do front antigo). F: Planejamento, começou há 5 dias.
DO $prep$
DECLARE
  v_tenant uuid := current_setting('us0095.tenant')::uuid;
  v_gp uuid := current_setting('us0095.gp')::uuid;
  v_hoje date := current_setting('us0095.hoje')::date;
  v_cli uuid := current_setting('us0095.cliente')::uuid;
  v_id uuid;
  v_letra text;
BEGIN
  FOREACH v_letra IN ARRAY ARRAY['a', 'b', 'c', 'd', 'f'] LOOP
    INSERT INTO public.projects (tenant_id, client_id, manager_id, name, start_date, end_date, portfolio_stage, is_billable)
    VALUES (v_tenant, CASE v_letra WHEN 'a' THEN v_cli ELSE current_setting('us0095.cliente2')::uuid END, v_gp,
            'Ensaio US-0095 ' || upper(v_letra),
            v_hoje + CASE v_letra WHEN 'a' THEN -60 WHEN 'b' THEN -10 WHEN 'c' THEN 30 WHEN 'd' THEN -60 ELSE -5 END,
            v_hoje + 180,
            CASE WHEN v_letra IN ('a', 'd') THEN 'value_delivery' ELSE 'planning' END,
            true)
    RETURNING id INTO v_id;
    PERFORM set_config('us0095.' || v_letra, v_id::text, true);
  END LOOP;

  INSERT INTO public.project_role_allocations (project_id, tenant_id, employee_id, year, month, planned_hours)
  SELECT current_setting('us0095.a')::uuid, v_tenant, current_setting('us0095.col')::uuid,
         extract(year FROM m)::int, extract(month FROM m)::int, 40
    FROM (VALUES (date_trunc('month', v_hoje)::date), ((date_trunc('month', v_hoje) + interval '1 month')::date)) AS t(m);

  INSERT INTO public.project_installments (project_id, installment_number, due_date, value, status)
  VALUES (current_setting('us0095.a')::uuid, 1, v_hoje + 30, 1000, 'pending');
END $prep$;

-- ---------- Cenário 8: os dados que já existem ----------
SELECT pg_temp.prova('d1 o cancelado existente continua cancelado, na última fase conhecida',
  'cancelled/value_delivery',
  (SELECT coalesce(string_agg(DISTINCT p.status::text || '/' || p.portfolio_stage, ','), 'nenhum')
     FROM us0095_antes a JOIN public.projects p ON p.id = a.id WHERE p.cancelled_at IS NOT NULL AND p.completed_date IS NULL),
  (SELECT string_agg(p.name, ', ') FROM us0095_antes a JOIN public.projects p ON p.id = a.id));

SELECT pg_temp.prova('d2 o cancelled_by do cancelado existente aponta para a pessoa', 'pessoa',
  (SELECT CASE WHEN bool_and(e.id IS NOT NULL AND e.auth_id = a.login) THEN 'pessoa' ELSE 'login' END
     FROM us0095_antes a JOIN public.projects p ON p.id = a.id
     LEFT JOIN public.employees e ON e.id = p.cancelled_by
    WHERE a.login IS NOT NULL),
  (SELECT string_agg(e.nome, ', ') FROM us0095_antes a JOIN public.projects p ON p.id = a.id JOIN public.employees e ON e.id = p.cancelled_by));

SELECT pg_temp.prova('d3 todo projeto com o status que a fase e a marca dizem', '0',
  (SELECT count(*)::text FROM public.projects p
    WHERE p.status::text <> CASE WHEN p.cancelled_at IS NOT NULL THEN 'cancelled' WHEN p.portfolio_stage = 'planning' THEN 'planning'
                                 WHEN p.portfolio_stage = 'completed' THEN 'completed' ELSE 'active' END));

SELECT pg_temp.prova('d4 em execução com status "Em planejamento" ou Concluído com outro status', '0',
  (SELECT count(*)::text FROM public.projects p
    WHERE (p.portfolio_stage IN ('value_delivery', 'results_presentation', 'learning_case') AND p.status = 'planning')
       OR (p.portfolio_stage = 'completed' AND p.cancelled_at IS NULL AND p.status <> 'completed')),
  (SELECT 'concluídos: ' || count(*) FROM public.projects p WHERE p.portfolio_stage = 'completed' AND p.status = 'completed'));

SELECT pg_temp.prova('d5 nenhum projeto pausado', '0', (SELECT count(*)::text FROM public.projects WHERE status = 'paused'));

SELECT pg_temp.tenta('d6 fase fora da lista (CHECK)', 'recusa 23514',
  format('UPDATE public.projects SET portfolio_stage = %L WHERE id = %L', 'paused', current_setting('us0095.a')));

-- ---------- Cenário 2: uma regra só ----------
SELECT pg_temp.prova('r1 projeto_em_andamento: Planejamento, EV, Concluído, Cancelado', 't,t,f,f',
  concat_ws(',', public.projeto_em_andamento('planning', NULL), public.projeto_em_andamento('value_delivery', NULL),
                 public.projeto_em_andamento('completed', NULL), public.projeto_em_andamento('value_delivery', now())));
UPDATE us0095_ensaio SET resultado = replace(replace(resultado, 'true', 't'), 'false', 'f') WHERE prova LIKE 'r1 %';

SELECT pg_temp.prova('r2 as funções que perguntavam "está ativo?" usam a regra', 'todas',
  CASE WHEN (SELECT count(*) FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
              AND p.proname IN ('assert_project_accepts_entry', 'alertar_gestores_da_conta', 'projects_for_email_save',
                                'recalculate_employee_cost_snapshots_for_active_projects', 'carteira_de_clientes',
                                'decidir_renovacao', 'cancelar_projeto')
              AND pg_get_functiondef(p.oid) LIKE '%projeto_em_andamento%') = 7 THEN 'todas' ELSE 'faltou' END);

-- ---------- Cenário 3 e 4: cancelar ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('r3 o recálculo do custo da hora sai da API', 'recusa 42501',
  'SELECT public.recalculate_employee_cost_snapshots_for_active_projects()');
SELECT pg_temp.prova('c14a carteira antes: o cliente de A é cliente ativo', 'cliente_ativo/value_delivery/false',
  (SELECT c.relacao || '/' || c.projeto_fase || '/' || c.projeto_cancelado
     FROM public.carteira_de_clientes(current_setting('us0095.tenant')::uuid) c
    WHERE c.client_id = current_setting('us0095.cliente')::uuid));
SELECT pg_temp.tenta('c6 o admin cancela projeto concluído', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.concluido'), current_setting('us0095.hoje'), 'other'));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.gp2_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('c1 o GP de outro projeto cancela B', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.b'), current_setting('us0095.hoje'), 'other'));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.col_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('c2 sem projeto:editar cancela F', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.f'), current_setting('us0095.hoje'), 'other'));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.out_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('c3 admin de outra conta cancela A', 'recusa 42501',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.a'), current_setting('us0095.hoje'), 'other'));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('c4a data do cancelamento futura', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date + 1, %L, NULL)', current_setting('us0095.a'), current_setting('us0095.hoje'), 'other'));
SELECT pg_temp.tenta('c4b data do cancelamento antes do início', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date - 61, %L, NULL)', current_setting('us0095.a'), current_setting('us0095.hoje'), 'other'));
SELECT pg_temp.tenta('c4c sem motivo (ou fora da lista)', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.a'), current_setting('us0095.hoje'), 'paused'));
SELECT pg_temp.tenta('c5 projeto que ainda não começou (C)', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.c'), current_setting('us0095.hoje'), 'other'));
SELECT pg_temp.tenta('c7 o GP cancela A', 'grava',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, %L)', current_setting('us0095.a'), current_setting('us0095.hoje'),
         'client_cancellation', '  Cliente encerrou o contrato  '));
SELECT pg_temp.tenta('c10 cancelar A de novo', 'recusa PU001',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.a'), current_setting('us0095.hoje'), 'other'));
RESET ROLE;

SELECT pg_temp.prova('c8 A: marca, fase guardada, status, a pessoa, o motivo e a observação', 'conferido',
  (SELECT CASE WHEN p.cancelled_at IS NOT NULL
                AND (p.cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date = current_setting('us0095.hoje')::date
                AND p.portfolio_stage = 'value_delivery' AND p.status = 'cancelled'
                AND p.cancelled_by::text = current_setting('us0095.gp')
                AND p.cancellation_reason = 'client_cancellation' AND p.cancellation_notes = 'Cliente encerrou o contrato'
               THEN 'conferido' ELSE 'diferente' END
     FROM public.projects p WHERE p.id = current_setting('us0095.a')::uuid),
  (SELECT concat_ws(' · ', p.status, p.portfolio_stage, p.cancelled_at, p.cancelled_by, p.cancellation_reason, p.cancellation_notes)
     FROM public.projects p WHERE p.id = current_setting('us0095.a')::uuid));

SELECT pg_temp.prova('c9 A: planejado depois do mês do cancelamento zerado; o do mês fica', '0 / 40',
  (SELECT sum(a.planned_hours) FILTER (WHERE make_date(a.year, a.month, 1) > date_trunc('month', current_setting('us0095.hoje')::date))::int
          || ' / ' ||
          sum(a.planned_hours) FILTER (WHERE make_date(a.year, a.month, 1) = date_trunc('month', current_setting('us0095.hoje')::date))::int
     FROM public.project_role_allocations a WHERE a.project_id = current_setting('us0095.a')::uuid));

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('c11 o admin cancela B, em Planejamento', 'grava',
  format('SELECT public.cancelar_projeto(%L, %L::date, %L, NULL)', current_setting('us0095.b'), current_setting('us0095.hoje'), 'scope_change'));
SELECT pg_temp.prova('c13 o e-mail não oferece o cancelado (A); oferece o em andamento (F)', '0 / 1',
  (SELECT count(*) FILTER (WHERE x.id = current_setting('us0095.a')::uuid) || ' / ' || count(*) FILTER (WHERE x.id = current_setting('us0095.f')::uuid)
     FROM public.projects_for_email_save() x));
SELECT pg_temp.prova('c14 carteira: o cliente de A vira "já foi cliente", com a fase e a marca', 'ja_foi_cliente/value_delivery/true/cancelled',
  (SELECT c.relacao || '/' || c.projeto_fase || '/' || c.projeto_cancelado || '/' || c.projeto_status
     FROM public.carteira_de_clientes(current_setting('us0095.tenant')::uuid) c
    WHERE c.client_id = current_setting('us0095.cliente')::uuid));
SELECT pg_temp.tenta('c15a concluir o cancelado', 'recusa PU001',
  format('SELECT public.concluir_projeto(%L, %L::date)', current_setting('us0095.a'), current_setting('us0095.hoje')));
SELECT pg_temp.tenta('c15b reabrir o cancelado', 'recusa PU001',
  format('SELECT public.reabrir_projeto(%L)', current_setting('us0095.a')));
RESET ROLE;

-- Ainda como postgres (a função de guarda não é da API), com a pessoa nas claims.
SELECT pg_temp.prova('c11b B fica em Planejamento, com a marca', 'planning/cancelled',
  (SELECT p.portfolio_stage || '/' || p.status FROM public.projects p WHERE p.id = current_setting('us0095.b')::uuid));
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.gp_uid'), 'role', 'authenticated')::text, true);
SELECT pg_temp.tenta('c12a o GP lança hora no cancelado', 'recusa PU001',
  format('SELECT public.assert_project_accepts_entry(%L, %L::date, true)', current_setting('us0095.a'), current_setting('us0095.hoje')));
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.adm_uid'), 'role', 'authenticated')::text, true);
SELECT pg_temp.tenta('c12b o admin lança hora no cancelado', 'grava',
  format('SELECT public.assert_project_accepts_entry(%L, %L::date, true)', current_setting('us0095.a'), current_setting('us0095.hoje')));

-- ---------- Cenário 4: a aba Cancelados pelo Colaborador ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.col_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.prova('a1 o Colaborador lê a marca, a data, quem cancelou e o motivo', 'lê',
  (SELECT CASE WHEN p.cancelled_at IS NOT NULL AND p.cancelled_by IS NOT NULL AND p.cancellation_reason IS NOT NULL
                AND p.cancelamento_desfeito_em IS NULL THEN 'lê' ELSE 'não lê' END
     FROM public.projects p WHERE p.id = current_setting('us0095.a')::uuid));
SELECT pg_temp.prova('a2 o Colaborador não lê as parcelas (o valor que deixou de ser recebido)', '0',
  (SELECT count(*)::text FROM public.project_installments i WHERE i.project_id = current_setting('us0095.a')::uuid));
RESET ROLE;

-- ---------- US-0094 com a marca: a linha de base ----------
-- O cancelado não ganha linha de base ao sair do Planejamento (B, cancelado em Planejamento; como
-- postgres, com o admin nas claims, para provar o gatilho e não a tela).
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.adm_uid'), 'role', 'authenticated')::text, true);
SELECT pg_temp.tenta('l2a B, cancelado, sai do Planejamento', 'grava',
  format('UPDATE public.projects SET portfolio_stage = %L WHERE id = %L', 'value_delivery', current_setting('us0095.b')));
SELECT pg_temp.prova('l2 o cancelado que sai do Planejamento não ganha linha de base', '0',
  (SELECT count(*)::text FROM public.project_linha_de_base lb WHERE lb.project_id = current_setting('us0095.b')::uuid));
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta_frase('l3 o admin fixa a linha de base de A, cancelado', 'recusa PU001: em andamento',
  format('SELECT public.fixar_linha_de_base(%L)', current_setting('us0095.a')), 'em andamento');
RESET ROLE;

-- ---------- Cenário 6: só o admin desfaz ----------
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('u1 o GP desfaz pela função', 'recusa PU001',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('us0095.a')));
DO $$
DECLARE v_n integer;
BEGIN
  UPDATE public.projects SET cancelled_at = NULL WHERE id = current_setting('us0095.a')::uuid;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  INSERT INTO us0095_ensaio (prova, esperado, resultado) VALUES ('u2 o GP tira a marca por UPDATE direto', 'recusa PU001',
    CASE WHEN v_n = 0 THEN 'sem efeito (RLS)' ELSE 'grava' END);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0095_ensaio (prova, esperado, resultado, detalhe) VALUES ('u2 o GP tira a marca por UPDATE direto', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.out_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('u3 admin de outra conta desfaz', 'recusa 42501',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('us0095.a')));
RESET ROLE;

SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0095.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;
SELECT pg_temp.tenta('u4 o admin desfaz A', 'grava',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('us0095.a')));
SELECT pg_temp.tenta('u6 desfazer A de novo', 'recusa PU001',
  format('SELECT public.desfazer_cancelamento_do_projeto(%L)', current_setting('us0095.a')));
SELECT pg_temp.tenta_frase('l4 A, de volta em andamento, passa da regra e para nos obrigatórios do planejamento', 'recusa PU001: Faltam obrigatórios',
  format('SELECT public.fixar_linha_de_base(%L)', current_setting('us0095.a')), 'Faltam obrigatórios');

-- ---------- Front antigo na janela do deploy (como o admin, que cancelava pelo "Excluir") ----------
SELECT pg_temp.tenta('f1a "Marcar como cancelado" antigo em D (status + Concluído + login)', 'grava',
  format('UPDATE public.projects SET status = %L, portfolio_stage = %L, cancellation_reason = %L, cancellation_notes = %L, '
         'cancelled_at = %L::timestamptz, cancelled_by = %L WHERE id = %L',
         'cancelled', 'completed', 'other', 'antigo', current_setting('us0095.hoje') || 'T12:00:00.000Z',
         current_setting('us0095.adm_uid'), current_setting('us0095.d')));
SELECT pg_temp.tenta('f2a "Concluir planejamento" antigo em F (fase + status active)', 'grava',
  format('UPDATE public.projects SET portfolio_stage = %L, status = %L WHERE id = %L', 'value_delivery', 'active', current_setting('us0095.f')));
SELECT pg_temp.tenta('f3a edição antiga manda status "planning" em F (Entrega de Valor)', 'grava',
  format('UPDATE public.projects SET status = %L WHERE id = %L', 'planning', current_setting('us0095.f')));
SELECT pg_temp.prova('f4 o filtro antigo do Portfólio (status <> cancelled) deixa de fora B e D', '0',
  (SELECT count(*)::text FROM public.projects p
    WHERE p.id IN (current_setting('us0095.b')::uuid, current_setting('us0095.d')::uuid) AND p.status <> 'cancelled'));
RESET ROLE;

SELECT pg_temp.prova('u5 A volta a Entrega de Valor, sem a marca, com quem desfez e quando, no registro', 'conferido',
  (SELECT CASE WHEN p.cancelled_at IS NULL AND p.cancelled_by IS NULL AND p.cancellation_reason IS NULL
                AND p.status = 'active' AND p.portfolio_stage = 'value_delivery'
                AND p.cancelamento_desfeito_por::text = current_setting('us0095.adm') AND p.cancelamento_desfeito_em IS NOT NULL
                AND (SELECT count(*) FROM public.project_edit_logs l WHERE l.project_id = p.id AND l.justification = 'Cancelamento desfeito') = 1
               THEN 'conferido' ELSE 'diferente' END
     FROM public.projects p WHERE p.id = current_setting('us0095.a')::uuid),
  (SELECT l.changes_summary FROM public.project_edit_logs l WHERE l.project_id = current_setting('us0095.a')::uuid LIMIT 1));

SELECT pg_temp.prova('f1 D: marca, fase Entrega de Valor, a pessoa que cancelou', 'cancelled/value_delivery/pessoa',
  (SELECT p.status || '/' || p.portfolio_stage || '/' || CASE WHEN p.cancelled_by::text = current_setting('us0095.adm') THEN 'pessoa' ELSE coalesce(p.cancelled_by::text, 'nulo') END
     FROM public.projects p WHERE p.id = current_setting('us0095.d')::uuid));
SELECT pg_temp.prova('f2 F: status segue a fase depois do "Concluir planejamento" e da edição antigos', 'value_delivery/active',
  (SELECT p.portfolio_stage || '/' || p.status FROM public.projects p WHERE p.id = current_setting('us0095.f')::uuid));

SELECT pg_temp.prova('l1 concluir o Planejamento de F (sem orçamento) fixa a linha de base', 'concluir_planejamento',
  (SELECT lb.origem FROM public.project_linha_de_base lb WHERE lb.project_id = current_setting('us0095.f')::uuid));
SELECT pg_temp.prova('l5 o gatilho e fixar_linha_de_base olham a marca, não o status', 'marca',
  CASE WHEN pg_get_triggerdef((SELECT oid FROM pg_trigger WHERE tgname = 'trg_projects_linha_de_base_ao_concluir_planejamento')) LIKE '%cancelled_at IS NULL%'
            AND pg_get_triggerdef((SELECT oid FROM pg_trigger WHERE tgname = 'trg_projects_linha_de_base_ao_concluir_planejamento')) NOT LIKE '%status%'
            AND pg_get_functiondef('public.fixar_linha_de_base(uuid)'::regprocedure) LIKE '%projeto_em_andamento(v_projeto.portfolio_stage, v_projeto.cancelled_at)%'
            AND pg_get_functiondef('public.fixar_linha_de_base(uuid)'::regprocedure) NOT LIKE '%status%'
            AND (SELECT array_to_string(p.proacl::text[], ',') FROM pg_proc p WHERE p.oid = 'public.fixar_linha_de_base(uuid)'::regprocedure) NOT LIKE '%anon%'
            AND has_function_privilege('authenticated', 'public.fixar_linha_de_base(uuid)', 'EXECUTE')
            AND NOT has_function_privilege('anon', 'public.fixar_linha_de_base(uuid)', 'EXECUTE')
       THEN 'marca' ELSE 'status' END);

SELECT pg_temp.prova('b1 md5 do corpo novo do recálculo (baseline us-0077)', 'calculado', 'calculado',
  (SELECT md5(prosrc) FROM pg_proc WHERE pronamespace = 'public'::regnamespace
      AND proname = 'recalculate_employee_cost_snapshots_for_active_projects'));

RESET ROLE;
SELECT set_config('request.jwt.claims', '', true);

-- ════════════ rollback: início — 20261204100000_situacao_unica_do_projeto_rollback.sql ════════════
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
-- ════════════ rollback: fim ════════════

SELECT pg_temp.prova('z1 o rollback tira as funções e o gatilho e volta o cancelado a Concluído com o login', 'voltou',
  CASE WHEN to_regproc('public.projeto_em_andamento') IS NULL AND to_regproc('public.cancelar_projeto') IS NULL
            AND to_regproc('public.desfazer_cancelamento_do_projeto') IS NULL AND to_regproc('public.status_segue_a_situacao') IS NULL
            AND NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'a_status_segue_a_situacao')
            AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND column_name LIKE 'cancelamento_desfeito%')
            AND pg_get_triggerdef((SELECT oid FROM pg_trigger WHERE tgname = 'validar_data_do_cancelamento')) LIKE '%status%'
            AND NOT EXISTS (SELECT 1 FROM us0095_antes a JOIN public.projects p ON p.id = a.id
                             WHERE p.status <> 'cancelled' OR p.portfolio_stage <> a.fase OR p.cancelled_by IS DISTINCT FROM a.login)
            AND pg_get_functiondef('public.carteira_de_clientes(uuid)'::regprocedure) NOT LIKE '%projeto_fase%'
       THEN 'voltou' ELSE 'SOBROU' END);

SELECT pg_temp.prova('z2 o rollback devolve a linha de base da US-0094 (o status no gatilho e em fixar_linha_de_base)', 'status',
  CASE WHEN pg_get_triggerdef((SELECT oid FROM pg_trigger WHERE tgname = 'trg_projects_linha_de_base_ao_concluir_planejamento')) LIKE '%new.status IS DISTINCT FROM%cancelled%'
            AND pg_get_functiondef('public.fixar_linha_de_base(uuid)'::regprocedure) LIKE '%v_projeto.status = ''cancelled''%'
            AND has_function_privilege('authenticated', 'public.fixar_linha_de_base(uuid)', 'EXECUTE')
            AND NOT has_function_privilege('anon', 'public.fixar_linha_de_base(uuid)', 'EXECUTE')
       THEN 'status' ELSE 'diferente' END);

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM us0095_ensaio ORDER BY ordem;
