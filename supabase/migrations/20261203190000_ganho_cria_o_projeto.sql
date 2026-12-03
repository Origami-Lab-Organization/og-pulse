-- US-0093 (03/12/2026) — o Ganho cria o projeto, com o CNPJ de faturamento e tudo herdado do
-- orçamento aceito. Desenho: ADR-0060.
--
-- Decisões do Victor Couto (03/12/2026): o Ganho aceita o orçamento, marca o Ganho e cria o projeto
-- em Planejamento num passo só, com o GP escolhido; o comercial confirma o valor, as parcelas (datas
-- de vencimento e de emissão da NF) e o CNPJ de faturamento, que vem com o da matriz; sem confirmação
-- fica a pendência no sino e a primeira NF não sai; o financeiro herdado fica travado (muda por
-- aditivo); as datas das parcelas mudam pelo GP ou pelo financeiro, com registro de quem e quando; o
-- GP edita os papéis em qualquer fase; o chat (MCP) usa a mesma função.
--
-- O QUE MUDA (só expande: nada do que o front em produção lê ou grava sai)
--   1. Colunas: `projects.nasceu_do_ganho` (a origem; a trava só vale para ele), `forma_de_receita`
--      (a forma do orçamento, que dá o tipo), `cnpj_de_faturamento` e quem o confirmou e quando;
--      `project_installments.datas_alteradas_por/_em`; `project_costs.herdado_do_orcamento`;
--      `project_commissions.herdada_do_orcamento`.
--   2. Tabelas do contrato herdado, só leitura pela API (sem policy de escrita; quem grava é a
--      função do Ganho): `project_contrato` (ao bater o teto, comissão por indicação) e
--      `project_tarifas_da_hora` (tarifa, piso e teto por cargo). Leitura com `financeiro:ler`.
--   3. `parcelas_do_ganho(orçamento)`: as parcelas que o Ganho grava (valor do orçamento, datas
--      sugeridas). A tela e o chat mostram estas, e a função do Ganho grava estas.
--   4. `gestores_de_projeto(tenant)`: quem pode ser o GP (ativo, com `projeto:editar`).
--   5. `criar_projeto_do_ganho(...)` (SECURITY DEFINER, ADR-0021/ADR-0060): cria o projeto do Ganho
--      com tudo do orçamento aceito — parcelas, valor do contrato, papéis com as horas, tarifas,
--      custos com a categoria, comissões, stakeholders e o CNPJ — ou nada. Confere o tenant e a
--      capacidade do Ganho (`prospeccao:editar`): o comercial grava o financeiro SÓ deste projeto.
--   6. `registrar_ganho_com_projeto(...)` (invoker): o passo único da tela e do chat. O Ganho vai
--      como a pessoa (`mark_prospect_won`, para os gatilhos da US-0091/US-0092, que só valem para
--      `authenticated`, continuarem valendo) e o projeto pela função definer, na mesma transação.
--   7. Trava do financeiro herdado: gatilhos recusam com PU001 a escrita da pessoa (papel
--      `authenticated`, como as travas da US-0091/0092) no projeto que nasceu do Ganho: valor do
--      contrato; valor e quantidade das parcelas; forma de receita, modelo, taxa de sucesso, parcelas
--      e contínuo do projeto; planejado dos custos herdados; comissões herdadas. Passam: as funções
--      do banco (o aditivo, `aplicar_aditivo`, é definer), as datas das parcelas, a baixa (NF
--      emitida, recebida), os custos e comissões novos e os papéis (equipe).
--   8. Datas da parcela: mudar vencimento ou emissão da NF grava quem e quando.
--   9. NF sem CNPJ: a parcela do projeto do Ganho não vira NF emitida (nem recebida) sem o CNPJ de
--      faturamento confirmado. `informar_cnpj_de_faturamento(...)` confirma (GP, financeiro ou
--      comercial).
--  10. Conciliação com o Conta Azul (recriada da versão de PRODUÇÃO, 20261125124000): o projeto com
--      CNPJ de faturamento confirmado casa só por ele; sem, pelos CNPJs do cliente, como antes.
--
-- Compatibilidade com o front em produção na janela do deploy (ADR-0026): `mark_prospect_won` não
-- muda, e o "Criar projeto do ganho" antigo (inserts do front) cria projeto com `nasceu_do_ganho =
-- false`, sem trava — nada do que ele faz é recusado por esta migration.
--
-- Rollback: supabase/rollback/20261203190000_ganho_cria_o_projeto_rollback.sql
-- Ensaio:   supabase/tests/us-0093-ganho-cria-o-projeto.sql

-- 1. Colunas -----------------------------------------------------------------------------------------

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS nasceu_do_ganho boolean NOT NULL DEFAULT false;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS forma_de_receita text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS cnpj_de_faturamento text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS cnpj_de_faturamento_confirmado_em timestamptz;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS cnpj_de_faturamento_confirmado_por uuid
  REFERENCES public.employees(id) ON DELETE SET NULL;

ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_forma_de_receita_valida;
ALTER TABLE public.projects ADD CONSTRAINT projects_forma_de_receita_valida CHECK (
  forma_de_receita IS NULL
  OR forma_de_receita IN ('fixed_scope', 'recurring', 'success_fee', 'no_revenue', 'hourly', 'indication'));
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_cnpj_de_faturamento_valido;
ALTER TABLE public.projects ADD CONSTRAINT projects_cnpj_de_faturamento_valido CHECK (
  cnpj_de_faturamento IS NULL OR cnpj_de_faturamento ~ '^[0-9]{14}$');

-- `projects` dá SELECT por coluna desde a US-0087 (ADR-0059): coluna nova nasce com o GRANT.
GRANT SELECT (nasceu_do_ganho, forma_de_receita, cnpj_de_faturamento, cnpj_de_faturamento_confirmado_em,
              cnpj_de_faturamento_confirmado_por) ON public.projects TO authenticated;

COMMENT ON COLUMN public.projects.nasceu_do_ganho IS
  'US-0093: criado pela função do Ganho (criar_projeto_do_ganho). Só estes têm o financeiro herdado travado.';
COMMENT ON COLUMN public.projects.cnpj_de_faturamento IS
  'US-0093: CNPJ (14 dígitos) para o qual se fatura. Sem confirmado_em, é a pendência do sino e a NF não sai.';

ALTER TABLE public.project_installments ADD COLUMN IF NOT EXISTS datas_alteradas_por uuid
  REFERENCES public.employees(id) ON DELETE SET NULL;
ALTER TABLE public.project_installments ADD COLUMN IF NOT EXISTS datas_alteradas_em timestamptz;
ALTER TABLE public.project_costs ADD COLUMN IF NOT EXISTS herdado_do_orcamento boolean NOT NULL DEFAULT false;
ALTER TABLE public.project_commissions ADD COLUMN IF NOT EXISTS herdada_do_orcamento boolean NOT NULL DEFAULT false;

-- 2. O contrato herdado ------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.project_contrato (
  project_id uuid PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
  forma_de_receita text,
  ao_bater_o_teto text CHECK (ao_bater_o_teto IS NULL OR ao_bater_o_teto IN ('bloquear', 'lancar_sem_faturar', 'lancar_cobrando')),
  empresa_atendida_id uuid REFERENCES public.prospect_companies(id) ON DELETE SET NULL,
  valor_do_pleito numeric,
  percentual_do_parceiro numeric,
  percentual_da_origami numeric,
  herdado_em timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.project_tarifas_da_hora (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  budget_role_id uuid REFERENCES public.budget_roles(id) ON DELETE SET NULL,
  cargo text NOT NULL,
  senioridade text,
  tarifa numeric,
  piso_horas_mes numeric,
  teto_horas_mes numeric
);
CREATE INDEX IF NOT EXISTS project_tarifas_da_hora_project_idx ON public.project_tarifas_da_hora (project_id);

ALTER TABLE public.project_contrato ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_tarifas_da_hora ENABLE ROW LEVEL SECURITY;

-- Leitura com financeiro:ler (o predicado de project_aditivos). Escrita: nenhuma policy — só a
-- função do Ganho grava, e o contrato muda por aditivo.
DROP POLICY IF EXISTS "Ler o contrato herdado" ON public.project_contrato;
CREATE POLICY "Ler o contrato herdado" ON public.project_contrato
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));
DROP POLICY IF EXISTS "Ler as tarifas herdadas" ON public.project_tarifas_da_hora;
CREATE POLICY "Ler as tarifas herdadas" ON public.project_tarifas_da_hora
  FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'financeiro:ler'));

REVOKE ALL ON public.project_contrato, public.project_tarifas_da_hora FROM anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.project_contrato, public.project_tarifas_da_hora FROM authenticated;
GRANT SELECT ON public.project_contrato, public.project_tarifas_da_hora TO authenticated;

-- 3. CNPJ ---------------------------------------------------------------------------------------------

-- Dígitos verificadores do CNPJ (a mesma conta de `validateCNPJ`, src/lib/masks.ts).
CREATE OR REPLACE FUNCTION public.cnpj_valido(p_cnpj text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v text := regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g');
  v_pesos1 integer[] := ARRAY[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  v_pesos2 integer[] := ARRAY[6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  v_soma integer := 0;
  v_dv1 integer;
  v_dv2 integer;
BEGIN
  IF length(v) <> 14 OR v ~ '^(\d)\1{13}$' THEN
    RETURN false;
  END IF;
  FOR i IN 1 .. 12 LOOP
    v_soma := v_soma + substr(v, i, 1)::integer * v_pesos1[i];
  END LOOP;
  v_dv1 := CASE WHEN v_soma % 11 < 2 THEN 0 ELSE 11 - v_soma % 11 END;
  v_soma := 0;
  FOR i IN 1 .. 13 LOOP
    v_soma := v_soma + substr(v, i, 1)::integer * v_pesos2[i];
  END LOOP;
  v_dv2 := CASE WHEN v_soma % 11 < 2 THEN 0 ELSE 11 - v_soma % 11 END;
  RETURN v_dv1 = substr(v, 13, 1)::integer AND v_dv2 = substr(v, 14, 1)::integer;
END;
$$;

-- 4. As parcelas do Ganho -----------------------------------------------------------------------------

-- Quantas parcelas o orçamento vende, pela forma de receita:
--   escopo fechado (e os orçamentos de antes da forma): as do orçamento; sem elas, uma por mês da
--     duração (como o diálogo antigo);
--   recorrente: uma por mês da duração; indicação: uma;
--   por hora, taxa de sucesso e sem receita: nenhuma fixa (o valor depende do que acontecer).
CREATE OR REPLACE FUNCTION public.quantas_parcelas_do_ganho(p_forma text, p_parcelas integer, p_duracao integer, p_total numeric)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN coalesce(p_total, 0) <= 0 THEN 0
    WHEN p_forma IS NULL OR p_forma = 'fixed_scope' THEN greatest(coalesce(p_parcelas, p_duracao, 1), 1)
    WHEN p_forma = 'recurring' THEN greatest(coalesce(p_duracao, 1), 1)
    WHEN p_forma = 'indication' THEN 1
    ELSE 0
  END
$$;

-- As parcelas que o Ganho grava: o valor do orçamento em partes iguais, truncadas no centavo
-- (ADR-0011), com a diferença na última, para a soma ser o valor do contrato. Datas sugeridas: a
-- emissão da NF no mês de cada parcela, a partir do início do projeto, e o vencimento no dia 10 do mês
-- seguinte. A pessoa confirma ou muda as datas; o valor não se digita.
-- Invoker: a tela e o chat leem pela RLS do orçamento; a função do Ganho (definer) lê sem ela.
CREATE OR REPLACE FUNCTION public.parcelas_do_ganho(p_budget_id uuid)
RETURNS TABLE (numero integer, valor numeric, vencimento date, emissao date)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE;
  v_n integer;
  v_parte numeric;
  v_inicio date;
BEGIN
  SELECT b.* INTO v_orcamento FROM public.budgets b WHERE b.id = p_budget_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;
  v_n := public.quantas_parcelas_do_ganho(v_orcamento.billing_type, v_orcamento.parcelas,
                                          v_orcamento.duration_months, v_orcamento.final_total);
  IF v_n = 0 THEN
    RETURN;
  END IF;
  v_parte := trunc(v_orcamento.final_total / v_n, 2);
  v_inicio := coalesce(v_orcamento.project_start_date, v_orcamento.start_date);
  RETURN QUERY
  SELECT g.i,
         CASE WHEN g.i = v_n THEN v_orcamento.final_total - v_parte * (v_n - 1) ELSE v_parte END,
         (date_trunc('month', v_inicio + make_interval(months => g.i)) + interval '9 days')::date,
         (v_inicio + make_interval(months => g.i - 1))::date
    FROM generate_series(1, v_n) AS g(i);
END;
$$;

-- 5. Quem pode ser o GP --------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.gestores_de_projeto(p_tenant_id uuid)
RETURNS TABLE (id uuid, nome text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_tenant_access(p_tenant_id);
  IF NOT (public.has_capability(auth.uid(), p_tenant_id, 'prospeccao:editar')
          OR public.has_capability(auth.uid(), p_tenant_id, 'projeto:editar')) THEN
    RAISE EXCEPTION 'Escolher o GP é de quem registra o Ganho ou gere projetos.' USING ERRCODE = 'PU001';
  END IF;
  RETURN QUERY
  SELECT e.id, e.nome
    FROM public.employees e
   WHERE e.tenant_id = p_tenant_id
     AND e.status = 'ativo'
     AND e.auth_id IS NOT NULL
     AND public.has_capability(e.auth_id, p_tenant_id, 'projeto:editar')
   ORDER BY e.nome;
END;
$$;

-- 6. O projeto do Ganho -------------------------------------------------------------------------------
-- Os auxiliares `_ganho_*` só rodam dentro de `criar_projeto_do_ganho` (dono da migration): sem
-- EXECUTE para anon e authenticated.

-- O CNPJ de faturamento: o informado (conferido) ou o da matriz do cliente.
CREATE OR REPLACE FUNCTION public._ganho_cnpj(p_cnpj text, p_cliente uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_cnpj text := nullif(regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g'), '');
BEGIN
  IF v_cnpj IS NULL THEN
    SELECT nullif(regexp_replace(coalesce(c.cnpj, ''), '\D', '', 'g'), '') INTO v_cnpj
      FROM public.clients c WHERE c.id = p_cliente;
    RETURN CASE WHEN public.cnpj_valido(v_cnpj) THEN v_cnpj END;
  END IF;
  IF NOT public.cnpj_valido(v_cnpj) THEN
    RAISE EXCEPTION 'CNPJ de faturamento inválido: confira os dígitos.' USING ERRCODE = 'PU001';
  END IF;
  RETURN v_cnpj;
END;
$$;

-- As datas confirmadas: uma por parcela do orçamento, com a emissão da NF até o vencimento.
CREATE OR REPLACE FUNCTION public._ganho_confere_parcelas(p_budget_id uuid, p_parcelas jsonb)
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_esperadas integer := (SELECT count(*) FROM public.parcelas_do_ganho(p_budget_id));
  v_dadas jsonb := coalesce(p_parcelas, '[]'::jsonb);
BEGIN
  IF jsonb_typeof(v_dadas) <> 'array' OR jsonb_array_length(v_dadas) <> v_esperadas THEN
    RAISE EXCEPTION 'Confirme as % parcelas do orçamento, com as datas de vencimento e de emissão da NF.', v_esperadas
      USING ERRCODE = 'PU001';
  END IF;
  BEGIN
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_dadas) e
       WHERE nullif(e->>'vencimento', '') IS NULL OR nullif(e->>'emissao', '') IS NULL
          OR (e->>'emissao')::date > (e->>'vencimento')::date
    ) THEN
      RAISE EXCEPTION 'Cada parcela precisa da data de vencimento e da data de emissão da NF, com a emissão até o vencimento.'
        USING ERRCODE = 'PU001';
    END IF;
  EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
    RAISE EXCEPTION 'Confira as datas das parcelas.' USING ERRCODE = 'PU001';
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public._ganho_cria_parcelas(p_projeto uuid, p_budget_id uuid, p_parcelas jsonb)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.project_installments (project_id, installment_number, value, due_date, invoice_date, status, descricao)
  SELECT p_projeto, x.numero, x.valor, (d.e->>'vencimento')::date, (d.e->>'emissao')::date, 'pending', ''
    FROM public.parcelas_do_ganho(p_budget_id) x
    JOIN jsonb_array_elements(p_parcelas) WITH ORDINALITY AS d(e, n) ON d.n = x.numero;
$$;

-- Os papéis com as horas por mês (o GP edita depois) e as tarifas da hora (travadas).
CREATE OR REPLACE FUNCTION public._ganho_cria_papeis(p_projeto uuid, p_tenant uuid, p_budget_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  INSERT INTO public.project_members (project_id, employee_id, role, seniority, hourly_rate, hours_per_month, budget_role_id)
  SELECT p_projeto, NULL, r.role_name, r.seniority, r.hourly_rate, 0, r.id
    FROM public.budget_roles r WHERE r.budget_id = p_budget_id
   ORDER BY r.created_at, r.id;

  INSERT INTO public.project_member_months (project_member_id, month_number, hours)
  SELECT m.id, rm.month_number, rm.hours
    FROM public.project_members m
    JOIN public.budget_role_months rm ON rm.budget_role_id = m.budget_role_id
   WHERE m.project_id = p_projeto;

  INSERT INTO public.project_tarifas_da_hora (project_id, tenant_id, budget_role_id, cargo, senioridade, tarifa, piso_horas_mes, teto_horas_mes)
  SELECT p_projeto, p_tenant, r.id, r.role_name, r.seniority, r.tarifa, r.piso_horas_mes, r.teto_horas_mes
    FROM public.budget_roles r
   WHERE r.budget_id = p_budget_id
     AND (r.tarifa IS NOT NULL OR r.piso_horas_mes IS NOT NULL OR r.teto_horas_mes IS NOT NULL);
$$;

-- Os custos com a categoria do orçamento: fornecedores e assinaturas por mês da duração; materiais,
-- viagem e outros avulsos (US-0063).
CREATE OR REPLACE FUNCTION public._ganho_cria_custos(p_projeto uuid, p_budget_id uuid, p_duracao integer)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  WITH novos AS (
    INSERT INTO public.project_costs (project_id, category, is_recurring, description, notes, monthly_amount, monthly_amount_brl,
                                      start_month, end_month, original_currency, exchange_rate, planned_amount, planned_amount_brl,
                                      budget_supplier_id, herdado_do_orcamento)
    SELECT p_projeto, 'supplier', true, s.name, s.description, s.monthly_value, s.monthly_value, 1, p_duracao, 'BRL', 1,
           s.monthly_value * p_duracao, s.monthly_value * p_duracao, s.id, true
      FROM public.budget_suppliers s WHERE s.budget_id = p_budget_id
    UNION ALL
    SELECT p_projeto, 'subscription', true, a.name, a.description, a.monthly_value, a.monthly_value, 1, p_duracao, 'BRL', 1,
           a.monthly_value * p_duracao, a.monthly_value * p_duracao, NULL, true
      FROM public.budget_subscriptions a WHERE a.budget_id = p_budget_id AND a.is_recurring
    RETURNING id, monthly_amount
  )
  INSERT INTO public.project_cost_months (cost_id, month_number, planned_value)
  SELECT n.id, g.m, n.monthly_amount FROM novos n, generate_series(1, p_duracao) AS g(m);

  INSERT INTO public.project_costs (project_id, category, is_recurring, description, planned_amount, planned_amount_brl,
                                    month_number, original_currency, exchange_rate, herdado_do_orcamento)
  SELECT p_projeto,
         CASE m.categoria WHEN 'viagem' THEN 'travel' WHEN 'outros' THEN 'other' ELSE 'material' END,
         false, m.description, m.value, m.value, 1, 'BRL', 1, true
    FROM public.budget_materials m WHERE m.budget_id = p_budget_id
  UNION ALL
  SELECT p_projeto, 'subscription', false, a.name, a.monthly_value, a.monthly_value, 1, 'BRL', 1, true
    FROM public.budget_subscriptions a WHERE a.budget_id = p_budget_id AND NOT a.is_recurring;
$$;

-- As comissões: a do percentual de comissão do orçamento (como a aba Comissões gerava) e as pagas
-- por beneficiário (US-0063), divididas pelas parcelas na proporção do valor de cada uma; sem
-- parcela fixa, uma linha com o total.
CREATE OR REPLACE FUNCTION public._ganho_cria_comissoes(p_projeto uuid, p_budget_id uuid)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  WITH orc AS (
    SELECT b.final_total, b.total_with_fees, b.commission_percent FROM public.budgets b WHERE b.id = p_budget_id
  ), parcelas AS (
    SELECT i.id, i.value, sum(i.value) OVER () AS total, count(*) OVER () AS qtd
      FROM public.project_installments i WHERE i.project_id = p_projeto
  ), pagas AS (
    SELECT c.percentual,
           CASE c.forma WHEN 'valor' THEN c.valor ELSE trunc(o.final_total * c.percentual / 100, 2) END AS valor_total,
           CASE c.beneficiario WHEN 'parceiro' THEN pc.name ELSE e.nome END AS quem
      FROM public.budget_comissoes c
      CROSS JOIN orc o
      LEFT JOIN public.prospect_companies pc ON pc.id = c.empresa_id
      LEFT JOIN public.employees e ON e.id = c.employee_id
     WHERE c.budget_id = p_budget_id
  )
  INSERT INTO public.project_commissions (project_id, installment_id, planned_value, commission_percent, paid_to, notes,
                                          approval_status, herdada_do_orcamento)
  SELECT p_projeto, p.id, trunc(o.commission_percent / 100 * o.total_with_fees / p.qtd, 2), o.commission_percent,
         NULL, NULL, 'approved', true
    FROM orc o JOIN parcelas p ON true
   WHERE coalesce(o.commission_percent, 0) > 0
  UNION ALL
  SELECT p_projeto, p.id, trunc(g.valor_total * p.value / nullif(p.total, 0), 2), coalesce(g.percentual, 0),
         g.quem, 'Comissão do orçamento', 'approved', true
    FROM pagas g JOIN parcelas p ON true
  UNION ALL
  SELECT p_projeto, NULL, g.valor_total, coalesce(g.percentual, 0), g.quem, 'Comissão do orçamento', 'approved', true
    FROM pagas g
   WHERE NOT EXISTS (SELECT 1 FROM parcelas);
$$;

-- Os contatos da Oportunidade como stakeholders (ADR-0037): a ficha na conta do cliente, se ainda
-- não existe (nome + e-mail), e a leitura no projeto.
CREATE OR REPLACE FUNCTION public._ganho_cria_stakeholders(p_projeto uuid, p_prospect uuid, p_cliente uuid)
RETURNS void
LANGUAGE sql
SET search_path = ''
AS $$
  WITH contatos AS (
    SELECT DISTINCT ON (c.id) c.name, c.email, c.phone, c.role AS cargo, pc.name AS organizacao,
           CASE oc.role WHEN 'decisor' THEN 'decision_maker' WHEN 'campeao' THEN 'sponsor'
                        WHEN 'influenciador' THEN 'interested' WHEN 'usuario' THEN 'user' ELSE 'other' END AS papel
      FROM public.prospect_opportunity_contacts oc
      JOIN public.prospect_contacts c ON c.id = oc.contact_id
      LEFT JOIN public.prospect_companies pc ON pc.id = c.company_id
     WHERE oc.prospect_id = p_prospect
  ), na_conta AS (
    INSERT INTO public.project_stakeholders (project_id, client_id, name, role, organization, email, phone, job_title)
    SELECT NULL, p_cliente, k.name, k.papel, k.organizacao, k.email, k.phone, k.cargo
      FROM contatos k
     WHERE NOT EXISTS (
       SELECT 1 FROM public.project_stakeholders s
        WHERE s.project_id IS NULL AND s.client_id = p_cliente
          AND lower(s.name) = lower(k.name) AND lower(coalesce(s.email, '')) = lower(coalesce(k.email, ''))
     )
    RETURNING 1
  )
  INSERT INTO public.project_stakeholders (project_id, client_id, name, role, organization, email, phone, job_title)
  SELECT p_projeto, p_cliente, k.name, k.papel, k.organizacao, k.email, k.phone, k.cargo FROM contatos k;
$$;

-- O GP: pessoa ativa do tenant que gere projetos.
CREATE OR REPLACE FUNCTION public._ganho_confere_gp(p_tenant uuid, p_gp uuid)
RETURNS void
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
  IF p_gp IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.employees e
     WHERE e.id = p_gp AND e.tenant_id = p_tenant AND e.status = 'ativo' AND e.auth_id IS NOT NULL
       AND public.has_capability(e.auth_id, p_tenant, 'projeto:editar')
  ) THEN
    RAISE EXCEPTION 'Escolha o GP do projeto entre as pessoas que gerem projetos.' USING ERRCODE = 'PU001';
  END IF;
END;
$$;

-- O projeto em Planejamento, com o valor do contrato e o contrato herdado.
CREATE OR REPLACE FUNCTION public._ganho_insere_projeto(
  p_prospect public.prospects, p_orcamento public.budgets, p_cliente uuid, p_gp uuid,
  p_cnpj text, p_confirmado boolean, p_parcelas jsonb)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_inicio date := coalesce(p_orcamento.project_start_date, p_orcamento.start_date);
  v_duracao integer := greatest(coalesce(p_orcamento.duration_months, 1), 1);
  v_fim date := (v_inicio + make_interval(months => v_duracao))::date;
  v_servico uuid := coalesce(p_orcamento.service_id, p_prospect.service_id);
  v_modelo uuid;
  v_primeira jsonb := coalesce(p_parcelas, '[]'::jsonb)->0;
  v_projeto uuid;
BEGIN
  -- O modelo só vai se for do serviço (senão o gatilho do projeto recusaria o Ganho inteiro).
  SELECT m.id INTO v_modelo FROM public.service_revenue_models m
   WHERE m.id = p_orcamento.revenue_model_id AND m.service_id = v_servico AND m.tenant_id = p_prospect.tenant_id;

  INSERT INTO public.projects (
    tenant_id, client_id, manager_id, budget_id, name, start_date, end_date, payment_method, installments_count,
    first_invoice_date, due_day, status, duration_months, is_continuous, renewal_date, service_line,
    service_revenue_model_id, success_fee_percent, is_billable, prospect_id, nasceu_do_ganho, forma_de_receita,
    cnpj_de_faturamento, cnpj_de_faturamento_confirmado_em, cnpj_de_faturamento_confirmado_por)
  VALUES (
    p_prospect.tenant_id, p_cliente, p_gp, p_orcamento.id, p_orcamento.title, v_inicio, v_fim, 'mensal',
    greatest(jsonb_array_length(coalesce(p_parcelas, '[]'::jsonb)), 1),
    coalesce((v_primeira->>'emissao')::date, v_inicio),
    coalesce(extract(day FROM (v_primeira->>'vencimento')::date)::integer, 10),
    'planning', v_duracao, coalesce(p_orcamento.billing_type = 'recurring', false),
    CASE WHEN p_orcamento.billing_type = 'recurring' THEN v_fim END,
    v_servico::text, v_modelo, p_orcamento.success_fee_percent, true, p_prospect.id, true, p_orcamento.billing_type,
    p_cnpj, CASE WHEN p_confirmado THEN now() END,
    CASE WHEN p_confirmado THEN public.prospect_employee_da_sessao(p_prospect.tenant_id) END)
  RETURNING id INTO v_projeto;

  INSERT INTO public.project_financials (project_id, total_value)
  VALUES (v_projeto, p_orcamento.final_total)
  ON CONFLICT (project_id) DO UPDATE SET total_value = EXCLUDED.total_value;

  INSERT INTO public.project_contrato (project_id, tenant_id, budget_id, forma_de_receita, ao_bater_o_teto,
                                       empresa_atendida_id, valor_do_pleito, percentual_do_parceiro, percentual_da_origami)
  VALUES (v_projeto, p_prospect.tenant_id, p_orcamento.id, p_orcamento.billing_type, p_orcamento.ao_bater_o_teto,
          p_orcamento.empresa_atendida_id, p_orcamento.valor_do_pleito, p_orcamento.percentual_do_parceiro,
          p_orcamento.percentual_da_origami);
  RETURN v_projeto;
END;
$$;

-- A Oportunidade em Ganho, com o orçamento aceito e sem projeto ainda: tudo o que a criação exige.
CREATE OR REPLACE FUNCTION public._ganho_confere_oportunidade(p_prospect public.prospects)
RETURNS public.budgets
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE;
BEGIN
  IF p_prospect.stage IS DISTINCT FROM 'ganho' THEN
    RAISE EXCEPTION 'Registre o Ganho da Oportunidade antes de criar o projeto.' USING ERRCODE = 'PU001';
  END IF;
  SELECT b.* INTO v_orcamento FROM public.budgets b
   WHERE b.prospect_id = p_prospect.id AND b.status = 'approved' AND NOT coalesce(b.is_template, false)
   ORDER BY b.respondido_em DESC NULLS LAST, b.updated_at DESC
   LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este Ganho não tem orçamento aceito: crie o projeto pela ficha da Oportunidade.' USING ERRCODE = 'PU001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.projects p WHERE p.prospect_id = p_prospect.id) THEN
    RAISE EXCEPTION 'O projeto deste Ganho já existe.' USING ERRCODE = 'PU001';
  END IF;
  RETURN v_orcamento;
END;
$$;

-- SECURITY DEFINER (ADR-0060): o comercial (`prospeccao:editar`) grava o projeto e o financeiro
-- dele sem `projeto:editar` nem `financeiro:editar` — só o projeto que nasce deste Ganho. Guarda de
-- tenant em ponto único (ADR-0021); qualquer falha desfaz tudo (é um comando só).
CREATE OR REPLACE FUNCTION public.criar_projeto_do_ganho(
  p_prospect_id uuid,
  p_gp_id uuid,
  p_parcelas jsonb DEFAULT '[]'::jsonb,
  p_cnpj text DEFAULT NULL,
  p_cnpj_confirmado boolean DEFAULT false)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prospect public.prospects%ROWTYPE;
  v_orcamento public.budgets%ROWTYPE;
  v_cliente uuid;
  v_cnpj text;
  v_projeto uuid;
BEGIN
  SELECT p.* INTO v_prospect FROM public.prospects p WHERE p.id = p_prospect_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Oportunidade não encontrada.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(v_prospect.tenant_id);
  IF NOT public.has_capability(auth.uid(), v_prospect.tenant_id, 'prospeccao:editar') THEN
    RAISE EXCEPTION 'Registrar o Ganho e criar o projeto é de quem edita a Prospecção.' USING ERRCODE = 'PU001';
  END IF;
  v_orcamento := public._ganho_confere_oportunidade(v_prospect);
  PERFORM public._ganho_confere_gp(v_prospect.tenant_id, p_gp_id);
  PERFORM public._ganho_confere_parcelas(v_orcamento.id, p_parcelas);

  v_cliente := coalesce(v_orcamento.client_id,
                        (SELECT pc.client_id FROM public.prospect_companies pc WHERE pc.id = v_prospect.company_id));
  IF v_cliente IS NULL THEN
    RAISE EXCEPTION 'A Oportunidade precisa de uma empresa para o projeto ter cliente.' USING ERRCODE = 'PU001';
  END IF;
  v_cnpj := public._ganho_cnpj(p_cnpj, v_cliente);

  v_projeto := public._ganho_insere_projeto(v_prospect, v_orcamento, v_cliente, p_gp_id, v_cnpj,
                                            coalesce(p_cnpj_confirmado, false) AND v_cnpj IS NOT NULL, p_parcelas);
  PERFORM public._ganho_cria_parcelas(v_projeto, v_orcamento.id, p_parcelas);
  PERFORM public._ganho_cria_papeis(v_projeto, v_prospect.tenant_id, v_orcamento.id);
  PERFORM public._ganho_cria_custos(v_projeto, v_orcamento.id, greatest(coalesce(v_orcamento.duration_months, 1), 1));
  PERFORM public._ganho_cria_comissoes(v_projeto, v_orcamento.id);
  PERFORM public._ganho_cria_stakeholders(v_projeto, v_prospect.id, v_cliente);
  RETURN v_projeto;
END;
$$;

-- O passo único da tela e do chat: o Ganho (como a pessoa) e o projeto (definer), numa transação.
CREATE OR REPLACE FUNCTION public.registrar_ganho_com_projeto(
  p_prospect_id uuid,
  p_won_on date,
  p_gp_id uuid,
  p_parcelas jsonb DEFAULT '[]'::jsonb,
  p_budget_id uuid DEFAULT NULL,
  p_cnpj text DEFAULT NULL,
  p_cnpj_confirmado boolean DEFAULT false,
  p_service_id uuid DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  -- US-0091: quem ainda não tem serviço recebe o escolhido antes do Ganho (o banco exige).
  IF p_service_id IS NOT NULL THEN
    UPDATE public.prospects SET service_id = p_service_id WHERE id = p_prospect_id AND service_id IS NULL;
  END IF;
  PERFORM public.mark_prospect_won(p_prospect_id, p_won_on, NULL, p_budget_id);
  RETURN public.criar_projeto_do_ganho(p_prospect_id, p_gp_id, p_parcelas, p_cnpj, p_cnpj_confirmado);
END;
$$;

-- 7. Trava do financeiro herdado ----------------------------------------------------------------------
-- Só a escrita da pessoa pela API (`authenticated`/`anon`), como as travas da US-0091 e da US-0092;
-- as funções do banco (definer: o aditivo, o Ganho, a conciliação) e a cascata da exclusão passam.

-- Os gatilhos rodam como a pessoa: a consulta da origem é definer (a pessoa sem leitura do projeto
-- também esbarra na trava) e fica com authenticated, porque é chamada de dentro dos gatilhos. Só diz
-- se um uuid de projeto nasceu do Ganho.
CREATE OR REPLACE FUNCTION public.projeto_nasceu_do_ganho(p_projeto uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT p.nasceu_do_ganho FROM public.projects p WHERE p.id = p_projeto), false)
$$;

CREATE OR REPLACE FUNCTION public.travar_projeto_do_ganho()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.nasceu_do_ganho IS DISTINCT FROM OLD.nasceu_do_ganho
     OR NEW.forma_de_receita IS DISTINCT FROM OLD.forma_de_receita
     OR NEW.service_revenue_model_id IS DISTINCT FROM OLD.service_revenue_model_id
     OR NEW.success_fee_percent IS DISTINCT FROM OLD.success_fee_percent
     OR NEW.installments_count IS DISTINCT FROM OLD.installments_count
     OR NEW.is_continuous IS DISTINCT FROM OLD.is_continuous
     OR NEW.budget_id IS DISTINCT FROM OLD.budget_id THEN
    RAISE EXCEPTION 'A forma de receita e as condições do projeto que nasceu do Ganho mudam só por aditivo.'
      USING ERRCODE = 'PU001';
  END IF;
  IF NEW.cnpj_de_faturamento IS DISTINCT FROM OLD.cnpj_de_faturamento
     OR NEW.cnpj_de_faturamento_confirmado_em IS DISTINCT FROM OLD.cnpj_de_faturamento_confirmado_em
     OR NEW.cnpj_de_faturamento_confirmado_por IS DISTINCT FROM OLD.cnpj_de_faturamento_confirmado_por THEN
    RAISE EXCEPTION 'Informe o CNPJ de faturamento pela ação do projeto.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_projects_trava_do_ganho ON public.projects;
CREATE TRIGGER trg_projects_trava_do_ganho
  BEFORE UPDATE ON public.projects
  FOR EACH ROW
  WHEN ((OLD.nasceu_do_ganho OR NEW.nasceu_do_ganho) AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_projeto_do_ganho();

CREATE OR REPLACE FUNCTION public.travar_valor_do_contrato_do_ganho()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF public.projeto_nasceu_do_ganho(OLD.project_id) THEN
    RAISE EXCEPTION 'O valor do contrato do projeto que nasceu do Ganho muda só por aditivo.' USING ERRCODE = 'PU001';
  END IF;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_financials_trava_do_ganho ON public.project_financials;
CREATE TRIGGER trg_project_financials_trava_do_ganho
  BEFORE UPDATE OF total_value ON public.project_financials
  FOR EACH ROW
  WHEN (NEW.total_value IS DISTINCT FROM OLD.total_value AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_valor_do_contrato_do_ganho();
DROP TRIGGER IF EXISTS trg_project_financials_trava_do_ganho_ao_apagar ON public.project_financials;
CREATE TRIGGER trg_project_financials_trava_do_ganho_ao_apagar
  BEFORE DELETE ON public.project_financials
  FOR EACH ROW
  WHEN (CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_valor_do_contrato_do_ganho();

-- Parcelas: criar, apagar e mudar o valor, só por aditivo. Datas, NF e recebimento passam.
CREATE OR REPLACE FUNCTION public.travar_parcelas_do_ganho()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_projeto uuid := CASE TG_OP WHEN 'INSERT' THEN NEW.project_id ELSE OLD.project_id END;
BEGIN
  IF public.projeto_nasceu_do_ganho(v_projeto)
     OR (TG_OP = 'UPDATE' AND public.projeto_nasceu_do_ganho(NEW.project_id)) THEN
    RAISE EXCEPTION 'O valor e a quantidade das parcelas do projeto que nasceu do Ganho mudam só por aditivo. As datas podem mudar.'
      USING ERRCODE = 'PU001';
  END IF;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_installments_trava_do_ganho ON public.project_installments;
CREATE TRIGGER trg_project_installments_trava_do_ganho
  BEFORE INSERT OR DELETE ON public.project_installments
  FOR EACH ROW
  WHEN (CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_parcelas_do_ganho();
DROP TRIGGER IF EXISTS trg_project_installments_trava_do_ganho_valor ON public.project_installments;
CREATE TRIGGER trg_project_installments_trava_do_ganho_valor
  BEFORE UPDATE ON public.project_installments
  FOR EACH ROW
  WHEN ((NEW.value IS DISTINCT FROM OLD.value OR NEW.installment_number IS DISTINCT FROM OLD.installment_number
         OR NEW.project_id IS DISTINCT FROM OLD.project_id)
        AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_parcelas_do_ganho();

-- Custos herdados: o planejado (categoria, valores, meses) e a exclusão, só por aditivo. O realizado
-- (pago, valor real, data, nota, fornecedor) passa; custo novo do GP também.
CREATE OR REPLACE FUNCTION public.travar_custos_do_ganho()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'O planejado dos custos que vieram do orçamento muda só por aditivo. O realizado pode ser lançado.'
    USING ERRCODE = 'PU001';
END;
$$;

DROP TRIGGER IF EXISTS trg_project_costs_trava_do_ganho ON public.project_costs;
CREATE TRIGGER trg_project_costs_trava_do_ganho
  BEFORE UPDATE ON public.project_costs
  FOR EACH ROW
  WHEN (OLD.herdado_do_orcamento
        AND (NEW.herdado_do_orcamento IS DISTINCT FROM OLD.herdado_do_orcamento
             OR NEW.project_id IS DISTINCT FROM OLD.project_id
             OR NEW.category IS DISTINCT FROM OLD.category
             OR NEW.is_recurring IS DISTINCT FROM OLD.is_recurring
             OR NEW.planned_amount IS DISTINCT FROM OLD.planned_amount
             OR NEW.planned_amount_brl IS DISTINCT FROM OLD.planned_amount_brl
             OR NEW.monthly_amount IS DISTINCT FROM OLD.monthly_amount
             OR NEW.monthly_amount_brl IS DISTINCT FROM OLD.monthly_amount_brl
             OR NEW.start_month IS DISTINCT FROM OLD.start_month
             OR NEW.end_month IS DISTINCT FROM OLD.end_month
             OR NEW.month_number IS DISTINCT FROM OLD.month_number
             OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at)
        AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_custos_do_ganho();
DROP TRIGGER IF EXISTS trg_project_costs_trava_do_ganho_ao_apagar ON public.project_costs;
CREATE TRIGGER trg_project_costs_trava_do_ganho_ao_apagar
  BEFORE DELETE ON public.project_costs
  FOR EACH ROW
  WHEN (OLD.herdado_do_orcamento AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_custos_do_ganho();

CREATE OR REPLACE FUNCTION public.travar_meses_dos_custos_do_ganho()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_custo uuid := CASE TG_OP WHEN 'INSERT' THEN NEW.cost_id ELSE OLD.cost_id END;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.planned_value IS NOT DISTINCT FROM OLD.planned_value
     AND NEW.month_number IS NOT DISTINCT FROM OLD.month_number AND NEW.cost_id IS NOT DISTINCT FROM OLD.cost_id THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.project_costs c WHERE c.id = v_custo AND c.herdado_do_orcamento) THEN
    RAISE EXCEPTION 'O planejado dos custos que vieram do orçamento muda só por aditivo. O realizado pode ser lançado.'
      USING ERRCODE = 'PU001';
  END IF;
  RETURN CASE TG_OP WHEN 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_cost_months_trava_do_ganho ON public.project_cost_months;
CREATE TRIGGER trg_project_cost_months_trava_do_ganho
  BEFORE INSERT OR UPDATE OR DELETE ON public.project_cost_months
  FOR EACH ROW
  WHEN (CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_meses_dos_custos_do_ganho();

-- Comissões herdadas: valor, percentual, beneficiário, parcela e exclusão, só por aditivo. A baixa
-- (paga, data) e a aprovação passam.
CREATE OR REPLACE FUNCTION public.travar_comissoes_do_ganho()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'As comissões que vieram do orçamento mudam só por aditivo. O pagamento pode ser registrado.'
    USING ERRCODE = 'PU001';
END;
$$;

DROP TRIGGER IF EXISTS trg_project_commissions_trava_do_ganho ON public.project_commissions;
CREATE TRIGGER trg_project_commissions_trava_do_ganho
  BEFORE UPDATE ON public.project_commissions
  FOR EACH ROW
  WHEN (OLD.herdada_do_orcamento
        AND (NEW.herdada_do_orcamento IS DISTINCT FROM OLD.herdada_do_orcamento
             OR NEW.project_id IS DISTINCT FROM OLD.project_id
             OR NEW.installment_id IS DISTINCT FROM OLD.installment_id
             OR NEW.planned_value IS DISTINCT FROM OLD.planned_value
             OR NEW.commission_percent IS DISTINCT FROM OLD.commission_percent
             OR NEW.paid_to IS DISTINCT FROM OLD.paid_to)
        AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_comissoes_do_ganho();
DROP TRIGGER IF EXISTS trg_project_commissions_trava_do_ganho_ao_apagar ON public.project_commissions;
CREATE TRIGGER trg_project_commissions_trava_do_ganho_ao_apagar
  BEFORE DELETE ON public.project_commissions
  FOR EACH ROW
  WHEN (OLD.herdada_do_orcamento AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.travar_comissoes_do_ganho();

-- 8. Quem mudou as datas da parcela, e quando ---------------------------------------------------------

CREATE OR REPLACE FUNCTION public.registrar_quem_mudou_as_datas_da_parcela()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.datas_alteradas_por := (
      SELECT e.id FROM public.employees e JOIN public.projects p ON p.tenant_id = e.tenant_id
       WHERE p.id = NEW.project_id AND e.auth_id = auth.uid() LIMIT 1);
    NEW.datas_alteradas_em := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_installments_quem_mudou_as_datas ON public.project_installments;
CREATE TRIGGER trg_project_installments_quem_mudou_as_datas
  BEFORE UPDATE OF due_date, invoice_date ON public.project_installments
  FOR EACH ROW
  WHEN (NEW.due_date IS DISTINCT FROM OLD.due_date OR NEW.invoice_date IS DISTINCT FROM OLD.invoice_date)
  EXECUTE FUNCTION public.registrar_quem_mudou_as_datas_da_parcela();

-- 9. NF só com o CNPJ de faturamento ------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.nf_exige_cnpj_de_faturamento()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.projects p
     WHERE p.id = NEW.project_id AND p.nasceu_do_ganho AND p.cnpj_de_faturamento_confirmado_em IS NULL
  ) THEN
    RAISE EXCEPTION 'Informe o CNPJ de faturamento do projeto antes de emitir a NF.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_project_installments_nf_exige_cnpj ON public.project_installments;
CREATE TRIGGER trg_project_installments_nf_exige_cnpj
  BEFORE UPDATE OF status ON public.project_installments
  FOR EACH ROW
  WHEN (NEW.status IN ('invoiced', 'sent', 'received') AND OLD.status NOT IN ('invoiced', 'sent', 'received')
        AND CURRENT_USER = ANY (ARRAY['authenticated'::name, 'anon'::name]))
  EXECUTE FUNCTION public.nf_exige_cnpj_de_faturamento();

-- Informar (ou trocar) o CNPJ de faturamento: o GP, o financeiro ou o comercial. Definer para gravar
-- quem e quando sem abrir a escrita de `projects` (a trava recusa a escrita direta).
CREATE OR REPLACE FUNCTION public.informar_cnpj_de_faturamento(p_project_id uuid, p_cnpj text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tenant uuid := (SELECT p.tenant_id FROM public.projects p WHERE p.id = p_project_id);
  v_cnpj text := regexp_replace(coalesce(p_cnpj, ''), '\D', '', 'g');
BEGIN
  IF v_tenant IS NULL THEN
    RAISE EXCEPTION 'Projeto não encontrado.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM public.assert_tenant_access(v_tenant);
  IF NOT (public.can_manage_project(auth.uid(), p_project_id)
          OR public.has_capability(auth.uid(), v_tenant, 'conciliacao:receber')
          OR public.has_capability(auth.uid(), v_tenant, 'prospeccao:editar')) THEN
    RAISE EXCEPTION 'Informar o CNPJ de faturamento é do GP, do financeiro ou do comercial.' USING ERRCODE = 'PU001';
  END IF;
  IF NOT public.cnpj_valido(v_cnpj) THEN
    RAISE EXCEPTION 'CNPJ de faturamento inválido: confira os dígitos.' USING ERRCODE = 'PU001';
  END IF;
  UPDATE public.projects
     SET cnpj_de_faturamento = v_cnpj,
         cnpj_de_faturamento_confirmado_em = now(),
         cnpj_de_faturamento_confirmado_por = public.prospect_employee_da_sessao(v_tenant)
   WHERE id = p_project_id;
END;
$$;

-- 10. Conciliação pelo CNPJ de faturamento -----------------------------------------------------------

-- Os CNPJs pelos quais o recebimento do projeto casa: o de faturamento confirmado; sem ele, os do
-- cliente (matriz e filiais, US-0050), como antes.
CREATE OR REPLACE FUNCTION public.cnpjs_de_faturamento_do_projeto(p_projeto uuid)
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.cnpj_de_faturamento
    FROM public.projects p
   WHERE p.id = p_projeto AND p.cnpj_de_faturamento_confirmado_em IS NOT NULL AND p.cnpj_de_faturamento IS NOT NULL
  UNION ALL
  SELECT doc
    FROM public.projects p, public.cnpjs_do_cliente(p.client_id) AS doc
   WHERE p.id = p_projeto AND (p.cnpj_de_faturamento_confirmado_em IS NULL OR p.cnpj_de_faturamento IS NULL)
$$;

-- Recriada da versão de PRODUÇÃO (pg_get_functiondef, 03/12/2026): só os dois LATERAL trocam
-- `cnpjs_do_cliente(pr.client_id)` por `cnpjs_de_faturamento_do_projeto(pr.id)`.
CREATE OR REPLACE FUNCTION public.conta_azul_reconcile_receivables(p_tenant_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_fortes    integer;
  v_sugeridos integer;
  v_baixas    integer;
BEGIN
  -- Par forte: NF + CNPJ. Vários candidatos (uma NF para várias parcelas): fica o par em que
  -- cada lado é o melhor do outro, por vencimento e depois por valor. O resto espera.
  -- US-0050: o CNPJ do cliente vale com os das filiais (cnpjs_do_cliente).
  -- US-0093: o projeto com CNPJ de faturamento confirmado casa só por ele.
  WITH pulse AS (
    SELECT i.id, i.value, i.due_date,
           public.conta_azul_nf_key(i.invoice_number) AS nf,
           doc.cnpj
      FROM public.project_installments i
      JOIN public.projects pr ON pr.id = i.project_id AND pr.tenant_id = p_tenant_id
      LEFT JOIN LATERAL public.cnpjs_de_faturamento_do_projeto(pr.id) AS doc(cnpj) ON true
     WHERE NOT EXISTS (SELECT 1 FROM public.conta_azul_matches m WHERE m.installment_id = i.id)
  ), ca AS (
    SELECT c.id, c.gross_amount, c.due_date, public.conta_azul_nf_key(c.invoice_number) AS nf, c.person_document AS cnpj
      FROM public.conta_azul_installments c
     WHERE c.tenant_id = p_tenant_id AND c.kind = 'receita' AND c.removed_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.conta_azul_matches m WHERE m.conta_azul_installment_id = c.id)
  ), candidatos AS (
    SELECT p.id AS pid, c.id AS cid,
           row_number() OVER (PARTITION BY p.id ORDER BY abs(coalesce(c.due_date - p.due_date, 9999)), abs(coalesce(c.gross_amount, 0) - p.value)) AS rp,
           row_number() OVER (PARTITION BY c.id ORDER BY abs(coalesce(c.due_date - p.due_date, 9999)), abs(coalesce(c.gross_amount, 0) - p.value)) AS rc
      FROM pulse p
      JOIN ca c ON c.nf = p.nf AND c.cnpj = p.cnpj
     WHERE NOT EXISTS (
       SELECT 1 FROM public.conta_azul_match_rejections r
        WHERE r.installment_id = p.id AND r.conta_azul_installment_id = c.id
     )
  )
  INSERT INTO public.conta_azul_matches (tenant_id, installment_id, conta_azul_installment_id, strength, confirmed_at)
  SELECT p_tenant_id, pid, cid, 'forte', now() FROM candidatos WHERE rp = 1 AND rc = 1
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_fortes = ROW_COUNT;

  -- Par fraco: CNPJ + valor bruto + vencimento a até 7 dias. Só sugestão.
  WITH pulse AS (
    SELECT i.id, i.value, i.due_date,
           doc.cnpj
      FROM public.project_installments i
      JOIN public.projects pr ON pr.id = i.project_id AND pr.tenant_id = p_tenant_id
      LEFT JOIN LATERAL public.cnpjs_de_faturamento_do_projeto(pr.id) AS doc(cnpj) ON true
     WHERE NOT EXISTS (SELECT 1 FROM public.conta_azul_matches m WHERE m.installment_id = i.id)
  ), ca AS (
    SELECT c.id, c.gross_amount, c.due_date, c.person_document AS cnpj
      FROM public.conta_azul_installments c
     WHERE c.tenant_id = p_tenant_id AND c.kind = 'receita' AND c.removed_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.conta_azul_matches m WHERE m.conta_azul_installment_id = c.id)
  ), candidatos AS (
    SELECT p.id AS pid, c.id AS cid,
           row_number() OVER (PARTITION BY p.id ORDER BY abs(c.due_date - p.due_date)) AS rp,
           row_number() OVER (PARTITION BY c.id ORDER BY abs(c.due_date - p.due_date)) AS rc
      FROM pulse p
      JOIN ca c ON c.cnpj = p.cnpj
     WHERE abs(c.gross_amount - p.value) <= 0.01
       AND abs(c.due_date - p.due_date) <= 7
       AND NOT EXISTS (
         SELECT 1 FROM public.conta_azul_match_rejections r
          WHERE r.installment_id = p.id AND r.conta_azul_installment_id = c.id
       )
  )
  INSERT INTO public.conta_azul_matches (tenant_id, installment_id, conta_azul_installment_id, strength)
  SELECT p_tenant_id, pid, cid, 'fraco' FROM candidatos WHERE rp = 1 AND rc = 1
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_sugeridos = ROW_COUNT;

  -- Baixa automática do casamento forte: quitado lá, ainda não recebido aqui.
  WITH alvo AS (
    SELECT m.id AS mid, i.id AS iid, i.status, i.payment_date, c.payment_date AS baixa
      FROM public.conta_azul_matches m
      JOIN public.project_installments i ON i.id = m.installment_id
      JOIN public.conta_azul_installments c ON c.id = m.conta_azul_installment_id
     WHERE m.tenant_id = p_tenant_id
       AND m.strength = 'forte'
       AND m.received_applied_at IS NULL
       AND c.status = 'quitado' AND c.payment_date IS NOT NULL AND c.removed_at IS NULL
       AND i.status <> 'received'
  ), marcados AS (
    UPDATE public.conta_azul_matches m
       SET received_applied_at = now(), previous_status = a.status, previous_payment_date = a.payment_date
      FROM alvo a
     WHERE m.id = a.mid
    RETURNING a.iid, a.baixa
  )
  UPDATE public.project_installments i
     SET status = 'received', payment_date = marcados.baixa
    FROM marcados
   WHERE i.id = marcados.iid;
  GET DIAGNOSTICS v_baixas = ROW_COUNT;

  RETURN jsonb_build_object('fortes', v_fortes, 'sugeridos', v_sugeridos, 'baixas', v_baixas);
END;
$function$;

-- Recriada da versão de PRODUÇÃO (pg_get_functiondef, 03/12/2026): a receita fora dos projetos casa
-- com o cliente também pelo CNPJ de faturamento dos projetos dele.
CREATE OR REPLACE FUNCTION public.conta_azul_revenue_outside_projects(p_tenant_id uuid, p_from date, p_to date)
 RETURNS TABLE(person_ca_id text, person_name text, person_document text, client_id uuid, client_name text, installments bigint, gross_total numeric, paid_total numeric, last_due date, categories text)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  WITH fora AS (
    SELECT c.*
      FROM public.conta_azul_installments c
     WHERE c.tenant_id = p_tenant_id AND c.kind = 'receita' AND c.removed_at IS NULL
       AND c.due_date BETWEEN p_from AND p_to
       AND NOT EXISTS (SELECT 1 FROM public.conta_azul_matches m WHERE m.conta_azul_installment_id = c.id)
  )
  SELECT f.person_ca_id, max(f.person_name), f.person_document,
         cl.id, cl.company_name,
         count(*), sum(coalesce(f.gross_amount, 0)), sum(coalesce(f.paid_amount, 0)), max(f.due_date),
         (SELECT string_agg(DISTINCT cat->>'name', ', ')
            FROM fora f2, jsonb_array_elements(f2.categories) cat
           WHERE f2.person_ca_id IS NOT DISTINCT FROM f.person_ca_id)
    FROM fora f
    LEFT JOIN LATERAL (
      -- US-0050: casa pelo CNPJ do cliente ou de uma filial das empresas dele.
      -- US-0093: ou pelo CNPJ de faturamento de um projeto dele.
      SELECT k.id, k.company_name
        FROM public.clients k
       WHERE k.tenant_id = p_tenant_id
         AND f.person_document IS NOT NULL
         AND (f.person_document IN (SELECT public.cnpjs_do_cliente(k.id))
              OR EXISTS (SELECT 1 FROM public.projects pj
                          WHERE pj.client_id = k.id AND pj.cnpj_de_faturamento = f.person_document))
       LIMIT 1
    ) cl ON true
   GROUP BY f.person_ca_id, f.person_document, cl.id, cl.company_name
   ORDER BY sum(coalesce(f.gross_amount, 0)) DESC
$function$;

-- 11. Quem executa ------------------------------------------------------------------------------------
-- Supabase dá EXECUTE a anon e authenticated em toda função nova do public: os auxiliares e os
-- gatilhos saem dos dois; as RPCs ficam só com authenticated.

REVOKE EXECUTE ON FUNCTION
  public._ganho_cnpj(text, uuid),
  public._ganho_confere_parcelas(uuid, jsonb),
  public._ganho_cria_parcelas(uuid, uuid, jsonb),
  public._ganho_cria_papeis(uuid, uuid, uuid),
  public._ganho_cria_custos(uuid, uuid, integer),
  public._ganho_cria_comissoes(uuid, uuid),
  public._ganho_cria_stakeholders(uuid, uuid, uuid),
  public._ganho_confere_gp(uuid, uuid),
  public._ganho_insere_projeto(public.prospects, public.budgets, uuid, uuid, text, boolean, jsonb),
  public._ganho_confere_oportunidade(public.prospects),
  public.travar_projeto_do_ganho(),
  public.travar_valor_do_contrato_do_ganho(),
  public.travar_parcelas_do_ganho(),
  public.travar_custos_do_ganho(),
  public.travar_meses_dos_custos_do_ganho(),
  public.travar_comissoes_do_ganho(),
  public.registrar_quem_mudou_as_datas_da_parcela(),
  public.nf_exige_cnpj_de_faturamento(),
  -- só a conciliação a usa (Edge Function, chave de serviço): sem guarda de tenant, fica fora da API.
  public.cnpjs_de_faturamento_do_projeto(uuid)
FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION
  public.parcelas_do_ganho(uuid),
  public.gestores_de_projeto(uuid),
  public.criar_projeto_do_ganho(uuid, uuid, jsonb, text, boolean),
  public.registrar_ganho_com_projeto(uuid, date, uuid, jsonb, uuid, text, boolean, uuid),
  public.informar_cnpj_de_faturamento(uuid, text),
  public.projeto_nasceu_do_ganho(uuid)
FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.parcelas_do_ganho(uuid),
  public.gestores_de_projeto(uuid),
  public.criar_projeto_do_ganho(uuid, uuid, jsonb, text, boolean),
  public.registrar_ganho_com_projeto(uuid, date, uuid, jsonb, uuid, text, boolean, uuid),
  public.informar_cnpj_de_faturamento(uuid, text),
  public.projeto_nasceu_do_ganho(uuid)
TO authenticated;
