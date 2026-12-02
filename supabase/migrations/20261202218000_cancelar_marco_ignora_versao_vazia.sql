-- Cancelar marco agendado não reabre versão vazia (revisão local da US-0077, 02/12/2026).
--
-- Gravar duas vezes um marco para a mesma data futura F deixa uma versão de duração zero [F,F):
-- createVersion fecha a [F,null) em F e insere outra [F,null). Ao cancelar a última, o UPDATE de
-- 20261202192000 reabria todas as versões com effective_until = F, inclusive a [F,F); ficavam
-- duas versões abertas e o índice employee_versions_one_open_per_employee recusava (23505), com a
-- mensagem crua do Postgres na tela. Agora só reabre a versão que começa antes de F. A versão vazia
-- fica como está: não cobre nenhum dia e não sobrepõe nada.
--
-- Depende de 20261202192000 (corpo anterior desta função).
-- Rollback: supabase/rollback/20261202218000_cancelar_marco_ignora_versao_vazia_rollback.sql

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
    AND effective_until = v_effective_from
    AND effective_from < v_effective_from;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_scheduled_employee_version(UUID, DATE) TO authenticated;

NOTIFY pgrst, 'reload schema';
