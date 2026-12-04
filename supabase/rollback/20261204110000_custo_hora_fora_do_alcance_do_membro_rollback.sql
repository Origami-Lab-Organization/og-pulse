-- Rollback de 20261204110000_custo_hora_fora_do_alcance_do_membro: `authenticated` volta a ter SELECT
-- na tabela inteira (custo incluído) nas quatro tabelas, como no padrão do Supabase. Os GRANTs por
-- coluna ficam sem efeito diante do da tabela; saem para não deixar resto. `anon` não volta: não
-- precisa ler nenhuma delas. O front da US-0086 continua funcionando (lê as views e colunas
-- explícitas). Sem BEGIN/COMMIT: quem roda envolve por fora (`psql --single-transaction`).

DO $$
DECLARE
  tabela text;
  colunas text;
BEGIN
  FOREACH tabela IN ARRAY ARRAY['project_timesheets', 'project_member_months', 'project_role_allocations', 'project_members']
  LOOP
    SELECT string_agg(quote_ident(c.column_name), ', ')
      INTO colunas
      FROM information_schema.columns c
     WHERE c.table_schema = 'public' AND c.table_name = tabela;
    EXECUTE format('REVOKE SELECT (%s) ON public.%I FROM authenticated', colunas, tabela);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', tabela);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
