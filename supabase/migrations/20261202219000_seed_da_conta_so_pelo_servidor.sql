-- As funções que semeiam a conta só rodam pelo servidor (revisão local, 02/12/2026).
--
-- seed_tenant_defaults, seed_tenant_roles, seed_tenant_cost_centers e seed_tenant_service_lines
-- são SECURITY DEFINER, recebem o tenant por parâmetro e não conferem quem chama. Com o EXECUTE
-- de PUBLIC (e o GRANT TO authenticated de 20260910140000), qualquer pessoa, logada ou não,
-- chamava pela API `rpc('seed_tenant_defaults', { _tenant_id: <outra conta> })` e gravava
-- feriados, atividades, lembretes, perfis, centros de custo e linhas de serviço na conta de outra
-- empresa. Desde 20261201170000 a seed_tenant_defaults também converte e trava feriados nacionais.
--
-- Nenhuma tela chama essas funções: quem semeia é o gatilho de `tenants` e as Edge Functions
-- de cadastro, com service role. O gatilho não depende do EXECUTE de quem insere.
-- seed_tenant_roles_on_insert é a função do gatilho trg_seed_tenant_roles e sai junto.
--
-- Rollback: supabase/rollback/20261202219000_seed_da_conta_so_pelo_servidor_rollback.sql

REVOKE EXECUTE ON FUNCTION public.seed_tenant_defaults(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_tenant_roles(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_tenant_cost_centers(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_tenant_service_lines(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.seed_tenant_roles_on_insert() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.seed_tenant_defaults(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_tenant_roles(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_tenant_cost_centers(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.seed_tenant_service_lines(uuid) TO service_role;
