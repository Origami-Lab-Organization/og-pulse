-- Rollback de 20261202217000: o DAS, as guias e a alíquota voltam a `financeiro:editar` (e a RPC
-- também aceita `configuracao:editar`), como em 20261201160000; a capacidade sai.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DROP POLICY IF EXISTS "Financeiro lanca o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro lanca o DAS da conta" ON public.das_do_mes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'financeiro:editar'));

DROP POLICY IF EXISTS "Financeiro corrige o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro corrige o DAS da conta" ON public.das_do_mes
  FOR UPDATE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:editar'))
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'financeiro:editar'));

DROP POLICY IF EXISTS "Financeiro remove o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro remove o DAS da conta" ON public.das_do_mes
  FOR DELETE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:editar'));

DROP POLICY IF EXISTS "Financeiro envia guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro envia guias do DAS da conta"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'das-guias'
            AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'financeiro:editar'));

DROP POLICY IF EXISTS "Financeiro troca guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro troca guias do DAS da conta"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'das-guias'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'financeiro:editar'))
WITH CHECK (bucket_id = 'das-guias'
            AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'financeiro:editar'));

DROP POLICY IF EXISTS "Financeiro apaga guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro apaga guias do DAS da conta"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'das-guias'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'financeiro:editar'));

CREATE OR REPLACE FUNCTION public.definir_aliquota_dos_orcamentos(_tenant_id uuid, _aliquota numeric, _vigencia date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _base public.financial_settings;
BEGIN
  IF NOT (public.has_capability(auth.uid(), _tenant_id, 'financeiro:editar')
          OR public.has_capability(auth.uid(), _tenant_id, 'configuracao:editar')) THEN
    RAISE EXCEPTION 'Sem permissão para mudar a alíquota dos orçamentos desta conta.' USING ERRCODE = '42501';
  END IF;
  IF _aliquota IS NULL OR _aliquota < 0 OR _aliquota >= 100 THEN
    RAISE EXCEPTION 'Alíquota inválida: %', _aliquota USING ERRCODE = '22023';
  END IF;

  SELECT * INTO _base
  FROM public.financial_settings
  WHERE tenant_id = _tenant_id AND effective_from <= _vigencia
  ORDER BY effective_from DESC
  LIMIT 1;

  INSERT INTO public.financial_settings (
    tenant_id, effective_from, taxes_percent, admin_expenses_percent, commission_percent,
    net_margin_percent, gross_margin_target_percent, margin_tolerance_pp, created_by
  )
  VALUES (
    _tenant_id, _vigencia, _aliquota,
    coalesce(_base.admin_expenses_percent, 0), coalesce(_base.commission_percent, 0),
    coalesce(_base.net_margin_percent, 0), _base.gross_margin_target_percent,
    coalesce(_base.margin_tolerance_pp, 3),
    (SELECT e.id FROM public.employees e WHERE e.auth_id = auth.uid() AND e.tenant_id = _tenant_id LIMIT 1)
  )
  ON CONFLICT (tenant_id, effective_from)
  DO UPDATE SET taxes_percent = EXCLUDED.taxes_percent, updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.definir_aliquota_dos_orcamentos(uuid, numeric, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.definir_aliquota_dos_orcamentos(uuid, numeric, date) TO authenticated;

ALTER TABLE public.role_capabilities DISABLE TRIGGER trg_role_capabilities_keeps_admin;
DELETE FROM public.user_capability_overrides WHERE capability = 'impostos:editar';
DELETE FROM public.role_capabilities WHERE capability = 'impostos:editar';
ALTER TABLE public.role_capabilities ENABLE TRIGGER trg_role_capabilities_keeps_admin;
DELETE FROM public.default_role_capabilities WHERE capability = 'impostos:editar';
DELETE FROM public.capabilities WHERE key = 'impostos:editar';

NOTIFY pgrst, 'reload schema';

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202217000';
