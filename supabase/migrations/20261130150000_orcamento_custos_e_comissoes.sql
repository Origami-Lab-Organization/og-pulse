-- US-0063 (30/11/2026): custos do orçamento revistos.
--
-- 1. Viagem e "Outros": custos pontuais, como os materiais. Entram em budget_materials com a categoria
--    (material, viagem, outros), para irem à composição de custos e ao markup como os demais.
-- 2. Comissões pagas: uma por beneficiário, o parceiro que indicou (empresa do Pulse) ou quem vendeu
--    (pessoa do time), em percentual da receita ou em valor. A soma acima do máximo da configuração
--    financeira pede a aprovação do admin (margin_override_pending, que já impede o Enviado).
--
-- Acesso: budget_comissoes segue as policies de budget_materials (orcamento:ler para ler,
-- orcamento:editar para escrever), pelo orçamento pai. Comissão é dado financeiro: fica nessa RLS.

ALTER TABLE public.budget_materials
  ADD COLUMN IF NOT EXISTS categoria text NOT NULL DEFAULT 'material';

ALTER TABLE public.budget_materials
  DROP CONSTRAINT IF EXISTS budget_materials_categoria_valida,
  ADD CONSTRAINT budget_materials_categoria_valida CHECK (categoria IN ('material', 'viagem', 'outros'));

COMMENT ON COLUMN public.budget_materials.categoria IS
  'US-0063: material, viagem ou outros. Viagem e outros são previstos pelo comercial; o real o GP lança no projeto.';

CREATE TABLE IF NOT EXISTS public.budget_comissoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  budget_id uuid NOT NULL REFERENCES public.budgets(id) ON DELETE CASCADE,
  beneficiario text NOT NULL,
  empresa_id uuid REFERENCES public.prospect_companies(id) ON DELETE RESTRICT,
  employee_id uuid REFERENCES public.employees(id) ON DELETE RESTRICT,
  forma text NOT NULL,
  percentual numeric(5,2),
  valor numeric(14,2),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT budget_comissoes_beneficiario_valido CHECK (
    (beneficiario = 'parceiro' AND empresa_id IS NOT NULL AND employee_id IS NULL)
    OR (beneficiario = 'pessoa' AND employee_id IS NOT NULL AND empresa_id IS NULL)
  ),
  CONSTRAINT budget_comissoes_forma_valida CHECK (
    (forma = 'percentual' AND percentual IS NOT NULL AND percentual > 0 AND percentual <= 100 AND valor IS NULL)
    OR (forma = 'valor' AND valor IS NOT NULL AND valor > 0 AND percentual IS NULL)
  )
);

COMMENT ON TABLE public.budget_comissoes IS
  'US-0063: comissões que a Origami paga, uma por beneficiário (parceiro que indicou ou pessoa que vendeu), em percentual da receita ou valor.';

CREATE INDEX IF NOT EXISTS budget_comissoes_budget_idx ON public.budget_comissoes (budget_id);

ALTER TABLE public.budget_comissoes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Ler comissões do orçamento" ON public.budget_comissoes;
CREATE POLICY "Ler comissões do orçamento" ON public.budget_comissoes
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_comissoes.budget_id AND public.has_capability(auth.uid(), b.tenant_id, 'orcamento:ler')
  ));

DROP POLICY IF EXISTS "Incluir comissões do orçamento" ON public.budget_comissoes;
CREATE POLICY "Incluir comissões do orçamento" ON public.budget_comissoes
  FOR INSERT WITH CHECK (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_comissoes.budget_id AND public.has_capability(auth.uid(), b.tenant_id, 'orcamento:editar')
  ));

DROP POLICY IF EXISTS "Alterar comissões do orçamento" ON public.budget_comissoes;
CREATE POLICY "Alterar comissões do orçamento" ON public.budget_comissoes
  FOR UPDATE USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_comissoes.budget_id AND public.has_capability(auth.uid(), b.tenant_id, 'orcamento:editar')
  ));

DROP POLICY IF EXISTS "Excluir comissões do orçamento" ON public.budget_comissoes;
CREATE POLICY "Excluir comissões do orçamento" ON public.budget_comissoes
  FOR DELETE USING (EXISTS (
    SELECT 1 FROM public.budgets b
    WHERE b.id = budget_comissoes.budget_id AND public.has_capability(auth.uid(), b.tenant_id, 'orcamento:editar')
  ));

-- O beneficiário é do mesmo tenant do orçamento.
CREATE OR REPLACE FUNCTION public.budget_comissoes_do_tenant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.budgets WHERE id = NEW.budget_id;
  IF NEW.empresa_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.prospect_companies c WHERE c.id = NEW.empresa_id AND c.tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'O parceiro da comissão não é desta organização.' USING ERRCODE = 'PU001';
  END IF;
  IF NEW.employee_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.employees e WHERE e.id = NEW.employee_id AND e.tenant_id = v_tenant
  ) THEN
    RAISE EXCEPTION 'A pessoa da comissão não é desta organização.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS budget_comissoes_do_tenant ON public.budget_comissoes;
CREATE TRIGGER budget_comissoes_do_tenant
  BEFORE INSERT OR UPDATE ON public.budget_comissoes
  FOR EACH ROW EXECUTE FUNCTION public.budget_comissoes_do_tenant();

REVOKE EXECUTE ON FUNCTION public.budget_comissoes_do_tenant() FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.budget_comissoes TO authenticated;
