-- US-0073 — correção: no padrão, quem recebe o aviso respeita exceções e o super-admin.
--
-- A 20261202100000 dizia que o padrão (conta sem linha em `alertas_da_conta`) "reproduz quem
-- recebe hoje". Não reproduzia: `destinatarios_do_alerta` resolvia o padrão só por perfil
-- (`user_tenant_roles` + `role_capabilities`), ignorando `user_capability_overrides` (inclusive a
-- exceção com prazo da 20261201130000) e o atalho do super-admin. As Edge Functions de ponto
-- usavam `users_with_capability`, que passa por `has_capability`. Efeito: o substituto com
-- exceção temporária de `ponto:aprovar` deixava de receber "Ajuste de ponto parado", e o gestor
-- cuja exceção retira `ponto:ler-terceiro` continuava recebendo "Fechamento do ponto".
--
-- O que vale a partir daqui:
-- - Padrão: além do responsável do contexto, recebem as pessoas ativas da conta para quem
--   `has_capability` responde "sim" na capacidade do aviso (`alerta_padrao`). Exceção que
--   concede entra, exceção que retira sai, exceção vencida não conta, super-admin entra.
-- - Configuração da conta (perfis escolhidos na tela): continua por perfil, como antes. Ali a
--   escolha é "este perfil recebe", não uma capacidade, então exceção de capacidade não se aplica.
--
-- `alerta_efetivo` não muda: os `perfis` que ela devolve no padrão servem só para a tela mostrar
-- quais perfis têm a capacidade. Assinatura, SECURITY DEFINER, search_path e grants iguais.
--
-- Rollback: supabase/rollback/20261202221000_alerta_padrao_respeita_excecoes_rollback.sql

-- Quem recebe: o responsável do contexto (se ligado); no padrão, quem tem a capacidade do aviso
-- por `has_capability`; com configuração da conta, as pessoas ativas dos perfis escolhidos.
CREATE OR REPLACE FUNCTION public.destinatarios_do_alerta(_tenant_id uuid, _aviso text, _responsavel uuid)
RETURNS SETOF uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH c AS (SELECT * FROM public.alerta_efetivo(_tenant_id, _aviso)),
       p AS (SELECT * FROM public.alerta_padrao(_aviso))
  SELECT e.id
  FROM c, public.employees e
  WHERE c.responsavel AND e.id = _responsavel AND e.tenant_id = _tenant_id
  UNION
  SELECT e.id
  FROM c, public.employees e
  JOIN public.user_tenant_roles u ON u.user_id = e.auth_id AND u.tenant_id = e.tenant_id
  WHERE NOT c.padrao AND e.tenant_id = _tenant_id AND e.status = 'ativo' AND u.role_id = ANY (c.perfis)
  UNION
  SELECT e.id
  FROM c, p, public.employees e
  WHERE c.padrao AND p.capacidade IS NOT NULL
    AND e.tenant_id = _tenant_id AND e.status = 'ativo' AND e.auth_id IS NOT NULL
    AND public.has_capability(e.auth_id, _tenant_id, p.capacidade)
$$;

REVOKE ALL ON FUNCTION public.destinatarios_do_alerta(uuid, text, uuid) FROM PUBLIC, anon, authenticated;
