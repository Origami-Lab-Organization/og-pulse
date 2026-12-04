-- Rollback de 20261204110500_condicoes_comerciais_fora_do_alcance: `authenticated` volta a ter
-- SELECT na tabela `projects` inteira (condições comerciais incluídas), como no padrão do Supabase.
-- Os GRANTs por coluna ficam sem efeito diante do da tabela; saem para não deixar resto (os das
-- sete colunas das US-0093/0095 também: o da tabela os cobre). `anon` não volta: não lê projeto.
-- Os comentários das três colunas voltam a nulo, como antes (conferido em produção em 04/12/2026).
-- O front da US-0087 continua funcionando (lê a view e colunas explícitas).
-- Sem BEGIN/COMMIT: quem roda envolve por fora (`psql --single-transaction`).

DO $$
DECLARE
  colunas text;
BEGIN
  SELECT string_agg(quote_ident(c.column_name), ', ')
    INTO colunas
    FROM information_schema.columns c
   WHERE c.table_schema = 'public' AND c.table_name = 'projects';
  EXECUTE format('REVOKE SELECT (%s) ON public.projects FROM authenticated', colunas);
  GRANT SELECT ON public.projects TO authenticated;
END;
$$;

COMMENT ON COLUMN public.projects.success_fee_percent IS NULL;
COMMENT ON COLUMN public.projects.installments_count IS NULL;
COMMENT ON COLUMN public.projects.payment_method IS NULL;

NOTIFY pgrst, 'reload schema';
