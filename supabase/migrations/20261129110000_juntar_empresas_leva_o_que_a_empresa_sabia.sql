-- Juntar empresas (US-0050) passa a levar o que a empresa que sai sabia (achado da sessão e1,
-- 29/11/2026).
--
-- A empresa que sai é apagada; o que só ela tinha sumia: o retrato da Base (US-0014: fit,
-- funcionários e faturamento estimados, distância e dívida), o porte informado pelo time
-- (US-0056), os canais e o tipo de conta. Agora vão para a empresa que fica, em grupos e só quando
-- ela não tem nada daquele grupo: nada do que a empresa que fica já sabe é sobrescrito.
--
-- Rollback: supabase/rollback/20261129110000_juntar_empresas_leva_o_que_a_empresa_sabia_rollback.sql

CREATE OR REPLACE FUNCTION public.juntar_empresas(p_de uuid, p_para uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_de public.prospect_companies%ROWTYPE;
  v_para public.prospect_companies%ROWTYPE;
  v_filiais text[];
BEGIN
  SELECT * INTO v_de FROM public.prospect_companies WHERE id = p_de FOR UPDATE;
  SELECT * INTO v_para FROM public.prospect_companies WHERE id = p_para FOR UPDATE;
  IF v_de.id IS NULL OR v_para.id IS NULL OR v_de.id = v_para.id OR v_de.tenant_id <> v_para.tenant_id THEN
    RAISE EXCEPTION 'Empresas inválidas para juntar.' USING ERRCODE = '22023';
  END IF;
  IF NOT public.has_capability(auth.uid(), v_para.tenant_id, 'prospeccao:editar') THEN
    RAISE EXCEPTION 'Sem permissão para juntar empresas.' USING ERRCODE = '42501';
  END IF;
  IF v_de.client_id IS NOT NULL AND v_para.client_id IS NOT NULL AND v_de.client_id <> v_para.client_id THEN
    RAISE EXCEPTION 'As duas empresas são clientes diferentes; junte os clientes antes.' USING ERRCODE = '23514';
  END IF;

  UPDATE public.prospects SET company_id = v_para.id WHERE company_id = v_de.id;
  UPDATE public.prospect_contacts SET company_id = v_para.id WHERE company_id = v_de.id;
  UPDATE public.prospect_company_faturamentos SET company_id = v_para.id WHERE company_id = v_de.id;
  DELETE FROM public.prospect_company_partners s
   WHERE s.company_id = v_de.id
     AND EXISTS (SELECT 1 FROM public.prospect_company_partners t WHERE t.company_id = v_para.id AND t.nome = s.nome);
  UPDATE public.prospect_company_partners SET company_id = v_para.id WHERE company_id = v_de.id;

  -- O Estudo da conta (US-0053, US-0057) vai junto: pedidos, versões e propostas de porte. Pedido
  -- ainda aberto da empresa que sai vira falha antes, para não ficar dois abertos no mesmo tema.
  -- Os gatilhos de guarda só deixam a empresa mudar com a marca desta função.
  PERFORM set_config('pulse.juntar_empresas', 'on', true);
  UPDATE public.prospect_insights_pedidos SET status = 'falhou', erro = 'Empresa juntada a outra.'
   WHERE company_id = v_de.id AND status IN ('na_fila', 'gerando');
  UPDATE public.prospect_insights_pedidos SET company_id = v_para.id WHERE company_id = v_de.id;
  UPDATE public.prospect_company_insights SET company_id = v_para.id WHERE company_id = v_de.id;
  UPDATE public.prospect_porte_propostas SET company_id = v_para.id WHERE company_id = v_de.id;
  UPDATE public.prospect_company_estudo SET company_id = v_para.id WHERE company_id = v_de.id;
  PERFORM set_config('pulse.juntar_empresas', 'off', true);

  -- A empresa juntada sai; o CNPJ dela (se for da mesma raiz) e as filiais ficam como filiais.
  v_filiais := v_para.filiais || v_de.filiais;
  IF v_de.cnpj IS NOT NULL AND v_para.cnpj IS NOT NULL AND left(v_de.cnpj, 8) = left(v_para.cnpj, 8) THEN
    v_filiais := v_filiais || v_de.cnpj;
  END IF;
  DELETE FROM public.prospect_companies WHERE id = v_de.id;

  -- O que a empresa que sai sabia e a que fica não sabe vem junto, em grupos (cada grupo só
  -- entra inteiro, e só se a que fica não tiver nada dele): canais e tipo de conta, o retrato da
  -- Base (US-0014) e o porte informado pelo time (US-0056).
  UPDATE public.prospect_companies p
     SET filiais = v_filiais,
         client_id = coalesce(v_para.client_id, v_de.client_id),
         website = coalesce(p.website, v_de.website),
         linkedin_url = coalesce(p.linkedin_url, v_de.linkedin_url),
         instagram_url = coalesce(p.instagram_url, v_de.instagram_url),
         tipo_conta = coalesce(p.tipo_conta, v_de.tipo_conta)
   WHERE p.id = v_para.id;

  IF v_para.base_retrato_em IS NULL AND v_de.base_retrato_em IS NOT NULL THEN
    UPDATE public.prospect_companies
       SET base_funcionarios = v_de.base_funcionarios,
           base_divida_ajuizada = v_de.base_divida_ajuizada,
           base_distancia_km = v_de.base_distancia_km,
           base_faturamento_estimado = v_de.base_faturamento_estimado,
           base_faturamento_base = v_de.base_faturamento_base,
           base_retrato_em = v_de.base_retrato_em
     WHERE id = v_para.id;
  END IF;

  IF v_para.faturamento_anual IS NULL AND v_de.faturamento_anual IS NOT NULL THEN
    UPDATE public.prospect_companies
       SET faturamento_anual = v_de.faturamento_anual,
           faturamento_anual_base = v_de.faturamento_anual_base,
           faturamento_min = v_de.faturamento_min,
           faturamento_max = v_de.faturamento_max,
           faturamento_confianca = v_de.faturamento_confianca,
           faturamento_fonte = v_de.faturamento_fonte
     WHERE id = v_para.id;
  END IF;

  IF v_para.funcionarios_informados IS NULL AND v_para.funcionarios_faixa IS NULL
     AND (v_de.funcionarios_informados IS NOT NULL OR v_de.funcionarios_faixa IS NOT NULL) THEN
    UPDATE public.prospect_companies
       SET funcionarios_informados = v_de.funcionarios_informados,
           funcionarios_faixa = v_de.funcionarios_faixa,
           funcionarios_min = v_de.funcionarios_min,
           funcionarios_max = v_de.funcionarios_max,
           funcionarios_base = v_de.funcionarios_base,
           funcionarios_confianca = v_de.funcionarios_confianca,
           funcionarios_fonte = v_de.funcionarios_fonte
     WHERE id = v_para.id;
  END IF;
  RETURN v_para.id;
END;
$$;
