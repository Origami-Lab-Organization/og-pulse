import { supabase } from '@/integrations/supabase/client';
import { AllocationCell, AllocationGridData, AllocationMonth, AllocationPanelData, AllocationPanelProjectRow, AllocationPerson, AllocationProjectPill } from '@/types/allocation';
import { emptyAllocationCell, getAllocationStatus } from '@/lib/allocationGrid';
import { todasAsPaginas } from '@/lib/paginacao';
import { soEmAndamento } from '@/lib/projetoEmAndamento';

interface AllocationSummaryRpcRow {
  employee_id: string;
  employee_name: string;
  cargo: string;
  jornada_diaria: number;
  status: string;
  hire_date: string | null;
  termination_date: string | null;
  month: number;
  planned_hours: number;
  actual_hours: number;
  capacity_hours: number | null;
}

interface AllocationDetailRpcRow {
  item_type: 'project' | 'internal_activity';
  item_id: string;
  project_id: string | null;
  allocation_id?: string | null;
  project_member_id?: string | null;
  title: string;
  subtitle?: string | null;
  client_name?: string | null;
  project_start_date?: string | null;
  project_end_date?: string | null;
  month: number;
  planned_hours: number;
  actual_hours: number;
}

function yearMonthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function isFutureMonth(monthKey: string) {
  const now = new Date();
  return monthKey > yearMonthKey(now.getFullYear(), now.getMonth() + 1);
}

function monthNumberFromProjectStart(projectStartDate: string | null | undefined, year: number, month: number) {
  if (!projectStartDate) return month;
  const start = new Date(`${projectStartDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return month;
  return (year - start.getFullYear()) * 12 + (month - (start.getMonth() + 1)) + 1;
}

function projectCode(name: string) {
  const words = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter(Boolean);
  const initials = words.length > 1 ? words.map((word) => word[0]).join('') : name.slice(0, 3);
  return initials.slice(0, 3).toUpperCase();
}

function sumProjectPills(rows: AllocationDetailRpcRow[], month: number) {
  const byProject = new Map<string, AllocationProjectPill>();

  rows
    .filter((row) => row.item_type === 'project' && row.project_id && row.month === month)
    .forEach((row) => {
      const projectId = row.project_id as string;
      const current = byProject.get(projectId) ?? {
        id: projectId,
        code: projectCode(row.title),
        name: row.title,
        hours: 0,
        plannedHours: 0,
        actualHours: 0,
      };

      current.plannedHours = Number(current.plannedHours || 0) + Number(row.planned_hours || 0);
      current.actualHours = Number(current.actualHours || 0) + Number(row.actual_hours || 0);
      current.hours = Number(current.actualHours || 0);
      byProject.set(projectId, current);
    });

  return Array.from(byProject.values())
    .filter((project) => Number(project.plannedHours || 0) > 0 || Number(project.actualHours || 0) > 0)
    .sort((left, right) => Number(right.actualHours || 0) - Number(left.actualHours || 0))
    .map((project) => ({
      ...project,
      hours: Math.round(Number(project.actualHours || 0)),
      plannedHours: Math.round(Number(project.plannedHours || 0)),
      actualHours: Math.round(Number(project.actualHours || 0)),
    }));
}

function sumInternalHours(rows: AllocationDetailRpcRow[], month: number) {
  return rows
    .filter((row) => row.item_type === 'internal_activity' && row.month === month)
    .reduce((sum, row) => sum + Number(row.actual_hours || 0), 0);
}

async function fetchSummaryForYear(tenantId: string, year: number, projectId: string | null) {
  const { data, error } = await supabase.rpc('get_allocation_employee_month_summary', {
    p_tenant_id: tenantId,
    p_year: year,
    p_manager_id: null,
    p_project_id: projectId,
    p_team_key: null,
  });

  if (error) throw error;
  return (data ?? []) as AllocationSummaryRpcRow[];
}

interface PlannedAllocationRow {
  employee_id: string;
  project_id: string;
  month: number;
  planned_hours: number | null;
}

/** O planejado do ano por pessoa × projeto × mês. Sem `cost_per_hour`: é dado financeiro e aqui não serve. */
function fetchPlannedForYear(tenantId: string, year: number) {
  return todasAsPaginas<PlannedAllocationRow>((de, ate) =>
    supabase
      .from('project_role_allocations')
      .select('employee_id, project_id, month, planned_hours')
      .eq('tenant_id', tenantId)
      .eq('year', year)
      .order('id')
      .range(de, ate),
  );
}

/** Nome de todo projeto visível ao usuário, de qualquer status — alocação de projeto concluído também conta. */
async function fetchProjectNames(tenantId: string) {
  const { data, error } = await supabase.from('projects').select('id, name').eq('tenant_id', tenantId);
  if (error) throw error;
  return new Map((data ?? []).map((project) => [project.id, project.name]));
}

function uniqueYears(months: AllocationMonth[]) {
  return Array.from(new Set(months.map((month) => month.year)));
}

function rolesOf(people: AllocationPerson[]) {
  return Array.from(new Set(people.map((person) => person.role))).sort((left, right) => left.localeCompare(right, 'pt-BR'));
}

function personFromSummary(row: AllocationSummaryRpcRow, months: AllocationMonth[]): AllocationPerson {
  return {
    id: row.employee_id,
    name: row.employee_name,
    role: row.cargo || 'Sem cargo',
    status: row.status,
    hireDate: row.hire_date,
    terminationDate: row.termination_date,
    dailyHours: Number(row.jornada_diaria ?? 0),
    cells: Object.fromEntries(months.map((month) => [month.key, emptyAllocationCell(month.key)])),
  };
}

function cellFromSummary(cell: AllocationCell, row: AllocationSummaryRpcRow, monthKey: string): AllocationCell {
  const capacityHours = Number(row.capacity_hours ?? 0);
  const plannedHours = Number(row.planned_hours ?? 0);
  const actualProjectHours = Number(row.actual_hours ?? 0);
  const totalHours = isFutureMonth(monthKey) ? plannedHours : actualProjectHours;
  const utilization = capacityHours > 0 ? Math.round((totalHours / capacityHours) * 100) : null;

  return {
    ...cell,
    plannedHours,
    actualProjectHours,
    totalHours,
    capacityHours,
    utilization,
    status: getAllocationStatus(utilization),
  };
}

/**
 * Uma pessoa por funcionário do resumo, com célula em todo mês da janela. Mês que o resumo
 * não trouxe (antes da admissão, depois do desligamento) fica com a célula vazia.
 */
function buildPeopleFromSummary(summaryGroups: AllocationSummaryRpcRow[][], years: number[], months: AllocationMonth[]) {
  const monthKeys = new Set(months.map((month) => month.key));
  const peopleMap = new Map<string, AllocationPerson>();

  summaryGroups.forEach((rows, index) => {
    rows.forEach((row) => {
      const monthKey = yearMonthKey(years[index], row.month);
      if (!monthKeys.has(monthKey)) return;

      const person = peopleMap.get(row.employee_id) ?? personFromSummary(row, months);
      person.cells[monthKey] = cellFromSummary(person.cells[monthKey], row, monthKey);
      peopleMap.set(row.employee_id, person);
    });
  });

  return Array.from(peopleMap.values());
}

/** Projeto que o usuário não enxerga fica de fora, como no JOIN com `project_scope` da RPC de detalhe. */
function sumPlannedPills(rows: PlannedAllocationRow[], projectNames: Map<string, string>): AllocationProjectPill[] {
  const byProject = new Map<string, number>();
  rows.forEach((row) => {
    byProject.set(row.project_id, (byProject.get(row.project_id) ?? 0) + Number(row.planned_hours || 0));
  });

  return Array.from(byProject, ([id, plannedHours]) => ({ id, name: projectNames.get(id), plannedHours }))
    .filter((pill): pill is { id: string; name: string; plannedHours: number } => !!pill.name && pill.plannedHours > 0)
    .sort((left, right) => right.plannedHours - left.plannedHours)
    .map(({ id, name, plannedHours }) => ({
      id,
      code: projectCode(name),
      name,
      hours: 0,
      plannedHours: Math.round(plannedHours),
      actualHours: 0,
    }));
}

function applyPlannedPills(
  people: AllocationPerson[],
  rows: PlannedAllocationRow[],
  projectNames: Map<string, string>,
  yearMonths: AllocationMonth[],
) {
  const rowsByEmployeeMonth = new Map<string, PlannedAllocationRow[]>();
  rows.forEach((row) => {
    const key = `${row.employee_id}:${row.month}`;
    rowsByEmployeeMonth.set(key, [...(rowsByEmployeeMonth.get(key) ?? []), row]);
  });

  people.forEach((person) => {
    yearMonths.forEach((month) => {
      const monthRows = rowsByEmployeeMonth.get(`${person.id}:${month.month}`) ?? [];
      person.cells[month.key] = { ...person.cells[month.key], projects: sumPlannedPills(monthRows, projectNames) };
    });
  });
}

async function fetchDetailForYear(tenantId: string, year: number, employeeId: string, projectId: string | null) {
  const { data, error } = await supabase.rpc('get_allocation_employee_detail', {
    p_tenant_id: tenantId,
    p_year: year,
    p_employee_id: employeeId,
    p_manager_id: null,
    p_project_id: projectId,
    p_team_key: null,
  });

  if (error) throw error;
  return (data ?? []) as AllocationDetailRpcRow[];
}

export const allocationService = {
  async getProjectOptions(tenantId: string) {
    // US-0095: em andamento pela regra única (nem concluído nem cancelado).
    const consulta = supabase
      .from('projects')
      .select('id, name, manager_id, manager:employees!projects_manager_id_fkey(nome)')
      .eq('tenant_id', tenantId);
    const { data, error } = await soEmAndamento(consulta).order('name', { ascending: true });

    if (error) throw error;
    return (data ?? []).map((project) => {
      const manager = project.manager as { nome?: string | null } | { nome?: string | null }[] | null;
      const managerRecord = Array.isArray(manager) ? manager[0] : manager;
      return {
        id: project.id,
        name: project.name,
        managerId: project.manager_id ?? null,
        managerName: managerRecord?.nome ?? null,
      };
    });
  },

  async getGrid({
    tenantId,
    months,
    projectId,
  }: {
    tenantId: string;
    months: AllocationMonth[];
    projectId: string;
  }): Promise<AllocationGridData> {
    const normalizedProjectId = projectId !== 'all' ? projectId : null;
    const years = uniqueYears(months);

    const [projectOptions, summaryGroups] = await Promise.all([
      this.getProjectOptions(tenantId),
      Promise.all(years.map((year) => fetchSummaryForYear(tenantId, year, normalizedProjectId))),
    ]);

    const people = buildPeopleFromSummary(summaryGroups, years, months);
    const detailPairs = people.flatMap((person) => years.map((year) => ({ person, year })));
    const detailResults = await Promise.all(
      detailPairs.map(({ person, year }) => fetchDetailForYear(tenantId, year, person.id, normalizedProjectId)),
    );

    detailPairs.forEach(({ person, year }, index) => {
      const rows = detailResults[index];
      months
        .filter((month) => month.year === year)
        .forEach((month) => {
          const cell = person.cells[month.key] ?? emptyAllocationCell(month.key);
          const internalHours = sumInternalHours(rows, month.month);
          // O RPC de summary já soma horas de projeto + atividade interna em actual_hours
          // (guardado em cell.actualProjectHours). Portanto ele é o TOTAL lançado — separamos
          // a parte de projeto subtraindo as internas para não contar interna duas vezes.
          const totalActualHours = Number(cell.actualProjectHours || 0);
          const actualProjectHours = Math.max(0, totalActualHours - internalHours);
          const totalHours = isFutureMonth(month.key) ? cell.plannedHours + internalHours : totalActualHours;
          const utilization = cell.capacityHours > 0 ? Math.round((totalHours / cell.capacityHours) * 100) : null;

          person.cells[month.key] = {
            ...cell,
            actualProjectHours,
            internalHours,
            totalHours,
            utilization,
            status: getAllocationStatus(utilization),
            projects: sumProjectPills(rows, month.month),
          };
        });
    });

    return {
      months,
      people,
      projects: projectOptions,
      roles: rolesOf(people),
    };
  },

  /**
   * A grade do planejamento de capacidade (Meu Time): capacidade e planejado por pessoa, e o
   * planejado aberto por projeto. Não traz horas lançadas — a tela não as mostra.
   *
   * Não passa por `get_allocation_employee_detail`. Aquela RPC traz também os lançamentos, e
   * a RLS de `project_timesheets` é avaliada linha a linha: ~250 ms por pessoa, uma chamada
   * por pessoa, ~4 s de banco a cada abertura da tela. Aqui o planejado do ano vem numa
   * leitura só de `project_role_allocations`, sob a mesma RLS que a RPC (SECURITY INVOKER)
   * já aplicava — quem vê o quê não muda.
   */
  async getPlanningGrid({ tenantId, months }: { tenantId: string; months: AllocationMonth[] }): Promise<AllocationGridData> {
    const years = uniqueYears(months);

    const [grid, projectNames, plannedGroups] = await Promise.all([
      this.getSummaryGrid({ tenantId, months }),
      fetchProjectNames(tenantId),
      Promise.all(years.map((year) => fetchPlannedForYear(tenantId, year))),
    ]);

    years.forEach((year, index) => {
      applyPlannedPills(grid.people, plannedGroups[index], projectNames, months.filter((month) => month.year === year));
    });

    return grid;
  },

  /**
   * Só o resumo (capacidade, planejado e lançado por pessoa e mês), sem o detalhe por
   * projeto. Serve à tela de uma pessoa, que busca o detalhe dela à parte: a grade completa
   * custava uma RPC de detalhe por pessoa do tenant para mostrar uma.
   */
  async getSummaryGrid({ tenantId, months }: { tenantId: string; months: AllocationMonth[] }): Promise<AllocationGridData> {
    const years = uniqueYears(months);

    const [projectOptions, summaryGroups] = await Promise.all([
      this.getProjectOptions(tenantId),
      Promise.all(years.map((year) => fetchSummaryForYear(tenantId, year, null))),
    ]);

    const people = buildPeopleFromSummary(summaryGroups, years, months);
    return { months, people, projects: projectOptions, roles: rolesOf(people) };
  },

  async getEmployeePanel({
    tenantId,
    employee,
    months,
    projectId,
  }: {
    tenantId: string;
    employee: AllocationPerson;
    months: AllocationMonth[];
    projectId: string;
  }): Promise<AllocationPanelData> {
    const normalizedProjectId = projectId !== 'all' ? projectId : null;
    const years = Array.from(new Set(months.map((month) => month.year)));
    const monthByKey = new Map(months.map((month) => [month.key, month]));
    const detailGroups = await Promise.all(
      years.map((year) => fetchDetailForYear(tenantId, year, employee.id, normalizedProjectId)),
    );
    const projectRowsByKey = new Map<string, AllocationPanelProjectRow>();

    detailGroups.forEach((rows, index) => {
      const year = years[index];

      rows
        .filter((row) => row.item_type === 'project' && row.project_id)
        .forEach((row) => {
          const monthKey = yearMonthKey(year, row.month);
          const month = monthByKey.get(monthKey);
          if (!month) return;

          const allocationId = row.allocation_id ?? null;
          const projectMemberId = row.project_member_id ?? null;
          const projectIdValue = row.project_id as string;
          const key = `${allocationId ?? projectIdValue}:${monthKey}`;
          const current = projectRowsByKey.get(key) ?? {
            projectId: projectIdValue,
            allocationId,
            projectMemberId,
            monthKey,
            monthNumber: monthNumberFromProjectStart(row.project_start_date, year, row.month),
            projectName: row.title,
            clientName: row.client_name || 'Sem cliente',
            // Sem UUID no subtítulo (v1.3 item 3): apenas cliente/GP, nunca o id do projeto.
            subtitle: row.client_name || 'Projeto',
            plannedHours: 0,
            actualHours: 0,
          };

          current.allocationId = current.allocationId ?? allocationId;
          current.projectMemberId = current.projectMemberId ?? projectMemberId;
          current.plannedHours += Number(row.planned_hours || 0);
          current.actualHours += Number(row.actual_hours || 0);
          projectRowsByKey.set(key, current);
        });
    });

    const projectRows = Array.from(projectRowsByKey.values()).map((row) => ({
      ...row,
      plannedHours: Math.round(row.plannedHours),
      actualHours: Math.round(row.actualHours),
    }));

    return {
      employee: {
        id: employee.id,
        name: employee.name,
        role: employee.role,
        status: employee.status,
        hireDate: employee.hireDate,
        terminationDate: employee.terminationDate,
        dailyHours: employee.dailyHours,
      },
      months: months.map((month) => {
        const cell = employee.cells[month.key] ?? emptyAllocationCell(month.key);
        const projects = projectRows
          .filter((row) => row.monthKey === month.key)
          .sort((left, right) => right.plannedHours - left.plannedHours || left.projectName.localeCompare(right.projectName, 'pt-BR'));

        // Interna do detalhe acima: a célula só a traz quando a pessoa veio da grade completa.
        return {
          month,
          projects,
          plannedHours: Math.round(Number(cell.plannedHours || 0)),
          actualHours: Math.round(Number(cell.actualProjectHours || 0) + Number(cell.internalHours || 0)),
          internalHours: Math.round(sumInternalHours(detailGroups[years.indexOf(month.year)] ?? [], month.month)),
        };
      }),
    };
  },

  async allocateToProject({
    tenantId,
    projectId,
    employeeId,
    role,
    year,
    month,
    plannedHours,
  }: {
    tenantId: string;
    projectId: string;
    employeeId: string;
    role: string;
    year: number;
    month: number;
    plannedHours: number;
  }) {
    const { data, error } = await supabase
      .from('project_role_allocations')
      .upsert({
        tenant_id: tenantId,
        project_id: projectId,
        employee_id: employeeId,
        budget_role_id: null,
        custom_role_name: role,
        year,
        month,
        planned_hours: Math.max(0, plannedHours),
      }, { onConflict: 'employee_id,project_id,year,month' })
      .select('id, project_id, employee_id, year, month, planned_hours')
      .single();

    if (error) throw error;
    return data;
  },

  async deallocateFromProject({
    tenantId,
    projectId,
    employeeId,
  }: {
    tenantId: string;
    projectId: string;
    employeeId: string;
  }) {
    const { error } = await supabase
      .from('project_role_allocations')
      .delete()
      .eq('tenant_id', tenantId)
      .eq('project_id', projectId)
      .eq('employee_id', employeeId);

    if (error) throw error;
  },

  async updatePlannedHours({
    tenantId,
    allocationId,
    hours,
  }: {
    tenantId: string;
    allocationId: string;
    hours: number;
  }) {
    const { data, error } = await supabase
      .from('project_role_allocations')
      .update({ planned_hours: Math.max(0, hours) })
      .eq('tenant_id', tenantId)
      .eq('id', allocationId)
      .select('id, project_id, employee_id, year, month, planned_hours')
      .single();

    if (error) throw error;
    return data;
  },
};
