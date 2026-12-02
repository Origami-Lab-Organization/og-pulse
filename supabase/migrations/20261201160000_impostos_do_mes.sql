-- US-0072 — Financeiro › Impostos: alíquota dos orçamentos e o DAS de cada mês (só Simples Nacional).
--
-- 1. Conta nova nasce no Simples Nacional (único regime até 2027); a 8020 passa a Simples.
-- 2. `das_do_mes`: um lançamento por apuração, com o PDF da guia (opcional), valor, receita bruta e a
--    alíquota efetiva (calculada pela tela ou informada). Lê quem tem `financeiro:ler`; lança quem tem
--    `financeiro:editar`.
-- 3. Bucket privado `das-guias` (PDF até 5 MB), na pasta da própria conta.
-- 4. RPC `definir_aliquota_dos_orcamentos`: grava a alíquota como nova versão do Financeiro (ADR-0036),
--    a partir da data informada, copiando os outros percentuais da versão vigente. Orçamentos já
--    feitos não mudam.
--
-- Rollback: supabase/rollback/20261201160000_impostos_do_mes_rollback.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Simples Nacional por padrão
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.tenants ALTER COLUMN regime_tributario SET DEFAULT 'simples';
UPDATE public.tenants SET regime_tributario = 'simples' WHERE regime_tributario IS NULL;

-- ---------------------------------------------------------------------------------------------
-- 2. DAS do mês
-- ---------------------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.das_do_mes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  apuracao date NOT NULL CHECK (extract(day FROM apuracao) = 1),
  vencimento date,
  valor numeric(14, 2) CHECK (valor IS NULL OR valor >= 0),
  receita_bruta numeric(14, 2) CHECK (receita_bruta IS NULL OR receita_bruta >= 0),
  aliquota_efetiva numeric(6, 4) NOT NULL CHECK (aliquota_efetiva >= 0 AND aliquota_efetiva <= 100),
  pdf_path text,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, apuracao)
);

COMMENT ON TABLE public.das_do_mes IS
  'DAS do Simples Nacional por apuração (US-0072). Alíquota efetiva em %, calculada (valor ÷ receita bruta) ou informada.';

ALTER TABLE public.das_do_mes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Financeiro le o DAS da conta" ON public.das_do_mes;
CREATE POLICY "Financeiro le o DAS da conta" ON public.das_do_mes
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));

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

DROP TRIGGER IF EXISTS trg_das_do_mes_updated_at ON public.das_do_mes;
CREATE TRIGGER trg_das_do_mes_updated_at
  BEFORE UPDATE ON public.das_do_mes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------------------------------
-- 3. PDF da guia, privado
-- ---------------------------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('das-guias', 'das-guias', false, 5242880, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Financeiro le as guias do DAS da conta" ON storage.objects;
CREATE POLICY "Financeiro le as guias do DAS da conta"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'das-guias'
       AND public.has_capability_in_folder(auth.uid(), (storage.foldername(name))[1], 'financeiro:ler'));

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

-- ---------------------------------------------------------------------------------------------
-- 4. Alíquota dos orçamentos como versão do Financeiro
-- ---------------------------------------------------------------------------------------------

-- Quem lança impostos (`financeiro:editar`) nem sempre configura a conta: a RPC grava só o percentual
-- de impostos, copiando o resto da versão vigente na data. Mesma data de uma versão que já existe:
-- só o imposto dela muda.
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
