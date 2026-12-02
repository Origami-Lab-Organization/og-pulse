-- US-0067 — Configuração inicial da conta nova.
--
-- A marca de "configuração inicial vista" fica na conta (não no navegador): o diálogo abre na
-- primeira entrada do super-admin de uma conta sem a marca. As contas que já existem nascem
-- marcadas, então o diálogo só aparece em conta criada depois desta migration.
--
-- Cada passo do diálogo grava pelo caminho de sempre (empresa, alíquota, cadastro, serviços), com a
-- capacidade da tela correspondente; aqui só entra a marca e quem pode gravá-la.
--
-- Rollback: supabase/rollback/20261202130000_configuracao_inicial_rollback.sql

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS configuracao_inicial_vista_em timestamptz;

COMMENT ON COLUMN public.tenants.configuracao_inicial_vista_em IS
  'Quando o super-admin fechou a configuração inicial (US-0067). Nulo: o diálogo abre na entrada dele.';

UPDATE public.tenants
SET configuracao_inicial_vista_em = now()
WHERE configuracao_inicial_vista_em IS NULL
  AND created_at <= now();

-- Só o super-admin marca, e só a própria conta. Marcar de novo não muda a data.
CREATE OR REPLACE FUNCTION public.marcar_configuracao_inicial_vista(p_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.assert_tenant_access(p_tenant_id);
  UPDATE public.tenants
     SET configuracao_inicial_vista_em = coalesce(configuracao_inicial_vista_em, now())
   WHERE id = p_tenant_id
     AND super_admin_user_id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Só o super-admin conclui a configuração inicial.' USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.marcar_configuracao_inicial_vista(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.marcar_configuracao_inicial_vista(uuid) TO authenticated;

-- Conta nova voltando a nascer: as atividades internas padrão (20261201170000) eram gravadas sem
-- centro de custo, que é obrigatório desde 20260921120000, e o INSERT da conta falhava inteiro.
-- Cada atividade vai para o centro padrão do mesmo nome ou, sem ele, para o Administrativo.
CREATE OR REPLACE FUNCTION public.seed_tenant_activity_types(_tenant_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.activity_types WHERE tenant_id = _tenant_id) THEN
    RETURN;
  END IF;
  INSERT INTO public.activity_types (tenant_id, name, is_active, applies_to_all, cost_center_id)
  SELECT _tenant_id, a.nome, true, true, c.id
  FROM (VALUES
    ('Administrativo', 'Administrativo', 1), ('Atestado médico', 'Administrativo', 2), ('Férias', 'Administrativo', 3),
    ('Comercial', 'Comercial', 4), ('Marketing', 'Comercial', 5)
  ) AS a(nome, centro, ordem)
  CROSS JOIN LATERAL (
    SELECT cc.id FROM public.cost_centers cc
    WHERE cc.tenant_id = _tenant_id AND cc.is_active
    ORDER BY (cc.name = a.centro) DESC, (cc.name = 'Administrativo') DESC, cc.created_at
    LIMIT 1
  ) AS c
  ORDER BY a.ordem;
END;
$$;

REVOKE ALL ON FUNCTION public.seed_tenant_activity_types(uuid) FROM PUBLIC, anon, authenticated;
