-- US-0077: reaplica a policy de 20260729120000_project_timesheets_delete_own_unlocked.sql,
-- registrada pelo baseline da migração para o Supabase próprio (ADR-0026) sem nunca ter
-- rodado em produção (diff de catálogo de 02/12/2026,
-- .harness/docs/architecture/baseline-drift-2026-12.md).
--
-- Sintoma que continua em produção: o botão "Limpar" da timesheet semanal apaga as horas
-- de atividades internas, mas não as de projeto. Sem policy de DELETE para a própria
-- pessoa, o RLS filtra o DELETE em silêncio (0 linhas, sem erro).
--
-- Mesmo texto da migration original. Só esquema; idempotente (DROP IF EXISTS + CREATE).
-- Nunca deixa apagar lançamento travado (is_locked = false).

DROP POLICY IF EXISTS "Employees can delete own timesheets" ON public.project_timesheets;

CREATE POLICY "Employees can delete own timesheets"
ON public.project_timesheets FOR DELETE TO authenticated
USING (
  is_locked = false
  AND EXISTS (
    SELECT 1
    FROM public.project_members pm
    JOIN public.employees e ON e.id = pm.employee_id
    JOIN public.projects p ON p.id = pm.project_id
    WHERE pm.id = project_timesheets.project_member_id
      AND pm.project_id = project_timesheets.project_id
      AND e.auth_id = auth.uid()
      AND public.user_belongs_to_tenant(auth.uid(), p.tenant_id)
  )
);
