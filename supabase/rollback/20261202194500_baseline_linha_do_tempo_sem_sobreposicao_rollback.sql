-- Rollback de 20261202194500: tira a constraint EXCLUDE de employee_versions.
--
-- NÃO devolve a versão 5518ea75-f76e-49cc-9cc3-5a503787834b apagada (tentativa de
-- cadastro descartada, confirmada pelo Victor em 02/12/2026) nem os instantâneos de
-- custo/hora recalculados: só por backup/PITR do dia. A extensão btree_gist fica (não
-- atrapalha e pode ter outro uso). Sem BEGIN/COMMIT próprio.

ALTER TABLE public.employee_versions DROP CONSTRAINT IF EXISTS employee_versions_no_overlap;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202194500';
