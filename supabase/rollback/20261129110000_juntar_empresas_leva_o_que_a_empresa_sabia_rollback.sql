-- Rollback de 20261129110000: volta a juntar_empresas da 20261129100000.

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

  UPDATE public.prospect_companies
     SET filiais = v_filiais,
         client_id = coalesce(v_para.client_id, v_de.client_id)
   WHERE id = v_para.id;
  RETURN v_para.id;
END;
$$;
