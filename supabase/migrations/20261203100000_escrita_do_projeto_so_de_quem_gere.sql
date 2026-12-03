-- US-0085 — custos, parcelas, horas e exclusão do projeto só por quem gere o projeto.
-- Bug de permissão aprovado pelo Victor em 02/12/2026.
--
-- POR QUÊ. A matriz (`.harness/capability-matrix.md`) e a tela dizem que `financeiro:editar` vale
-- só no projeto que a pessoa gere (ADR-0002), mas as policies de escrita das tabelas financeiras,
-- desde a virada para capacidade (20260902230000), conferem só a capacidade: qualquer Gerente
-- gravava custo, parcela, comissão, fornecedor, material, valor do contrato e hora no projeto de
-- outro GP, direto pela API. A tela escondia o botão; o banco aceitava. E qualquer GP excluía o
-- próprio projeto com horas e parcelas recebidas, levando o histórico junto no CASCADE.
--
-- O QUE MUDA
--   1. Escrita (INSERT/UPDATE/DELETE) de project_costs, project_cost_months, project_installments,
--      project_commissions, project_materials, project_suppliers, project_supplier_months,
--      project_supplier_actuals, project_subscriptions, project_member_months e
--      project_financials (INSERT/UPDATE; o DELETE segue `lancamento:desfazer`, 20260904240000):
--      `financeiro:editar` E `can_manage_project` — o GP do projeto ou quem tem
--      `projeto:gerir-qualquer`. O escopo vai DENTRO do EXISTS que já resolve `projects p`,
--      como em 20260904220000. Nomes e corpos são os de 20260902230000, com um termo a mais.
--   2. Horas (policies "Admins and managers" de project_timesheets): idem. O caminho da tela para
--      o GP lançar e corrigir hora da equipe (Equipe › timesheet da pessoa, correção da auditoria,
--      `useAdminEditTimesheet`/`useAdminBatchEditTimesheets`/`useAllocationActualEdits`) grava
--      direto na tabela e passa por estas policies; continua valendo para o GP e o admin.
--      No UPDATE fica também "a própria linha da pessoa alocada": o envio da semana
--      (`useSubmitAllProjects`) trava as próprias horas com `is_locked = true`, e a policy
--      "Employees can update own timesheets" recusa linha nova travada. Hoje o Gerente alocado
--      no projeto de outro GP trava a própria semana por esta policy; sem o termo, o envio dele
--      quebraria. Quem não está alocado nem gere o projeto não lança, não corrige e não apaga.
--      As policies "Employees can ... own timesheets" (exigem alocação) não mudam.
--   3. DELETE de projects: só `projeto:editar` E `projeto:gerir-qualquer` (o admin de projetos:
--      nasceu espelhando `pessoa:editar-papel`, é quem `can_manage_project` deixa alcançar
--      qualquer projeto e quem lança em projeto concluído, US-0030). O GP não exclui mais.
--   4. Projeto com lançamento não é excluído por ninguém: o gatilho BEFORE DELETE
--      `trg_projects_guarda_exclusao` recusa com PU001 ("marque como cancelado em vez de excluir").
--      Lançamento = hora > 0, custo pago (ou mês de custo com realizado > 0) e parcela faturada
--      ou recebida. A regra mora em `projeto_tem_lancamento(uuid)`, que a tela também chama para
--      trocar "Excluir" por "Marcar como cancelado". O CASCADE de projects apaga horas, custos, parcelas,
--      comissões, equipe, marcos, OKRs, arquivos, e-mails, transcrições etc. (lista no PR).
--      Sem usuário (auth.uid() nulo: service role, migrations, limpeza de conta de teste) o
--      gatilho não recusa.
--
-- Rollback: supabase/rollback/20261203100000_escrita_do_projeto_so_de_quem_gere_rollback.sql
-- Ensaio:   supabase/tests/us-0085-escrita-do-projeto.sql

-- 1. Tabelas financeiras ----------------------------------------------------------------------

DROP POLICY IF EXISTS "Admins and managers can delete project commissions" ON public.project_commissions;
CREATE POLICY "Admins and managers can delete project commissions" ON public.project_commissions
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_commissions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project commissions" ON public.project_commissions;
CREATE POLICY "Admins and managers can insert project commissions" ON public.project_commissions
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_commissions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project commissions" ON public.project_commissions;
CREATE POLICY "Admins and managers can update project commissions" ON public.project_commissions
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_commissions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Manage cost months (admin/manager) - delete" ON public.project_cost_months;
CREATE POLICY "Manage cost months (admin/manager) - delete" ON public.project_cost_months
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_costs pc
     JOIN projects p ON ((p.id = pc.project_id)))
  WHERE ((pc.id = project_cost_months.cost_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Manage cost months (admin/manager) - insert" ON public.project_cost_months;
CREATE POLICY "Manage cost months (admin/manager) - insert" ON public.project_cost_months
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_costs pc
     JOIN projects p ON ((p.id = pc.project_id)))
  WHERE ((pc.id = project_cost_months.cost_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Manage cost months (admin/manager) - update" ON public.project_cost_months;
CREATE POLICY "Manage cost months (admin/manager) - update" ON public.project_cost_months
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_costs pc
     JOIN projects p ON ((p.id = pc.project_id)))
  WHERE ((pc.id = project_cost_months.cost_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project costs" ON public.project_costs;
CREATE POLICY "Admins and managers can delete project costs" ON public.project_costs
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_costs.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project costs" ON public.project_costs;
CREATE POLICY "Admins and managers can insert project costs" ON public.project_costs
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_costs.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project costs" ON public.project_costs;
CREATE POLICY "Admins and managers can update project costs" ON public.project_costs
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_costs.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project financials" ON public.project_financials;
CREATE POLICY "Admins and managers can insert project financials" ON public.project_financials
  FOR INSERT TO authenticated
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_financials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project financials" ON public.project_financials;
CREATE POLICY "Admins and managers can update project financials" ON public.project_financials
  FOR UPDATE TO authenticated
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_financials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project installments" ON public.project_installments;
CREATE POLICY "Admins and managers can delete project installments" ON public.project_installments
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_installments.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project installments" ON public.project_installments;
CREATE POLICY "Admins and managers can insert project installments" ON public.project_installments
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_installments.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

-- Registrar a parcela faturada ou recebida também é do financeiro, que confere o contas a receber
-- em todos os projetos (`conciliacao:receber`, Victor Couto, 02/12/2026). Criar e apagar parcela
-- seguem só de quem gere o projeto.
DROP POLICY IF EXISTS "Admins and managers can update project installments" ON public.project_installments;
CREATE POLICY "Admins and managers can update project installments" ON public.project_installments
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_installments.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND (public.can_manage_project(auth.uid(), p.id) OR public.has_capability(auth.uid(), p.tenant_id, 'conciliacao:receber'))))));

DROP POLICY IF EXISTS "Admins and managers can delete project materials" ON public.project_materials;
CREATE POLICY "Admins and managers can delete project materials" ON public.project_materials
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_materials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project materials" ON public.project_materials;
CREATE POLICY "Admins and managers can insert project materials" ON public.project_materials
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_materials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project materials" ON public.project_materials;
CREATE POLICY "Admins and managers can update project materials" ON public.project_materials
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_materials.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project member months" ON public.project_member_months;
CREATE POLICY "Admins and managers can delete project member months" ON public.project_member_months
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_members pm
     JOIN projects p ON ((p.id = pm.project_id)))
  WHERE ((pm.id = project_member_months.project_member_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project member months" ON public.project_member_months;
CREATE POLICY "Admins and managers can insert project member months" ON public.project_member_months
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_members pm
     JOIN projects p ON ((p.id = pm.project_id)))
  WHERE ((pm.id = project_member_months.project_member_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project member months" ON public.project_member_months;
CREATE POLICY "Admins and managers can update project member months" ON public.project_member_months
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_members pm
     JOIN projects p ON ((p.id = pm.project_id)))
  WHERE ((pm.id = project_member_months.project_member_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project subscriptions" ON public.project_subscriptions;
CREATE POLICY "Admins and managers can delete project subscriptions" ON public.project_subscriptions
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_subscriptions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project subscriptions" ON public.project_subscriptions;
CREATE POLICY "Admins and managers can insert project subscriptions" ON public.project_subscriptions
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_subscriptions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project subscriptions" ON public.project_subscriptions;
CREATE POLICY "Admins and managers can update project subscriptions" ON public.project_subscriptions
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_subscriptions.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project supplier actuals" ON public.project_supplier_actuals;
CREATE POLICY "Admins and managers can delete project supplier actuals" ON public.project_supplier_actuals
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_actuals.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project supplier actuals" ON public.project_supplier_actuals;
CREATE POLICY "Admins and managers can insert project supplier actuals" ON public.project_supplier_actuals
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_actuals.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project supplier actuals" ON public.project_supplier_actuals;
CREATE POLICY "Admins and managers can update project supplier actuals" ON public.project_supplier_actuals
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_actuals.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project supplier months" ON public.project_supplier_months;
CREATE POLICY "Admins and managers can delete project supplier months" ON public.project_supplier_months
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_months.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project supplier months" ON public.project_supplier_months;
CREATE POLICY "Admins and managers can insert project supplier months" ON public.project_supplier_months
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_months.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project supplier months" ON public.project_supplier_months;
CREATE POLICY "Admins and managers can update project supplier months" ON public.project_supplier_months
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM (project_suppliers ps
     JOIN projects p ON ((p.id = ps.project_id)))
  WHERE ((ps.id = project_supplier_months.project_supplier_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can delete project suppliers" ON public.project_suppliers;
CREATE POLICY "Admins and managers can delete project suppliers" ON public.project_suppliers
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_suppliers.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project suppliers" ON public.project_suppliers;
CREATE POLICY "Admins and managers can insert project suppliers" ON public.project_suppliers
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_suppliers.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can update project suppliers" ON public.project_suppliers;
CREATE POLICY "Admins and managers can update project suppliers" ON public.project_suppliers
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_suppliers.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

-- 2. Horas do projeto -------------------------------------------------------------------------

DROP POLICY IF EXISTS "Admins and managers can delete project timesheets" ON public.project_timesheets;
CREATE POLICY "Admins and managers can delete project timesheets" ON public.project_timesheets
  FOR DELETE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_timesheets.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

DROP POLICY IF EXISTS "Admins and managers can insert project timesheets" ON public.project_timesheets;
CREATE POLICY "Admins and managers can insert project timesheets" ON public.project_timesheets
  FOR INSERT TO public
  WITH CHECK ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_timesheets.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar') AND public.can_manage_project(auth.uid(), p.id)))));

-- Sem WITH CHECK, o USING vale também para a linha nova: o GP não move hora para projeto que não
-- gere, e quem trava a própria semana continua com a hora no próprio vínculo.
DROP POLICY IF EXISTS "Admins and managers can update project timesheets" ON public.project_timesheets;
CREATE POLICY "Admins and managers can update project timesheets" ON public.project_timesheets
  FOR UPDATE TO public
  USING ((EXISTS ( SELECT 1
   FROM projects p
  WHERE ((p.id = project_timesheets.project_id) AND public.has_capability(auth.uid(), p.tenant_id, 'financeiro:editar')
    AND (public.can_manage_project(auth.uid(), p.id)
         OR EXISTS ( SELECT 1
              FROM (project_members pm
                JOIN employees e ON ((e.id = pm.employee_id)))
             WHERE ((pm.id = project_timesheets.project_member_id) AND (pm.project_id = p.id) AND (e.auth_id = auth.uid()))))))));

-- 3. Excluir projeto: só o admin de projetos ---------------------------------------------------

DROP POLICY IF EXISTS "Admins and managers can delete projects" ON public.projects;
CREATE POLICY "Admins and managers can delete projects" ON public.projects
  FOR DELETE TO public
  USING (has_capability(auth.uid(), tenant_id, 'projeto:editar'::text)
   AND public.has_capability(auth.uid(), tenant_id, 'projeto:gerir-qualquer'::text));

COMMENT ON POLICY "Admins and managers can delete projects" ON public.projects IS
  'US-0085: só quem gere qualquer projeto (projeto:gerir-qualquer) exclui. Com lançamento, o gatilho trg_projects_guarda_exclusao recusa (PU001).';

-- 4. Projeto com lançamento não se exclui -------------------------------------------------------

-- Definer porque responde também para quem não lê o financeiro pela RLS, e o gatilho precisa da
-- resposta inteira. Por isso confere quem pergunta (ADR-0021): mesma conta e `projeto:editar`.
CREATE OR REPLACE FUNCTION public.projeto_tem_lancamento(_project_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tenant uuid;
BEGIN
  SELECT p.tenant_id INTO v_tenant FROM public.projects p WHERE p.id = _project_id;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF auth.uid() IS NOT NULL THEN
    PERFORM public.assert_tenant_access(v_tenant);
    IF NOT public.has_capability(auth.uid(), v_tenant, 'projeto:editar') THEN
      RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN EXISTS (SELECT 1 FROM public.project_timesheets t
                  WHERE t.project_id = _project_id AND t.hours > 0)
      OR EXISTS (SELECT 1 FROM public.project_costs c
                  WHERE c.project_id = _project_id AND c.deleted_at IS NULL
                    AND (c.status = 'paid'
                         OR EXISTS (SELECT 1 FROM public.project_cost_months m
                                     WHERE m.cost_id = c.id AND coalesce(m.actual_value, 0) > 0)))
      OR EXISTS (SELECT 1 FROM public.project_installments i
                  WHERE i.project_id = _project_id AND i.status IN ('invoiced', 'received'));
END;
$$;

REVOKE ALL ON FUNCTION public.projeto_tem_lancamento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.projeto_tem_lancamento(uuid) TO authenticated;

COMMENT ON FUNCTION public.projeto_tem_lancamento(uuid) IS
  'US-0085: o projeto tem hora > 0, custo pago (ou mês com realizado) ou parcela faturada/recebida. Com lançamento, não se exclui: arquiva. Pede conta e projeto:editar de quem pergunta.';

CREATE OR REPLACE FUNCTION public.guarda_exclusao_de_projeto()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Sem usuário: service role, migration ou limpeza de conta de teste.
  IF auth.uid() IS NULL THEN
    RETURN OLD;
  END IF;

  IF public.projeto_tem_lancamento(OLD.id) THEN
    RAISE EXCEPTION 'Projeto com lançamentos: marque como cancelado em vez de excluir.'
      USING ERRCODE = 'PU001';
  END IF;

  RETURN OLD;
END;
$$;

REVOKE ALL ON FUNCTION public.guarda_exclusao_de_projeto() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_projects_guarda_exclusao ON public.projects;
CREATE TRIGGER trg_projects_guarda_exclusao
  BEFORE DELETE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.guarda_exclusao_de_projeto();
