-- US-0064 (30/11/2026): aditivo do orçamento, registrado pelo GP no projeto.
--
-- Mudança de escopo depois do Ganho é aditivo no mesmo orçamento: valor, prazo ou horas, com o motivo.
--   - Dentro do prazo: o valor (para mais ou para menos) se divide igualmente entre as parcelas ainda não
--     recebidas (pendentes ou atrasadas; a faturada já tem nota e não muda).
--   - Com mais prazo: parcelas novas, com as datas e os valores que o GP confirma (a tela sugere mensais
--     depois da última, do valor combinado no orçamento); o projeto vai até a última.
--   - O valor do contrato (project_financials) muda pelo aditivo, e o orçamento aceito ganha uma versão
--     (budget_versions) com ele.
-- O GP registra e aprova. Fora da regra (margem do aditivo abaixo do mínimo da configuração financeira
-- vigente), também o admin aprova; até lá o aditivo não vale. O comercial da conta é avisado no sino, e o
-- aditivo conta como venda de expansão para ele e para o GP (negativa, quando reduz o valor).
--
-- 1. Capacidades: `projeto:registrar-aditivo` (espelha `projeto:editar`; vale com `can_manage_project`)
--    e `aditivo:aprovar-fora-da-regra` (espelha `pessoa:editar-papel`, o admin), como pede a ADR-0027.
-- 2. Tabela `project_aditivos`: lê quem tem `financeiro:ler`; escreve só pelas funções definer.
-- 3. Funções: registrar_aditivo, decidir_aditivo e vendas_de_expansao.

-- ── 1. Capacidades ───────────────────────────────────────────────────────────────────────

INSERT INTO public.capabilities (key, domain, label, description, is_sensitive) VALUES
  ('projeto:registrar-aditivo', 'projeto', 'Registrar aditivo',
   'Registrar e aprovar um aditivo de valor, prazo ou horas no projeto que gere (US-0064).', false),
  ('aditivo:aprovar-fora-da-regra', 'projeto', 'Aprovar aditivo fora da regra',
   'Aprovar ou recusar o aditivo com a margem abaixo do mínimo da configuração financeira (US-0064).', false)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.role_capabilities DISABLE TRIGGER trg_role_capabilities_keeps_admin;
ALTER TABLE public.user_capability_overrides DISABLE TRIGGER trg_user_capability_overrides_keeps_admin;

INSERT INTO public.role_capabilities (role_id, capability, enabled)
SELECT rc.role_id, m.nova, true
FROM public.role_capabilities rc
JOIN (VALUES ('projeto:editar', 'projeto:registrar-aditivo'), ('pessoa:editar-papel', 'aditivo:aprovar-fora-da-regra')) AS m(base, nova)
  ON rc.capability = m.base
WHERE rc.enabled
ON CONFLICT (role_id, capability) DO NOTHING;

INSERT INTO public.default_role_capabilities (role_name, capability)
SELECT drc.role_name, m.nova
FROM public.default_role_capabilities drc
JOIN (VALUES ('projeto:editar', 'projeto:registrar-aditivo'), ('pessoa:editar-papel', 'aditivo:aprovar-fora-da-regra')) AS m(base, nova)
  ON drc.capability = m.base
ON CONFLICT (role_name, capability) DO NOTHING;

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT DISTINCT o.user_id, o.tenant_id, m.nova, o.enabled,
       'espelhamento de ' || m.base || ' (aditivo do orçamento, US-0064, 30/11/2026)'
FROM public.user_capability_overrides o
JOIN (VALUES ('projeto:editar', 'projeto:registrar-aditivo'), ('pessoa:editar-papel', 'aditivo:aprovar-fora-da-regra')) AS m(base, nova)
  ON o.capability = m.base
ON CONFLICT (user_id, tenant_id, capability) DO NOTHING;

ALTER TABLE public.user_capability_overrides ENABLE TRIGGER trg_user_capability_overrides_keeps_admin;
ALTER TABLE public.role_capabilities ENABLE TRIGGER trg_role_capabilities_keeps_admin;

-- ── 2. Aditivos ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.project_aditivos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
  -- Diferença no valor do contrato: positiva aumenta, negativa reduz.
  valor numeric(14,2) NOT NULL CHECK (valor <> 0),
  custo numeric(14,2) NOT NULL DEFAULT 0 CHECK (custo >= 0),
  horas numeric(10,2),
  -- Parcelas novas do aditivo com mais prazo: [{ "due_date": "AAAA-MM-DD", "value": 1000 }]. Vazio = dentro do prazo.
  parcelas jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(parcelas) = 'array'),
  motivo text NOT NULL CHECK (length(btrim(motivo)) > 0),
  margem_percent numeric(7,2),
  margem_minima_percent numeric(5,2),
  fora_da_regra boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('aguardando_admin', 'aplicado', 'recusado')),
  -- Para quem conta a venda de expansão: o comercial da conta e o GP no momento do registro.
  comercial_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  gp_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  registrado_por uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  registrado_em timestamptz NOT NULL DEFAULT now(),
  decidido_por uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  decidido_em timestamptz,
  aplicado_em timestamptz,
  motivo_da_recusa text,
  CONSTRAINT project_aditivos_recusa_tem_motivo CHECK (status <> 'recusado' OR length(btrim(coalesce(motivo_da_recusa, ''))) > 0)
);

COMMENT ON TABLE public.project_aditivos IS
  'US-0064: aditivos do orçamento aceito, registrados pelo GP no projeto. Escrita só por registrar_aditivo e decidir_aditivo.';

CREATE INDEX IF NOT EXISTS project_aditivos_projeto_idx ON public.project_aditivos (project_id, registrado_em DESC);
CREATE INDEX IF NOT EXISTS project_aditivos_expansao_idx ON public.project_aditivos (tenant_id, aplicado_em) WHERE status = 'aplicado';

ALTER TABLE public.project_aditivos ENABLE ROW LEVEL SECURITY;

-- O aditivo carrega valor, custo e margem: lê quem lê o financeiro dos projetos.
DROP POLICY IF EXISTS "Ler aditivos do projeto" ON public.project_aditivos;
CREATE POLICY "Ler aditivos do projeto" ON public.project_aditivos
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));

GRANT SELECT ON public.project_aditivos TO authenticated;

-- ── 3. Funções ───────────────────────────────────────────────────────────────────────────

-- Aplica o aditivo: parcelas, valor do contrato, prazo, versão do orçamento e aviso ao comercial.
CREATE OR REPLACE FUNCTION public.aplicar_aditivo(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a public.project_aditivos%ROWTYPE;
  v_ids uuid[];
  v_n int;
  v_parte numeric(14,2);
  v_ultimo_numero int;
  v_parcela jsonb;
  v_ultima_data date;
  v_versao int;
BEGIN
  SELECT * INTO a FROM public.project_aditivos WHERE id = p_id FOR UPDATE;

  IF jsonb_array_length(a.parcelas) = 0 THEN
    -- Dentro do prazo: divide igualmente entre as parcelas ainda não recebidas; o centavo que sobra vai na última.
    SELECT array_agg(id ORDER BY installment_number) INTO v_ids
    FROM public.project_installments
    WHERE project_id = a.project_id AND status IN ('pending', 'overdue');
    v_n := coalesce(array_length(v_ids, 1), 0);
    IF v_n = 0 THEN
      RAISE EXCEPTION 'O projeto não tem parcela a receber para dividir o aditivo.' USING ERRCODE = 'PU001';
    END IF;
    v_parte := trunc(a.valor / v_n, 2);
    UPDATE public.project_installments i
       SET value = i.value + CASE WHEN i.id = v_ids[v_n] THEN a.valor - v_parte * (v_n - 1) ELSE v_parte END,
           updated_at = now()
     WHERE i.id = ANY (v_ids);
    IF EXISTS (SELECT 1 FROM public.project_installments WHERE id = ANY (v_ids) AND value < 0) THEN
      RAISE EXCEPTION 'A redução deixa parcela negativa.' USING ERRCODE = 'PU001';
    END IF;
  ELSE
    -- Com mais prazo: parcelas novas depois da última; o projeto vai até a última delas.
    SELECT coalesce(max(installment_number), 0) INTO v_ultimo_numero
    FROM public.project_installments WHERE project_id = a.project_id;
    FOR v_parcela IN SELECT * FROM jsonb_array_elements(a.parcelas) LOOP
      v_ultimo_numero := v_ultimo_numero + 1;
      INSERT INTO public.project_installments (project_id, installment_number, value, due_date, status, descricao)
      VALUES (a.project_id, v_ultimo_numero, (v_parcela->>'value')::numeric, (v_parcela->>'due_date')::date,
              'pending', 'Aditivo');
    END LOOP;
    SELECT max((e->>'due_date')::date) INTO v_ultima_data FROM jsonb_array_elements(a.parcelas) e;
    UPDATE public.projects
       SET end_date = greatest(coalesce(end_date, v_ultima_data), v_ultima_data),
           installments_count = coalesce(installments_count, 0) + jsonb_array_length(a.parcelas),
           updated_at = now()
     WHERE id = a.project_id;
  END IF;

  UPDATE public.project_financials SET total_value = coalesce(total_value, 0) + a.valor WHERE project_id = a.project_id;

  IF a.budget_id IS NOT NULL THEN
    SELECT coalesce(max(version_number), 0) + 1 INTO v_versao FROM public.budget_versions WHERE budget_id = a.budget_id;
    INSERT INTO public.budget_versions (budget_id, version_number, created_by, snapshot_data, change_summary, change_reason)
    VALUES (a.budget_id, v_versao, a.registrado_por,
            jsonb_build_object('aditivo', to_jsonb(a) - 'tenant_id'),
            'Aditivo de ' || to_char(a.valor, 'FM999G999G990D00'),
            a.motivo);
  END IF;

  UPDATE public.project_aditivos SET status = 'aplicado', aplicado_em = now() WHERE id = a.id;

  IF a.comercial_id IS NOT NULL THEN
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, reference_id)
    SELECT a.tenant_id, a.comercial_id, 'aditivo_registrado', 'comercial',
           'Aditivo no projeto ' || p.name,
           CASE WHEN a.valor > 0 THEN 'O escopo aumentou: veja a oportunidade de expansão.' ELSE 'O escopo foi reduzido.' END,
           '/projects/' || p.id, a.id
    FROM public.projects p WHERE p.id = a.project_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.aplicar_aditivo(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.registrar_aditivo(
  p_project_id uuid, p_valor numeric, p_custo numeric, p_horas numeric, p_parcelas jsonb, p_motivo text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  p public.projects%ROWTYPE;
  b public.budgets%ROWTYPE;
  v_parcelas jsonb := coalesce(p_parcelas, '[]'::jsonb);
  v_valor numeric(14,2);
  v_minima numeric(5,2);
  v_margem numeric(7,2);
  v_fora boolean;
  v_id uuid;
  v_eu uuid;
BEGIN
  SELECT * INTO p FROM public.projects WHERE id = p_project_id;
  IF p.id IS NULL
     OR NOT public.has_capability(auth.uid(), p.tenant_id, 'projeto:registrar-aditivo')
     OR NOT public.can_manage_project(auth.uid(), p.id) THEN
    RAISE EXCEPTION 'Só o GP do projeto registra o aditivo.' USING ERRCODE = 'PU001';
  END IF;

  SELECT * INTO b FROM public.budgets WHERE id = p.budget_id;
  IF b.id IS NULL OR b.status::text NOT IN ('approved', 'active') THEN
    RAISE EXCEPTION 'O aditivo vale para projeto com orçamento aceito.' USING ERRCODE = 'PU001';
  END IF;
  IF length(btrim(coalesce(p_motivo, ''))) = 0 THEN
    RAISE EXCEPTION 'Informe o motivo do aditivo.' USING ERRCODE = 'PU001';
  END IF;
  IF jsonb_typeof(v_parcelas) <> 'array' OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_parcelas) e
    WHERE (e->>'due_date') IS NULL OR coalesce((e->>'value')::numeric, 0) <= 0
  ) THEN
    RAISE EXCEPTION 'Cada parcela nova precisa de data e valor.' USING ERRCODE = 'PU001';
  END IF;

  -- Com mais prazo, o aditivo vale a soma das parcelas novas.
  v_valor := CASE WHEN jsonb_array_length(v_parcelas) > 0
                  THEN (SELECT sum((e->>'value')::numeric) FROM jsonb_array_elements(v_parcelas) e)
                  ELSE p_valor END;
  IF coalesce(v_valor, 0) = 0 THEN
    RAISE EXCEPTION 'Informe o valor do aditivo.' USING ERRCODE = 'PU001';
  END IF;

  -- Margem do aditivo, com os impostos e as despesas do orçamento, contra o mínimo vigente.
  SELECT fs.net_margin_percent INTO v_minima FROM public.financial_settings_at(p.tenant_id, current_date) fs;
  IF v_valor > 0 THEN
    v_margem := round((v_valor - coalesce(p_custo, 0) - v_valor * (coalesce(b.taxes_percent, 0) + coalesce(b.admin_expenses_percent, 0)) / 100) / v_valor * 100, 2);
  END IF;
  v_fora := v_margem IS NOT NULL AND v_minima IS NOT NULL AND v_margem < v_minima;
  v_eu := public.employee_id_for(auth.uid(), p.tenant_id);

  INSERT INTO public.project_aditivos (
    tenant_id, project_id, budget_id, valor, custo, horas, parcelas, motivo, margem_percent, margem_minima_percent,
    fora_da_regra, status, comercial_id, gp_id, registrado_por
  ) VALUES (
    p.tenant_id, p.id, b.id, v_valor, coalesce(p_custo, 0), p_horas, v_parcelas, btrim(p_motivo), v_margem, v_minima,
    v_fora, 'aguardando_admin',
    (SELECT pr.owner_id FROM public.prospects pr WHERE pr.id = coalesce(p.prospect_id, b.prospect_id)),
    p.manager_id, v_eu
  ) RETURNING id INTO v_id;

  IF v_fora THEN
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, reference_id)
    SELECT p.tenant_id, e.id, 'aditivo_fora_da_regra', 'projetos',
           'Aditivo fora da regra — ' || p.name,
           'Margem do aditivo de ' || v_margem || '% (mínimo: ' || v_minima || '%). Aprovação necessária.',
           '/projects/' || p.id, v_id
    FROM public.users_with_capability(p.tenant_id, 'aditivo:aprovar-fora-da-regra') u
    JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = p.tenant_id;
  ELSE
    PERFORM public.aplicar_aditivo(v_id);
  END IF;
  RETURN v_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.registrar_aditivo(uuid, numeric, numeric, numeric, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_aditivo(uuid, numeric, numeric, numeric, jsonb, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.decidir_aditivo(p_id uuid, p_aprovar boolean, p_motivo text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  a public.project_aditivos%ROWTYPE;
BEGIN
  SELECT * INTO a FROM public.project_aditivos WHERE id = p_id FOR UPDATE;
  IF a.id IS NULL OR NOT public.has_capability(auth.uid(), a.tenant_id, 'aditivo:aprovar-fora-da-regra') THEN
    RAISE EXCEPTION 'Só o admin aprova o aditivo fora da regra.' USING ERRCODE = 'PU001';
  END IF;
  IF a.status <> 'aguardando_admin' THEN
    RAISE EXCEPTION 'Este aditivo já foi decidido. Recarregue o projeto.' USING ERRCODE = 'PU001';
  END IF;

  UPDATE public.project_aditivos
     SET decidido_por = public.employee_id_for(auth.uid(), a.tenant_id), decidido_em = now(),
         status = CASE WHEN p_aprovar THEN status ELSE 'recusado' END,
         motivo_da_recusa = CASE WHEN p_aprovar THEN NULL ELSE btrim(p_motivo) END
   WHERE id = a.id;

  IF p_aprovar THEN
    PERFORM public.aplicar_aditivo(a.id);
  END IF;

  IF a.registrado_por IS NOT NULL THEN
    INSERT INTO public.notifications (tenant_id, recipient_id, type, category, title, message, action_url, reference_id)
    SELECT a.tenant_id, a.registrado_por, 'aditivo_decidido', 'projetos',
           CASE WHEN p_aprovar THEN 'Aditivo aprovado — ' ELSE 'Aditivo recusado — ' END || p.name,
           CASE WHEN p_aprovar THEN 'O aditivo passou a valer no projeto.' ELSE 'Motivo: ' || btrim(p_motivo) END,
           '/projects/' || p.id, a.id
    FROM public.projects p WHERE p.id = a.project_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.decidir_aditivo(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decidir_aditivo(uuid, boolean, text) TO authenticated;

-- Vendas de expansão por pessoa no período: cada aditivo aplicado conta para o comercial da conta e
-- para o GP (negativo quando reduz). Só o total por pessoa, para quem lê as métricas comerciais.
CREATE OR REPLACE FUNCTION public.vendas_de_expansao(p_tenant_id uuid, p_de date, p_ate date)
RETURNS TABLE (employee_id uuid, papel text, aditivos bigint, valor numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.employee_id, x.papel, count(*), sum(x.valor)
  FROM (
    SELECT a.comercial_id AS employee_id, 'comercial'::text AS papel, a.valor
    FROM public.project_aditivos a
    WHERE a.tenant_id = p_tenant_id AND a.status = 'aplicado' AND a.comercial_id IS NOT NULL
      AND (a.aplicado_em AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_de AND p_ate
    UNION ALL
    SELECT a.gp_id, 'gp', a.valor
    FROM public.project_aditivos a
    WHERE a.tenant_id = p_tenant_id AND a.status = 'aplicado' AND a.gp_id IS NOT NULL
      AND (a.aplicado_em AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN p_de AND p_ate
  ) x
  WHERE public.has_capability(auth.uid(), p_tenant_id, 'prospeccao:ler')
  GROUP BY x.employee_id, x.papel;
$$;

REVOKE EXECUTE ON FUNCTION public.vendas_de_expansao(uuid, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vendas_de_expansao(uuid, date, date) TO authenticated;
