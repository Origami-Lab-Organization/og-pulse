-- Rollback de 20261203100000_escrita_do_projeto_so_de_quem_gere.sql (US-0085).
--
-- Sem BEGIN/COMMIT próprio: rode com `psql --single-transaction` (ai-review-checklist).
--
-- Volta exatamente às definições anteriores:
--   * escrita financeira e "Admins and managers" de project_timesheets: só `financeiro:editar`,
--     como em 20260902230000 (texto copiado de lá);
--   * DELETE de projects: `projeto:editar` E `can_manage_project`, como em 20260904220000;
--   * sai o gatilho que recusa excluir projeto com lançamento e as duas funções.

DROP TRIGGER IF EXISTS trg_projects_guarda_exclusao ON public.projects;
DROP FUNCTION IF EXISTS public.guarda_exclusao_de_projeto();
DROP FUNCTION IF EXISTS public.projeto_tem_lancamento(uuid);

DROP POLICY IF EXISTS "Admins and managers can delete projects" ON public.projects;
CREATE POLICY "Admins and managers can delete projects" ON public.projects
  FOR DELETE TO public
  USING (has_capability(auth.uid(), tenant_id, 'projeto:editar'::text)
   AND public.can_manage_project(auth.uid(), id));

DROP POLICY IF EXISTS "Admins and managers can delete project timesheets" ON public.project_timesheets;
CREATE POLICY "Admins and managers can delete project timesheets" ON public.project_timesheets
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_timesheets.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project timesheets" ON public.project_timesheets;
CREATE POLICY "Admins and managers can insert project timesheets" ON public.project_timesheets
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_timesheets.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project timesheets" ON public.project_timesheets;
CREATE POLICY "Admins and managers can update project timesheets" ON public.project_timesheets
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_timesheets.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project commissions" ON public.project_commissions;
CREATE POLICY "Admins and managers can delete project commissions" ON public.project_commissions
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_commissions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project commissions" ON public.project_commissions;
CREATE POLICY "Admins and managers can insert project commissions" ON public.project_commissions
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_commissions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project commissions" ON public.project_commissions;
CREATE POLICY "Admins and managers can update project commissions" ON public.project_commissions
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_commissions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Manage cost months (admin/manager) - delete" ON public.project_cost_months;
CREATE POLICY "Manage cost months (admin/manager) - delete" ON public.project_cost_months
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_costs pc
     JOIN projects p ON ((p.id = pc.project_id)))
  WHERE ((pc.id = project_cost_months.cost_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Manage cost months (admin/manager) - insert" ON public.project_cost_months;
CREATE POLICY "Manage cost months (admin/manager) - insert" ON public.project_cost_months
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_costs pc
     JOIN projects p ON ((p.id = pc.project_id)))
  WHERE ((pc.id = project_cost_months.cost_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Manage cost months (admin/manager) - update" ON public.project_cost_months;
CREATE POLICY "Manage cost months (admin/manager) - update" ON public.project_cost_months
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_costs pc
     JOIN projects p ON ((p.id = pc.project_id)))
  WHERE ((pc.id = project_cost_months.cost_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project costs" ON public.project_costs;
CREATE POLICY "Admins and managers can delete project costs" ON public.project_costs
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_costs.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project costs" ON public.project_costs;
CREATE POLICY "Admins and managers can insert project costs" ON public.project_costs
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_costs.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project costs" ON public.project_costs;
CREATE POLICY "Admins and managers can update project costs" ON public.project_costs
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_costs.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project financials" ON public.project_financials;
CREATE POLICY "Admins and managers can insert project financials" ON public.project_financials
  FOR INSERT TO authenticated
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_financials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project financials" ON public.project_financials;
CREATE POLICY "Admins and managers can update project financials" ON public.project_financials
  FOR UPDATE TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_financials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project installments" ON public.project_installments;
CREATE POLICY "Admins and managers can delete project installments" ON public.project_installments
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_installments.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project installments" ON public.project_installments;
CREATE POLICY "Admins and managers can insert project installments" ON public.project_installments
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_installments.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project installments" ON public.project_installments;
CREATE POLICY "Admins and managers can update project installments" ON public.project_installments
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_installments.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project materials" ON public.project_materials;
CREATE POLICY "Admins and managers can delete project materials" ON public.project_materials
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_materials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project materials" ON public.project_materials;
CREATE POLICY "Admins and managers can insert project materials" ON public.project_materials
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_materials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project materials" ON public.project_materials;
CREATE POLICY "Admins and managers can update project materials" ON public.project_materials
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_materials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project member months" ON public.project_member_months;
CREATE POLICY "Admins and managers can delete project member months" ON public.project_member_months
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_members pm
     JOIN projects p ON ((p.id = pm.project_id)))
  WHERE ((pm.id = project_member_months.project_member_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project member months" ON public.project_member_months;
CREATE POLICY "Admins and managers can insert project member months" ON public.project_member_months
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_members pm
     JOIN projects p ON ((p.id = pm.project_id)))
  WHERE ((pm.id = project_member_months.project_member_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project member months" ON public.project_member_months;
CREATE POLICY "Admins and managers can update project member months" ON public.project_member_months
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_members pm
     JOIN projects p ON ((p.id = pm.project_id)))
  WHERE ((pm.id = project_member_months.project_member_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project subscriptions" ON public.project_subscriptions;
CREATE POLICY "Admins and managers can delete project subscriptions" ON public.project_subscriptions
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_subscriptions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project subscriptions" ON public.project_subscriptions;
CREATE POLICY "Admins and managers can insert project subscriptions" ON public.project_subscriptions
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_subscriptions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project subscriptions" ON public.project_subscriptions;
CREATE POLICY "Admins and managers can update project subscriptions" ON public.project_subscriptions
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_subscriptions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project supplier actuals" ON public.project_supplier_actuals;
CREATE POLICY "Admins and managers can delete project supplier actuals" ON public.project_supplier_actuals
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_actuals.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project supplier actuals" ON public.project_supplier_actuals;
CREATE POLICY "Admins and managers can insert project supplier actuals" ON public.project_supplier_actuals
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_actuals.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project supplier actuals" ON public.project_supplier_actuals;
CREATE POLICY "Admins and managers can update project supplier actuals" ON public.project_supplier_actuals
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_actuals.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project supplier months" ON public.project_supplier_months;
CREATE POLICY "Admins and managers can delete project supplier months" ON public.project_supplier_months
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_months.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project supplier months" ON public.project_supplier_months;
CREATE POLICY "Admins and managers can insert project supplier months" ON public.project_supplier_months
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_months.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project supplier months" ON public.project_supplier_months;
CREATE POLICY "Admins and managers can update project supplier months" ON public.project_supplier_months
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_months.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can delete project suppliers" ON public.project_suppliers;
CREATE POLICY "Admins and managers can delete project suppliers" ON public.project_suppliers
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_suppliers.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can insert project suppliers" ON public.project_suppliers;
CREATE POLICY "Admins and managers can insert project suppliers" ON public.project_suppliers
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_suppliers.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));

DROP POLICY IF EXISTS "Admins and managers can update project suppliers" ON public.project_suppliers;
CREATE POLICY "Admins and managers can update project suppliers" ON public.project_suppliers
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_suppliers.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')))));
