-- Rollback do passo 2 da contração da US-0095 (`migration.sql`, ao lado). Vai para supabase/rollback/
-- junto com a migration, no PR do passo 2.
--
-- Sem BEGIN/COMMIT próprio: rode com `psql --single-transaction` (ai-review-checklist).
--
-- DADO. DROP COLUMN não se desfaz com os dados de antes; aqui a coluna é recriada e PREENCHIDA A PARTIR DA
-- FASE E DA MARCA (cancelled_at), a mesma regra do CHECK que valia desde a US-0095 — então o valor volta a
-- ser exatamente o de antes do DROP. O preenchimento vai pelo `ALTER COLUMN ... TYPE ... USING`, que
-- reescreve a tabela sem disparar gatilho nenhum (um UPDATE mexeria no `updated_at` de todos os projetos).
-- Volta ao estado do passo 1 (20261204120000): a ponte só calculando o status e a proteção da marca no
-- gatilho próprio `cancelado_guarda_a_marca`, que o passo 2 não mexe.

-- 1. O enum (com o Pausado, como era) e a coluna, preenchida pela fase e pela marca.
CREATE TYPE public.project_status AS ENUM ('planning', 'active', 'paused', 'completed', 'cancelled');

ALTER TABLE public.projects ADD COLUMN status public.project_status NOT NULL DEFAULT 'planning';
ALTER TABLE public.projects ALTER COLUMN status DROP DEFAULT;
ALTER TABLE public.projects ALTER COLUMN status TYPE public.project_status USING (CASE
    WHEN cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN portfolio_stage = 'planning' THEN 'planning'
    WHEN portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status;
ALTER TABLE public.projects ALTER COLUMN status SET DEFAULT 'planning';

-- `projects` dá SELECT por coluna desde a US-0087 (ADR-0059).
GRANT SELECT (status) ON public.projects TO authenticated;

ALTER TABLE public.projects ADD CONSTRAINT projects_status_segue_a_situacao CHECK (
  status = (CASE
    WHEN cancelled_at IS NOT NULL THEN 'cancelled'
    WHEN portfolio_stage = 'planning' THEN 'planning'
    WHEN portfolio_stage = 'completed' THEN 'completed'
    ELSE 'active'
  END)::public.project_status);

-- 2. A ponte (versão do passo 1).
CREATE OR REPLACE FUNCTION public.status_segue_a_situacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Front de antes da US-0095: "Marcar como cancelado" gravava status `cancelled` e a fase Concluído. Vira a
  -- marca, e a fase em que o projeto estava fica.
  IF TG_OP = 'UPDATE' AND NEW.status = 'cancelled' AND OLD.cancelled_at IS NULL THEN
    NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
    NEW.portfolio_stage := OLD.portfolio_stage;
  ELSIF TG_OP = 'INSERT' AND NEW.status = 'cancelled' THEN
    NEW.cancelled_at := coalesce(NEW.cancelled_at, now());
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
  'US-0095: o status é calculado da fase e da marca Cancelado; ninguém o lê. Sai no passo 2 da contração, com a coluna.';

REVOKE ALL ON FUNCTION public.status_segue_a_situacao() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public.projects;
CREATE TRIGGER a_status_segue_a_situacao
BEFORE INSERT OR UPDATE ON public.projects
FOR EACH ROW
EXECUTE FUNCTION public.status_segue_a_situacao();

-- 3. A data do cancelamento volta a disparar também em UPDATE OF status.
DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF status, cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.cancelled_at IS NOT NULL)
EXECUTE FUNCTION public.validar_data_do_cancelamento();

-- 4. As auxiliares com o status (texto de produção de 04/12/2026, sem chamador).
CREATE OR REPLACE FUNCTION public.fracao_do_mes_ate_o_cancelamento(p_status text, p_cancelled_at timestamp with time zone, p_ano integer, p_mes integer)
 RETURNS numeric
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT CASE
    WHEN p_status IS DISTINCT FROM 'cancelled' THEN 1::numeric
    -- Cancelado sem data (legado): nada mais vai acontecer.
    WHEN p_cancelled_at IS NULL THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) > (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 0::numeric
    WHEN make_date(p_ano, p_mes, 1) < date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date THEN 1::numeric
    ELSE extract(day FROM p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::numeric
       / extract(day FROM date_trunc('month', p_cancelled_at AT TIME ZONE 'America/Sao_Paulo') + interval '1 month - 1 day')::numeric
  END
$function$;

REVOKE ALL ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.lancamento_conta_no_cancelado(p_status text, p_cancelled_at timestamp with time zone, p_data date)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  SELECT p_status IS DISTINCT FROM 'cancelled'
      OR p_cancelled_at IS NULL
      OR p_data IS NULL
      OR p_data <= (p_cancelled_at AT TIME ZONE 'America/Sao_Paulo')::date
$function$;

REVOKE ALL ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.lancamento_conta_no_cancelado(text, timestamptz, date) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
