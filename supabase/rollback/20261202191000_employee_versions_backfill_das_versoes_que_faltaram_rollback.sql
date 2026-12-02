-- Rollback de 20261202191000: remove as versões criadas pelo backfill da US-0074 e
-- devolve a linha do tempo ao estado anterior.
--
-- As 12 pessoas e datas são as do ensaio de 02/12/2026 (Origami Lab e 8020 Consultoria).
-- Só remove a versão do backfill enquanto ela segue aberta: se a ficha ganhou marco
-- novo depois, a versão já foi fechada pela tela e este rollback não a toca (confira à
-- mão). O custo/hora é recalculado a partir das versões que sobram, ou seja, volta a
-- zero nos meses sem versão, e não aos valores exatos de antes.

DELETE FROM public.employee_versions ev
USING (VALUES
  ('022b0a55-0263-48ef-ae9f-488d531c596d'::uuid, DATE '2026-06-01'),
  ('219b28b8-ffdc-4fa6-8d89-2e25d1d0c812'::uuid, DATE '2026-08-01'),
  ('5c9a3cee-8a64-4696-96f9-fad83171b4db'::uuid, DATE '2026-09-01'),
  ('82d5b448-f9f6-4d40-95cf-cdd76a6234fc'::uuid, DATE '2026-06-15'),
  ('a5ffeaa3-b63a-469c-a922-2062fecef584'::uuid, DATE '2026-09-01'),
  ('b9b1d4b4-747e-4661-b8a1-3c344cc82404'::uuid, DATE '2026-12-02'),
  ('c6b24b98-dcc5-4a6e-9c27-aee77833ff99'::uuid, DATE '2026-09-15'),
  ('dca583c9-af65-420a-ac46-4c0376243fae'::uuid, DATE '2026-04-18'),
  ('1ef6ea51-0f04-4bf3-8390-0cc07a3eac43'::uuid, DATE '2026-09-01'),
  ('98820974-4384-43ae-bd73-6b53f41166d2'::uuid, DATE '2026-09-01'),
  ('c2114b35-6b81-43e2-847a-1f3eea5c6b8a'::uuid, DATE '2026-09-01'),
  ('d08de094-13d9-476b-8702-61d4eb345fe6'::uuid, DATE '2026-09-01')
) AS b(employee_id, effective_from)
WHERE ev.employee_id = b.employee_id
  AND ev.effective_from = b.effective_from
  AND ev.effective_until IS NULL
  AND ev.created_at >= TIMESTAMPTZ '2026-12-02 00:00:00-03';

-- ficha_divergente: reabre a versão que o backfill fechou em 02/12.
UPDATE public.employee_versions
SET effective_until = NULL
WHERE id = 'a07043fc-47a1-435e-a89c-bb9de0c22659'
  AND effective_until = DATE '2026-12-02'
  AND NOT EXISTS (
    SELECT 1 FROM public.employee_versions o
    WHERE o.employee_id = 'b9b1d4b4-747e-4661-b8a1-3c344cc82404' AND o.effective_until IS NULL
  );

SELECT public.recalculate_employee_cost_snapshots(e.id)
FROM public.employees e
WHERE e.id IN (
  '022b0a55-0263-48ef-ae9f-488d531c596d', '219b28b8-ffdc-4fa6-8d89-2e25d1d0c812',
  '5c9a3cee-8a64-4696-96f9-fad83171b4db', '82d5b448-f9f6-4d40-95cf-cdd76a6234fc',
  'a5ffeaa3-b63a-469c-a922-2062fecef584', 'b9b1d4b4-747e-4661-b8a1-3c344cc82404',
  'c6b24b98-dcc5-4a6e-9c27-aee77833ff99', 'dca583c9-af65-420a-ac46-4c0376243fae',
  '1ef6ea51-0f04-4bf3-8390-0cc07a3eac43', '98820974-4384-43ae-bd73-6b53f41166d2',
  'c2114b35-6b81-43e2-847a-1f3eea5c6b8a', 'd08de094-13d9-476b-8702-61d4eb345fe6'
);

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202191000';
