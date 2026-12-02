-- US-0062 (30/11/2026): orçamento com comissão por indicação.
--
-- A Oportunidade e o orçamento são do parceiro, que paga a comissão à Origami (budgets.prospect_id).
-- O orçamento guarda a empresa atendida (uma empresa do Pulse, do mesmo tenant), o valor do pleito,
-- o percentual que o parceiro cobra e o percentual da Origami sobre ele. A receita cheia
-- (pleito × parceiro × Origami) é calculada no app e gravada em budgets.final_total, sem equipe,
-- custos nem margem.
--
-- Acesso: as colunas herdam as policies de budgets (orcamento:ler / orcamento:editar); nenhuma
-- capacidade nova. A guarda abaixo impede apontar para empresa de outro tenant.

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS empresa_atendida_id uuid REFERENCES public.prospect_companies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS valor_do_pleito numeric(14,2),
  ADD COLUMN IF NOT EXISTS percentual_do_parceiro numeric(5,2),
  ADD COLUMN IF NOT EXISTS percentual_da_origami numeric(5,2);

ALTER TABLE public.budgets
  DROP CONSTRAINT IF EXISTS budgets_comissao_por_indicacao_valida,
  ADD CONSTRAINT budgets_comissao_por_indicacao_valida CHECK (
    (valor_do_pleito IS NULL OR valor_do_pleito >= 0)
    AND (percentual_do_parceiro IS NULL OR percentual_do_parceiro BETWEEN 0 AND 100)
    AND (percentual_da_origami IS NULL OR percentual_da_origami BETWEEN 0 AND 100)
  );

CREATE INDEX IF NOT EXISTS budgets_empresa_atendida_idx
  ON public.budgets (empresa_atendida_id) WHERE empresa_atendida_id IS NOT NULL;

COMMENT ON COLUMN public.budgets.empresa_atendida_id IS
  'US-0062: na comissão por indicação, a empresa atendida pelo parceiro; quem paga é a empresa da Oportunidade.';
COMMENT ON COLUMN public.budgets.valor_do_pleito IS 'US-0062: valor do pleito sobre o qual o parceiro cobra.';
COMMENT ON COLUMN public.budgets.percentual_do_parceiro IS 'US-0062: percentual que o parceiro cobra do cliente atendido.';
COMMENT ON COLUMN public.budgets.percentual_da_origami IS 'US-0062: percentual da Origami sobre o que o parceiro recebe.';

-- A empresa atendida é do mesmo tenant do orçamento.
CREATE OR REPLACE FUNCTION public.budgets_empresa_atendida_do_tenant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.empresa_atendida_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.prospect_companies c
    WHERE c.id = NEW.empresa_atendida_id AND c.tenant_id = NEW.tenant_id
  ) THEN
    RAISE EXCEPTION 'A empresa atendida não é desta organização.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS budgets_empresa_atendida_do_tenant ON public.budgets;
CREATE TRIGGER budgets_empresa_atendida_do_tenant
  BEFORE INSERT OR UPDATE OF empresa_atendida_id, tenant_id ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.budgets_empresa_atendida_do_tenant();

REVOKE EXECUTE ON FUNCTION public.budgets_empresa_atendida_do_tenant() FROM PUBLIC, anon, authenticated;
