-- CONTRAÇÃO da US-0095, passo 2 de 2 — apaga `projects.status`, o enum `project_status`, o CHECK e a ponte.
--
-- NÃO É MIGRATION AINDA. Este arquivo mora fora de `supabase/migrations/` de propósito: o build da Vercel
-- aplica tudo o que estiver lá. Entra num PR seguinte, como
--   supabase/migrations/<timestamp depois da última de produção>_situacao_unica_apaga_o_status.sql
-- com o rollback (`rollback.sql`, ao lado) em supabase/rollback/, e SÓ DEPOIS de:
--   1. o passo 1 (20261204120000_situacao_unica_sem_ler_o_status.sql) e o front que não pede `status`
--      estarem no ar (o front de antes do passo 1 pede `status` em todo select de `projects`: 42703);
--   2. as Edge Functions `empresas-receita` (lia `status`) e `seed-demo-tenant` (gravava) estarem
--      republicadas a partir do main do passo 1 (são publicadas à parte, não pelo build).
-- Ensaio: supabase/tests/contracao-us-0095.sql (seção "passo 2"), colado depois do passo 1.
--
-- O QUE SAI
--   - o gatilho `a_status_segue_a_situacao` e `status_segue_a_situacao()` (a proteção da marca já está em
--     `cancelado_guarda_a_marca` desde o passo 1);
--   - o CHECK `projects_status_segue_a_situacao`, a coluna `projects.status` (e o GRANT de leitura dela) e o
--     enum `project_status` (com o Pausado);
--   - `fracao_do_mes_ate_o_cancelamento(text, ...)` e `lancamento_conta_no_cancelado(text, ...)`, as versões
--     com o status, sem chamador desde o passo 1.
-- O gatilho `validar_data_do_cancelamento` passa a disparar só em `UPDATE OF cancelled_at` (a coluna sai da
-- lista; a lista prende a coluna e o DROP COLUMN seria recusado).
--
-- DADO. A coluna não guarda nada próprio: desde a US-0095 o CHECK obriga o status a ser o que a fase e a marca
-- dizem. O rollback recria a coluna e a preenche a partir da fase e da marca — o mesmo valor de antes.

-- 0. Trava: nenhuma função ainda lê o status do projeto (a não ser a ponte e as auxiliares que saem aqui).
--    Chamada dentro de função só falha em runtime (ai-review-checklist): melhor parar o deploy aqui.
DO $$
DECLARE
  v_quem text;
BEGIN
  SELECT string_agg(p.oid::regprocedure::text, ', ' ORDER BY 1) INTO v_quem
    FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f'
     AND p.proname <> 'status_segue_a_situacao'
     AND p.oid <> ALL (array_remove(ARRAY[
           to_regprocedure('public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer)')::oid,
           to_regprocedure('public.lancamento_conta_no_cancelado(text, timestamptz, date)')::oid], NULL))
     AND (pg_get_functiondef(p.oid) ~* 'project_status|status_segue_a_situacao'
          OR pg_get_functiondef(p.oid) ~* '(fracao_do_mes_ate_o_cancelamento|lancamento_conta_no_cancelado)\(\s*[a-z_]*\.?status'
          OR (p.oid IN (SELECT t.tgfoid FROM pg_trigger t WHERE t.tgrelid = 'public.projects'::regclass)
              AND pg_get_functiondef(p.oid) ~* '\m(new|old)\.status\M'));
  IF v_quem IS NOT NULL THEN
    RAISE EXCEPTION 'Ainda leem o status do projeto: %', v_quem;
  END IF;
END;
$$;

-- 1. A ponte.
DROP TRIGGER IF EXISTS a_status_segue_a_situacao ON public.projects;
DROP FUNCTION IF EXISTS public.status_segue_a_situacao();

-- 2. A data do cancelamento confere quando a marca entra ou muda (a função não muda).
DROP TRIGGER IF EXISTS validar_data_do_cancelamento ON public.projects;
CREATE TRIGGER validar_data_do_cancelamento
BEFORE INSERT OR UPDATE OF cancelled_at ON public.projects
FOR EACH ROW
WHEN (NEW.cancelled_at IS NOT NULL)
EXECUTE FUNCTION public.validar_data_do_cancelamento();

-- 3. O CHECK, a coluna e o enum.
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_status_segue_a_situacao;
ALTER TABLE public.projects DROP COLUMN IF EXISTS status;
DROP TYPE IF EXISTS public.project_status;

-- 4. As auxiliares com o status.
DROP FUNCTION IF EXISTS public.fracao_do_mes_ate_o_cancelamento(text, timestamptz, integer, integer);
DROP FUNCTION IF EXISTS public.lancamento_conta_no_cancelado(text, timestamptz, date);

-- O PostgREST relê o schema (a coluna e as assinaturas sumiram).
NOTIFY pgrst, 'reload schema';
