-- Rollback de 20261201130000: tira o super-admin e o prazo das exceções; has_capability volta
-- à definição da 20260909130000.

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'remover-excecoes-vencidas-daily') THEN
    PERFORM cron.unschedule('remover-excecoes-vencidas-daily');
  END IF;
END
$do$;

DROP TRIGGER IF EXISTS trg_define_super_admin_da_conta_nova ON public.user_tenant_roles;
DROP TRIGGER IF EXISTS trg_guarda_perfil_do_super_admin ON public.user_tenant_roles;
DROP TRIGGER IF EXISTS trg_guarda_excecao_do_super_admin ON public.user_capability_overrides;
DROP TRIGGER IF EXISTS trg_tenants_guarda_super_admin ON public.tenants;

DROP FUNCTION IF EXISTS public.remover_excecoes_vencidas();
DROP FUNCTION IF EXISTS public.transferir_super_admin(uuid, uuid);
DROP FUNCTION IF EXISTS public.define_super_admin_da_conta_nova();
DROP FUNCTION IF EXISTS public.guarda_excecao_do_super_admin();
DROP FUNCTION IF EXISTS public.guarda_perfil_do_super_admin();
DROP FUNCTION IF EXISTS public.tenants_guarda_super_admin();

CREATE OR REPLACE FUNCTION public.has_capability(_user_id uuid, _tenant_id uuid, _capability text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.tenant_is_active(_tenant_id)
     AND COALESCE(
       (
         SELECT o.enabled
         FROM public.user_capability_overrides o
         WHERE o.user_id = _user_id
           AND o.tenant_id = _tenant_id
           AND o.capability = _capability
       ),
       (
         SELECT rc.enabled
         FROM public.user_tenant_roles utr
         JOIN public.role_capabilities rc ON rc.role_id = utr.role_id
         WHERE utr.user_id = _user_id
           AND utr.tenant_id = _tenant_id
           AND rc.capability = _capability
       ),
       false
     );
$$;

DROP FUNCTION IF EXISTS public.eh_super_admin(uuid, uuid);
DROP FUNCTION IF EXISTS public.pode_mudar_super_admin();

ALTER TABLE public.user_capability_overrides DROP COLUMN IF EXISTS valid_until;
ALTER TABLE public.tenants DROP COLUMN IF EXISTS super_admin_user_id;

-- O papel de exibição volta a seguir só o perfil e as exceções.
UPDATE public.employees e
   SET system_role = public.system_role_for_user(e.auth_id, e.tenant_id),
       is_gerente  = (public.system_role_for_user(e.auth_id, e.tenant_id) IN ('admin', 'manager'))
 WHERE e.auth_id IS NOT NULL
   AND e.system_role IS DISTINCT FROM public.system_role_for_user(e.auth_id, e.tenant_id);
