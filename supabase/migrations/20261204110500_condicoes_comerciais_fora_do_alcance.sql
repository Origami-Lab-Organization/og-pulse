-- US-0087 (cenário 2, parte 2 de 2: CONTRAIR) — quem não tem `financeiro:ler` não lê, pela API, a
-- taxa de sucesso, o número de parcelas nem a forma de pagamento do projeto. Quem tem lê pela view
-- `projects_condicoes_comerciais` (20261203130000).
--
-- O QUE MUDA. O SELECT de `authenticated` (e de `anon`) em `projects` deixa de valer para a tabela
-- inteira e passa a valer por coluna, para todas MENOS:
--   projects.success_fee_percent
--   projects.installments_count
--   projects.payment_method
-- As policies (linhas) não mudam: a empresa inteira continua lendo nome, datas, fase, GP e cliente
-- (Meus Projetos, timesheet, atividades, portfólio). INSERT/UPDATE/DELETE seguem como estão: o GP
-- continua gravando as três (UPDATE não exige SELECT da coluna que grava). Funções definer, views
-- (dono da migration) e a service role (Edge Functions, MCP de servidor) não são afetadas.
--
-- A lista de colunas vem do catálogo, não daqui: coluna que exista em produção e não no
-- repositório continua legível — inclusive as sete que as US-0093 e US-0095 criaram já com
-- `GRANT SELECT (coluna)` (nasceu_do_ganho, forma_de_receita, cnpj_de_faturamento*,
-- cancelamento_desfeito_*). Coluna NOVA em `projects` nasce sem SELECT para `authenticated` e
-- precisa de `GRANT SELECT (coluna) ON public.projects TO authenticated` na migration que a cria —
-- a varredura `src/test/us-0087.condicoes-comerciais.test.ts` barra a migration que esquecer.
--
-- NÚMERO. Escrita em 03/12/2026 como 20261203131000 e nunca aplicada; renumerada para depois da
-- última migration de produção (20261204100000) e da contração da US-0086 (20261204110000),
-- porque o `db push` recusa versão anterior à última aplicada (ai-review-checklist).
--
-- ORDEM DE DEPLOY (expandir/contrair, ADR-0026). A expansão (20261203130000, 20261203130500) e o
-- front que lê a view e lista as colunas (`COLUNAS_DO_PROJETO`) estão no ar desde o PR #169. O
-- front anterior a ele quebraria (`select('*')` e `.select()` em `projects` dariam 42501); o de
-- hoje não pede nada disso — inventário de 04/12/2026 na história e ensaio
-- `supabase/tests/contracao-us-0086-0087.sql`.
--
-- Rollback: supabase/rollback/20261204110500_condicoes_comerciais_fora_do_alcance_rollback.sql

DO $$
DECLARE
  colunas text;
BEGIN
  SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
    INTO colunas
    FROM information_schema.columns c
   WHERE c.table_schema = 'public'
     AND c.table_name = 'projects'
     AND c.column_name NOT IN ('success_fee_percent', 'installments_count', 'payment_method');

  REVOKE SELECT ON public.projects FROM anon, authenticated;
  EXECUTE format('GRANT SELECT (%s) ON public.projects TO authenticated', colunas);
END;
$$;

COMMENT ON COLUMN public.projects.success_fee_percent IS
  'Condição comercial: sem SELECT para authenticated; lida pela view projects_condicoes_comerciais, só com financeiro:ler (US-0087).';
COMMENT ON COLUMN public.projects.installments_count IS
  'Condição comercial: sem SELECT para authenticated; lida pela view projects_condicoes_comerciais, só com financeiro:ler (US-0087).';
COMMENT ON COLUMN public.projects.payment_method IS
  'Condição comercial: sem SELECT para authenticated; lida pela view projects_condicoes_comerciais, só com financeiro:ler (US-0087).';

-- O PostgREST relê o schema (privilégios por coluna).
NOTIFY pgrst, 'reload schema';
