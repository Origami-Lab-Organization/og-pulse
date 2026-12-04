-- Rollback de 20261203130000_condicoes_comerciais_por_view: a view sai. Só rodar DEPOIS do rollback
-- de 20261204110500, a contração (escrita como 20261203131000): com as colunas revogadas, a view é o
-- único caminho para as condições. E com o front que não lê a view. Sem BEGIN/COMMIT: quem roda envolve por fora.

DROP VIEW IF EXISTS public.projects_condicoes_comerciais;

NOTIFY pgrst, 'reload schema';
