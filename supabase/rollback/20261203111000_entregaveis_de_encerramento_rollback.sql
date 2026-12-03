-- Rollback de 20261203111000: saem as funções e a tabela dos entregáveis de encerramento.
-- PERDA DE DADO: as confirmações e os vínculos de value book e case somem; os arquivos continuam
-- na pasta do projeto (OneDrive ou aba Arquivos). Rodar antes o rollback de 20261203112000, que
-- usa a tabela no gatilho de conclusão.
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

DROP FUNCTION IF EXISTS public.registrar_entregavel_de_arquivo(uuid, text, text, text, uuid, text, text, text);
DROP FUNCTION IF EXISTS public.confirmar_resultados_do_projeto(uuid);
DROP FUNCTION IF EXISTS public.exigir_entregavel_editavel(uuid);
DROP TABLE IF EXISTS public.project_entregaveis_encerramento;
