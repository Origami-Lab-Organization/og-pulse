-- Rollback de 20261202219000: devolve o EXECUTE a PUBLIC e authenticated, como antes (reabre a
-- chamada pela API para outra conta; só use se algo legítimo quebrar).
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

GRANT EXECUTE ON FUNCTION public.seed_tenant_defaults(uuid) TO PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.seed_tenant_roles(uuid) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.seed_tenant_cost_centers(uuid) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.seed_tenant_service_lines(uuid) TO PUBLIC;
GRANT EXECUTE ON FUNCTION public.seed_tenant_roles_on_insert() TO PUBLIC;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202219000';
