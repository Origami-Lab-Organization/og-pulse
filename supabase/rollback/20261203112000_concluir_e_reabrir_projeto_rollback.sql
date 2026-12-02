-- Rollback de 20261203112000: o gatilho de conclusão volta à versão de 20260922120000 (sem a data
-- mínima e sem os entregáveis, com ERRCODE 23514) e saem concluir_projeto, reabrir_projeto e as
-- funções de apoio. Projeto reaberto (results_presentation) continua onde está.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

CREATE OR REPLACE FUNCTION public.validate_project_completion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total_milestones integer;
  pending_milestones integer;
BEGIN
  IF NEW.portfolio_stage = 'completed' THEN
    IF NEW.completed_date IS NULL THEN
      RAISE EXCEPTION 'Informe a data real de conclusão para concluir o projeto.'
        USING ERRCODE = '23514';
    END IF;

    IF NEW.completed_date > CURRENT_DATE THEN
      RAISE EXCEPTION 'A data real de conclusão não pode ser futura.'
        USING ERRCODE = '23514';
    END IF;

    SELECT
      count(*),
      count(*) FILTER (WHERE status IS DISTINCT FROM 'completed')
    INTO total_milestones, pending_milestones
    FROM public.project_milestones
    WHERE project_id = NEW.id;

    IF total_milestones = 0 THEN
      RAISE EXCEPTION 'Projeto não pode ser concluído: cronograma não cadastrado.'
        USING ERRCODE = '23514';
    END IF;

    IF pending_milestones > 0 THEN
      RAISE EXCEPTION 'Projeto não pode ser concluído: existem etapas do cronograma pendentes.'
        USING ERRCODE = '23514';
    END IF;

    NEW.status = 'completed';
  ELSIF TG_OP = 'UPDATE'
    AND OLD.portfolio_stage = 'completed'
    AND NEW.portfolio_stage IS DISTINCT FROM 'completed' THEN
    NEW.completed_date = NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP FUNCTION IF EXISTS public.reabrir_projeto(uuid);
DROP FUNCTION IF EXISTS public.concluir_projeto(uuid, date);
DROP FUNCTION IF EXISTS public.exigir_cronograma_concluido(uuid);
DROP FUNCTION IF EXISTS public.entregaveis_que_faltam(uuid);
