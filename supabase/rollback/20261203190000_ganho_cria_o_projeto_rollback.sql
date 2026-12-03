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
