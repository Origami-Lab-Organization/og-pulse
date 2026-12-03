-- US-0058 — de-para dos estados do orçamento e trava de etapa. Roda no merge, junto com o front novo
-- (era a 20261130110000; renomeada em 02/12/2026 para ficar depois da última versão aplicada em
-- produção, senão o db push do build recusa a migration fora de ordem)
-- (não é aplicada antes: o front em produção ainda grava "active" no Ganho e cria orçamento em
-- qualquer etapa).
--
-- 1. De-para (decisão do Victor, 29/11/2026): Ativo (active) → Aceito (approved); Proposta e
--    Negociação (proposal, negotiation) → Enviado (sent). O Enviado com a validade passada vira
--    Vencido na hora. Os orçamentos sem Oportunidade só mudam de nome: as regras novas valem daqui
--    para frente.
-- 2. A guarda passa a valer para todo estado: só as funções da 20261130100000 mudam o estado.
-- 3. Orçamento novo (que não é modelo) só nasce de uma Oportunidade em "Oportunidade qualificada" ou
--    em Ganho, e nasce Rascunho.
-- 4. A chance sai do orçamento (decisão do Victor, 30/11/2026): ela só pondera a parte em percentual,
--    com a chance padrão do serviço (catálogo). A coluna `chance_percent` não chegou a ser usada.
--
-- 5. Sai o índice de um orçamento por Oportunidade (20260929120000): a Oportunidade tem várias
--    versões, com no máximo uma Aceita.
--
-- Rollback: supabase/rollback/20261202230000_orcamento_de_para_e_trava_rollback.sql

-- 1. De-para -----------------------------------------------------------------------------------------

DO $$
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets SET status = 'approved' WHERE status = 'active';
  UPDATE public.budgets SET status = 'sent' WHERE status IN ('proposal', 'negotiation');
  PERFORM public.vencer_orcamentos();
  PERFORM set_config('pulse.orcamento_estado', 'off', true);
END;
$$;

-- 2. Guarda para todo estado --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.budgets_guarda_estado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND coalesce(current_setting('pulse.orcamento_estado', true), 'off') <> 'on' THEN
    RAISE EXCEPTION 'Use as ações do orçamento para mudar o estado.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

-- 3. Nasce na Oportunidade qualificada, como Rascunho --------------------------------------------------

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

DROP TRIGGER IF EXISTS budgets_nasce_na_oportunidade ON public.budgets;
CREATE TRIGGER budgets_nasce_na_oportunidade
  BEFORE INSERT ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.budgets_nasce_na_oportunidade();

-- 5. Vários orçamentos por Oportunidade -----------------------------------------------------------
-- A US-0058 (Cenário 4: um aceito por Oportunidade; versão nova a partir da enviada) prevê vários
-- orçamentos na mesma Oportunidade, com no máximo um Aceito (budgets_um_aceito_por_oportunidade, de
-- 20261130100000). O índice único de 20260929120000 (um orçamento por Oportunidade) ficou e recusava o
-- segundo orçamento com 23505. O front e o MCP já leem a lista e escolhem o vigente.

DROP INDEX IF EXISTS public.budgets_prospect_id_key;

-- 4. Sem chance no orçamento ------------------------------------------------------------------------

ALTER TABLE public.budgets DROP COLUMN IF EXISTS chance_percent;
