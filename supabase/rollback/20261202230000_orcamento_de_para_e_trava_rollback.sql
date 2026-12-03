-- Rollback de 20261202230000_orcamento_de_para_e_trava.sql: volta a coluna da chance, tira a trava de etapa, volta a guarda só
-- para os estados novos e desfaz o de-para (Aceito → Ativo; Enviado e Vencido → Proposta).

DROP TRIGGER IF EXISTS budgets_nasce_na_oportunidade ON public.budgets;
DROP FUNCTION IF EXISTS public.budgets_nasce_na_oportunidade();

CREATE OR REPLACE FUNCTION public.budgets_guarda_estado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('draft', 'sent', 'approved', 'rejected', 'expired')
     AND coalesce(current_setting('pulse.orcamento_estado', true), 'off') <> 'on' THEN
    RAISE EXCEPTION 'Use as ações do orçamento para mudar o estado.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets SET status = 'active' WHERE status = 'approved';
  UPDATE public.budgets SET status = 'proposal' WHERE status IN ('sent', 'expired');
  PERFORM set_config('pulse.orcamento_estado', 'off', true);
END;
$$;

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS chance_percent numeric(5,2) CHECK (chance_percent IS NULL OR chance_percent BETWEEN 0 AND 100);

-- Volta o índice de um orçamento por Oportunidade (20260929120000). Falha se alguma Oportunidade já
-- tiver mais de um orçamento: nesse caso, decidir à mão quais ficam ligados antes de reverter.
CREATE UNIQUE INDEX IF NOT EXISTS budgets_prospect_id_key
  ON public.budgets (prospect_id) WHERE prospect_id IS NOT NULL;
