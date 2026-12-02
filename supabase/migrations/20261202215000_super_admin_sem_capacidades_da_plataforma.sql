-- Correção da US-0066 (ADR-0058): o atalho do super-admin não vale nas capacidades da plataforma.
--
-- Problema: a 20261201130000 fez `has_capability` responder "sim" para o super-admin em QUALQUER
-- capacidade, e toda conta nova ganha super-admin (`define_super_admin_da_conta_nova`). Assim
-- quem cria uma conta de cliente passou a ter `plataforma:ler-uso` e `prospeccao:gerar-insights`
-- em `my_capabilities`: viu "Uso dos clientes" no menu e "Gerar com IA" no Estudo da conta, e o
-- banco recusava as duas ações (`platform_tenant_usage` exige o tenant dono; o pedido de insights
-- exige o runner da própria pessoa). Tela oferecendo o que o banco recusa.
--
-- Regra: estas capacidades nunca vão a cliente (.harness/capability-matrix.md) e ficam fora do
-- atalho. Para elas o super-admin segue a resolução comum (exceção, depois perfil), como qualquer
-- pessoa: no tenant da Origami continua tendo o que o perfil ou a exceção dão.
--
--   plataforma:ler-uso         painel de uso dos clientes, só no tenant dono (20260910180000)
--   prospeccao:gerar-insights  em nenhum perfil; exceção individual de quem roda o runner (20261127160000)
--
-- Não há coluna em `capabilities` que marque as duas (o domínio 'plataforma' pega só a primeira),
-- por isso a lista é explícita. Capacidade nova desse tipo entra aqui, na mesma migration que a cria.
--
-- `my_capabilities` lê `has_capability` para cada capacidade e não tem outro atalho: corrige junto.
-- Corpo-base: 20261201130000 (a de maior versão que define has_capability). Assinatura, SECURITY
-- DEFINER, search_path e grants iguais; CREATE OR REPLACE mantém os grants existentes.
--
-- Rollback: supabase/rollback/20261202215000_super_admin_sem_capacidades_da_plataforma_rollback.sql

CREATE OR REPLACE FUNCTION public.has_capability(_user_id uuid, _tenant_id uuid, _capability text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.tenant_is_active(_tenant_id)
     AND (
       (
         _capability NOT IN ('plataforma:ler-uso', 'prospeccao:gerar-insights')
         AND EXISTS (
           SELECT 1
           FROM public.tenants t
           WHERE t.id = _tenant_id
             AND t.super_admin_user_id = _user_id
         )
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

COMMENT ON FUNCTION public.has_capability(uuid, uuid, text) IS
  'Resolve capacidade efetiva: override da pessoa (no prazo) tem precedência sobre o papel; ausência '
  'nega. Exige tenant ativo (PUL-228, ADR-0028). O super-admin da conta tem todas, menos as que nunca '
  'vão a cliente (plataforma:ler-uso, prospeccao:gerar-insights), que seguem a resolução comum '
  '(US-0066, 20261202215000). Predicado canônico da onda de capacidades (ADR-0027).';
