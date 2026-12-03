-- US-0087 (decisão do Victor Couto, 02/12/2026): planejar exige `financeiro:ler`. Sem a capacidade, o
-- GP não conclui o planejamento nem pede a aprovação do admin — o planejamento é comparado com o
-- orçado vendido (contrato, comissão, equipe e custos), que ele não lê. Precisa de alguém com ela.
--
-- No banco, os dois caminhos são:
--   1. concluir: UPDATE de `projects` que tira `portfolio_stage` de 'planning'
--      (`concludePlanning` na tela; a policy de UPDATE de `projects` é `projeto:editar` +
--      `can_manage_project`, que também serve para editar os dados do projeto, por isso não muda).
--      Gatilho novo `trg_projects_planejamento_exige_financeiro`, BEFORE UPDATE OF portfolio_stage:
--      sair do Planejamento pede `financeiro:ler` no tenant do projeto (PU001). Fora da regra:
--      marcar como cancelado (status 'cancelled', US-0085) e a escrita sem usuário (migrations,
--      service role).
--   2. pedir aprovação: INSERT em `project_planning_approvals`. A policy "Project editors can
--      request planning approval" (20261124180000) ganha `financeiro:ler`.
-- A aprovação abaixo do orçado no banco segue sendo a TD-0032 (não muda aqui).
--
-- Versão 130500: entre a expansão (130000) e a contração (131000) da US-0087. A contração vai num
-- PR posterior; uma versão maior que a dela aplicada antes faria o `db push` recusar a 131000.
--
-- COMPATÍVEL COM O FRONT EM PRODUÇÃO: o front de hoje continua concluindo e pedindo aprovação para
-- quem tem `financeiro:ler` (todo Gerente e admin no seed); para quem não tem, o banco passa a
-- recusar com a frase do PU001, que a tela mostra por `mensagemParaUsuario`.
--
-- Rollback: supabase/rollback/20261203130500_planejar_exige_financeiro_ler_rollback.sql

CREATE OR REPLACE FUNCTION public.exigir_financeiro_para_concluir_planejamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF OLD.portfolio_stage = 'planning'
     AND NEW.portfolio_stage IS DISTINCT FROM 'planning'
     AND NEW.status IS DISTINCT FROM 'cancelled'
     AND auth.uid() IS NOT NULL
     AND NOT public.has_capability(auth.uid(), OLD.tenant_id, 'financeiro:ler') THEN
    RAISE EXCEPTION 'Só quem lê o financeiro do projeto conclui o planejamento. Peça a quem tem essa permissão.'
      USING ERRCODE = 'PU001';
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.exigir_financeiro_para_concluir_planejamento() IS
  'Sair do Planejamento pede financeiro:ler (US-0087, Victor Couto, 02/12/2026). Cancelar e escrita sem usuário não passam pela regra.';

REVOKE ALL ON FUNCTION public.exigir_financeiro_para_concluir_planejamento() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_projects_planejamento_exige_financeiro ON public.projects;
CREATE TRIGGER trg_projects_planejamento_exige_financeiro
  BEFORE UPDATE OF portfolio_stage ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.exigir_financeiro_para_concluir_planejamento();

DROP POLICY IF EXISTS "Project editors can request planning approval" ON public.project_planning_approvals;
CREATE POLICY "Project editors can request planning approval"
  ON public.project_planning_approvals FOR INSERT TO authenticated
  WITH CHECK (
    public.has_capability(auth.uid(), tenant_id, 'projeto:editar')
    AND public.has_capability(auth.uid(), tenant_id, 'financeiro:ler')
    AND public.can_manage_project(auth.uid(), project_id)
    AND public.project_child_tenant_matches(project_id, tenant_id)
  );
