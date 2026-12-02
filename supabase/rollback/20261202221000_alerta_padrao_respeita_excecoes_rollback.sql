-- Rollback de 20261202221000_alerta_padrao_respeita_excecoes (US-0073, correção).
-- Volta `destinatarios_do_alerta` ao corpo da 20261202100000: no padrão, quem recebe sai só de
-- `user_tenant_roles` + `role_capabilities` (sem exceções nem super-admin).

CREATE OR REPLACE FUNCTION public.destinatarios_do_alerta(_tenant_id uuid, _aviso text, _responsavel uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH c AS (SELECT * FROM public.alerta_efetivo(_tenant_id, _aviso))
  SELECT e.id
  FROM c, public.employees e
  WHERE c.responsavel AND e.id = _responsavel AND e.tenant_id = _tenant_id
  UNION
  SELECT e.id
  FROM c, public.employees e
  JOIN public.user_tenant_roles u ON u.user_id = e.auth_id AND u.tenant_id = e.tenant_id
  WHERE e.tenant_id = _tenant_id AND e.status = 'ativo' AND u.role_id = ANY (c.perfis)
$$;

REVOKE ALL ON FUNCTION public.destinatarios_do_alerta(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
