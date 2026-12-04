// Remover quando `integrations/supabase/types.ts` for regenerado com as
// tabelas de rito (mesmo tratamento de férias e orçamentos).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { supabase } from '@/integrations/supabase/client';
import type {
  CreateProjectRitoInput,
  ProjectRitoLink,
  ProjectRitoType,
  RitoProjectOption,
} from '@/types/projectRito';
import { fetchEmployeeDirectory } from '@/services/employeeDirectoryService';
import { emAndamento } from '@/lib/projetoEmAndamento';

/**
 * Vínculos de rito.
 *
 * O cast no nome da tabela existe porque `project_ritos` só entra em
 * `integrations/supabase/types.ts` quando a migration for aplicada e os tipos
 * regenerados — mesmo padrão já usado em `vacation_requests` e `budgets`.
 *
 * A autorização é da RLS (`can_link_project_rito`): gerente do projeto ou
 * membro alocado. Nada aqui substitui isso.
 */

interface RitoRow {
  id: string;
  project_id: string;
  rito_type: ProjectRitoType;
  event_title: string;
  projects: { name: string } | null;
  linked_by: string | null;
  employees: { nome: string } | null;
}

function toLink(row: RitoRow): ProjectRitoLink {
  return {
    id: row.id,
    projectId: row.project_id,
    projectName: row.projects?.name ?? 'Projeto',
    ritoType: row.rito_type,
    eventTitle: row.event_title,
    linkedByName: row.employees?.nome ?? null,
  };
}

export const projectRitoService = {
  /**
   * Vínculos desta reunião. Pode haver mais de um: a mesma reunião pode ser
   * rito de dois projetos, e quem vinculou pode ter sido outra pessoa.
   */
  async listByIcalUid(tenantId: string, icalUid: string): Promise<ProjectRitoLink[]> {
    if (!icalUid) return [];

    const { data, error } = await supabase.from('project_ritos' as any)
      .select('id, project_id, rito_type, event_title, linked_by, projects(name)')
      .eq('tenant_id', tenantId)
      .eq('ical_uid', icalUid);

    if (error) throw error;

    // Nome de quem vinculou vem do diretório (PUL-162): employees(...) aninhado
    // não retorna colegas para quem não é admin/gerente.
    const directory = await fetchEmployeeDirectory();
    const nameById = new Map(directory.map((entry) => [entry.id, entry.nome]));
    return ((data ?? []) as unknown as RitoRow[]).map((row) =>
      toLink({
        ...row,
        employees: row.linked_by ? { nome: nameById.get(row.linked_by) ?? '' } : null,
      }),
    );
  },

  async create(
    tenantId: string,
    employeeId: string,
    input: CreateProjectRitoInput,
  ): Promise<void> {
    const { error } = await supabase.from('project_ritos' as any).insert({
      tenant_id: tenantId,
      project_id: input.projectId,
      rito_type: input.ritoType,
      ical_uid: input.icalUid,
      event_title: input.eventTitle,
      is_series: input.isSeries,
      linked_by: employeeId,
    });

    if (error) throw error;
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from('project_ritos' as any).delete().eq('id', id);
    if (error) throw error;
  },

  /**
   * Projetos onde a pessoa pode vincular rito: os que ela é membro e os que
   * gerencia. Projetos concluídos ficam fora.
   */
  async listEligibleProjects(
    tenantId: string,
    employeeId: string,
  ): Promise<RitoProjectOption[]> {
    const [memberships, managed] = await Promise.all([
      supabase
        .from('project_members')
        .select('projects!inner(id, name, portfolio_stage, cancelled_at)')
        .eq('employee_id', employeeId),
      supabase
        .from('projects')
        .select('id, name, portfolio_stage, cancelled_at')
        .eq('tenant_id', tenantId)
        .eq('manager_id', employeeId),
    ]);

    if (memberships.error) throw memberships.error;
    if (managed.error) throw managed.error;

    const fromMemberships = (memberships.data ?? [])
      .map((row) => (row as { projects: RitoProjectOption & { portfolio_stage: string; cancelled_at: string | null } }).projects)
      .filter(Boolean);

    const byId = new Map<string, RitoProjectOption>();
    [...fromMemberships, ...(managed.data ?? [])]
      // US-0095: em andamento pela regra única (nem concluído nem cancelado).
      .filter((project) => emAndamento(project as { portfolio_stage?: string; cancelled_at?: string | null }))
      .forEach((project) => byId.set(project.id, { id: project.id, name: project.name }));

    return [...byId.values()].sort((left, right) => left.name.localeCompare(right.name, 'pt-BR'));
  },
};
