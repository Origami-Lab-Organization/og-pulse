-- US-0058 — orçamento da Oportunidade qualificada, com serviço e estados (épico 3, Orçamento composto).
--
-- Parte que entra em produção antes do merge (só acrescenta; o front em produção, que usa "active"
-- e "proposal", continua funcionando). O de-para dos estados antigos e a trava de etapa vão na
-- 20261130110000, que só roda no merge, junto com o front novo.
--
-- 1. Capacidade `orcamento:registrar-resposta` (Aceito ou Recusado): nasce com o comercial
--    (`prospeccao:editar`) e o admin (`configuracao:editar`); ajusta-se em Perfis.
-- 2. Colunas do orçamento: serviço e modelo de receita do catálogo (US-0046), chance da receita
--    ponderada, versão comercial e quando e por quem foi enviado e respondido.
-- 3. `comercial_settings`: validade padrão do orçamento (15 dias), que o admin configura.
-- 4. Funções dos estados: enviar, registrar a resposta, prorrogar a validade e nova versão. Os
--    estados novos só mudam por elas (guarda no gatilho); um aceito por Oportunidade (índice).
-- 5. Vencido sozinho: todo dia, o Enviado com a validade passada vira Vencido.
--
-- Rollback: supabase/rollback/20261130100000_orcamento_estados_e_validade_rollback.sql

-- 1. Capacidade -------------------------------------------------------------------------------------

INSERT INTO public.capabilities (key, domain, label, description, is_sensitive) VALUES
  ('orcamento:registrar-resposta', 'orcamento', 'Registrar a resposta do cliente ao orçamento',
   'Marca o orçamento enviado como Aceito ou Recusado, conforme a resposta do cliente.', false)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.role_capabilities DISABLE TRIGGER trg_role_capabilities_keeps_admin;
ALTER TABLE public.user_capability_overrides DISABLE TRIGGER trg_user_capability_overrides_keeps_admin;

INSERT INTO public.role_capabilities (role_id, capability, enabled)
SELECT DISTINCT rc.role_id, 'orcamento:registrar-resposta', true
FROM public.role_capabilities rc
WHERE rc.capability IN ('prospeccao:editar', 'configuracao:editar') AND rc.enabled
ON CONFLICT (role_id, capability) DO NOTHING;

INSERT INTO public.default_role_capabilities (role_name, capability)
SELECT DISTINCT drc.role_name, 'orcamento:registrar-resposta'
FROM public.default_role_capabilities drc
WHERE drc.capability IN ('prospeccao:editar', 'configuracao:editar')
ON CONFLICT (role_name, capability) DO NOTHING;

INSERT INTO public.user_capability_overrides (user_id, tenant_id, capability, enabled, reason)
SELECT DISTINCT ON (o.user_id, o.tenant_id) o.user_id, o.tenant_id, 'orcamento:registrar-resposta', o.enabled,
       'espelhamento de prospeccao:editar (US-0058, 30/11/2026)'
FROM public.user_capability_overrides o
WHERE o.capability = 'prospeccao:editar'
ORDER BY o.user_id, o.tenant_id
ON CONFLICT (user_id, tenant_id, capability) DO NOTHING;

ALTER TABLE public.user_capability_overrides ENABLE TRIGGER trg_user_capability_overrides_keeps_admin;
ALTER TABLE public.role_capabilities ENABLE TRIGGER trg_role_capabilities_keeps_admin;

-- 2. Colunas do orçamento ---------------------------------------------------------------------------

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS revenue_model_id uuid REFERENCES public.service_revenue_models(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS chance_percent numeric(5,2) CHECK (chance_percent IS NULL OR chance_percent BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS versao integer NOT NULL DEFAULT 1 CHECK (versao >= 1),
  ADD COLUMN IF NOT EXISTS enviado_em timestamptz,
  ADD COLUMN IF NOT EXISTS respondido_em timestamptz,
  ADD COLUMN IF NOT EXISTS respondido_por uuid REFERENCES public.employees(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.budgets.versao IS
  'US-0058: versão comercial. Sobe quando um orçamento enviado, recusado ou vencido é refeito; o '
  'histórico de cada salvamento continua em budget_versions.';
COMMENT ON COLUMN public.budgets.chance_percent IS
  'US-0058: chance da receita ponderada; nasce da chance padrão do serviço e o comercial ajusta.';

-- Um aceito por Oportunidade (os "active" de antes do de-para não contam).
CREATE UNIQUE INDEX IF NOT EXISTS budgets_um_aceito_por_oportunidade
  ON public.budgets (prospect_id) WHERE status = 'approved' AND prospect_id IS NOT NULL;

-- 3. Validade padrão --------------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.comercial_settings (
  tenant_id               uuid        PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  validade_orcamento_dias integer     NOT NULL DEFAULT 15 CHECK (validade_orcamento_dias BETWEEN 1 AND 365),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  updated_by              uuid        REFERENCES auth.users(id) ON DELETE SET NULL
);

COMMENT ON TABLE public.comercial_settings IS
  'US-0058: configurações do comercial por tenant; sem linha, vale o padrão (validade de 15 dias).';

ALTER TABLE public.comercial_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Comercial lê as configurações do comercial"
  ON public.comercial_settings FOR SELECT TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'orcamento:ler')
         OR public.has_capability(auth.uid(), tenant_id, 'prospeccao:ler')
         OR public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

CREATE POLICY "Admin grava as configurações do comercial"
  ON public.comercial_settings FOR INSERT TO authenticated
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

CREATE POLICY "Admin muda as configurações do comercial"
  ON public.comercial_settings FOR UPDATE TO authenticated
  USING (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'))
  WITH CHECK (public.has_capability(auth.uid(), tenant_id, 'configuracao:editar'));

GRANT SELECT, INSERT, UPDATE ON public.comercial_settings TO authenticated;

CREATE OR REPLACE FUNCTION public.validade_padrao_do_orcamento(p_tenant uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT s.validade_orcamento_dias FROM public.comercial_settings s WHERE s.tenant_id = p_tenant), 15);
$$;

REVOKE ALL ON FUNCTION public.validade_padrao_do_orcamento(uuid) FROM PUBLIC, anon, authenticated;

-- 4. Estados ----------------------------------------------------------------------------------------
--
-- Rascunho (draft) → Enviado (sent) → Aceito (approved) ou Recusado (rejected); Enviado sem resposta
-- vira Vencido (expired), que pode ser prorrogado (volta a Enviado). Enviado, Recusado e Vencido
-- podem virar versão nova, em Rascunho. Os estados novos só mudam pelas funções abaixo, que ligam a
-- marca local `pulse.orcamento_estado`; os antigos (active, proposal, negotiation) seguem livres até
-- o de-para.

CREATE OR REPLACE FUNCTION public.budgets_guarda_estado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NEW.status IN ('draft', 'sent', 'approved', 'rejected', 'expired')
     AND coalesce(current_setting('pulse.orcamento_estado', true), 'off') <> 'on' THEN
    RAISE EXCEPTION 'Use as ações do orçamento para mudar o estado.' USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS budgets_guarda_estado ON public.budgets;
CREATE TRIGGER budgets_guarda_estado
  BEFORE UPDATE OF status ON public.budgets
  FOR EACH ROW EXECUTE FUNCTION public.budgets_guarda_estado();

-- Lê o orçamento e confere o tenant e a capacidade de quem chama.
CREATE OR REPLACE FUNCTION public.orcamento_para_mudar(p_id uuid, p_capacidade text)
RETURNS public.budgets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE;
BEGIN
  SELECT * INTO v_orcamento FROM public.budgets WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR NOT public.has_capability(auth.uid(), v_orcamento.tenant_id, p_capacidade) THEN
    RAISE EXCEPTION 'Orçamento não encontrado ou sem permissão.' USING ERRCODE = 'PU001';
  END IF;
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  RETURN v_orcamento;
END;
$$;

REVOKE ALL ON FUNCTION public.orcamento_para_mudar(uuid, text) FROM PUBLIC, anon, authenticated;

-- Enviar: só o Rascunho (e os "proposal"/"negotiation" de antes), sem aprovação de margem pendente.
-- A validade é a informada; sem ela, hoje + a validade padrão do tenant.
CREATE OR REPLACE FUNCTION public.enviar_orcamento(p_id uuid, p_validade date DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_para_mudar(p_id, 'orcamento:editar');
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF v_orcamento.status NOT IN ('draft', 'proposal', 'negotiation') THEN
    RAISE EXCEPTION 'Só o rascunho pode ser enviado.' USING ERRCODE = 'PU001';
  END IF;
  IF coalesce(v_orcamento.margin_override_pending, false) THEN
    RAISE EXCEPTION 'A margem abaixo do mínimo espera a aprovação do admin.' USING ERRCODE = 'PU001';
  END IF;
  IF p_validade IS NOT NULL AND p_validade < v_hoje THEN
    RAISE EXCEPTION 'A validade não pode ser no passado.' USING ERRCODE = 'PU001';
  END IF;
  UPDATE public.budgets
     SET status = 'sent',
         valid_until = coalesce(p_validade, v_hoje + public.validade_padrao_do_orcamento(v_orcamento.tenant_id)),
         enviado_em = now()
   WHERE id = p_id;
END;
$$;

-- Resposta do cliente: Aceito ou Recusado. Aceitar vale também para o que ainda não saiu como
-- Enviado (o Ganho de hoje marca o orçamento da Oportunidade); recusar, só o Enviado ou o Vencido.
CREATE OR REPLACE FUNCTION public.registrar_resposta_do_orcamento(p_id uuid, p_aceito boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_para_mudar(p_id, 'orcamento:registrar-resposta');
  v_pode_aceitar boolean := v_orcamento.status IN ('draft', 'sent', 'expired', 'proposal', 'negotiation');
  v_pode_recusar boolean := v_orcamento.status IN ('sent', 'expired', 'proposal', 'negotiation');
BEGIN
  IF (p_aceito AND NOT v_pode_aceitar) OR (NOT p_aceito AND NOT v_pode_recusar) THEN
    RAISE EXCEPTION 'Este orçamento não está esperando resposta.' USING ERRCODE = 'PU001';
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
$$;

-- Prorrogar: o Enviado ou o Vencido ganha validade nova e fica (ou volta a ficar) Enviado.
CREATE OR REPLACE FUNCTION public.prorrogar_orcamento(p_id uuid, p_validade date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_para_mudar(p_id, 'orcamento:editar');
BEGIN
  IF v_orcamento.status NOT IN ('sent', 'expired') THEN
    RAISE EXCEPTION 'Só o enviado ou o vencido pode ter a validade prorrogada.' USING ERRCODE = 'PU001';
  END IF;
  IF p_validade IS NULL OR p_validade < (now() AT TIME ZONE 'America/Sao_Paulo')::date THEN
    RAISE EXCEPTION 'Informe uma validade de hoje em diante.' USING ERRCODE = 'PU001';
  END IF;
  UPDATE public.budgets SET status = 'sent', valid_until = p_validade WHERE id = p_id;
END;
$$;

-- Nova versão: o Enviado, o Recusado ou o Vencido volta a Rascunho com a versão seguinte. A foto do
-- que foi enviado fica em budget_versions, que o próximo salvamento já grava.
CREATE OR REPLACE FUNCTION public.nova_versao_do_orcamento(p_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_orcamento public.budgets%ROWTYPE := public.orcamento_para_mudar(p_id, 'orcamento:editar');
BEGIN
  IF v_orcamento.status NOT IN ('sent', 'rejected', 'expired', 'proposal', 'negotiation') THEN
    RAISE EXCEPTION 'Este orçamento não pode virar versão nova.' USING ERRCODE = 'PU001';
  END IF;
  UPDATE public.budgets
     SET status = 'draft', versao = v_orcamento.versao + 1,
         enviado_em = NULL, respondido_em = NULL, respondido_por = NULL
   WHERE id = p_id;
  RETURN v_orcamento.versao + 1;
END;
$$;

REVOKE ALL ON FUNCTION public.enviar_orcamento(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.registrar_resposta_do_orcamento(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prorrogar_orcamento(uuid, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.nova_versao_do_orcamento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.enviar_orcamento(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_resposta_do_orcamento(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prorrogar_orcamento(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.nova_versao_do_orcamento(uuid) TO authenticated;

-- 5. Vencido sozinho --------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.vencer_orcamentos()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_vencidos integer;
BEGIN
  PERFORM set_config('pulse.orcamento_estado', 'on', true);
  UPDATE public.budgets
     SET status = 'expired'
   WHERE status = 'sent'
     AND valid_until < (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  GET DIAGNOSTICS v_vencidos = ROW_COUNT;
  RETURN v_vencidos;
END;
$$;

REVOKE ALL ON FUNCTION public.vencer_orcamentos() FROM PUBLIC, anon, authenticated;

SELECT cron.unschedule('vencer-orcamentos-diario')
 WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'vencer-orcamentos-diario');
-- 03:05 UTC = 00:05 em Brasília.
SELECT cron.schedule('vencer-orcamentos-diario', '5 3 * * *', $job$ SELECT public.vencer_orcamentos(); $job$);
