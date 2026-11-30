-- Rollback de 20261130100000_orcamento_estados_e_validade.sql. Os orçamentos que já mudaram de estado
-- pelas funções ficam como estão (draft, sent, approved, rejected, expired).

SELECT cron.unschedule('vencer-orcamentos-diario')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'vencer-orcamentos-diario');

DROP FUNCTION IF EXISTS public.vencer_orcamentos();
DROP FUNCTION IF EXISTS public.nova_versao_do_orcamento(uuid);
DROP FUNCTION IF EXISTS public.prorrogar_orcamento(uuid, date);
DROP FUNCTION IF EXISTS public.registrar_resposta_do_orcamento(uuid, boolean);
DROP FUNCTION IF EXISTS public.enviar_orcamento(uuid, date);
DROP FUNCTION IF EXISTS public.orcamento_para_mudar(uuid, text);
DROP TRIGGER IF EXISTS budgets_guarda_estado ON public.budgets;
DROP FUNCTION IF EXISTS public.budgets_guarda_estado();
DROP FUNCTION IF EXISTS public.validade_padrao_do_orcamento(uuid);
DROP TABLE IF EXISTS public.comercial_settings;
DROP INDEX IF EXISTS public.budgets_um_aceito_por_oportunidade;

ALTER TABLE public.budgets
  DROP COLUMN IF EXISTS respondido_por,
  DROP COLUMN IF EXISTS respondido_em,
  DROP COLUMN IF EXISTS enviado_em,
  DROP COLUMN IF EXISTS versao,
  DROP COLUMN IF EXISTS chance_percent,
  DROP COLUMN IF EXISTS revenue_model_id,
  DROP COLUMN IF EXISTS service_id;

DELETE FROM public.user_capability_overrides WHERE capability = 'orcamento:registrar-resposta';
DELETE FROM public.role_capabilities WHERE capability = 'orcamento:registrar-resposta';
DELETE FROM public.default_role_capabilities WHERE capability = 'orcamento:registrar-resposta';
DELETE FROM public.capabilities WHERE key = 'orcamento:registrar-resposta';
