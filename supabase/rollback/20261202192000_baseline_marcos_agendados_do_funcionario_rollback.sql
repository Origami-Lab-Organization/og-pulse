-- Rollback de 20261202192000: volta employee_versions ao estado de produção de antes da
-- US-0077 (sem o índice, activate_scheduled_employee_versions com o corpo de
-- 20260721180000 e sem cancel_scheduled_employee_version).
--
-- ATENÇÃO: sem a RPC, "Cancelar marco agendado" volta a falhar na tela. Sem BEGIN/COMMIT
-- próprio: rode com psql --single-transaction.

DROP INDEX IF EXISTS public.employee_versions_one_open_per_employee;

DROP FUNCTION IF EXISTS public.cancel_scheduled_employee_version(UUID, DATE);

-- Corpo de 20260721180000_employee_versions_bolsa_auxilio.sql (o que produção tinha).
CREATE OR REPLACE FUNCTION public.activate_scheduled_employee_versions()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  ALTER TABLE public.employees DISABLE TRIGGER prevent_employee_self_escalation;

  UPDATE public.employees e
  SET
    tipo_contratacao = ev.tipo_contratacao,
    salario_mensal = ev.salario_mensal,
    salario_liquido = ev.salario_liquido,
    beneficios = ev.beneficios,
    encargos = ev.encargos,
    fgts = ev.fgts,
    inss_empresa = ev.inss_empresa,
    decimo_terceiro = ev.decimo_terceiro,
    ferias = ev.ferias,
    pro_labore = ev.pro_labore,
    jornada_mensal = ev.jornada_mensal,
    jornada_diaria = ev.jornada_diaria,
    cargo = ev.cargo,
    total_monthly_cost_estimated = COALESCE(ev.total_monthly_cost_estimated, e.total_monthly_cost_estimated),
    bolsa_auxilio = COALESCE(ev.bolsa_auxilio, e.bolsa_auxilio)
  FROM public.employee_versions ev
  WHERE ev.employee_id = e.id
    AND ev.effective_until IS NULL
    AND ev.effective_from <= CURRENT_DATE
    AND (
      e.tipo_contratacao IS DISTINCT FROM ev.tipo_contratacao
      OR e.salario_mensal IS DISTINCT FROM ev.salario_mensal
      OR e.salario_liquido IS DISTINCT FROM ev.salario_liquido
      OR e.beneficios IS DISTINCT FROM ev.beneficios
      OR e.encargos IS DISTINCT FROM ev.encargos
      OR e.fgts IS DISTINCT FROM ev.fgts
      OR e.inss_empresa IS DISTINCT FROM ev.inss_empresa
      OR e.decimo_terceiro IS DISTINCT FROM ev.decimo_terceiro
      OR e.ferias IS DISTINCT FROM ev.ferias
      OR e.pro_labore IS DISTINCT FROM ev.pro_labore
      OR e.jornada_mensal IS DISTINCT FROM ev.jornada_mensal
      OR e.jornada_diaria IS DISTINCT FROM ev.jornada_diaria
      OR e.cargo IS DISTINCT FROM ev.cargo
      OR e.total_monthly_cost_estimated IS DISTINCT FROM COALESCE(ev.total_monthly_cost_estimated, e.total_monthly_cost_estimated)
      OR e.bolsa_auxilio IS DISTINCT FROM COALESCE(ev.bolsa_auxilio, e.bolsa_auxilio)
    );

  ALTER TABLE public.employees ENABLE TRIGGER prevent_employee_self_escalation;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_scheduled_employee_versions() FROM PUBLIC;

DELETE FROM supabase_migrations.schema_migrations WHERE version = '20261202192000';

NOTIFY pgrst, 'reload schema';
