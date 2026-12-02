-- US-0077 (PREPARADA, NÃO APLICADA — decisão do Victor): aplica a invariante de
-- 20260721250000_employee_versions_no_overlap_constraint.sql (btree_gist + EXCLUDE),
-- que o ADR-0026 já registrava como nunca aplicada e o baseline marcou como aplicada.
--
-- Bloqueio: em 02/12/2026 há 1 sobreposição na linha do tempo, de 1 colaborador da
-- Origami Lab (employee_id 665d431d-7f7b-40fe-89ab-ea9cb8cb1729): a versão
-- 5518ea75-f76e-49cc-9cc3-5a503787834b (02/01/2026 → 01/02/2026) cobre o mesmo período
-- da 103e4476-f547-4476-ad7e-23e02e131d14 (05/01/2026 → 02/02/2026). A 5518ea75 começa
-- antes da admissão (05/01/2026), foi gravada duas horas antes da cadeia que começa na
-- admissão e tem salário zerado: é a primeira tentativa de cadastro, que a cadeia
-- seguinte substituiu sem fechá-la.
--
-- Muda dado existente: apaga a versão espúria e recalcula os instantâneos de custo/hora
-- da pessoa. Ensaio de 02/12/2026 (BEGIN ... ROLLBACK): o custo/hora de jan/2026 muda;
-- o recálculo altera 48 instantâneos (3 meses de mão de obra, 2 alocações, 43
-- lançamentos de horas) — parte disso é recálculo atrasado de outros meses, não só de
-- janeiro. Depois disso o EXCLUDE entra sem erro.
--
-- Para aplicar: mover para supabase/migrations/ com timestamp livre.

-- 1. Remove a versão espúria (só se ainda sobrepuser outra; idempotente).
DELETE FROM public.employee_versions ev
WHERE ev.id = '5518ea75-f76e-49cc-9cc3-5a503787834b'
  AND EXISTS (
    SELECT 1 FROM public.employee_versions o
    WHERE o.employee_id = ev.employee_id
      AND o.id <> ev.id
      AND daterange(o.effective_from, o.effective_until, '[)')
          && daterange(ev.effective_from, ev.effective_until, '[)')
  );

-- 2. Custo/hora congelado nos projetos da pessoa.
SELECT public.recalculate_employee_cost_snapshots('665d431d-7f7b-40fe-89ab-ea9cb8cb1729');

-- 3. A invariante (texto de 20260721250000).
CREATE EXTENSION IF NOT EXISTS btree_gist;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.employee_versions'::regclass
      AND conname = 'employee_versions_no_overlap'
  ) THEN
    ALTER TABLE public.employee_versions
      ADD CONSTRAINT employee_versions_no_overlap
      EXCLUDE USING gist (
        employee_id WITH =,
        daterange(effective_from, effective_until, '[)') WITH &&
      );
  END IF;
END $$;
