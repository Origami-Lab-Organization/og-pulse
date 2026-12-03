-- Rollback de 20261203110000: saem as funções e a tabela da decisão de renovação, a coluna
-- prospects.renovacao_do_projeto_id, service_lines.portfolio e a capacidade projeto:reabrir.
-- PERDA DE DADO: as decisões (quem, quando, qual) e o vínculo da Oportunidade com o projeto de
-- origem. As Oportunidades de renovação continuam no Pipeline, com o título e a observação.
-- Rodar antes os rollbacks de 20261203112000 e 20261203111000, que usam as funções daqui.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DROP TRIGGER IF EXISTS prospects_exige_bant_ao_nascer_qualificada ON public.prospects;
DROP FUNCTION IF EXISTS public.desfazer_decisao_de_renovacao(uuid);
DROP FUNCTION IF EXISTS public.decidir_renovacao(uuid, text);
DROP FUNCTION IF EXISTS public.abrir_oportunidade_de_renovacao(uuid, uuid);
DROP FUNCTION IF EXISTS public.avisar_renovacao_aberta(uuid, uuid, uuid);
DROP FUNCTION IF EXISTS public.empresa_do_cliente_do_projeto(uuid);
DROP FUNCTION IF EXISTS public.exigir_quem_gere_o_projeto(uuid, uuid);
DROP FUNCTION IF EXISTS public.projeto_no_encerramento_com_renovacao(uuid);
DROP TABLE IF EXISTS public.project_renovacoes;

DROP INDEX IF EXISTS public.prospects_renovacao_do_projeto_idx;
ALTER TABLE public.prospects DROP COLUMN IF EXISTS renovacao_do_projeto_id;
ALTER TABLE public.service_lines DROP CONSTRAINT IF EXISTS service_lines_portfolio_check;
ALTER TABLE public.service_lines DROP COLUMN IF EXISTS portfolio;

ALTER TABLE public.role_capabilities DISABLE TRIGGER trg_role_capabilities_keeps_admin;
ALTER TABLE public.user_capability_overrides DISABLE TRIGGER trg_user_capability_overrides_keeps_admin;
DELETE FROM public.user_capability_overrides WHERE capability = 'projeto:reabrir';
DELETE FROM public.role_capabilities WHERE capability = 'projeto:reabrir';
DELETE FROM public.default_role_capabilities WHERE capability = 'projeto:reabrir';
ALTER TABLE public.user_capability_overrides ENABLE TRIGGER trg_user_capability_overrides_keeps_admin;
ALTER TABLE public.role_capabilities ENABLE TRIGGER trg_role_capabilities_keeps_admin;
DELETE FROM public.capabilities WHERE key = 'projeto:reabrir';
