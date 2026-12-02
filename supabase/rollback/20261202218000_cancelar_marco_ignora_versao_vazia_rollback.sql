-- Rollback de 20261202218000: volta ao corpo de 20261202192000 (reabre também a versão vazia).
-- Sem BEGIN/COMMIT próprio (ver ai-review-checklist): rodar com psql --single-transaction.

CREATE OR REPLACE FUNCTION public.cancel_scheduled_employee_version(p_version_id UUID, p_today DATE)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_employee_id UUID;
  v_effective_from DATE;
  v_effective_until DATE;
  v_deleted_count INTEGER;
BEGIN
  SELECT employee_id, effective_from, effective_until
  INTO v_employee_id, v_effective_from, v_effective_until
  FROM public.employee_versions
  WHERE id = p_version_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Versão não encontrada ou sem permissão para acessá-la.'
      USING ERRCODE = 'PU001';
  END IF;

  IF v_effective_from <= p_today THEN
    RAISE EXCEPTION 'Só é possível cancelar marcos agendados para uma data futura.'
      USING ERRCODE = 'PU001';
  END IF;

  DELETE FROM public.employee_versions WHERE id = p_version_id;
  GET DIAGNOSTICS v_deleted_count = ROW_COUNT;

  IF v_deleted_count = 0 THEN
    RAISE EXCEPTION 'Sem permissão para cancelar este marco — apenas administradores podem cancelar marcos agendados.'
      USING ERRCODE = 'PU001';
  END IF;

  UPDATE public.employee_versions
  SET effective_until = v_effective_until
  WHERE employee_id = v_employee_id
    AND effective_until = v_effective_from;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_scheduled_employee_version(UUID, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202218000';
