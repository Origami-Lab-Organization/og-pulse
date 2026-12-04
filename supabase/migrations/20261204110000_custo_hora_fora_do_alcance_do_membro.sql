-- US-0086 (cenário 4, parte 2 de 2: CONTRAIR) — ninguém lê custo/hora direto das tabelas, nem o
-- próprio. Quem lê o financeiro lê pelas views *_com_custo (20261203121000).
--
-- O QUE MUDA. O SELECT de `authenticated` (e de `anon`) nas quatro tabelas deixa de valer para a
-- tabela inteira e passa a valer por coluna, para todas MENOS a de custo:
--   project_timesheets.cost_per_hour
--   project_member_months.cost_per_hour
--   project_role_allocations.cost_per_hour
--   project_members.hourly_rate
-- As policies (linhas) não mudam: o membro continua lendo e gravando as próprias linhas — o upsert
-- do timesheet confere a policy de SELECT na linha existente —, só não recebe a coluna de custo.
-- INSERT/UPDATE/DELETE seguem como estão (os gatilhos que gravam o custo são definer).
--
-- A lista de colunas vem do catálogo, não daqui: coluna que exista em produção e não no
-- repositório continua legível. Coluna NOVA nestas tabelas nasce sem SELECT para `authenticated`
-- e precisa de GRANT próprio na migration que a cria (ADR-0059); a varredura
-- `src/test/us-0086.sem-custo-nas-tabelas.test.ts` barra a migration que esquecer.
--
-- NÚMERO. Escrita em 03/12/2026 como 20261203122000 e nunca aplicada; renumerada para depois da
-- última migration de produção (20261204100000), porque o `db push` recusa versão anterior à
-- última aplicada (ai-review-checklist).
--
-- ORDEM DE DEPLOY (expandir/contrair, ADR-0026). A expansão (20261203120000 e 20261203121000) e o
-- front que lê as views e lista as colunas estão no ar desde o PR #167. O front anterior a ele
-- quebraria com esta migration (`select('*')`/`.select()` nas quatro tabelas e a coluna de custo
-- nas análises dariam 42501); o de hoje não pede nada disso — inventário de 04/12/2026 na
-- história e ensaio `supabase/tests/contracao-us-0086-0087.sql`.
--
-- Rollback: supabase/rollback/20261204110000_custo_hora_fora_do_alcance_do_membro_rollback.sql

DO $$
DECLARE
  alvo record;
  colunas text;
BEGIN
  FOR alvo IN
    SELECT * FROM (VALUES
      ('project_timesheets', 'cost_per_hour'),
      ('project_member_months', 'cost_per_hour'),
      ('project_role_allocations', 'cost_per_hour'),
      ('project_members', 'hourly_rate')
    ) AS t(tabela, custo)
  LOOP
    SELECT string_agg(quote_ident(c.column_name), ', ' ORDER BY c.ordinal_position)
      INTO colunas
      FROM information_schema.columns c
     WHERE c.table_schema = 'public'
       AND c.table_name = alvo.tabela
       AND c.column_name <> alvo.custo;

    EXECUTE format('REVOKE SELECT ON public.%I FROM anon, authenticated', alvo.tabela);
    EXECUTE format('GRANT SELECT (%s) ON public.%I TO authenticated', colunas, alvo.tabela);
  END LOOP;
END;
$$;

-- O PostgREST relê o schema (privilégios por coluna).
NOTIFY pgrst, 'reload schema';
