-- US-0093 — o Ganho cria o projeto, provado contra o banco real (ensaio da migration
-- 20261203190000, colada abaixo entre os marcadores "migration: início" e "migration: fim").
--
-- O QUE PROVA (as tentativas rodam pelo papel `authenticated`, como pelo PostgREST, com a pessoa
-- em `request.jwt.claims`; as pessoas são escolhidas por consulta; as Oportunidades A…F, os
-- orçamentos e o que nasce deles são criados aqui e somem no ROLLBACK):
--   t00 escolhas (GP, comercial sem financeiro:editar nem projeto:editar, financeiro, admin,
--       pessoa sem prospeccao:editar, Oportunidade de outro tenant)
--   Cenário 2 — o que o diálogo mostra
--     t01 parcelas_do_ganho do orçamento A (10.000 em 3) ............ 3333.33 + 3333.33 + 3333.34
--     t01b gestores_de_projeto: o GP está, o comercial não .......... GP sim, comercial não
--   Cenário 1 — falha no meio não grava nada (C)
--     t02 GP que não gere projetos .................................... recusa PU001
--     t03 1 parcela confirmada para 2 (falha depois do Ganho) ......... recusa PU001
--     t04 CNPJ de faturamento com dígito errado ....................... recusa PU001
--     t04b emissão da NF depois do vencimento ......................... recusa PU001
--     t04c depois das quatro: C em Proposta, C1 Enviado, sem projeto .. nada gravado
--   Cenário 1 e 3 — o comercial cria tudo (A)
--     t05 o comercial não tem financeiro:editar nem projeto:editar .... sem as duas
--     t06 registrar o Ganho de A com o GP, as datas e o CNPJ ........... grava
--     t07 Ganho com o valor do orçamento; A1 Aceito .................... ganho 10000 approved
--     t08 projeto em Planejamento, GP, origem, forma, serviço, CNPJ .... conferido
--     t09 valor do contrato e parcelas com as datas confirmadas ........ 10000 = 3 parcelas
--     t10 papéis com as horas por mês .................................. 1 papel, 3 meses, 120 h
--     t11 custos com a categoria do orçamento, herdados ................ supplier 300 · travel 300 · other 50
--     t12 comissões herdadas (percentual e paga por beneficiário) ...... 6 linhas
--     t13 contatos da Oportunidade como stakeholders ................... projeto e conta
--     t14 contrato herdado ............................................. fixed_scope
--   Cenário 3 e 6 — por hora, sem CNPJ (B)
--     t15 projeto por hora: tarifa, piso, teto, ao bater o teto; sem parcela fixa; CNPJ pendente
--   Cenário 6 — a NF espera o CNPJ (F, CNPJ da matriz sem confirmação)
--     t16 NF emitida sem o CNPJ confirmado ............................. recusa PU001
--     t17 informar CNPJ inválido ....................................... recusa PU001
--     t18 o financeiro informa o CNPJ .................................. confirmado por ele
--     t19 NF emitida depois do CNPJ .................................... grava
--   Cenário 4 — a trava (o GP do projeto A, com financeiro:editar)
--     t20 valor do contrato ............................................ recusa PU001
--     t21 valor da parcela ............................................. recusa PU001
--     t22 parcela nova ................................................. recusa PU001
--     t23 apagar parcela ............................................... recusa PU001
--     t24 forma de receita / taxa de sucesso ........................... recusa PU001
--     t24b quantidade de parcelas do projeto ........................... recusa PU001
--     t25 planejado do custo herdado ................................... recusa PU001
--     t26 apagar custo herdado ......................................... recusa PU001
--     t27 valor da comissão herdada .................................... recusa PU001
--     t28 tarifa herdada (B) ........................................... recusa 42501
--     t28b contrato herdado ............................................ recusa 42501
--     t29 planejado do mês do custo herdado ............................ recusa PU001
--   Cenário 4, 5 e 7 — o que a trava deixa passar
--     t30 o GP muda o vencimento ....................................... grava, com quem e quando
--     t31 o financeiro muda a data de emissão da NF .................... grava, com quem e quando
--     t32 baixa: NF emitida e recebida ................................. grava
--     t33 realizado do custo herdado (pago) ............................ grava
--     t34 pagamento da comissão herdada ................................ grava
--     t35 o GP edita os papéis (cargo, horas, novo, remove) ............ grava
--     t36 aditivo (US-0064) muda o valor do contrato e das parcelas .... 10600
--     t37 custo novo do GP ............................................. grava
--   Front antigo na janela do deploy
--     t38 mark_prospect_won com 3 argumentos (D) ....................... Ganho, D1 Aceito, sem projeto
--     t39 o "Criar projeto do ganho" antigo (inserts do front) ......... grava, sem a origem
--     t40 valor da parcela do projeto antigo ........................... grava (sem trava)
--     t41 criar_projeto_do_ganho de D, que já tem projeto .............. recusa PU001
--     t44 sem prospeccao:editar cria o projeto do Ganho E .............. recusa PU001
--     t42 Ganho de E sem projeto (janela) e o projeto depois ........... grava, com a origem
--   Acesso
--     t43 Oportunidade de outro tenant ................................. recusa 42501
--     t43b gestores de outro tenant .................................... recusa 42501
--     t45 auxiliar `_ganho_cria_parcelas` pela API ..................... recusa 42501
--     t46 o comercial grava parcela direto no projeto A ................ recusado
--   Cenário 9 — conciliação
--     t47 NF + CNPJ de faturamento casa; NF + CNPJ da matriz não ....... 1 forte, 0 pela matriz
--   Exclusão
--     t49 o admin exclui o projeto B (sem lançamento) .................. grava (a trava não barra a cascata)
--   Rollback (colado depois das provas, entre os marcadores "rollback: início" e "rollback: fim")
--     t50 o rollback tira funções, tabelas e colunas; a conciliação volta ao CNPJ do cliente
--
-- COMO RODAR (produção, nada fica gravado): o arquivo abre a transação (BEGIN), aplica a migration
-- dentro dela, faz as provas e termina num único SELECT com o resultado. NÃO há COMMIT: a sessão
-- fecha sem gravar (ROLLBACK).
--   npx supabase db query --linked -f supabase/tests/us-0093-ganho-cria-o-projeto.sql
-- Depois, confira que nada ficou: a última migration continua 20261203180000 e
-- `to_regproc('public.criar_projeto_do_ganho')` é nulo.

BEGIN;

CREATE TEMP TABLE us0093_antes ON COMMIT DROP AS
  SELECT (SELECT count(*) FROM public.projects) AS projetos,
         (SELECT count(*) FROM public.prospects WHERE stage = 'ganho') AS ganhos;

-- ════════════ migration: início — 20261203190000_ganho_cria_o_projeto.sql ════════════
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

-- ════════════ migration: fim ════════════

-- ════════════════════════════════════════════════════════════════════════════════════════════
-- PROVAS (depois da migration)
-- ════════════════════════════════════════════════════════════════════════════════════════════

CREATE TEMP TABLE us0093_ensaio (ordem serial, prova text, esperado text, resultado text, detalhe text) ON COMMIT DROP;
GRANT ALL ON us0093_ensaio TO authenticated;
GRANT USAGE ON SEQUENCE us0093_ensaio_ordem_seq TO authenticated;

SELECT set_config('us0093.hoje', ((now() AT TIME ZONE 'America/Sao_Paulo')::date)::text, true);

-- ---------- escolhas por consulta (como postgres) ----------
SELECT set_config('us0093.tenant', (
  SELECT t.id::text FROM public.tenants t
   ORDER BY (SELECT count(*) FROM public.prospects p WHERE p.tenant_id = t.id) DESC, t.id LIMIT 1), true);

-- O GP: gere projetos e o financeiro deles e registra aditivo; de preferência sem alcançar qualquer projeto.
SELECT set_config('us0093.gp_uid', x.auth_id::text, true), set_config('us0093.gp', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0093.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:registrar-aditivo')
         ORDER BY public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer'), e.nome LIMIT 1) x;

-- O comercial: edita a Prospecção e o orçamento e registra a resposta (perde, abaixo, o financeiro e o projeto).
SELECT set_config('us0093.com_uid', x.auth_id::text, true), set_config('us0093.com', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0093.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text <> current_setting('us0093.gp')
           AND public.has_capability(e.auth_id, e.tenant_id, 'prospeccao:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'orcamento:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'orcamento:registrar-resposta')
         ORDER BY e.nome LIMIT 1) x;

-- O financeiro: registra NF e recebimento em qualquer projeto (perde, abaixo, o gerir qualquer projeto).
SELECT set_config('us0093.fin_uid', x.auth_id::text, true), set_config('us0093.fin', x.id::text, true)
  FROM (SELECT e.auth_id, e.id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0093.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('us0093.gp'), current_setting('us0093.com'))
           AND public.has_capability(e.auth_id, e.tenant_id, 'financeiro:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'conciliacao:receber')
         ORDER BY e.nome LIMIT 1) x;

-- O admin de projetos: exclui projeto.
SELECT set_config('us0093.adm_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0093.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND e.id::text NOT IN (current_setting('us0093.gp'), current_setting('us0093.com'), current_setting('us0093.fin'))
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:editar')
           AND public.has_capability(e.auth_id, e.tenant_id, 'projeto:gerir-qualquer')
         ORDER BY e.nome LIMIT 1) x;

-- Quem não edita a Prospecção.
SELECT set_config('us0093.sem_uid', x.auth_id::text, true)
  FROM (SELECT e.auth_id FROM public.employees e
         WHERE e.tenant_id = current_setting('us0093.tenant')::uuid AND e.status = 'ativo' AND e.auth_id IS NOT NULL
           AND NOT public.has_capability(e.auth_id, e.tenant_id, 'prospeccao:editar')
         ORDER BY e.nome LIMIT 1) x;

-- Uma Oportunidade e o tenant de outra conta.
SELECT set_config('us0093.outro_tenant', p.tenant_id::text, true), set_config('us0093.outra', p.id::text, true)
  FROM public.prospects p WHERE p.tenant_id::text <> current_setting('us0093.tenant') ORDER BY p.created_at LIMIT 1;

-- Um serviço ativo da conta.
SELECT set_config('us0093.servico', coalesce((
  SELECT s.id::text FROM public.services s LEFT JOIN public.service_lines l ON l.id = s.service_line_id
   WHERE s.tenant_id::text = current_setting('us0093.tenant') AND s.is_active AND NOT s.desativado AND coalesce(l.is_active, true)
   ORDER BY s.name, s.id LIMIT 1), ''), true);

-- O comercial sem financeiro:editar, projeto:editar e alocacao:editar; o financeiro sem gerir qualquer projeto.
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT current_setting('us0093.com_uid')::uuid, current_setting('us0093.tenant')::uuid, c, false, 'ensaio US-0093'
  FROM unnest(ARRAY['financeiro:editar', 'projeto:editar', 'alocacao:editar', 'projeto:gerir-qualquer']) c
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;
INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
VALUES (current_setting('us0093.fin_uid')::uuid, current_setting('us0093.tenant')::uuid, 'projeto:gerir-qualquer', false, 'ensaio US-0093')
ON CONFLICT (user_id, tenant_id, capability) DO UPDATE SET enabled = false;

-- ---------- preparo: Oportunidades A…F em Proposta, com o orçamento Enviado ----------
-- A: escopo fechado, 10.000 em 3, com papel, fornecedor, viagem, outros, comissão 5% e paga 10%, e um contato decisor.
-- B: por hora, 5.000, tarifa 150, piso 10, teto 50, "bloquear"; empresa sem CNPJ.
-- C: escopo fechado, 1.000 em 2 (as falhas). D: 2.000 (front antigo). E: 3.000 (Ganho na janela).
-- F: 4.000 em 2, empresa com CNPJ (a matriz que o Ganho sugere, sem confirmar).
DO $prep$
DECLARE
  v_tenant uuid := current_setting('us0093.tenant')::uuid;
  v_com uuid := current_setting('us0093.com')::uuid;
  v_servico uuid := nullif(current_setting('us0093.servico'), '')::uuid;
  v_letra text;
  v_empresa uuid;
  v_prospect uuid;
  v_orc uuid;
  v_papel uuid;
  v_contato uuid;
BEGIN
  FOREACH v_letra IN ARRAY ARRAY['a', 'b', 'c', 'd', 'e', 'f'] LOOP
    INSERT INTO public.prospect_companies (tenant_id, name, cnpj)
    VALUES (v_tenant, 'Ensaio US-0093 ' || upper(v_letra),
            CASE v_letra WHEN 'a' THEN '93009300000112' WHEN 'f' THEN '93009300000201' END)
    RETURNING id INTO v_empresa;
    PERFORM set_config('us0093.empresa_' || v_letra, v_empresa::text, true);
    INSERT INTO public.prospects (tenant_id, company_id, owner_id, stage, contact_name, service_id)
    VALUES (v_tenant, v_empresa, v_com, 'qualificado', NULL, v_servico)
    RETURNING id INTO v_prospect;
    PERFORM set_config('us0093.' || v_letra, v_prospect::text, true);

    INSERT INTO public.budgets (tenant_id, budget_number, title, start_date, prospect_id, lead_name, final_total, total_with_fees,
                                billing_type, parcelas, duration_months, commission_percent, ao_bater_o_teto)
    VALUES (v_tenant, 'ENSAIO-0093-' || upper(v_letra), 'Ensaio US-0093 ' || upper(v_letra), current_date, v_prospect, 'Ensaio US-0093',
            CASE v_letra WHEN 'a' THEN 10000 WHEN 'b' THEN 5000 WHEN 'c' THEN 1000 WHEN 'd' THEN 2000 WHEN 'e' THEN 3000 ELSE 4000 END,
            CASE v_letra WHEN 'a' THEN 10000 ELSE 0 END,
            CASE v_letra WHEN 'b' THEN 'hourly' ELSE 'fixed_scope' END,
            CASE v_letra WHEN 'a' THEN 3 WHEN 'c' THEN 2 WHEN 'f' THEN 2 WHEN 'b' THEN NULL ELSE 1 END,
            3,
            CASE v_letra WHEN 'a' THEN 5 ELSE 0 END,
            CASE v_letra WHEN 'b' THEN 'bloquear' END)
    RETURNING id INTO v_orc;
    PERFORM set_config('us0093.' || v_letra || '1', v_orc::text, true);
  END LOOP;

  -- A: papel com 40 h em cada um dos 3 meses, fornecedor de 100/mês, viagem 300, outros 50, comissões.
  INSERT INTO public.budget_roles (budget_id, role_name, seniority, hourly_rate)
  VALUES (current_setting('us0093.a1')::uuid, 'Dev ensaio', 'pleno', 100) RETURNING id INTO v_papel;
  INSERT INTO public.budget_role_months (budget_role_id, month_number, hours) SELECT v_papel, m, 40 FROM generate_series(1, 3) m;
  INSERT INTO public.budget_suppliers (budget_id, name, monthly_value) VALUES (current_setting('us0093.a1')::uuid, 'Fornecedor ensaio', 100);
  INSERT INTO public.budget_materials (budget_id, description, value, categoria) VALUES
    (current_setting('us0093.a1')::uuid, 'Viagem ensaio', 300, 'viagem'),
    (current_setting('us0093.a1')::uuid, 'Outros ensaio', 50, 'outros');
  INSERT INTO public.budget_comissoes (budget_id, beneficiario, employee_id, forma, percentual)
  VALUES (current_setting('us0093.a1')::uuid, 'pessoa', v_com, 'percentual', 10);
  INSERT INTO public.prospect_contacts (tenant_id, company_id, name, email, role)
  VALUES (v_tenant, current_setting('us0093.empresa_a')::uuid, 'Contato ensaio A', 'contato.a@ensaio.invalid', 'Diretora')
  RETURNING id INTO v_contato;
  INSERT INTO public.prospect_opportunity_contacts (prospect_id, contact_id, tenant_id, role)
  VALUES (current_setting('us0093.a')::uuid, v_contato, v_tenant, 'decisor');

  -- B: cobrança por hora com tarifa, piso e teto.
  INSERT INTO public.budget_roles (budget_id, role_name, seniority, hourly_rate, tarifa, piso_horas_mes, teto_horas_mes)
  VALUES (current_setting('us0093.b1')::uuid, 'Consultor ensaio', 'senior', 80, 150, 10, 50);

  -- Enviados: o gatilho leva as qualificadas a Proposta.
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets SET status = 'sent', enviado_em = now()
   WHERE budget_number LIKE 'ENSAIO-0093-%' AND tenant_id = v_tenant;
  PERFORM set_config('pulse.orcamento_estado', 'off', true);
END
$prep$;

INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
SELECT 't00 escolhas', 'ok',
       CASE WHEN current_setting('us0093.gp', true) > '' AND current_setting('us0093.com', true) > ''
                 AND current_setting('us0093.fin', true) > '' AND current_setting('us0093.adm_uid', true) > ''
                 AND current_setting('us0093.sem_uid', true) > '' AND current_setting('us0093.outra', true) > ''
                 AND current_setting('us0093.servico', true) > ''
                 AND (SELECT count(*) FROM public.prospects p WHERE p.stage = 'proposta'
                       AND p.id::text IN (current_setting('us0093.a'), current_setting('us0093.b'), current_setting('us0093.c'),
                                          current_setting('us0093.d'), current_setting('us0093.e'), current_setting('us0093.f'))) = 6
            THEN 'ok' ELSE 'FALTA DADO' END,
       json_build_object(
         'gp', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0093.gp', true)),
         'comercial', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0093.com', true)),
         'financeiro', (SELECT nome FROM public.employees WHERE id::text = current_setting('us0093.fin', true)),
         'servico', (SELECT name FROM public.services WHERE id::text = current_setting('us0093.servico', true)))::text;

-- As datas que a pessoa confirma: as sugeridas, com o 1º vencimento 5 dias depois (prova que vale o confirmado).
SELECT set_config('us0093.datas_a', (
  SELECT jsonb_agg(jsonb_build_object('vencimento', CASE WHEN numero = 1 THEN vencimento + 5 ELSE vencimento END, 'emissao', emissao) ORDER BY numero)::text
    FROM public.parcelas_do_ganho(current_setting('us0093.a1')::uuid)), true);
SELECT set_config('us0093.datas_c', (
  SELECT jsonb_agg(jsonb_build_object('vencimento', vencimento, 'emissao', emissao) ORDER BY numero)::text
    FROM public.parcelas_do_ganho(current_setting('us0093.c1')::uuid)), true);
SELECT set_config('us0093.datas_f', (
  SELECT jsonb_agg(jsonb_build_object('vencimento', vencimento, 'emissao', emissao) ORDER BY numero)::text
    FROM public.parcelas_do_ganho(current_setting('us0093.f1')::uuid)), true);
SELECT set_config('us0093.datas_e', (
  SELECT jsonb_agg(jsonb_build_object('vencimento', vencimento, 'emissao', emissao) ORDER BY numero)::text
    FROM public.parcelas_do_ganho(current_setting('us0093.e1')::uuid)), true);

-- ════════════ o comercial ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0093.com_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't01 parcelas_do_ganho de A (10.000 em 3)', '3333.33 3333.33 3333.34 = 10000.00; emissão até o vencimento',
         string_agg(valor::text, ' ' ORDER BY numero) || ' = ' || sum(valor)::text
           || CASE WHEN bool_and(emissao <= vencimento) THEN '; emissão até o vencimento' ELSE '; EMISSÃO DEPOIS' END,
         json_agg(json_build_object('n', numero, 'venc', vencimento, 'emissao', emissao))::text
    FROM public.parcelas_do_ganho(current_setting('us0093.a1')::uuid);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t01 parcelas_do_ganho de A (10.000 em 3)', 'ok', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't01b gestores_de_projeto: o GP está, o comercial (sem projeto:editar) não', 'GP sim · comercial não',
         CASE WHEN bool_or(id::text = current_setting('us0093.gp')) THEN 'GP sim' ELSE 'GP não' END || ' · '
         || CASE WHEN bool_or(id::text = current_setting('us0093.com')) THEN 'comercial sim' ELSE 'comercial não' END,
         count(*) || ' pessoas'
    FROM public.gestores_de_projeto(current_setting('us0093.tenant')::uuid);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t01b gestores_de_projeto', 'GP sim · comercial não', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Cenário 1: falha no meio não grava nada ----------
DO $$ BEGIN
  PERFORM public.registrar_ganho_com_projeto(current_setting('us0093.c')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.com')::uuid, current_setting('us0093.datas_c')::jsonb);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t02 GP que não gere projetos', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t02 GP que não gere projetos', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_ganho_com_projeto(current_setting('us0093.c')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.gp')::uuid, (current_setting('us0093.datas_c')::jsonb) - 1);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t03 1 parcela confirmada para 2 (falha depois do Ganho)', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t03 1 parcela confirmada para 2 (falha depois do Ganho)', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_ganho_com_projeto(current_setting('us0093.c')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.gp')::uuid, current_setting('us0093.datas_c')::jsonb, NULL, '93.009.300/0001-13', true);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t04 CNPJ de faturamento com dígito errado', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t04 CNPJ de faturamento com dígito errado', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_ganho_com_projeto(current_setting('us0093.c')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.gp')::uuid,
    jsonb_build_array(jsonb_build_object('vencimento', '2027-01-10', 'emissao', '2027-01-20'),
                      jsonb_build_object('vencimento', '2027-02-10', 'emissao', '2027-02-01')));
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t04b emissão da NF depois do vencimento', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t04b emissão da NF depois do vencimento', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- ---------- Cenário 1 e 3: o comercial cria tudo ----------
DO $$ BEGIN
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't05 o comercial não tem financeiro:editar nem projeto:editar', 'sem as duas',
         CASE WHEN public.has_capability(auth.uid(), current_setting('us0093.tenant')::uuid, 'financeiro:editar')
                OR public.has_capability(auth.uid(), current_setting('us0093.tenant')::uuid, 'projeto:editar')
              THEN 'TEM' ELSE 'sem as duas' END;
END $$;

DO $$ DECLARE v uuid; BEGIN
  v := public.registrar_ganho_com_projeto(current_setting('us0093.a')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.gp')::uuid, current_setting('us0093.datas_a')::jsonb, current_setting('us0093.a1')::uuid,
    '93.009.310/0001-58', true);
  PERFORM set_config('us0093.proj_a', v::text, true);
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t06 o comercial registra o Ganho de A com GP, datas e CNPJ', 'grava', 'grava', v::text);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t06 o comercial registra o Ganho de A com GP, datas e CNPJ', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v uuid; BEGIN
  v := public.registrar_ganho_com_projeto(current_setting('us0093.b')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.gp')::uuid, '[]'::jsonb);
  PERFORM set_config('us0093.proj_b', v::text, true);
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t15a o comercial registra o Ganho de B (por hora), sem CNPJ', 'grava', 'grava', v::text);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t15a o comercial registra o Ganho de B (por hora), sem CNPJ', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v uuid; BEGIN
  v := public.registrar_ganho_com_projeto(current_setting('us0093.f')::uuid, current_setting('us0093.hoje')::date,
    current_setting('us0093.gp')::uuid, current_setting('us0093.datas_f')::jsonb, NULL, NULL, false);
  PERFORM set_config('us0093.proj_f', v::text, true);
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t16a o comercial registra o Ganho de F sem confirmar o CNPJ', 'grava', 'grava', v::text);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t16a o comercial registra o Ganho de F sem confirmar o CNPJ', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Acesso
DO $$ BEGIN
  PERFORM public.criar_projeto_do_ganho(current_setting('us0093.outra')::uuid, current_setting('us0093.gp')::uuid, '[]'::jsonb);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t43 Oportunidade de outro tenant', 'recusa 42501', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t43 Oportunidade de outro tenant', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM count(*) FROM public.gestores_de_projeto(current_setting('us0093.outro_tenant')::uuid);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t43b gestores de outro tenant', 'recusa 42501', 'LEU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t43b gestores de outro tenant', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public._ganho_cria_parcelas(current_setting('us0093.proj_a')::uuid, current_setting('us0093.a1')::uuid, current_setting('us0093.datas_a')::jsonb);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t45 auxiliar _ganho_cria_parcelas pela API', 'recusa 42501', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t45 auxiliar _ganho_cria_parcelas pela API', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE n integer; BEGIN
  INSERT INTO public.project_installments (project_id, installment_number, value, due_date)
  VALUES (current_setting('us0093.proj_a')::uuid, 99, 1, current_date);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t46 o comercial grava parcela direto no projeto A', 'recusado', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t46 o comercial grava parcela direto no projeto A', 'recusado', 'recusado', SQLSTATE || ' ' || SQLERRM);
END $$;

-- Front antigo: o Ganho com os 3 argumentos nomeados, sem projeto (D), e o Ganho de E na janela.
DO $$ BEGIN
  PERFORM public.mark_prospect_won(p_prospect_id => current_setting('us0093.d')::uuid, p_won_on => current_setting('us0093.hoje')::date, p_value => NULL);
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't38 front antigo: mark_prospect_won com 3 argumentos (D)', 'ganho 2000.00 · approved · 0 projetos',
         p.stage || ' ' || coalesce(p.won_value::text, 'sem valor') || ' · '
         || (SELECT b.status::text FROM public.budgets b WHERE b.id = current_setting('us0093.d1')::uuid) || ' · '
         || (SELECT count(*) FROM public.projects pr WHERE pr.prospect_id = p.id) || ' projetos'
    FROM public.prospects p WHERE p.id = current_setting('us0093.d')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t38 front antigo: mark_prospect_won com 3 argumentos (D)', 'ganho 2000.00 · approved · 0 projetos', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.mark_prospect_won(current_setting('us0093.e')::uuid, current_setting('us0093.hoje')::date, NULL, current_setting('us0093.e1')::uuid);
END $$;

RESET ROLE;

-- ---------- conferências do Ganho de A, B e F (como postgres) ----------
INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
SELECT 't04c depois das falhas: C em Proposta, C1 Enviado, sem data de Ganho, sem projeto', 'proposta · sent · sem data · 0 projetos',
       p.stage || ' · ' || (SELECT b.status::text FROM public.budgets b WHERE b.id = current_setting('us0093.c1')::uuid)
       || ' · ' || CASE WHEN p.won_on IS NULL THEN 'sem data' ELSE 'COM DATA' END
       || ' · ' || (SELECT count(*) FROM public.projects pr WHERE pr.prospect_id = p.id) || ' projetos',
       NULL
  FROM public.prospects p WHERE p.id = current_setting('us0093.c')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't07 Ganho com o valor do orçamento; A1 Aceito', 'ganho 10000.00 approved',
       p.stage || ' ' || p.won_value::text || ' ' || (SELECT b.status::text FROM public.budgets b WHERE b.id = current_setting('us0093.a1')::uuid)
  FROM public.prospects p WHERE p.id = current_setting('us0093.a')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
SELECT 't08 projeto em Planejamento, GP, origem, forma, serviço, cliente, CNPJ confirmado',
       'planning · GP · ganho · fixed_scope · serviço · cliente da empresa · 93009310000158 confirmado pelo comercial',
       pr.status || ' · ' || CASE WHEN pr.manager_id::text = current_setting('us0093.gp') THEN 'GP' ELSE 'OUTRO GP' END
       || ' · ' || CASE WHEN pr.nasceu_do_ganho THEN 'ganho' ELSE 'SEM ORIGEM' END
       || ' · ' || coalesce(pr.forma_de_receita, '?')
       || ' · ' || CASE WHEN pr.service_line = current_setting('us0093.servico') THEN 'serviço' ELSE 'SEM SERVIÇO' END
       || ' · ' || CASE WHEN pr.client_id = (SELECT client_id FROM public.prospect_companies WHERE id = current_setting('us0093.empresa_a')::uuid)
                        THEN 'cliente da empresa' ELSE 'OUTRO CLIENTE' END
       || ' · ' || coalesce(pr.cnpj_de_faturamento, 'sem CNPJ')
       || CASE WHEN pr.cnpj_de_faturamento_confirmado_em IS NOT NULL AND pr.cnpj_de_faturamento_confirmado_por::text = current_setting('us0093.com')
               THEN ' confirmado pelo comercial' ELSE ' NÃO CONFIRMADO' END,
       json_build_object('inicio', pr.start_date, 'fim', pr.end_date, 'budget', pr.budget_id::text = current_setting('us0093.a1'),
                         'prospect', pr.prospect_id::text = current_setting('us0093.a'))::text
  FROM public.projects pr WHERE pr.id = current_setting('us0093.proj_a', true)::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
SELECT 't09 valor do contrato e as parcelas com as datas confirmadas', '10000 = 3333.33+3333.33+3333.34 · datas confirmadas',
       (SELECT total_value::text FROM public.project_financials WHERE project_id = current_setting('us0093.proj_a')::uuid)
       || ' = ' || string_agg(i.value::text, '+' ORDER BY i.installment_number)
       || CASE WHEN bool_and(i.due_date = (d.e->>'vencimento')::date AND i.invoice_date = (d.e->>'emissao')::date) THEN ' · datas confirmadas' ELSE ' · DATAS DIFERENTES' END,
       json_agg(json_build_object('n', i.installment_number, 'venc', i.due_date, 'emissao', i.invoice_date, 'status', i.status))::text
  FROM public.project_installments i
  JOIN jsonb_array_elements(current_setting('us0093.datas_a')::jsonb) WITH ORDINALITY d(e, n) ON d.n = i.installment_number
 WHERE i.project_id = current_setting('us0093.proj_a')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't10 papéis com as horas por mês, sem pessoa', '1 papel · Dev ensaio pleno 100 · 3 meses · 120 h',
       count(DISTINCT m.id) || ' papel · ' || max(m.role) || ' ' || max(m.seniority) || ' ' || max(m.hourly_rate)::text
       || ' · ' || count(mm.id) || ' meses · ' || coalesce(sum(mm.hours), 0)::integer || ' h'
  FROM public.project_members m LEFT JOIN public.project_member_months mm ON mm.project_member_id = m.id
 WHERE m.project_id = current_setting('us0093.proj_a')::uuid AND m.employee_id IS NULL;

INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
SELECT 't11 custos com a categoria do orçamento, herdados', 'other 50 · supplier 300 (3 meses) · travel 300 · todos herdados',
       string_agg(c.category || ' ' || c.planned_amount::text
                  || CASE WHEN c.category = 'supplier' THEN ' (' || (SELECT count(*) FROM public.project_cost_months cm WHERE cm.cost_id = c.id) || ' meses)' ELSE '' END,
                  ' · ' ORDER BY c.category)
       || CASE WHEN bool_and(c.herdado_do_orcamento) THEN ' · todos herdados' ELSE ' · NEM TODOS' END,
       NULL
  FROM public.project_costs c WHERE c.project_id = current_setting('us0093.proj_a')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
SELECT 't12 comissões herdadas: 5% (3 × 166.66) e a paga de 10% ao comercial (999.99)', '6 linhas · 499.98 · 999.99 ao comercial · herdadas',
       count(*) || ' linhas · ' || coalesce(sum(planned_value) FILTER (WHERE paid_to IS NULL), 0)::text
       || ' · ' || coalesce(sum(planned_value) FILTER (WHERE paid_to = (SELECT nome FROM public.employees WHERE id::text = current_setting('us0093.com'))), 0)::text
       || ' ao comercial · ' || CASE WHEN bool_and(herdada_do_orcamento) THEN 'herdadas' ELSE 'NEM TODAS' END,
       json_agg(json_build_object('v', planned_value, 'para', paid_to, 'pct', commission_percent))::text
  FROM public.project_commissions WHERE project_id = current_setting('us0093.proj_a')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't13 o contato da Oportunidade como stakeholder (projeto e conta)', 'projeto: Contato ensaio A decision_maker Diretora · conta: 1',
       'projeto: ' || coalesce(string_agg(s.name || ' ' || s.role || ' ' || coalesce(s.job_title, ''), ', '), 'nenhum')
       || ' · conta: ' || (SELECT count(*) FROM public.project_stakeholders k
                            WHERE k.project_id IS NULL AND k.name = 'Contato ensaio A'
                              AND k.client_id = (SELECT client_id FROM public.projects WHERE id = current_setting('us0093.proj_a')::uuid))
  FROM public.project_stakeholders s WHERE s.project_id = current_setting('us0093.proj_a')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't14 contrato herdado de A', 'fixed_scope · orçamento A1',
       coalesce(c.forma_de_receita, '?') || ' · ' || CASE WHEN c.budget_id::text = current_setting('us0093.a1') THEN 'orçamento A1' ELSE 'OUTRO' END
  FROM public.project_contrato c WHERE c.project_id = current_setting('us0093.proj_a')::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't15 B por hora: tarifa, piso, teto, ao bater o teto; sem parcela; valor; CNPJ pendente',
       'hourly · Consultor ensaio 150 10 50 · bloquear · 0 parcelas · 5000 · sem CNPJ, pendente',
       pr.forma_de_receita || ' · ' || (SELECT string_agg(t.cargo || ' ' || t.tarifa::integer || ' ' || t.piso_horas_mes::integer || ' ' || t.teto_horas_mes::integer, ', ')
                                          FROM public.project_tarifas_da_hora t WHERE t.project_id = pr.id)
       || ' · ' || coalesce((SELECT c.ao_bater_o_teto FROM public.project_contrato c WHERE c.project_id = pr.id), '?')
       || ' · ' || (SELECT count(*) FROM public.project_installments i WHERE i.project_id = pr.id) || ' parcelas'
       || ' · ' || (SELECT f.total_value::text FROM public.project_financials f WHERE f.project_id = pr.id)
       || ' · ' || coalesce(pr.cnpj_de_faturamento, 'sem CNPJ') || CASE WHEN pr.cnpj_de_faturamento_confirmado_em IS NULL THEN ', pendente' ELSE ', CONFIRMADO' END
  FROM public.projects pr WHERE pr.id = current_setting('us0093.proj_b', true)::uuid;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't16b F: o CNPJ da matriz vem sugerido, sem confirmação', '93009300000201 · pendente',
       coalesce(pr.cnpj_de_faturamento, 'sem CNPJ') || CASE WHEN pr.cnpj_de_faturamento_confirmado_em IS NULL THEN ' · pendente' ELSE ' · CONFIRMADO' END
  FROM public.projects pr WHERE pr.id = current_setting('us0093.proj_f', true)::uuid;

-- ════════════ o GP do projeto ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0093.gp_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

-- Cenário 6: NF sem o CNPJ confirmado
DO $$ BEGIN
  UPDATE public.project_installments SET status = 'invoiced', invoice_number = 'ENSAIO-F-1'
   WHERE project_id = current_setting('us0093.proj_f')::uuid AND installment_number = 1;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t16 NF emitida no projeto F sem o CNPJ confirmado', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t16 NF emitida no projeto F sem o CNPJ confirmado', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.informar_cnpj_de_faturamento(current_setting('us0093.proj_f')::uuid, '93.009.300/0002-00');
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t17 informar CNPJ inválido', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t17 informar CNPJ inválido', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Cenário 4: a trava
DO $$ BEGIN
  UPDATE public.project_financials SET total_value = 1 WHERE project_id = current_setting('us0093.proj_a')::uuid;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t20 valor do contrato', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t20 valor do contrato', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_installments SET value = value + 1
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 2;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t21 valor da parcela', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t21 valor da parcela', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO public.project_installments (project_id, installment_number, value, due_date)
  VALUES (current_setting('us0093.proj_a')::uuid, 4, 100, current_date);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t22 parcela nova', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t22 parcela nova', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE n integer; BEGIN
  DELETE FROM public.project_installments WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 3;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t23 apagar parcela', 'recusa PU001', 'GRAVOU ' || n);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t23 apagar parcela', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.projects SET success_fee_percent = 10, forma_de_receita = 'success_fee' WHERE id = current_setting('us0093.proj_a')::uuid;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t24 forma de receita / taxa de sucesso', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t24 forma de receita / taxa de sucesso', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.projects SET installments_count = 12 WHERE id = current_setting('us0093.proj_a')::uuid;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t24b quantidade de parcelas do projeto', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t24b quantidade de parcelas do projeto', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_costs SET planned_amount = 1, planned_amount_brl = 1
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND category = 'travel';
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t25 planejado do custo herdado', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t25 planejado do custo herdado', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE n integer; BEGIN
  DELETE FROM public.project_costs WHERE project_id = current_setting('us0093.proj_a')::uuid AND category = 'other';
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t26 apagar custo herdado', 'recusa PU001', 'GRAVOU ' || n);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t26 apagar custo herdado', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_commissions SET planned_value = 1 WHERE project_id = current_setting('us0093.proj_a')::uuid AND paid_to IS NOT NULL;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t27 valor da comissão herdada', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t27 valor da comissão herdada', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE n integer; BEGIN
  UPDATE public.project_tarifas_da_hora SET tarifa = 1 WHERE project_id = current_setting('us0093.proj_b')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t28 tarifa herdada (B)', 'recusa 42501', 'GRAVOU ' || n);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t28 tarifa herdada (B)', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE n integer; BEGIN
  UPDATE public.project_contrato SET ao_bater_o_teto = 'lancar_cobrando' WHERE project_id = current_setting('us0093.proj_b')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t28b contrato herdado', 'recusa 42501', 'GRAVOU ' || n);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t28b contrato herdado', 'recusa 42501', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_cost_months SET planned_value = 1
   WHERE cost_id IN (SELECT id FROM public.project_costs WHERE project_id = current_setting('us0093.proj_a')::uuid AND category = 'supplier')
     AND month_number = 1;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t29 planejado do mês do custo herdado', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t29 planejado do mês do custo herdado', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Cenário 4, 5 e 7: o que passa
DO $$ BEGIN
  UPDATE public.project_installments SET due_date = due_date + 15
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 1;
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't30 o GP muda o vencimento da parcela 1', 'grava · pelo GP · com data · 3333.33',
         'grava · ' || CASE WHEN datas_alteradas_por::text = current_setting('us0093.gp') THEN 'pelo GP' ELSE 'SEM QUEM' END
         || ' · ' || CASE WHEN datas_alteradas_em IS NOT NULL THEN 'com data' ELSE 'SEM DATA' END || ' · ' || value::text
    FROM public.project_installments WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 1;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t30 o GP muda o vencimento da parcela 1', 'grava · pelo GP · com data · 3333.33', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_installments SET status = 'invoiced', invoice_number = 'ENSAIO-A-1'
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 1;
  UPDATE public.project_installments SET status = 'received', payment_date = current_date
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 1;
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't32 baixa: NF emitida e recebida (CNPJ confirmado)', 'received', status::text
    FROM public.project_installments WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 1;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t32 baixa: NF emitida e recebida (CNPJ confirmado)', 'received', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_costs SET status = 'paid', actual_amount = 280, actual_amount_brl = 280, paid_at = current_date
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND category = 'travel';
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't33 realizado do custo herdado (pago)', 'paid 280 · planejado 300', status || ' ' || actual_amount::text || ' · planejado ' || planned_amount::text
    FROM public.project_costs WHERE project_id = current_setting('us0093.proj_a')::uuid AND category = 'travel';
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t33 realizado do custo herdado (pago)', 'paid 280 · planejado 300', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE n integer; BEGIN
  UPDATE public.project_commissions SET is_paid = true, paid_date = current_date
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND paid_to IS NULL;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t34 pagamento da comissão herdada', 'grava 3', 'grava ' || n);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t34 pagamento da comissão herdada', 'grava 3', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v_papel uuid; v_novo uuid; BEGIN
  SELECT id INTO v_papel FROM public.project_members WHERE project_id = current_setting('us0093.proj_a')::uuid LIMIT 1;
  UPDATE public.project_members SET role = 'Dev ensaio (dividido)', seniority = 'senior' WHERE id = v_papel;
  UPDATE public.project_member_months SET hours = 20 WHERE project_member_id = v_papel;
  INSERT INTO public.project_members (project_id, role, seniority, hourly_rate, hours_per_month)
  VALUES (current_setting('us0093.proj_a')::uuid, 'Dev ensaio (outra metade)', 'pleno', 100, 0) RETURNING id INTO v_novo;
  INSERT INTO public.project_member_months (project_member_id, month_number, hours) SELECT v_novo, m, 20 FROM generate_series(1, 3) m;
  DELETE FROM public.project_member_months WHERE project_member_id = v_novo AND month_number = 3;
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't35 o GP divide o papel herdado, muda horas e remove um mês', '2 papéis · 100 h',
         count(DISTINCT m.id) || ' papéis · ' || sum(mm.hours)::integer || ' h'
    FROM public.project_members m JOIN public.project_member_months mm ON mm.project_member_id = m.id
   WHERE m.project_id = current_setting('us0093.proj_a')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t35 o GP divide o papel herdado, muda horas e remove um mês', '2 papéis · 100 h', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.registrar_aditivo(current_setting('us0093.proj_a')::uuid, 600, 0, NULL, '[]'::jsonb, 'Ensaio US-0093');
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe)
  SELECT 't36 aditivo do GP (600, dentro da regra) muda o contrato e as parcelas a receber', '10600.00 = soma das parcelas',
         f.total_value::text || CASE WHEN f.total_value = (SELECT sum(i.value) FROM public.project_installments i WHERE i.project_id = f.project_id)
                                     THEN ' = soma das parcelas' ELSE ' ≠ SOMA DAS PARCELAS' END,
         (SELECT json_agg(json_build_object('n', i.installment_number, 'v', i.value) ORDER BY i.installment_number)
            FROM public.project_installments i WHERE i.project_id = f.project_id)::text
    FROM public.project_financials f WHERE f.project_id = current_setting('us0093.proj_a')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t36 aditivo do GP (600, dentro da regra) muda o contrato e as parcelas a receber', '10600.00 = soma das parcelas', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  INSERT INTO public.project_costs (project_id, category, description, planned_amount, planned_amount_brl, month_number)
  VALUES (current_setting('us0093.proj_a')::uuid, 'other', 'Custo novo do GP (ensaio)', 10, 10, 2);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t37 custo novo do GP no projeto do Ganho', 'grava', 'grava');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t37 custo novo do GP no projeto do Ganho', 'grava', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

-- Front antigo: o "Criar projeto do ganho" de D pelos inserts do front (projectService.create).
DO $$ DECLARE v uuid; BEGIN
  INSERT INTO public.projects (tenant_id, client_id, manager_id, budget_id, name, start_date, end_date, payment_method,
                               installments_count, due_day, status, duration_months, prospect_id)
  VALUES (current_setting('us0093.tenant')::uuid,
          (SELECT client_id FROM public.prospect_companies WHERE id = current_setting('us0093.empresa_d')::uuid),
          current_setting('us0093.gp')::uuid, current_setting('us0093.d1')::uuid, 'Ensaio US-0093 D (front antigo)',
          current_date, current_date + 90, 'mensal', 1, 10, 'planning', 3, current_setting('us0093.d')::uuid)
  RETURNING id INTO v;
  PERFORM set_config('us0093.proj_d', v::text, true);
  INSERT INTO public.project_financials (project_id, total_value) VALUES (v, 2000)
  ON CONFLICT (project_id) DO UPDATE SET total_value = EXCLUDED.total_value;
  INSERT INTO public.project_installments (project_id, installment_number, value, due_date) VALUES (v, 1, 2000, current_date + 30);
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't39 o "Criar projeto do ganho" antigo (inserts do front)', 'grava · sem a origem · 2000',
         'grava · ' || CASE WHEN p.nasceu_do_ganho THEN 'COM ORIGEM' ELSE 'sem a origem' END
         || ' · ' || (SELECT total_value::text FROM public.project_financials WHERE project_id = v)
    FROM public.projects p WHERE p.id = v;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t39 o "Criar projeto do ganho" antigo (inserts do front)', 'grava · sem a origem · 2000', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_installments SET value = 1500 WHERE project_id = current_setting('us0093.proj_d')::uuid;
  UPDATE public.project_financials SET total_value = 1500 WHERE project_id = current_setting('us0093.proj_d')::uuid;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t40 valor da parcela e do contrato no projeto antigo', 'grava (sem trava)', 'grava (sem trava)');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t40 valor da parcela e do contrato no projeto antigo', 'grava (sem trava)', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ════════════ o financeiro (sem gerir os projetos) ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0093.fin_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  UPDATE public.project_installments SET invoice_date = invoice_date + 3
   WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 2;
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't31 o financeiro muda a data de emissão da NF da parcela 2', 'grava · pelo financeiro · com data',
         'grava · ' || CASE WHEN datas_alteradas_por::text = current_setting('us0093.fin') THEN 'pelo financeiro' ELSE 'SEM QUEM' END
         || ' · ' || CASE WHEN datas_alteradas_em IS NOT NULL THEN 'com data' ELSE 'SEM DATA' END
    FROM public.project_installments WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 2;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t31 o financeiro muda a data de emissão da NF da parcela 2', 'grava · pelo financeiro · com data', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  PERFORM public.informar_cnpj_de_faturamento(current_setting('us0093.proj_f')::uuid, '93.009.300/0002-01');
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't18 o financeiro informa o CNPJ de F', '93009300000201 · confirmado pelo financeiro',
         cnpj_de_faturamento || ' · ' || CASE WHEN cnpj_de_faturamento_confirmado_por::text = current_setting('us0093.fin') THEN 'confirmado pelo financeiro' ELSE 'OUTRO' END
    FROM public.projects WHERE id = current_setting('us0093.proj_f')::uuid;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t18 o financeiro informa o CNPJ de F', '93009300000201 · confirmado pelo financeiro', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ BEGIN
  UPDATE public.project_installments SET status = 'invoiced', invoice_number = 'ENSAIO-F-1'
   WHERE project_id = current_setting('us0093.proj_f')::uuid AND installment_number = 1;
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't19 NF emitida depois do CNPJ', 'invoiced', status::text
    FROM public.project_installments WHERE project_id = current_setting('us0093.proj_f')::uuid AND installment_number = 1;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t19 NF emitida depois do CNPJ', 'invoiced', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ════════════ quem não edita a Prospecção, e o comercial de novo ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0093.sem_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  PERFORM public.criar_projeto_do_ganho(current_setting('us0093.e')::uuid, current_setting('us0093.gp')::uuid, current_setting('us0093.datas_e')::jsonb);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t44 sem prospeccao:editar cria o projeto do Ganho E', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t44 sem prospeccao:editar cria o projeto do Ganho E', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0093.com_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ BEGIN
  PERFORM public.criar_projeto_do_ganho(current_setting('us0093.d')::uuid, current_setting('us0093.gp')::uuid, '[{"vencimento":"2027-01-10","emissao":"2027-01-01"}]'::jsonb);
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t41 criar_projeto_do_ganho de D, que já tem projeto', 'recusa PU001', 'GRAVOU');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t41 criar_projeto_do_ganho de D, que já tem projeto', 'recusa PU001', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

DO $$ DECLARE v uuid; BEGIN
  v := public.criar_projeto_do_ganho(current_setting('us0093.e')::uuid, current_setting('us0093.gp')::uuid, current_setting('us0093.datas_e')::jsonb);
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't42 Ganho de E na janela (sem projeto) e o projeto depois', 'grava · com a origem · 3000.00',
         'grava · ' || CASE WHEN p.nasceu_do_ganho THEN 'com a origem' ELSE 'SEM ORIGEM' END
         || ' · ' || (SELECT sum(i.value)::text FROM public.project_installments i WHERE i.project_id = v)
    FROM public.projects p WHERE p.id = v;
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t42 Ganho de E na janela (sem projeto) e o projeto depois', 'grava · com a origem · 3000.00', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

-- ---------- Cenário 9: a conciliação casa pelo CNPJ de faturamento (como postgres) ----------
DO $$
DECLARE
  v_conexao uuid;
  v_ca_fat uuid;
  v_ca_matriz uuid;
  v_par2 uuid;
  v_par3 uuid;
BEGIN
  SELECT id INTO v_conexao FROM public.conta_azul_connections WHERE tenant_id = current_setting('us0093.tenant')::uuid LIMIT 1;
  IF v_conexao IS NULL THEN
    INSERT INTO public.conta_azul_connections (tenant_id, ca_company_id) VALUES (current_setting('us0093.tenant')::uuid, 'ensaio-us-0093')
    RETURNING id INTO v_conexao;
  END IF;
  SELECT id INTO v_par2 FROM public.project_installments WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 2;
  SELECT id INTO v_par3 FROM public.project_installments WHERE project_id = current_setting('us0093.proj_a')::uuid AND installment_number = 3;
  UPDATE public.project_installments SET invoice_number = 'ENSAIO-0093-NF2' WHERE id = v_par2;
  UPDATE public.project_installments SET invoice_number = 'ENSAIO-0093-NF3' WHERE id = v_par3;
  INSERT INTO public.conta_azul_installments (tenant_id, connection_id, ca_installment_id, kind, status, person_document, invoice_number, gross_amount, due_date)
  VALUES (current_setting('us0093.tenant')::uuid, v_conexao, 'ensaio-0093-fat', 'receita', 'em_aberto', '93009310000158', 'ENSAIO-0093-NF2', 3633.33,
          (SELECT due_date FROM public.project_installments WHERE id = v_par2))
  RETURNING id INTO v_ca_fat;
  INSERT INTO public.conta_azul_installments (tenant_id, connection_id, ca_installment_id, kind, status, person_document, invoice_number, gross_amount, due_date)
  VALUES (current_setting('us0093.tenant')::uuid, v_conexao, 'ensaio-0093-matriz', 'receita', 'em_aberto', '93009300000112', 'ENSAIO-0093-NF3', 3633.34,
          (SELECT due_date FROM public.project_installments WHERE id = v_par3))
  RETURNING id INTO v_ca_matriz;
  PERFORM public.conta_azul_reconcile_receivables(current_setting('us0093.tenant')::uuid);
  INSERT INTO us0093_ensaio (prova, esperado, resultado)
  SELECT 't47 conciliação: NF + CNPJ de faturamento casa; NF + CNPJ da matriz não', '1 forte pelo CNPJ de faturamento · 0 pela matriz',
         (SELECT count(*) FROM public.conta_azul_matches m WHERE m.installment_id = v_par2 AND m.conta_azul_installment_id = v_ca_fat AND m.strength = 'forte')
         || ' forte pelo CNPJ de faturamento · '
         || (SELECT count(*) FROM public.conta_azul_matches m WHERE m.conta_azul_installment_id = v_ca_matriz) || ' pela matriz';
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t47 conciliação pelo CNPJ de faturamento', '1 forte pelo CNPJ de faturamento · 0 pela matriz', 'erro ' || SQLSTATE, SQLERRM);
END $$;

-- ════════════ o admin exclui o projeto B (sem lançamento) ════════════
SELECT set_config('request.jwt.claims', json_build_object('sub', current_setting('us0093.adm_uid'), 'role', 'authenticated')::text, true);
SET LOCAL ROLE authenticated;

DO $$ DECLARE n integer; BEGIN
  DELETE FROM public.projects WHERE id = current_setting('us0093.proj_b')::uuid;
  GET DIAGNOSTICS n = ROW_COUNT;
  INSERT INTO us0093_ensaio (prova, esperado, resultado) VALUES ('t49 o admin exclui o projeto B (sem lançamento): a trava não barra a cascata', 'grava 1', 'grava ' || n);
EXCEPTION WHEN OTHERS THEN
  INSERT INTO us0093_ensaio (prova, esperado, resultado, detalhe) VALUES ('t49 o admin exclui o projeto B (sem lançamento): a trava não barra a cascata', 'grava 1', 'recusa ' || SQLSTATE, SQLERRM);
END $$;

RESET ROLE;

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't48b os CNPJs de faturamento do projeto só pela conciliação: fora da API, com a chave de serviço',
       'authenticated não · anon não · service_role sim',
       'authenticated ' || CASE WHEN has_function_privilege('authenticated', 'public.cnpjs_de_faturamento_do_projeto(uuid)', 'EXECUTE') THEN 'sim' ELSE 'não' END
       || ' · anon ' || CASE WHEN has_function_privilege('anon', 'public.cnpjs_de_faturamento_do_projeto(uuid)', 'EXECUTE') THEN 'sim' ELSE 'não' END
       || ' · service_role ' || CASE WHEN has_function_privilege('service_role', 'public.cnpjs_de_faturamento_do_projeto(uuid)', 'EXECUTE')
                                      AND has_function_privilege('service_role', 'public.conta_azul_reconcile_receivables(uuid)', 'EXECUTE') THEN 'sim' ELSE 'não' END;

-- ---------- o rollback desfaz tudo (como postgres) ----------
-- ════════════ rollback: início — 20261203190000_ganho_cria_o_projeto_rollback.sql ════════════
-- Rollback de 20261203190000: sai o projeto criado pelo Ganho (US-0093).
-- Os projetos que já nasceram do Ganho continuam como estão (projeto, parcelas, papéis, custos,
-- comissões e stakeholders), sem a trava; perdem a origem, a forma de receita, o CNPJ de faturamento
-- e o contrato e as tarifas herdados (colunas e tabelas removidas). Quem mudou as datas da parcela e
-- a marca de herdado nos custos e nas comissões também se perdem.
-- A conciliação volta a casar pelo CNPJ do cliente: as duas funções da Conta Azul voltam ao corpo de
-- produção conferido em 03/12/2026 (pg_get_functiondef), recriadas antes de tirar o que elas usam.
-- mark_prospect_won não muda nesta migration: nada a voltar.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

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
  WITH pulse AS (
    SELECT i.id, i.value, i.due_date,
           public.conta_azul_nf_key(i.invoice_number) AS nf,
           doc.cnpj
      FROM public.project_installments i
      JOIN public.projects pr ON pr.id = i.project_id AND pr.tenant_id = p_tenant_id
      LEFT JOIN LATERAL public.cnpjs_do_cliente(pr.client_id) AS doc(cnpj) ON true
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
      LEFT JOIN LATERAL public.cnpjs_do_cliente(pr.client_id) AS doc(cnpj) ON true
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
$function$

;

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
      SELECT k.id, k.company_name
        FROM public.clients k
       WHERE k.tenant_id = p_tenant_id
         AND f.person_document IS NOT NULL
         AND f.person_document IN (SELECT public.cnpjs_do_cliente(k.id))
       LIMIT 1
    ) cl ON true
   GROUP BY f.person_ca_id, f.person_document, cl.id, cl.company_name
   ORDER BY sum(coalesce(f.gross_amount, 0)) DESC
$function$

;

DROP TRIGGER IF EXISTS trg_projects_trava_do_ganho ON public.projects;
DROP TRIGGER IF EXISTS trg_project_financials_trava_do_ganho ON public.project_financials;
DROP TRIGGER IF EXISTS trg_project_financials_trava_do_ganho_ao_apagar ON public.project_financials;
DROP TRIGGER IF EXISTS trg_project_installments_trava_do_ganho ON public.project_installments;
DROP TRIGGER IF EXISTS trg_project_installments_trava_do_ganho_valor ON public.project_installments;
DROP TRIGGER IF EXISTS trg_project_installments_quem_mudou_as_datas ON public.project_installments;
DROP TRIGGER IF EXISTS trg_project_installments_nf_exige_cnpj ON public.project_installments;
DROP TRIGGER IF EXISTS trg_project_costs_trava_do_ganho ON public.project_costs;
DROP TRIGGER IF EXISTS trg_project_costs_trava_do_ganho_ao_apagar ON public.project_costs;
DROP TRIGGER IF EXISTS trg_project_cost_months_trava_do_ganho ON public.project_cost_months;
DROP TRIGGER IF EXISTS trg_project_commissions_trava_do_ganho ON public.project_commissions;
DROP TRIGGER IF EXISTS trg_project_commissions_trava_do_ganho_ao_apagar ON public.project_commissions;

DROP FUNCTION IF EXISTS public.travar_projeto_do_ganho();
DROP FUNCTION IF EXISTS public.travar_valor_do_contrato_do_ganho();
DROP FUNCTION IF EXISTS public.travar_parcelas_do_ganho();
DROP FUNCTION IF EXISTS public.travar_custos_do_ganho();
DROP FUNCTION IF EXISTS public.travar_meses_dos_custos_do_ganho();
DROP FUNCTION IF EXISTS public.travar_comissoes_do_ganho();
DROP FUNCTION IF EXISTS public.registrar_quem_mudou_as_datas_da_parcela();
DROP FUNCTION IF EXISTS public.nf_exige_cnpj_de_faturamento();
DROP FUNCTION IF EXISTS public.projeto_nasceu_do_ganho(uuid);
DROP FUNCTION IF EXISTS public.informar_cnpj_de_faturamento(uuid, text);
DROP FUNCTION IF EXISTS public.cnpjs_de_faturamento_do_projeto(uuid);
DROP FUNCTION IF EXISTS public.registrar_ganho_com_projeto(uuid, date, uuid, jsonb, uuid, text, boolean, uuid);
DROP FUNCTION IF EXISTS public.criar_projeto_do_ganho(uuid, uuid, jsonb, text, boolean);
DROP FUNCTION IF EXISTS public._ganho_confere_oportunidade(public.prospects);
DROP FUNCTION IF EXISTS public._ganho_insere_projeto(public.prospects, public.budgets, uuid, uuid, text, boolean, jsonb);
DROP FUNCTION IF EXISTS public._ganho_confere_gp(uuid, uuid);
DROP FUNCTION IF EXISTS public._ganho_cria_stakeholders(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public._ganho_cria_comissoes(uuid, uuid);
DROP FUNCTION IF EXISTS public._ganho_cria_custos(uuid, uuid, integer);
DROP FUNCTION IF EXISTS public._ganho_cria_papeis(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public._ganho_cria_parcelas(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS public._ganho_confere_parcelas(uuid, jsonb);
DROP FUNCTION IF EXISTS public._ganho_cnpj(text, uuid);
DROP FUNCTION IF EXISTS public.gestores_de_projeto(uuid);
DROP FUNCTION IF EXISTS public.parcelas_do_ganho(uuid);
DROP FUNCTION IF EXISTS public.quantas_parcelas_do_ganho(text, integer, integer, numeric);

DROP TABLE IF EXISTS public.project_tarifas_da_hora;
DROP TABLE IF EXISTS public.project_contrato;

ALTER TABLE public.project_commissions DROP COLUMN IF EXISTS herdada_do_orcamento;
ALTER TABLE public.project_costs DROP COLUMN IF EXISTS herdado_do_orcamento;
ALTER TABLE public.project_installments DROP COLUMN IF EXISTS datas_alteradas_em;
ALTER TABLE public.project_installments DROP COLUMN IF EXISTS datas_alteradas_por;
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_cnpj_de_faturamento_valido;
ALTER TABLE public.projects DROP CONSTRAINT IF EXISTS projects_forma_de_receita_valida;
ALTER TABLE public.projects DROP COLUMN IF EXISTS cnpj_de_faturamento_confirmado_por;
ALTER TABLE public.projects DROP COLUMN IF EXISTS cnpj_de_faturamento_confirmado_em;
ALTER TABLE public.projects DROP COLUMN IF EXISTS cnpj_de_faturamento;
ALTER TABLE public.projects DROP COLUMN IF EXISTS forma_de_receita;
ALTER TABLE public.projects DROP COLUMN IF EXISTS nasceu_do_ganho;

DROP FUNCTION IF EXISTS public.cnpj_valido(text);

-- ════════════ rollback: fim ════════════

INSERT INTO us0093_ensaio (prova, esperado, resultado)
SELECT 't50 o rollback tira funções, tabelas e colunas e a conciliação volta ao CNPJ do cliente', 'nada da US-0093',
       CASE WHEN to_regproc('public.criar_projeto_do_ganho') IS NULL AND to_regproc('public.projeto_nasceu_do_ganho') IS NULL
                 AND to_regclass('public.project_contrato') IS NULL AND to_regclass('public.project_tarifas_da_hora') IS NULL
                 AND NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public'
                                   AND column_name IN ('nasceu_do_ganho', 'cnpj_de_faturamento', 'datas_alteradas_por', 'herdado_do_orcamento', 'herdada_do_orcamento'))
                 AND pg_get_functiondef('public.conta_azul_reconcile_receivables(uuid)'::regprocedure) LIKE '%cnpjs_do_cliente%'
                 AND pg_get_functiondef('public.conta_azul_reconcile_receivables(uuid)'::regprocedure) NOT LIKE '%cnpjs_de_faturamento_do_projeto%'
                 AND pg_get_functiondef('public.conta_azul_revenue_outside_projects(uuid, date, date)'::regprocedure) NOT LIKE '%cnpj_de_faturamento%'
            THEN 'nada da US-0093' ELSE 'SOBROU' END;

-- ---------- resultado (único SELECT final) ----------
SELECT ordem, CASE WHEN resultado = esperado THEN 'ok' ELSE 'FALHOU' END AS situacao,
       prova, esperado, resultado, detalhe
  FROM us0093_ensaio ORDER BY ordem;
