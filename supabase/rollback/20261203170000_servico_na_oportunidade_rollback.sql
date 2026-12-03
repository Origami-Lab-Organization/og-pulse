-- Rollback de 20261203170000: saem os gatilhos e as funções do serviço na Oportunidade e a coluna
-- prospects.service_id.
-- PERDA DE DADO: o serviço escolhido em cada Oportunidade (o de-para pelo orçamento e pelo projeto,
-- o herdado pelas renovações e os escolhidos ao qualificar).
-- Os orçamentos ficam como estão, com o serviço que tinham (inclusive os rascunhos que seguiram uma
-- troca de serviço da Oportunidade). Antes de rodar, o front precisa estar de volta ao que não
-- lê nem grava `prospects.service_id`.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DROP TRIGGER IF EXISTS budgets_servico_nao_diverge ON public.budgets;
DROP TRIGGER IF EXISTS budgets_servico_da_oportunidade_na_versao_nova ON public.budgets;
DROP TRIGGER IF EXISTS budgets_servico_da_oportunidade ON public.budgets;
DROP TRIGGER IF EXISTS budgets_pede_servico_da_oportunidade ON public.budgets;
DROP FUNCTION IF EXISTS public.budgets_servico_nao_diverge();
DROP FUNCTION IF EXISTS public.budgets_servico_da_oportunidade();
DROP FUNCTION IF EXISTS public.budgets_pede_servico_da_oportunidade();
DROP FUNCTION IF EXISTS public.servico_da_oportunidade(uuid);

DROP TRIGGER IF EXISTS prospects_de_renovacao_herda_servico ON public.prospects;
DROP FUNCTION IF EXISTS public.prospects_renovacao_herda_servico();
DROP FUNCTION IF EXISTS public.servico_do_projeto(uuid);

DROP TRIGGER IF EXISTS prospects_servico_segue_nos_rascunhos ON public.prospects;
DROP TRIGGER IF EXISTS prospects_servico_travado_pelo_orcamento ON public.prospects;
DROP TRIGGER IF EXISTS prospects_nao_fica_sem_servico ON public.prospects;
DROP TRIGGER IF EXISTS prospects_exige_servico_ao_nascer_qualificada ON public.prospects;
DROP TRIGGER IF EXISTS prospects_exige_servico_para_qualificar ON public.prospects;
DROP TRIGGER IF EXISTS prospects_servico_do_catalogo ON public.prospects;
DROP FUNCTION IF EXISTS public.prospects_servico_segue_nos_rascunhos();
DROP FUNCTION IF EXISTS public.modelo_do_servico(uuid, uuid);
DROP FUNCTION IF EXISTS public.prospects_servico_travado_pelo_orcamento();
DROP FUNCTION IF EXISTS public.prospects_exige_servico();
DROP FUNCTION IF EXISTS public.prospects_servico_do_catalogo();

DROP INDEX IF EXISTS public.prospects_service_idx;
ALTER TABLE public.prospects DROP COLUMN IF EXISTS service_id;
