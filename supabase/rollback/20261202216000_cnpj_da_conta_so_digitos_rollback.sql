-- Rollback de 20261202216000: nada a desfazer nos dados.
--
-- A máscara que existia antes não é recuperável (não se sabe quais linhas a tinham) e não é
-- necessária: a tela formata o CNPJ na leitura. Voltar a gravar com máscara reabriria a segunda
-- conta com o mesmo CNPJ no autocadastro. Só o comentário da coluna volta ao que era (nenhum).

COMMENT ON COLUMN public.tenants.cnpj IS NULL;
