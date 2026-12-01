-- US-0066, parte 1 (ADR-0058): super-admin travado e exceção de acesso com data de fim.
--
-- Super-admin: quem criou a conta tem acesso total, que ninguém edita nem remove. Sempre
-- existe no máximo um por conta (é uma coluna de `tenants`, não um perfil), e só ele transfere
-- o papel a outro administrador, pela RPC `transferir_super_admin`. A trava vale no banco:
-- `has_capability` responde "sim" para ele em qualquer capacidade, e os triggers abaixo recusam
-- tirar o perfil dele ou criar exceção para ele. Se ele sair sem transferir, só o suporte da
-- Origami troca (sessão direta no banco ou service role), como já é com o plano.
--
-- Exceção com prazo: `valid_until` (data, no horário de Brasília) é opcional. Depois do dia,
-- `has_capability` deixa de considerar a exceção, e um cron diário apaga as vencidas, o que
-- também recalcula o papel de exibição (trigger da 20261124195000).

-- ---------------------------------------------------------------------------------------------
-- 1. Colunas
-- ---------------------------------------------------------------------------------------------

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS super_admin_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.tenants.super_admin_user_id IS
  'Super-admin da conta (US-0066): acesso total travado. Muda só por transferir_super_admin ou pelo suporte.';

ALTER TABLE public.user_capability_overrides
  ADD COLUMN IF NOT EXISTS valid_until date;

COMMENT ON COLUMN public.user_capability_overrides.valid_until IS
  'Último dia (horário de Brasília) em que a exceção vale. Nulo = sem prazo (US-0066).';

-- ---------------------------------------------------------------------------------------------
-- 2. has_capability: super-admin tem tudo; exceção vencida não conta
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.has_capability(_user_id uuid, _tenant_id uuid, _capability text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.tenant_is_active(_tenant_id)
     AND (
       EXISTS (
         SELECT 1
         FROM public.tenants t
         WHERE t.id = _tenant_id
           AND t.super_admin_user_id = _user_id
       )
       OR COALESCE(
         (
           SELECT o.enabled
           FROM public.user_capability_overrides o
           WHERE o.user_id = _user_id
             AND o.tenant_id = _tenant_id
             AND o.capability = _capability
             AND (o.valid_until IS NULL OR o.valid_until >= (now() AT TIME ZONE 'America/Sao_Paulo')::date)
         ),
         (
           SELECT rc.enabled
           FROM public.user_tenant_roles utr
           JOIN public.role_capabilities rc ON rc.role_id = utr.role_id
           WHERE utr.user_id = _user_id
             AND utr.tenant_id = _tenant_id
             AND rc.capability = _capability
         ),
         false
       )
     );
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Quem pode mudar o super-admin
-- ---------------------------------------------------------------------------------------------

-- Sessão direta no banco não tem claims (''); service role tem 'service_role'. Os dois são o
-- suporte. Quem vem pela API só muda pela RPC, que liga a marca da transação.
--
-- Os dois `coalesce` não são enfeite: sem a marca, `current_setting(..., true)` devolve nulo, a
-- função devolveria nulo, e `IF NOT nulo` não dispara a recusa (a trava deixaria passar).
CREATE OR REPLACE FUNCTION public.pode_mudar_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '') IN ('', 'service_role')
      OR coalesce(current_setting('pulse.transferencia_super_admin', true), '') = 'on'
$$;

CREATE OR REPLACE FUNCTION public.tenants_guarda_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.super_admin_user_id IS DISTINCT FROM OLD.super_admin_user_id AND NOT public.pode_mudar_super_admin() THEN
    RAISE EXCEPTION 'O super-admin só muda por transferência feita por ele mesmo.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tenants_guarda_super_admin ON public.tenants;
CREATE TRIGGER trg_tenants_guarda_super_admin
BEFORE UPDATE OF super_admin_user_id ON public.tenants
FOR EACH ROW EXECUTE FUNCTION public.tenants_guarda_super_admin();

-- ---------------------------------------------------------------------------------------------
-- 4. Ninguém tira o perfil do super-admin nem cria exceção para ele
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.eh_super_admin(_user_id uuid, _tenant_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.tenants t WHERE t.id = _tenant_id AND t.super_admin_user_id = _user_id
  )
$$;

CREATE OR REPLACE FUNCTION public.guarda_perfil_do_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.pode_mudar_super_admin()
     AND public.eh_super_admin(OLD.user_id, OLD.tenant_id)
     AND (TG_OP = 'DELETE' OR NEW.role_id IS DISTINCT FROM OLD.role_id OR NEW.user_id IS DISTINCT FROM OLD.user_id) THEN
    RAISE EXCEPTION 'O perfil do super-admin não muda. Transfira o papel de super-admin antes.'
      USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guarda_perfil_do_super_admin ON public.user_tenant_roles;
CREATE TRIGGER trg_guarda_perfil_do_super_admin
BEFORE UPDATE OR DELETE ON public.user_tenant_roles
FOR EACH ROW EXECUTE FUNCTION public.guarda_perfil_do_super_admin();

CREATE OR REPLACE FUNCTION public.guarda_excecao_do_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.pode_mudar_super_admin() AND public.eh_super_admin(NEW.user_id, NEW.tenant_id) THEN
    RAISE EXCEPTION 'O super-admin tem acesso total; exceção não se aplica a ele.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guarda_excecao_do_super_admin ON public.user_capability_overrides;
CREATE TRIGGER trg_guarda_excecao_do_super_admin
BEFORE INSERT OR UPDATE ON public.user_capability_overrides
FOR EACH ROW EXECUTE FUNCTION public.guarda_excecao_do_super_admin();

-- ---------------------------------------------------------------------------------------------
-- 5. Conta nova: a primeira pessoa vinculada é quem criou a conta
-- ---------------------------------------------------------------------------------------------
--
-- O autocadastro (`register-tenant`) e o tenant de demonstração vinculam primeiro o admin que
-- criou a conta. Derivar daqui evita depender de publicar a Edge Function. Contas que já têm
-- gente não ganham super-admin por este caminho (decisão de 30/11/2026: só por nome informado).

CREATE OR REPLACE FUNCTION public.define_super_admin_da_conta_nova()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.tenants WHERE id = NEW.tenant_id AND super_admin_user_id IS NULL)
     AND NOT EXISTS (
       SELECT 1 FROM public.user_tenant_roles
       WHERE tenant_id = NEW.tenant_id AND user_id <> NEW.user_id
     ) THEN
    PERFORM set_config('pulse.transferencia_super_admin', 'on', true);
    UPDATE public.tenants SET super_admin_user_id = NEW.user_id WHERE id = NEW.tenant_id;
    PERFORM set_config('pulse.transferencia_super_admin', 'off', true);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_define_super_admin_da_conta_nova ON public.user_tenant_roles;
CREATE TRIGGER trg_define_super_admin_da_conta_nova
AFTER INSERT ON public.user_tenant_roles
FOR EACH ROW EXECUTE FUNCTION public.define_super_admin_da_conta_nova();

-- ---------------------------------------------------------------------------------------------
-- 6. Transferência (só o super-admin, para outro administrador ativo)
-- ---------------------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.transferir_super_admin(_tenant_id uuid, _novo_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _atual uuid := auth.uid();
BEGIN
  IF _atual IS NULL OR NOT public.eh_super_admin(_atual, _tenant_id) OR NOT public.tenant_is_active(_tenant_id) THEN
    RAISE EXCEPTION 'Só o super-admin transfere o papel.' USING ERRCODE = '42501';
  END IF;
  IF _novo_user_id IS NULL OR _novo_user_id = _atual THEN
    RAISE EXCEPTION 'Escolha outro administrador.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
       SELECT 1 FROM public.employees e
       WHERE e.auth_id = _novo_user_id AND e.tenant_id = _tenant_id AND e.status = 'ativo'
     )
     OR NOT public.has_capability(_novo_user_id, _tenant_id, 'pessoa:editar-papel') THEN
    RAISE EXCEPTION 'O super-admin só passa para um administrador ativo da conta.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('pulse.transferencia_super_admin', 'on', true);
  UPDATE public.tenants SET super_admin_user_id = _novo_user_id WHERE id = _tenant_id;
  PERFORM set_config('pulse.transferencia_super_admin', 'off', true);

  -- O antigo vira administrador comum: o papel de exibição volta a seguir o perfil dele.
  UPDATE public.employees e
     SET system_role = public.system_role_for_user(e.auth_id, e.tenant_id),
         is_gerente  = (public.system_role_for_user(e.auth_id, e.tenant_id) IN ('admin', 'manager'))
   WHERE e.tenant_id = _tenant_id
     AND e.auth_id IN (_atual, _novo_user_id);
END;
$$;

REVOKE ALL ON FUNCTION public.transferir_super_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transferir_super_admin(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.eh_super_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.eh_super_admin(uuid, uuid) TO authenticated;

-- ---------------------------------------------------------------------------------------------
-- 7. Exceções vencidas saem todo dia (00:10 em Brasília)
-- ---------------------------------------------------------------------------------------------
--
-- Uma por vez: se apagar uma exceção deixar a conta sem quem gere perfis, a guarda do último
-- admin recusa só aquela, e as outras saem. `has_capability` já a ignora de qualquer jeito.

CREATE OR REPLACE FUNCTION public.remover_excecoes_vencidas()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _o record;
  _removidas integer := 0;
BEGIN
  FOR _o IN
    SELECT user_id, tenant_id, capability
    FROM public.user_capability_overrides
    WHERE valid_until < (now() AT TIME ZONE 'America/Sao_Paulo')::date
  LOOP
    BEGIN
      DELETE FROM public.user_capability_overrides
       WHERE user_id = _o.user_id AND tenant_id = _o.tenant_id AND capability = _o.capability;
      SET CONSTRAINTS ALL IMMEDIATE;
      _removidas := _removidas + 1;
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'remover_excecoes_vencidas: exceção mantida (%): %', _o.capability, SQLERRM;
    END;
  END LOOP;
  RETURN _removidas;
END;
$$;

REVOKE ALL ON FUNCTION public.remover_excecoes_vencidas() FROM PUBLIC, anon, authenticated;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('remover-excecoes-vencidas-daily')
      WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'remover-excecoes-vencidas-daily');
    PERFORM cron.schedule('remover-excecoes-vencidas-daily', '10 3 * * *', 'select public.remover_excecoes_vencidas()');
  END IF;
END
$do$;

-- ---------------------------------------------------------------------------------------------
-- 8. Contas atuais (decisão de 30/11/2026)
-- ---------------------------------------------------------------------------------------------
--
-- Origami Lab: o super-admin é o Victor Couto, que criou a conta. As outras contas ficam sem
-- super-admin até o suporte definir. Em ambiente sem esse usuário (local), não faz nada.

UPDATE public.tenants t
   SET super_admin_user_id = '181b9c3c-b82a-4152-bc63-fce44e6e2252'
 WHERE t.id = '93e40db0-4946-48ba-b40f-7ee9d02734e0'
   AND t.super_admin_user_id IS NULL
   AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id = '181b9c3c-b82a-4152-bc63-fce44e6e2252');

UPDATE public.employees e
   SET system_role = public.system_role_for_user(e.auth_id, e.tenant_id),
       is_gerente  = (public.system_role_for_user(e.auth_id, e.tenant_id) IN ('admin', 'manager'))
 WHERE e.auth_id = '181b9c3c-b82a-4152-bc63-fce44e6e2252'
   AND e.tenant_id = '93e40db0-4946-48ba-b40f-7ee9d02734e0'
   AND e.system_role IS DISTINCT FROM public.system_role_for_user(e.auth_id, e.tenant_id);
