-- Rollback de 20261203130500_planejar_exige_financeiro_ler: sai o gatilho e a policy de pedir
-- aprovação volta à de 20261124180000 (sem financeiro:ler). Sem BEGIN/COMMIT: quem roda envolve por fora.

DROP TRIGGER IF EXISTS trg_projects_planejamento_exige_financeiro ON public.projects;
DROP FUNCTION IF EXISTS public.exigir_financeiro_para_concluir_planejamento();

DROP POLICY IF EXISTS "Project editors can request planning approval" ON public.project_planning_approvals;
CREATE POLICY "Project editors can request planning approval"
  ON public.project_planning_approvals FOR INSERT TO authenticated
  WITH CHECK (
    public.has_capability(auth.uid(), tenant_id, 'projeto:editar')
    AND public.can_manage_project(auth.uid(), project_id)
    AND public.project_child_tenant_matches(project_id, tenant_id)
  );
