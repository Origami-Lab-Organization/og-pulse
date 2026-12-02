-- US-0066, parte 3 (cenário 5) — regime tributário da conta.
--
-- `tenants.regime_tributario` (nulo = Encargos e folha pendente). Escolher pela RPC
-- `escolher_regime_tributario` grava o regime e preenche os percentuais de encargos dele; o admin
-- ajusta depois na tabela, como hoje (a vigência dos encargos é a US-0070). Origami Lab e Pulse
-- Demo ficam no Simples, sem mudar os percentuais que já usam.
--
-- Feriados automáticos, atividades padrão e lembretes vêm em migration própria (decisão do Victor,
-- 01/12/2026: uma coisa de cada vez).
--
-- Rollback: supabase/rollback/20261201150000_regime_tributario_rollback.sql

-- ---------------------------------------------------------------------------------------------
-- 1. Regime tributário
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS regime_tributario text
    CONSTRAINT tenants_regime_tributario_check CHECK (regime_tributario IN ('simples', 'presumido', 'real'));

COMMENT ON COLUMN public.tenants.regime_tributario IS
  'Regime tributário escolhido pelo admin (US-0066). Nulo: Encargos e folha pendente.';

UPDATE public.tenants
SET regime_tributario = 'simples'
WHERE id IN ('93e40db0-4946-48ba-b40f-7ee9d02734e0', '50fe361a-0423-44aa-b95d-2603a5b4e80e')
  AND regime_tributario IS NULL;

-- Percentuais por regime (decisão do Victor, 01/12/2026). Só as alíquotas; o que incide no 13º e
-- nas férias continua como o admin deixou.
CREATE OR REPLACE FUNCTION public.escolher_regime_tributario(_tenant_id uuid, _regime text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _cheio boolean := _regime IN ('presumido', 'real');
BEGIN
  IF NOT public.has_capability(auth.uid(), _tenant_id, 'configuracao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para mudar o regime desta conta.' USING ERRCODE = '42501';
  END IF;
  IF _regime NOT IN ('simples', 'presumido', 'real') THEN
    RAISE EXCEPTION 'Regime tributário inválido: %', _regime USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenants SET regime_tributario = _regime WHERE id = _tenant_id;

  PERFORM public.seed_tenant_payroll_profile(_tenant_id);
  UPDATE public.payroll_profiles
  SET inss_patronal_rate           = CASE WHEN _cheio THEN 0.20 ELSE 0 END,
      rat_rate                     = CASE WHEN _cheio THEN 0.02 ELSE 0 END,
      terceiros_rate               = CASE WHEN _cheio THEN 0.058 ELSE 0 END,
      fgts_rate_clt                = 0.08,
      inss_patronal_prolabore_rate = CASE WHEN _cheio THEN 0.20 ELSE 0 END,
      updated_at                   = now()
  WHERE tenant_id = _tenant_id;
END;
$$;

REVOKE ALL ON FUNCTION public.escolher_regime_tributario(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.escolher_regime_tributario(uuid, text) TO authenticated;
