-- Rollback de 20261202215000: has_capability volta à definição da 20261201130000 (o super-admin
-- volta a ter todas as capacidades, inclusive as da plataforma) e o comentário volta ao da
-- 20260909130000, o último antes desta. Grants não mudam (CREATE OR REPLACE os mantém).

CREATE OR REPLACE FUNCTION public.has_capability(_user_id uuid, _tenant_id uuid, _capability text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.tenant_is_active(_tenant_id)
     AND (
       EXISTS (
         SELECT 1
         FROM public.tenants t
         WHERE t.id = _tenant_id
           AND t.super_admin_user_id = _user_id
       )
       OR COALESCE(
         (
           SELECT o.enabled
           FROM public.user_capability_overrides o
           WHERE o.user_id = _user_id
             AND o.tenant_id = _tenant_id
             AND o.capability = _capability
             AND (o.valid_until IS NULL OR o.valid_until >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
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
       )
     );
$$;

COMMENT ON FUNCTION public.has_capability(uuid, uuid, text) IS
  'Resolve capacidade efetiva: override da pessoa tem precedência sobre o papel; ausência nega. '
  'Desde 20260909130000 exige também tenant ativo (PUL-228, ADR-0028): teste expirado nega tudo, '
  'e my_capabilities devolve vazio. Predicado canônico da onda de capacidades (ADR-0027).';
