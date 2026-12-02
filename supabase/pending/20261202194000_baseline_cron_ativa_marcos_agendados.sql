-- US-0077 (PREPARADA, NÃO APLICADA — decisão do Victor): religa o cron
-- activate-scheduled-employee-versions-daily de 20260721150000, registrado pelo baseline
-- da migração para o Supabase próprio (ADR-0026) sem nunca ter rodado em produção.
--
-- Sem ele, marco financeiro agendado para data futura nunca chega à ficha (employees):
-- a versão fica em employee_versions e a ficha continua com os valores antigos.
--
-- Por que não foi aplicada junto com 20261202192000: o job escreve em employees todo
-- dia, e a PRIMEIRA execução aplica versões vigentes com data passada que divergem da
-- ficha. Ensaio de 02/12/2026 (BEGIN ... ROLLBACK, corpo de 20261202192000):
--   - marcos futuros pendentes: 0 (nenhuma conta);
--   - fichas alteradas na primeira execução: 2 — 1 na Origami Lab (versão de
--     18/05/2026) e 1 na Pulse Demo Consultoria (versão de 19/06/2026), só no campo
--     encargos, e só no arredondamento: a ficha guarda o valor com 2 casas e a versão
--     com todas as casas (diferença menor que R$ 0,01).
--   Detalhe em .harness/docs/architecture/baseline-drift-2026-12.md.
--
-- Depende de 20261202192000 (corpo atual de activate_scheduled_employee_versions).
-- Para aplicar: mover para supabase/migrations/ com timestamp ainda livre e anterior
-- ao da migration que a consumir.

DO $$
BEGIN
  IF EXISTS (SELECT FROM cron.job WHERE jobname = 'activate-scheduled-employee-versions-daily') THEN
    PERFORM cron.unschedule('activate-scheduled-employee-versions-daily');
  END IF;
END $$;

-- 03:00 UTC = 00:00 em Brasília (UTC-3) — início do dia de vigência.
SELECT cron.schedule(
  'activate-scheduled-employee-versions-daily',
  '0 3 * * *',
  $$SELECT public.activate_scheduled_employee_versions();$$
);
