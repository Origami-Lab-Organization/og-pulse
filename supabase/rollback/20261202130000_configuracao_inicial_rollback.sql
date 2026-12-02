-- Rollback de 20261202130000_configuracao_inicial (US-0067).
-- Volta o seed de atividades da 20261201170000 (que grava sem centro de custo e quebra a conta nova).

DROP FUNCTION IF EXISTS public.marcar_configuracao_inicial_vista(uuid);
ALTER TABLE public.tenants DROP COLUMN IF EXISTS configuracao_inicial_vista_em;

CREATE OR REPLACE FUNCTION public.seed_tenant_activity_types(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.activity_types WHERE tenant_id = _tenant_id) THEN
    RETURN;
  END IF;
  INSERT INTO public.activity_types (tenant_id, name, is_active, applies_to_all)
  SELECT _tenant_id, n, true, true
  FROM unnest(ARRAY['Administrativo', 'Atestado médico', 'Férias', 'Comercial', 'Marketing']) AS n;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_tenant_activity_types(uuid) FROM PUBLIC, anon, authenticated;
