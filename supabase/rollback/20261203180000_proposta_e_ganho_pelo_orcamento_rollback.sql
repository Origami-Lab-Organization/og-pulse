-- Rollback de 20261203180000: sai a etapa Proposta e as regras do Ganho pelo orçamento.
-- As Oportunidades em Proposta voltam a "Oportunidade qualificada" (onde estavam antes da US-0092);
-- o histórico de etapa grava essa volta. Os orçamentos aceitos pelo Ganho, recusados pela Perda e
-- pelo de-para das Perdas continuam como ficaram (estado e respondido_em); só o motivo da recusa e
-- o estado da versão anterior se perdem (colunas removidas); os Recusados por "outra versão
-- aceita" continuam Recusados.
-- As funções voltam ao corpo de 20260928200000 (prospects_outcome_rules e mark_prospect_won, este
-- conferido com o de produção em 03/12/2026) e 20261202230000 (budgets_nasce_na_oportunidade);
-- prospects_exige_servico e os gatilhos dela, à versão de 20261203170000 (US-0091).
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DROP TRIGGER IF EXISTS budgets_enviado_leva_a_proposta ON public.budgets;
DROP TRIGGER IF EXISTS budgets_lembra_a_versao_anterior ON public.budgets;
DROP TRIGGER IF EXISTS prospects_desfazer_ganho_devolve_o_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_desfazer_ganho_sem_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_perda_recusa_o_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_ganho_aceita_o_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento_ao_nascer ON public.prospects;
DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_de_proposta_so_para_ganho_ou_perda ON public.prospects;
DROP TRIGGER IF EXISTS prospects_de_ganho_so_por_desfazer_ou_perda ON public.prospects;
DROP TRIGGER IF EXISTS budgets_aceito_pede_proposta ON public.budgets;
DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_ao_nascer ON public.prospects;
DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_enviado ON public.prospects;

DROP FUNCTION IF EXISTS public.budgets_enviado_leva_a_proposta();
DROP FUNCTION IF EXISTS public.budgets_lembra_a_versao_anterior();
DROP FUNCTION IF EXISTS public.prospects_desfazer_ganho_devolve_o_orcamento();
DROP FUNCTION IF EXISTS public.prospects_desfazer_ganho_sem_orcamento();
DROP FUNCTION IF EXISTS public.prospects_perda_recusa_o_orcamento();
DROP FUNCTION IF EXISTS public.prospects_ganho_aceita_o_orcamento();
DROP FUNCTION IF EXISTS public.prospects_ganho_pelo_orcamento();
DROP FUNCTION IF EXISTS public.prospects_de_proposta_so_para_ganho_ou_perda();
DROP FUNCTION IF EXISTS public.prospects_de_ganho_so_por_desfazer_ou_perda();
DROP FUNCTION IF EXISTS public.budgets_aceito_pede_proposta();
DROP FUNCTION IF EXISTS public.prospects_proposta_exige_orcamento_enviado();
DROP FUNCTION IF EXISTS public.oportunidade_tem_orcamento_enviado(uuid);
DROP FUNCTION IF EXISTS public.orcamento_do_ganho(uuid);

-- mark_prospect_won volta aos três argumentos (o front de antes da US-0092 chama assim).
DROP FUNCTION IF EXISTS public.mark_prospect_won(uuid, date, numeric, uuid);
CREATE OR REPLACE FUNCTION public.mark_prospect_won(p_prospect_id uuid, p_won_on date, p_value numeric DEFAULT NULL::numeric)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF p_won_on IS NULL THEN
    RAISE EXCEPTION 'Informe a data do ganho.' USING ERRCODE = 'PU001';
  END IF;
  IF p_won_on > (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'A data do ganho não pode ser futura.' USING ERRCODE = 'PU001';
  END IF;
  IF p_value < 0 THEN
    RAISE EXCEPTION 'O valor do ganho não pode ser negativo.' USING ERRCODE = 'PU001';
  END IF;

  -- O histórico de etapa data a mudança pelo dia do fechamento (ver prospect_stage_changes_record).
  PERFORM set_config('prospeccao.data_da_etapa', p_won_on::text, true);

  UPDATE public.prospects
     SET stage = 'ganho', won_on = p_won_on, won_value = p_value
   WHERE id = p_prospect_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Contato de prospecção não encontrado.' USING ERRCODE = 'PU001';
  END IF;
END;
$function$;

REVOKE ALL ON FUNCTION public.mark_prospect_won(uuid, date, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mark_prospect_won(uuid, date, numeric) TO authenticated, service_role;

-- Proposta volta a "Oportunidade qualificada" antes do CHECK sem a etapa.
UPDATE public.prospects SET stage = 'qualificado' WHERE stage = 'proposta';

ALTER TABLE public.prospects DROP CONSTRAINT IF EXISTS prospects_stage_valid;
ALTER TABLE public.prospects ADD CONSTRAINT prospects_stage_valid CHECK (stage IN (
  'qualificacao', 'a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita',
  'qualificado', 'ganho', 'descartado', 'sem_resposta'));

DROP INDEX IF EXISTS public.prospects_today_idx;
CREATE INDEX prospects_today_idx ON public.prospects (tenant_id, owner_id, next_activity_on)
  WHERE stage IN ('a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita', 'qualificado');

ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_estado_da_versao_anterior_valido;
ALTER TABLE public.budgets DROP COLUMN IF EXISTS estado_da_versao_anterior;
ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_motivo_da_recusa_valido;
ALTER TABLE public.budgets DROP COLUMN IF EXISTS motivo_da_recusa;

CREATE OR REPLACE FUNCTION public.budgets_nasce_na_oportunidade()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF coalesce(NEW.is_template, false) THEN
    RETURN NEW;
  END IF;
  IF NEW.prospect_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.prospects p
        WHERE p.id = NEW.prospect_id AND p.stage IN ('qualificado', 'ganho')) THEN
    RAISE EXCEPTION 'O orçamento nasce de uma Oportunidade qualificada.' USING ERRCODE = 'PU001';
  END IF;
  NEW.status := 'draft';
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prospects_outcome_rules()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NEW.stage IS NOT DISTINCT FROM OLD.stage THEN
    RETURN NEW;
  END IF;

  IF NEW.stage = 'ganho' AND OLD.stage NOT IN ('reuniao_feita', 'qualificado') THEN
    RAISE EXCEPTION 'Ganho só a partir de Reunião feita ou Oportunidade qualificada.'
      USING ERRCODE = 'PU001';
  END IF;

  IF OLD.stage = 'ganho' THEN
    NEW.won_on := NULL;
    NEW.won_value := NULL;
  END IF;
  IF OLD.stage = 'descartado' AND NEW.stage <> 'descartado' THEN
    NEW.discard_reason := NULL;
    NEW.discarded_at := NULL;
  END IF;

  IF NEW.stage = 'ganho' THEN
    NEW.won_on := COALESCE(NEW.won_on, hoje);
    NEW.closed_at := COALESCE(NEW.closed_at, now());
    NEW.next_activity_on := NULL;
  ELSIF NEW.stage = 'descartado' THEN
    NEW.discarded_at := COALESCE(NEW.discarded_at, now());
    NEW.closed_at := COALESCE(NEW.closed_at, now());
    NEW.next_activity_on := NULL;
  ELSIF OLD.stage IN ('ganho', 'descartado') THEN
    NEW.closed_at := NULL;
    NEW.next_activity_on := COALESCE(NEW.next_activity_on, hoje);
  END IF;

  RETURN NEW;
END;
$$;

-- O serviço da Oportunidade volta à regra da 20261203170000 (US-0091): só qualificada e Ganho.
CREATE OR REPLACE FUNCTION public.prospects_exige_servico()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_etapa text := CASE NEW.stage WHEN 'ganho' THEN 'Ganho' ELSE 'Oportunidade qualificada' END;
  v_onde text := CASE NEW.stage WHEN 'ganho' THEN 'em Ganho' ELSE 'qualificada' END;
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.stage = NEW.stage THEN
    RAISE EXCEPTION 'Escolha outro serviço: a Oportunidade % não fica sem serviço.', v_onde
      USING ERRCODE = 'PU001';
  END IF;
  RAISE EXCEPTION 'Escolha o serviço da Oportunidade para levá-la a %.', v_etapa
    USING ERRCODE = 'PU001';
END;
$$;

DROP TRIGGER IF EXISTS prospects_exige_servico_para_qualificar ON public.prospects;
CREATE TRIGGER prospects_exige_servico_para_qualificar
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage IN ('qualificado', 'ganho')
    AND NEW.service_id IS NULL
    AND OLD.stage IS DISTINCT FROM NEW.stage
    AND OLD.stage NOT IN ('ganho', 'descartado', 'sem_resposta', 'convertido')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

DROP TRIGGER IF EXISTS prospects_exige_servico_ao_nascer_qualificada ON public.prospects;
CREATE TRIGGER prospects_exige_servico_ao_nascer_qualificada
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage IN ('qualificado', 'ganho')
    AND NEW.service_id IS NULL
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();

DROP TRIGGER IF EXISTS prospects_nao_fica_sem_servico ON public.prospects;
CREATE TRIGGER prospects_nao_fica_sem_servico
  BEFORE UPDATE OF service_id ON public.prospects
  FOR EACH ROW
  WHEN (OLD.service_id IS NOT NULL
    AND NEW.service_id IS NULL
    AND NEW.stage IN ('qualificado', 'ganho')
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_exige_servico();
