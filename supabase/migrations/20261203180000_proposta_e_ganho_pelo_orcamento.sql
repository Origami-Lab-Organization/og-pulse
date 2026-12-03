-- US-0092 (03/12/2026) — etapa Proposta e Ganho pelo orçamento.
--
-- Decisões do Victor Couto (03/12/2026): a Oportunidade entra em Proposta ao enviar o orçamento ou
-- movida pela pessoa (que confirma o envio do Rascunho); Ganho é o aceite do orçamento enviado, num
-- passo só, e leva o valor dele; Perda recusa o orçamento enviado com o mesmo motivo; orçamento
-- recusado ou vencido, sem outro enviado, devolve a Oportunidade a "Oportunidade qualificada".
--
-- 1. Etapa `proposta` em `prospects.stage` (CHECK `prospects_stage_valid`), entre `qualificado` e
--    `ganho`; o índice da agenda (`prospects_today_idx`) a inclui entre as etapas de trabalho.
-- 2. `budgets.motivo_da_recusa`: o motivo da Perda que recusou o orçamento (lista dos motivos de Perda).
-- 3. Regras que já existiam, ajustadas à etapa nova:
--    - `prospects_outcome_rules`: Ganho também a partir de `proposta` (para a pessoa, o gatilho do
--      item 4 restringe a só `proposta`);
--    - BANT (`prospects_exige_bant_para_qualificar`, US-0038): voltar de Proposta para
--      "Oportunidade qualificada" é correção (ou a devolução do Cenário 3) e não passa pelo BANT;
--    - `budgets_nasce_na_oportunidade`: o orçamento novo nasce também em Proposta (a Oportunidade
--      qualificada que já tinha um enviado podia criar outro; continua podendo).
-- 4. Travas da pessoa (só `authenticated`/`anon`, na cláusula WHEN, fora das funções definer, como a
--    US-0043 e a US-0091; as funções de estado do orçamento, definer, e esta migration passam). As
--    funções das travas são definer para ler os orçamentos mesmo de quem não tem `orcamento:ler`:
--    - entrar em `proposta` exige um orçamento Enviado (UPDATE e INSERT);
--    - Ganho só a partir de `proposta`, com orçamento Enviado (ou já Aceito); o Ganho leva o valor
--      dele (`won_value` = `final_total`). Corrigir data e valor de quem já está em Ganho não muda.
-- 5. Efeitos (para todos, sempre que a transição acontece):
--    - Ganho a partir de Proposta aceita o orçamento Enviado na mesma transação;
--    - Perda recusa todo orçamento Enviado da Oportunidade, com o motivo da Perda;
--    - orçamento Enviado (enviar ou prorrogar) leva a Oportunidade qualificada a Proposta;
--    - orçamento Recusado ou Vencido, sem outro Enviado nem Aceito, devolve a Oportunidade em
--      Proposta a "Oportunidade qualificada" (inclusive o vencimento do cron diário).
--    O estado do orçamento continua mudando só com a marca `pulse.orcamento_estado` (US-0058); os
--    gatilhos ligam a marca e a devolvem como estava.
-- 6. De-para (Cenário 6): Oportunidades qualificadas com orçamento Enviado vão para Proposta, com a
--    data do envio no histórico de etapa. As demais ficam onde estão; os Ganhos não mudam.
--
-- `mark_prospect_won` não muda de corpo: é INVOKER, então o UPDATE dela passa pelos gatilhos dos
-- itens 4 e 5 como a pessoa (exige o Enviado, leva o valor dele e o aceita).
--
-- Compatibilidade com o front em produção (ADR-0026: esta migration roda no build da Vercel, antes
-- de o front novo ser publicado; na janela do build, e nas abas abertas antes do deploy, o front
-- antigo conversa com este banco):
--   (a) o front antigo não conhece `proposta`: as Oportunidades em Proposta (as 3 do de-para e as que
--       forem enviadas na janela) somem das colunas do quadro dele e a ficha mostra a etapa crua
--       ("proposta"); nada quebra (as colunas saem de uma lista fixa e o rótulo cai no próprio valor);
--   (b) o Ganho do front antigo (de Reunião feita ou Oportunidade qualificada, com ou sem valor) é
--       recusado com a frase do PU001 ("Ganho só a partir de Proposta…"), que ele já mostra no aviso;
--       nada é gravado pela metade;
--   (c) enviar orçamento, registrar Perda e criar orçamento continuam funcionando e já seguem a regra
--       nova (vão para Proposta; recusam o Enviado).
--   Escolhido em vez de expandir/contrair em dois deploys: a recusa é limpa, o Ganho é raro (41 em
--   dois meses e meio) e recarregar a página resolve; em dois deploys, o banco aceitaria por dias o
--   Ganho sem orçamento pelo MCP e por abas antigas, que é o que a história fecha.
--
-- Rollback: supabase/rollback/20261203180000_proposta_e_ganho_pelo_orcamento_rollback.sql

-- ── 1. Etapa Proposta ─────────────────────────────────────────────────────────────────────────

ALTER TABLE public.prospects DROP CONSTRAINT IF EXISTS prospects_stage_valid;
ALTER TABLE public.prospects ADD CONSTRAINT prospects_stage_valid CHECK (stage IN (
  'qualificacao', 'a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita',
  'qualificado', 'proposta', 'ganho', 'descartado', 'sem_resposta'));

DROP INDEX IF EXISTS public.prospects_today_idx;
CREATE INDEX prospects_today_idx ON public.prospects (tenant_id, owner_id, next_activity_on)
  WHERE stage IN ('a_abordar', 'em_cadencia', 'respondeu', 'reuniao_agendada', 'reuniao_feita',
                  'qualificado', 'proposta');

-- ── 2. Motivo da recusa no orçamento ──────────────────────────────────────────────────────────

ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS motivo_da_recusa text;
ALTER TABLE public.budgets DROP CONSTRAINT IF EXISTS budgets_motivo_da_recusa_valido;
ALTER TABLE public.budgets ADD CONSTRAINT budgets_motivo_da_recusa_valido CHECK (
  motivo_da_recusa IS NULL OR motivo_da_recusa IN (
    'sem_resposta', 'proposta_preco', 'proposta_escopo', 'concorrente', 'sem_orcamento',
    'momento_errado', 'sem_fit', 'sem_interesse', 'contato_invalido', 'pediu_para_parar'));

COMMENT ON COLUMN public.budgets.motivo_da_recusa IS
  'US-0092: o motivo da Perda que recusou o orçamento enviado (mesma lista de prospects.discard_reason).';

-- ── 3. Regras que já existiam ─────────────────────────────────────────────────────────────────

-- Igual à de 20260928200000, com `proposta` entre as origens do Ganho.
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

  IF NEW.stage = 'ganho' AND OLD.stage NOT IN ('reuniao_feita', 'qualificado', 'proposta') THEN
    RAISE EXCEPTION 'Ganho só a partir de Proposta.'
      USING ERRCODE = 'PU001';
  END IF;

  -- Saindo de um desfecho, o anterior não pode ficar grudado no contato.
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
    -- De volta ao trabalho: sem desfecho e com atividade para hoje, como Reabrir.
    NEW.closed_at := NULL;
    NEW.next_activity_on := COALESCE(NEW.next_activity_on, hoje);
  END IF;

  RETURN NEW;
END;
$$;

-- O mesmo gatilho de 20261124100000, sem cobrar o BANT de quem volta de Proposta.
DROP TRIGGER IF EXISTS prospects_exige_bant_para_qualificar ON public.prospects;
CREATE TRIGGER prospects_exige_bant_para_qualificar
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'qualificado'
    AND OLD.stage IS DISTINCT FROM 'qualificado'
    AND OLD.stage NOT IN ('proposta', 'ganho', 'descartado', 'sem_resposta', 'convertido'))
  EXECUTE FUNCTION public.prospects_exige_bant_para_qualificar();

-- Igual à de 20261202230000, com `proposta` entre as etapas em que o orçamento nasce.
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
        WHERE p.id = NEW.prospect_id AND p.stage IN ('qualificado', 'proposta', 'ganho')) THEN
    RAISE EXCEPTION 'O orçamento nasce de uma Oportunidade qualificada.' USING ERRCODE = 'PU001';
  END IF;
  NEW.status := 'draft';
  RETURN NEW;
END;
$$;

-- ── 4. Travas da pessoa ───────────────────────────────────────────────────────────────────────

-- O orçamento que o Ganho aceita: o já Aceito, se houver; senão, o Enviado mais recente.
CREATE OR REPLACE FUNCTION public.orcamento_do_ganho(p_prospect uuid)
RETURNS public.budgets
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT b.* FROM public.budgets b
   WHERE b.prospect_id = p_prospect
     AND NOT coalesce(b.is_template, false)
     AND b.status IN ('approved', 'sent')
   ORDER BY (b.status = 'approved') DESC, b.enviado_em DESC NULLS LAST, b.updated_at DESC
   LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.orcamento_do_ganho(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.oportunidade_tem_orcamento_enviado(p_prospect uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.budgets b
     WHERE b.prospect_id = p_prospect AND NOT coalesce(b.is_template, false) AND b.status = 'sent');
$$;

REVOKE ALL ON FUNCTION public.oportunidade_tem_orcamento_enviado(uuid) FROM PUBLIC, anon, authenticated;

-- Entrar em Proposta: só com orçamento Enviado. O Rascunho vira Enviado pelas ações do orçamento (a
-- tela confirma o envio antes de mover).
CREATE OR REPLACE FUNCTION public.prospects_proposta_exige_orcamento_enviado()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NOT public.oportunidade_tem_orcamento_enviado(NEW.id) THEN
    RAISE EXCEPTION 'Para ir para Proposta, envie o orçamento ao cliente.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_proposta_exige_orcamento_enviado() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_enviado ON public.prospects;
CREATE TRIGGER prospects_proposta_exige_orcamento_enviado
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'proposta'
    AND OLD.stage IS DISTINCT FROM 'proposta'
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_proposta_exige_orcamento_enviado();

DROP TRIGGER IF EXISTS prospects_proposta_exige_orcamento_ao_nascer ON public.prospects;
CREATE TRIGGER prospects_proposta_exige_orcamento_ao_nascer
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'proposta' AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_proposta_exige_orcamento_enviado();

-- Ganho: só de Proposta e com o orçamento Enviado (ou já Aceito), cujo valor ele leva.
CREATE OR REPLACE FUNCTION public.prospects_ganho_pelo_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE;
BEGIN
  IF TG_OP = 'INSERT' OR OLD.stage IS DISTINCT FROM 'proposta' THEN
    RAISE EXCEPTION 'Ganho só a partir de Proposta, com o orçamento enviado ao cliente.' USING ERRCODE = 'PU001';
  END IF;
  v_orcamento := public.orcamento_do_ganho(NEW.id);
  IF v_orcamento.id IS NULL THEN
    RAISE EXCEPTION 'Sem orçamento enviado ao cliente, não há Ganho.' USING ERRCODE = 'PU001';
  END IF;
  NEW.won_value := v_orcamento.final_total;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_ganho_pelo_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento ON public.prospects;
CREATE TRIGGER prospects_ganho_pelo_orcamento
  BEFORE UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'ganho'
    AND OLD.stage IS DISTINCT FROM 'ganho'
    AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_ganho_pelo_orcamento();

DROP TRIGGER IF EXISTS prospects_ganho_pelo_orcamento_ao_nascer ON public.prospects;
CREATE TRIGGER prospects_ganho_pelo_orcamento_ao_nascer
  BEFORE INSERT ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'ganho' AND current_user IN ('authenticated', 'anon'))
  EXECUTE FUNCTION public.prospects_ganho_pelo_orcamento();

-- ── 5. Efeitos ────────────────────────────────────────────────────────────────────────────────

-- Ganho a partir de Proposta: o Enviado vira Aceito (se nenhum já foi aceito), como a resposta do
-- cliente registrada por `registrar_resposta_do_orcamento`.
CREATE OR REPLACE FUNCTION public.prospects_ganho_aceita_o_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_do_ganho(NEW.id);
  v_marca text := current_setting('pulse.orcamento_estado', true);
BEGIN
  IF v_orcamento.id IS NULL OR v_orcamento.status <> 'sent' THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'approved',
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(v_orcamento.tenant_id)
   WHERE id = v_orcamento.id;
  PERFORM set_config('pulse.orcamento_estado', coalesce(v_marca, 'off'), true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_ganho_aceita_o_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_ganho_aceita_o_orcamento ON public.prospects;
CREATE TRIGGER prospects_ganho_aceita_o_orcamento
  AFTER UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (OLD.stage = 'proposta' AND NEW.stage = 'ganho')
  EXECUTE FUNCTION public.prospects_ganho_aceita_o_orcamento();

-- Perda: nenhum orçamento Enviado sobra; todos viram Recusado, com o motivo da Perda.
CREATE OR REPLACE FUNCTION public.prospects_perda_recusa_o_orcamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_marca text := current_setting('pulse.orcamento_estado', true);
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'rejected',
         motivo_da_recusa = NEW.discard_reason,
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(NEW.tenant_id)
   WHERE prospect_id = NEW.id
     AND NOT coalesce(is_template, false)
     AND status = 'sent';
  PERFORM set_config('pulse.orcamento_estado', coalesce(v_marca, 'off'), true);
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.prospects_perda_recusa_o_orcamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prospects_perda_recusa_o_orcamento ON public.prospects;
CREATE TRIGGER prospects_perda_recusa_o_orcamento
  AFTER UPDATE OF stage ON public.prospects
  FOR EACH ROW
  WHEN (NEW.stage = 'descartado' AND OLD.stage IS DISTINCT FROM 'descartado')
  EXECUTE FUNCTION public.prospects_perda_recusa_o_orcamento();

-- Enviado (enviar ou prorrogar): a Oportunidade qualificada vai para Proposta.
CREATE OR REPLACE FUNCTION public.budgets_enviado_leva_a_proposta()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.prospects SET stage = 'proposta'
   WHERE id = NEW.prospect_id AND stage = 'qualificado';
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_enviado_leva_a_proposta() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_enviado_leva_a_proposta ON public.budgets;
CREATE TRIGGER budgets_enviado_leva_a_proposta
  AFTER UPDATE OF status ON public.budgets
  FOR EACH ROW
  WHEN (NEW.status = 'sent'
    AND OLD.status IS DISTINCT FROM 'sent'
    AND NEW.prospect_id IS NOT NULL
    AND NOT coalesce(NEW.is_template, false))
  EXECUTE FUNCTION public.budgets_enviado_leva_a_proposta();

-- Recusado ou Vencido: sem outro Enviado (nem um Aceito, que espera o Ganho), a Oportunidade em
-- Proposta volta a "Oportunidade qualificada", pronta para um orçamento novo.
CREATE OR REPLACE FUNCTION public.budgets_sem_enviado_devolve_a_oportunidade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.prospects p SET stage = 'qualificado'
   WHERE p.id = NEW.prospect_id
     AND p.stage = 'proposta'
     AND NOT EXISTS (
       SELECT 1 FROM public.budgets b
        WHERE b.prospect_id = NEW.prospect_id
          AND NOT coalesce(b.is_template, false)
          AND b.status IN ('sent', 'approved'));
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.budgets_sem_enviado_devolve_a_oportunidade() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS budgets_sem_enviado_devolve_a_oportunidade ON public.budgets;
CREATE TRIGGER budgets_sem_enviado_devolve_a_oportunidade
  AFTER UPDATE OF status ON public.budgets
  FOR EACH ROW
  WHEN (NEW.status IN ('rejected', 'expired')
    AND OLD.status = 'sent'
    AND NEW.prospect_id IS NOT NULL
    AND NOT coalesce(NEW.is_template, false))
  EXECUTE FUNCTION public.budgets_sem_enviado_devolve_a_oportunidade();

-- ── 6. De-para (Cenário 6) ────────────────────────────────────────────────────────────────────
-- A data no histórico de etapa é a do envio mais recente (no fuso da empresa); sem ela, hoje.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.id, max(coalesce(b.enviado_em, b.updated_at)) AS enviado
      FROM public.prospects p
      JOIN public.budgets b ON b.prospect_id = p.id
     WHERE p.stage = 'qualificado'
       AND b.status = 'sent'
       AND NOT coalesce(b.is_template, false)
     GROUP BY p.id
  LOOP
    PERFORM set_config('prospeccao.data_da_etapa', ((r.enviado AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);
    UPDATE public.prospects SET stage = 'proposta' WHERE id = r.id;
  END LOOP;
  PERFORM set_config('prospeccao.data_da_etapa', '', true);
END;
$$;
