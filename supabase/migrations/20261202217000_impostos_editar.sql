-- `impostos:editar`: lançar o DAS e definir a alíquota dos orçamentos (revisão local do #137, 02/12/2026).
--
-- 20261201160000 deixou lançar o DAS e mudar a alíquota de impostos de TODOS os orçamentos da conta
-- com `financeiro:editar`. O Gerente tem essa capacidade, pensada para valer só nos projetos que ele
-- gerencia; com ela, qualquer Gerente mudava o imposto da conta inteira e, na mesma data de uma
-- versão do Financeiro, sobrescrevia o que o Admin gravou. Decisão do Victor (02/12/2026): imposto
-- da conta é de uma capacidade própria, que o Admin tem e que o futuro perfil Administrativo
-- (US-0082) também terá.
--
-- 1. Capacidade nova `impostos:editar`, dada a quem tem `configuracao:editar` (o Admin) nos perfis
--    das contas e no padrão das contas novas. O Gerente perde o lançamento do DAS e a alíquota.
-- 2. As policies de escrita do DAS e das guias, e a RPC da alíquota, passam a exigir
--    `impostos:editar`. Ler continua com `financeiro:ler`.
--
-- Depende de 20261201160000. Rollback:
-- supabase/rollback/20261202217000_impostos_editar_rollback.sql

-- 1. Capacidade ---------------------------------------------------------------------------------

INSERT INTO public.capabilities (key, domain, label, description, is_sensitive) VALUES
  ('impostos:editar', 'financeiro', 'Lançar impostos',
   'Lançar o DAS do mês, enviar a guia e definir a alíquota de impostos dos orçamentos da conta.', true)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.role_capabilities DISABLE TRIGGER trg_role_capabilities_keeps_admin;

INSERT INTO public.role_capabilities (role_id, capability, enabled)
SELECT rc.role_id, 'impostos:editar', true
FROM public.role_capabilities rc
WHERE rc.capability = 'configuracao:editar' AND rc.enabled
ON CONFLICT (role_id, capability) DO NOTHING;

ALTER TABLE public.role_capabilities ENABLE TRIGGER trg_role_capabilities_keeps_admin;

INSERT INTO public.default_role_capabilities (role_name, capability)
SELECT drc.role_name, 'impostos:editar'
FROM public.default_role_capabilities drc
WHERE drc.capability = 'configuracao:editar'
ON CONFLICT (role_name, capability) DO NOTHING;

-- 2. Escrita do DAS, das guias e da alíquota -----------------------------------------------------

DROP POLICY IF EXISTS "Financeiro lanca o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro lanca o DAS da conta" ON public.das_do_mes
  FOR INSERT TO authenticated
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'impostos:editar'));

DROP POLICY IF EXISTS "Financeiro corrige o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro corrige o DAS da conta" ON public.das_do_mes
  FOR UPDATE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'impostos:editar'))
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'impostos:editar'));

DROP POLICY IF EXISTS "Financeiro remove o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro remove o DAS da conta" ON public.das_do_mes
  FOR DELETE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'impostos:editar'));

DROP POLICY IF EXISTS "Financeiro envia guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro envia guias do DAS da conta"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'das-guias'
            AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'impostos:editar'));

DROP POLICY IF EXISTS "Financeiro troca guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro troca guias do DAS da conta"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'das-guias'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'impostos:editar'))
WITH CHECK (bucket_id = 'das-guias'
            AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'impostos:editar'));

DROP POLICY IF EXISTS "Financeiro apaga guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro apaga guias do DAS da conta"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'das-guias'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'impostos:editar'));

CREATE OR REPLACE FUNCTION public.definir_aliquota_dos_orcamentos(_tenant_id uuid, _aliquota numeric, _vigencia date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _base public.financial_settings;
BEGIN
  IF NOT public.has_capability(auth.uid(), _tenant_id, 'impostos:editar') THEN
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

NOTIFY pgrst, 'reload schema';
