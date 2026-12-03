-- Rollback de 20261203180000: sai a etapa Proposta e as regras do Ganho pelo orçamento.
-- As Oportunidades em Proposta voltam a "Oportunidade qualificada" (onde estavam antes da US-0092);
-- o histórico de etapa grava essa volta. Os orçamentos aceitos pelo Ganho e recusados pela Perda
-- continuam como ficaram (estado e respondido_em); só o motivo da recusa se perde (coluna removida).
-- As funções voltam ao corpo de 20260928200000 (prospects_outcome_rules) e 20261202230000
-- (budgets_nasce_na_oportunidade), e o gatilho do BANT ao de 20261124100000.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DROP TRIGGER IF EXISTS budgets_sem_enviado_devolve_a_oportunidade ON public.budgets;
DROP TRIGGER IF EXISTS budgets_enviado_leva_a_proposta ON public.budgets;
DROP TRIGGER IF EXISTS prospects_perda_recusa_o_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_ganho_aceita_o_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento_ao_nascer ON public.prospects;
DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_ao_nascer ON public.prospects;
DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_enviado ON public.prospects;

DROP FUNCTION IF EXISTS public.budgets_sem_enviado_devolve_a_oportunidade();
DROP FUNCTION IF EXISTS public.budgets_enviado_leva_a_proposta();
DROP FUNCTION IF EXISTS public.prospects_perda_recusa_o_orcamento();
DROP FUNCTION IF EXISTS public.prospects_ganho_aceita_o_orcamento();
DROP FUNCTION IF EXISTS public.prospects_ganho_pelo_orcamento();
DROP FUNCTION IF EXISTS public.prospects_proposta_exige_orcamento_enviado();
DROP FUNCTION IF EXISTS public.oportunidade_tem_orcamento_enviado(uuid);
DROP FUNCTION IF EXISTS public.orcamento_do_ganho(uuid);

-- Proposta volta a "Oportunidade qualificada" antes do CHECK sem a etapa.
UPDATE public.prospects SET stage = 'qualificado' WHERE stage = 'proposta';

ALTER TABLE public.prospects DROP CONSTRAINT IF EXISTS prospects_stage_valid;
ALTER TABLE public.prospects ADD CONSTRAINT prospects_stage_valid CHECK (stage IN (
  'qualificacao', 'a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita',
  'qualificado', 'ganho', 'descartado', 'sem_resposta'));

DROP INDEX IF EXISTS public.prospects_today_idx;
CREATE INDEX prospects_today_idx ON public.prospects (tenant_id, owner_id, next_activity_on)
  WHERE stage IN ('a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita', 'qualificado');

ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_motivo_da_recusa_valido;
ALTER TABLE public.budgets DROP COLUMN IF EXISTS motivo_da_recusa;

DROP TRIGGER IF EXISTS prospects_exige_bant_para_qualificar ON public.prospects;
CREATE TRIGGER prospects_exige_bant_para_qualificar
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'qualificado'
    AND OLD.stage IS DISTINCT FROM 'qualificado'
    AND OLD.stage NOT IN ('ganho', 'descartado', 'sem_resposta', 'convertido'))
  EXECUTE FUNCTION public.prospects_exige_bant_para_qualificar();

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
