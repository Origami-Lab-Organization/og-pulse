-- Juntar empresas (US-0050) passa a levar o Estudo da conta (US-0053, US-0057).
--
-- A `juntar_empresas` levava Oportunidades, contatos, sócios e faturamento, mas não o estudo: os
-- pedidos, as versões dos insights e as propostas de porte da empresa que sai eram apagados junto
-- com ela (ON DELETE CASCADE). Agora vão para a empresa que fica. Os gatilhos de guarda de pedidos
-- e propostas não deixam a empresa mudar; só deixam com a marca `pulse.juntar_empresas`, que a
-- função (definer) liga e desliga na própria transação.
--
-- Rollback: supabase/rollback/20261129100000_juntar_empresas_leva_o_estudo_rollback.sql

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


CREATE OR REPLACE FUNCTION public.prospect_insights_pedidos_guarda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.pedido_por := auth.uid();
    NEW.status := 'na_fila';
    NEW.pedido_em := now();
    NEW.orientacao := nullif(btrim(NEW.orientacao), '');
    SELECT pc.tenant_id INTO NEW.tenant_id FROM public.prospect_companies pc WHERE pc.id = NEW.company_id;
    IF NOT public.insights_runner_disponivel() THEN
      RAISE EXCEPTION 'Runner indisponível.' USING ERRCODE = 'PU001';
    END IF;
    RETURN NEW;
  END IF;

  IF coalesce(current_setting('pulse.juntar_empresas', true), 'off') = 'on' THEN
    RETURN NEW; -- juntar_empresas (definer) leva o pedido para a empresa que fica.
  END IF;
  NEW.tenant_id := OLD.tenant_id;
  NEW.company_id := OLD.company_id;
  NEW.pedido_por := OLD.pedido_por;
  NEW.pedido_em := OLD.pedido_em;
  NEW.tema := OLD.tema;
  NEW.orientacao := OLD.orientacao;
  IF NOT ((OLD.status = 'na_fila' AND NEW.status IN ('gerando', 'falhou'))
          OR (OLD.status = 'gerando' AND NEW.status IN ('pronto', 'falhou'))) THEN
    RAISE EXCEPTION 'Mudança de status inválida.' USING ERRCODE = '22023';
  END IF;
  IF NEW.status = 'gerando' THEN
    NEW.iniciado_em := now();
  ELSE
    NEW.concluido_em := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.prospect_porte_propostas_guarda()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.estado := 'proposta';
    NEW.decidida_por := NULL;
    NEW.decidida_em := NULL;
    NEW.criada_em := now();
    SELECT pc.tenant_id INTO NEW.tenant_id FROM public.prospect_companies pc WHERE pc.id = NEW.company_id;
    RETURN NEW;
  END IF;
  IF coalesce(current_setting('pulse.juntar_empresas', true), 'off') = 'on' THEN
    RETURN NEW; -- juntar_empresas (definer) leva a proposta para a empresa que fica.
  END IF;
  IF OLD.estado <> 'proposta' OR NEW.estado NOT IN ('aceita', 'recusada') THEN
    RAISE EXCEPTION 'Esta proposta já foi decidida.' USING ERRCODE = 'PU001';
  END IF;
  NEW.tenant_id := OLD.tenant_id;
  NEW.company_id := OLD.company_id;
  NEW.insight_id := OLD.insight_id;
  NEW.tipo := OLD.tipo;
  NEW.de := OLD.de;
  NEW.ate := OLD.ate;
  NEW.confianca := OLD.confianca;
  NEW.fonte := OLD.fonte;
  NEW.criada_em := OLD.criada_em;
  NEW.decidida_por := public.prospect_employee_da_sessao(OLD.tenant_id);
  NEW.decidida_em := now();
  RETURN NEW;
END;
$$;
