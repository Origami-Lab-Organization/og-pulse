import { useQuery, useQueryClient } from '@tanstack/react-query';
import { clientLabel, projectKindOf } from '@/lib/projectKind';
import { getEmployeeDirectoryMap } from '@/services/employeeDirectoryService';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { buscarMinhasHoras } from '@/services/visaoDoMembroService';
import {
  garantirVinculoPorAlocacao,
  projetosComAlocacao,
} from '@/services/projectMembershipService';
import { soEmAndamento } from '@/lib/projetoEmAndamento';

export interface MyProjectSummary {
  id: string;
  name: string;
  description: string | null;
  startDate: string;
  endDate: string | null;
  durationMonths: number;
  portfolioStage: string;
  serviceLine: string | null;
  isContinuous: boolean;
  /** Nulo em projeto interno sem cliente — produto próprio, por exemplo (ADR-0049). */
  client: { companyName: string; tradingName: string | null } | null;
  /** O que a tela mostra no lugar do cliente: o nome, ou o tipo do projeto quando não há. */
  clientLabel: string;
  manager: { nome: string; cargo: string };
  myRole: string;
  myHoursPerMonth: number;
  membersCount: number;
  members: { nome: string; cargo: string; fotoUrl: string | null }[];
  /** Planejado da própria pessoa no projeto (todas as alocações dela), nunca o da equipe. */
  totalHoursPlanned: number;
  /** Lançado pela própria pessoa no projeto. */
  totalHoursActual: number;
  nextMilestone: { title: string; date: string } | null;
  assignedActivitiesCount: number;
}

async function buscarMemberships(employeeId: string) {
  const consulta = supabase
    .from('project_members')
    .select(`
      id,
      role,
      hours_per_month,
      project_id,
      projects!inner (
        id, name, description, start_date, end_date, is_continuous,
        duration_months, portfolio_stage, cancelled_at, service_line,
        is_billable, is_internal_product,
        clients (company_name, trading_name),
        manager_id
      )
    `)
    .eq('employee_id', employeeId);
  // US-0095: em andamento pela regra única (nem concluído nem cancelado).
  const { data, error } = await soEmAndamento(consulta, 'projects');

  if (error) throw error;
  return data ?? [];
}

type MembershipRow = Awaited<ReturnType<typeof buscarMemberships>>[number];

/**
 * Projeto alocado pelo modelo novo (ADR-0006) pode não ter linha em project_members, e esta
 * lista pendura nela: quem estava alocado simplesmente não via o projeto — e, sem ele na
 * lista, também não chegava às atividades. Materializa o que falta antes de montar a tela.
 */
async function comProjetosSoAlocados(employeeId: string, memberships: MembershipRow[]) {
  const jaVinculados = new Set(memberships.map((m) => m.project_id));
  const faltando = (await projetosComAlocacao(employeeId)).filter((id) => !jaVinculados.has(id));
  if (faltando.length === 0) return memberships;

  await Promise.all(faltando.map((id) => garantirVinculoPorAlocacao(id, employeeId)));
  return buscarMemberships(employeeId);
}

export const useMyProjects = () => {
  const { employee } = useAuth();
  const employeeId = employee?.id;
  const tenantId = employee?.tenant_id;
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: ['my-projects', tenantId, employeeId],
    queryFn: async (): Promise<MyProjectSummary[]> => {
      if (!employeeId || !tenantId) return [];

      const directory = await getEmployeeDirectoryMap(queryClient);

      // 1. Buscar memberships do employee com joins em projetos, clientes e gerente
      const myMemberships = await comProjetosSoAlocados(
        employeeId,
        await buscarMemberships(employeeId),
      );
      if (myMemberships.length === 0) return [];

      const projectIds = [...new Set((myMemberships as any[]).map((m) => m.project_id))];

      // 2. Buscar todos os membros desses projetos (contagem e avatares da equipe)
      const { data: allMembers } = await supabase
        .from('project_members')
        .select('id, project_id, employee_id')
        .in('project_id', projectIds);

      // 3. Horas da própria pessoa, marcos e atividades em paralelo. As horas vêm de
      //    `minhas_horas_nos_projetos` (US-0086): só as dela, nunca as da equipe nem custo.
      const [
        minhasHoras,
        { data: milestones },
        { data: myCards },
      ] = await Promise.all([
        buscarMinhasHoras(projectIds, new Date()),
        supabase
          .from('project_milestones')
          .select('project_id, title, end_date, status, completed_date')
          .in('project_id', projectIds)
          .order('end_date', { ascending: true }),
        // Atividades em aberto atribuídas ao próprio consultor (exclui concluídas/arquivadas)
        supabase
          .from('project_activity_cards')
          .select('project_id')
          .in('project_id', projectIds)
          .eq('assignee_id', employeeId)
          .is('archived_at', null)
          .neq('column_name', 'done'),
      ]);

      // Mapas de agregação por projeto
      const membersByProject = new Map<string, any[]>();
      (allMembers || []).forEach((m: any) => {
        if (!membersByProject.has(m.project_id)) membersByProject.set(m.project_id, []);
        membersByProject.get(m.project_id)!.push(m);
      });

      const myActivitiesByProject = new Map<string, number>();
      (myCards || []).forEach((c: any) => {
        myActivitiesByProject.set(
          c.project_id,
          (myActivitiesByProject.get(c.project_id) || 0) + 1
        );
      });

      // Próximo marco relevante por projeto: primeiro marco em aberto com data
      // futura (marcos já vêm ordenados por end_date asc — basta o primeiro).
      const today = new Date().toISOString().slice(0, 10);
      const nextMilestoneByProject = new Map<string, { title: string; date: string }>();
      (milestones || []).forEach((ms: any) => {
        if (nextMilestoneByProject.has(ms.project_id)) return;
        const isOpen = ms.status !== 'completed' && !ms.completed_date;
        if (!isOpen || !ms.end_date || ms.end_date < today) return;
        nextMilestoneByProject.set(ms.project_id, {
          title: ms.title,
          date: ms.end_date,
        });
      });

      // 4. Mapear para MyProjectSummary (deduplica por projeto — um funcionário pode ter um único role por projeto)
      const projectMap = new Map<string, MyProjectSummary>();

      (myMemberships as any[]).forEach((membership) => {
        const project = membership.projects;
        if (projectMap.has(project.id)) return;

        const client = project.clients;
        const managerEntry = project.manager_id ? directory.get(project.manager_id) : undefined;
        const manager = { nome: managerEntry?.nome ?? '', cargo: managerEntry?.cargo ?? '' };
        const projectMembers = membersByProject.get(project.id) || [];
        const membersCount = projectMembers.filter((m: any) => !!m.employee_id).length;
        const members = projectMembers
          .map((m: any) => (m.employee_id ? directory.get(m.employee_id) : undefined))
          .filter((entry): entry is NonNullable<typeof entry> => !!entry)
          .map((entry) => ({
            nome: entry.nome,
            cargo: entry.cargo ?? '',
            fotoUrl: entry.foto_url ?? null,
          }));

        projectMap.set(project.id, {
          id: project.id,
          name: project.name,
          description: project.description ?? null,
          startDate: project.start_date,
          endDate: project.end_date ?? null,
          durationMonths: project.duration_months ?? 0,
          portfolioStage: project.portfolio_stage,
          serviceLine: project.service_line ?? null,
          isContinuous: project.is_continuous,
          client: client
            ? { companyName: client.company_name, tradingName: client.trading_name ?? null }
            : null,
          clientLabel: clientLabel(client?.trading_name ?? client?.company_name, projectKindOf(project)),
          manager: {
            nome: manager.nome,
            cargo: manager.cargo,
          },
          myRole: membership.role,
          myHoursPerMonth: membership.hours_per_month ?? 0,
          membersCount,
          members,
          totalHoursPlanned: minhasHoras.get(project.id)?.planejadoTotal ?? 0,
          totalHoursActual: minhasHoras.get(project.id)?.lancadoTotal ?? 0,
          nextMilestone: nextMilestoneByProject.get(project.id) ?? null,
          assignedActivitiesCount: myActivitiesByProject.get(project.id) || 0,
        });
      });

      return Array.from(projectMap.values()).sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR')
      );
    },
    enabled: !!employeeId && !!tenantId,
  });
};
