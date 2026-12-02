-- Orçamento (01/12/2026): correções achadas no teste de ponta a ponta das US-0060 a US-0064.
--
-- 1. billing_type aceita os formulários novos: 'hourly' (US-0061) e 'indication' (US-0062). Sem isso o
--    banco recusava gravar o orçamento por hora e o por indicação.
-- 2. Registrar o aceite respeita a aprovação pendente: o orçamento com a margem (ou as comissões) fora da
--    regra, ainda sem a decisão do admin, não pode ser aceito — como já não pode ser enviado.
-- 3. avisar_aprovadores_do_orcamento: o pedido de aprovação vai para quem aprova (o admin,
--    `pessoa:editar-papel`, a mesma alçada da caixa de entrada). Antes o app buscava os destinatários em
--    `employees`, que o comercial sem ficha completa não lê: o pedido não chegava a ninguém.
--
-- Acesso: nenhuma capacidade nova. A função exige `orcamento:editar` no tenant do orçamento.

-- ── 1. Formulários novos ─────────────────────────────────────────────────────────────────
ALTER TABLE public.budgets
  DROP CONSTRAINT IF EXISTS budgets_billing_type_check,
  ADD CONSTRAINT budgets_billing_type_check CHECK (
    billing_type = ANY (ARRAY['fixed_scope', 'recurring', 'success_fee', 'no_revenue', 'hourly', 'indication'])
  );

-- ── 2. Aceite com aprovação pendente ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.registrar_resposta_do_orcamento(p_id uuid, p_aceito boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_para_mudar(p_id, 'orcamento:registrar-resposta');
  v_pode_aceitar boolean := v_orcamento.status IN ('draft', 'sent', 'expired', 'proposal', 'negotiation');
  v_pode_recusar boolean := v_orcamento.status IN ('sent', 'expired', 'proposal', 'negotiation');
BEGIN
  IF (p_aceito AND NOT v_pode_aceitar) OR (NOT p_aceito AND NOT v_pode_recusar) THEN
    RAISE EXCEPTION 'Este orçamento não está esperando resposta.' USING ERRCODE = 'PU001';
  END IF;
  IF p_aceito AND coalesce(v_orcamento.margin_override_pending, false) THEN
    RAISE EXCEPTION 'O orçamento fora da regra espera a aprovação do admin.' USING ERRCODE = 'PU001';
  END IF;
  IF p_aceito AND v_orcamento.prospect_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.budgets b
        WHERE b.prospect_id = v_orcamento.prospect_id AND b.id <> p_id AND b.status IN ('approved', 'active')) THEN
    RAISE EXCEPTION 'A Oportunidade já tem um orçamento aceito.' USING ERRCODE = 'PU001';
  END IF;
  UPDATE public.budgets
     SET status = (CASE WHEN p_aceito THEN 'approved' ELSE 'rejected' END)::public.budget_status,
         respondido_em = now(),
         respondido_por = public.prospect_employee_da_sessao(v_orcamento.tenant_id)
   WHERE id = p_id;
END;
$function$;

-- ── 3. Pedido de aprovação para quem aprova ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.avisar_aprovadores_do_orcamento(
  p_budget_id uuid, p_titulo text, p_mensagem text, p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b public.budgets%ROWTYPE;
  v_n integer;
BEGIN
  SELECT * INTO b FROM public.budgets WHERE id = p_budget_id;
  IF b.id IS NULL OR NOT public.has_capability(auth.uid(), b.tenant_id, 'orcamento:editar') THEN
    RAISE EXCEPTION 'Orçamento não encontrado ou sem permissão.' USING ERRCODE = 'PU001';
  END IF;
  INSERT INTO public.notifications (
    tenant_id, recipient_id, type, category, priority, action_type, title, message, reference_id, metadata
  )
  SELECT b.tenant_id, e.id, 'budget_margin_pending', 'budget', 'high', 'approve_reject',
         left(p_titulo, 300), left(p_mensagem, 2000), b.id, coalesce(p_metadata, '{}'::jsonb)
  FROM public.users_with_capability(b.tenant_id, 'pessoa:editar-papel') u
  JOIN public.employees e ON e.auth_id = u.user_id AND e.tenant_id = b.tenant_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.avisar_aprovadores_do_orcamento(uuid, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.avisar_aprovadores_do_orcamento(uuid, text, text, jsonb) TO authenticated;
