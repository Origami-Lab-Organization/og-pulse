/**
 * Leituras do Pulse expostas ao chat.
 *
 * A RLS já limita o que a pessoa enxerga, mas ela foi desenhada para uma tela
 * que alguém olha — não para um transcript que persiste e sai da máquina. Por
 * isso cada `select` aqui é explícito: campo de custo, salário, margem, folha e
 * reembolso NÃO entram em consulta nenhuma, nem para admin. Quem precisa desse
 * número abre a tela. Ver boundaries.md e ADR-0020.
 */

import { getSupabase } from './supabase.js';
import { fracaoDoMesAteOCancelamento, type ProjetoTalvezCancelado } from './cancelado.js';
import { FASES_DA_SITUACAO, hojeEmSaoPaulo, naSituacao, rotuloDaSituacao, type SituacaoDoFiltro } from './situacao.js';

interface NamedRef {
  nome: string;
}

interface ClientRef {
  trading_name: string | null;
  company_name: string | null;
}

interface ProjectRow {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_continuous: boolean;
  portfolio_stage: string | null;
  cancelled_at: string | null;
  service_line: string | null;
  client: ClientRef | null;
  manager: NamedRef | null;
}

interface AllocationRow {
  employee_id: string;
  year: number;
  month: number;
  planned_hours: number | null;
  employee: { nome: string; cargo: string } | null;
}

interface ActivityRow {
  card_number: number | null;
  title: string;
  card_type: string;
  column_name: string;
  points: number | null;
  is_blocked: boolean;
  blocked_reason: string | null;
  assignee: NamedRef | null;
}

interface KeyResultRow {
  description: string;
  current_value: number | null;
  target_value: number | null;
  unit: string | null;
}

interface OkrRow {
  objective: string;
  status: string;
  progress_percent: number | null;
  target_date: string | null;
  key_results: KeyResultRow[] | null;
}

const ACTIVITY_COLUMN_LABELS: Record<string, string> = {
  product_backlog: 'Product Backlog',
  sprint_backlog: 'Sprint Backlog',
  in_dev: 'In Dev',
  in_test: 'In Test',
  in_deploy: 'In Deploy',
  done: 'Done',
};

function label(map: Record<string, string>, value: string | null): string {
  if (!value) return '—';
  return map[value] ?? value;
}

function clientOf(row: ProjectRow): string {
  return row.client?.trading_name ?? row.client?.company_name ?? '—';
}

const LIMITE_DA_LISTA = 50;
/** Com filtro de situação, a data de fim decide depois da consulta: lê mais e corta no limite. */
const LIMITE_DA_CONSULTA_COM_SITUACAO = 500;

export async function listProjects(query?: string, situacao?: SituacaoDoFiltro): Promise<string> {
  const supabase = await getSupabase();

  let request = supabase
    .from('projects')
    .select(
      'id, name, start_date, end_date, is_continuous, portfolio_stage, cancelled_at, service_line, ' +
        'client:clients(trading_name, company_name), manager:employees!projects_manager_id_fkey(nome)',
    )
    .order('name');

  if (query) request = request.ilike('name', `%${query}%`);
  // Cancelado é a marca, em qualquer fase; as outras situações são a fase sem a marca.
  if (situacao === 'cancelado') request = request.not('cancelled_at', 'is', null);
  else if (situacao) request = request.is('cancelled_at', null).in('portfolio_stage', [...FASES_DA_SITUACAO[situacao]]);

  const { data, error } = await request.limit(situacao ? LIMITE_DA_CONSULTA_COM_SITUACAO : LIMITE_DA_LISTA);
  if (error) throw new Error(error.message);

  const hoje = hojeEmSaoPaulo();
  const projetos = (data as unknown as ProjectRow[] | null ?? [])
    .filter((row) => !situacao || naSituacao(row, situacao, hoje))
    .slice(0, LIMITE_DA_LISTA);
  if (projetos.length === 0) return 'Nenhum projeto encontrado.';

  return projetos
    .map((row) => {
      const period = row.is_continuous
        ? 'contínuo'
        : `${row.start_date}${row.end_date ? ` a ${row.end_date}` : ''}`;
      return (
        `• ${row.name} — ${clientOf(row)}\n` +
        `  situação: ${rotuloDaSituacao(row, hoje)}\n` +
        `  GP: ${row.manager?.nome ?? '—'} · período: ${period}\n` +
        `  id: ${row.id}`
      );
    })
    .join('\n');
}

interface PlanejadoDaPessoa {
  nome: string;
  cargo: string;
  hours: number;
  months: number;
}

/** Horas planejadas por pessoa; do projeto cancelado, só até a data do cancelamento (US-0088). */
function planejadoPorPessoa(linhas: AllocationRow[], projeto: ProjetoTalvezCancelado | null): PlanejadoDaPessoa[] {
  const byEmployee = new Map<string, PlanejadoDaPessoa>();
  for (const row of linhas) {
    const fracao = fracaoDoMesAteOCancelamento(projeto, row.year, row.month);
    if (fracao === 0) continue;
    const current = byEmployee.get(row.employee_id) ?? {
      nome: row.employee?.nome ?? '—',
      cargo: row.employee?.cargo ?? '—',
      hours: 0,
      months: 0,
    };
    current.hours += Number(row.planned_hours ?? 0) * fracao;
    current.months += 1;
    byEmployee.set(row.employee_id, current);
  }
  return [...byEmployee.values()];
}

export async function listProjectTeam(projectId: string): Promise<string> {
  const supabase = await getSupabase();

  const [alocacoes, projetoRes] = await Promise.all([
    supabase
      .from('project_role_allocations')
      .select('employee_id, year, month, planned_hours, employee:employees(nome, cargo)')
      .eq('project_id', projectId)
      .order('year')
      .order('month'),
    supabase.from('projects').select('cancelled_at').eq('id', projectId).maybeSingle(),
  ]);

  if (alocacoes.error) throw new Error(alocacoes.error.message);
  if (projetoRes.error) throw new Error(projetoRes.error.message);

  const pessoas = planejadoPorPessoa(
    (alocacoes.data ?? []) as unknown as AllocationRow[],
    projetoRes.data as ProjetoTalvezCancelado | null,
  );
  if (pessoas.length === 0) return 'Ninguém alocado neste projeto.';

  return pessoas
    .sort((a, b) => b.hours - a.hours)
    .map(
      (person) =>
        `• ${person.nome} (${person.cargo}) — ${Math.round(person.hours)}h planejadas em ${person.months} mês(es)`,
    )
    .join('\n');
}

export async function listProjectActivities(projectId: string, column?: string): Promise<string> {
  const supabase = await getSupabase();

  let request = supabase
    .from('project_activity_cards')
    .select(
      'id, card_number, title, card_type, column_name, points, is_blocked, blocked_reason, ' +
        'assignee:employees!project_activity_cards_assignee_id_fkey(nome)',
    )
    .eq('project_id', projectId)
    .eq('is_archived', false)
    .order('column_name')
    .order('position');

  if (column) request = request.eq('column_name', column);

  const { data, error } = await request.limit(100);
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return 'Nenhuma atividade neste projeto.';

  return (data as unknown as ActivityRow[])
    .map(
      (row) =>
        `• #${row.card_number ?? '—'} ${row.title}\n` +
        `  ${label(ACTIVITY_COLUMN_LABELS, row.column_name)} · ${row.card_type}` +
        `${row.points ? ` · ${row.points} pts` : ''} · ${row.assignee?.nome ?? 'sem responsável'}` +
        `${row.is_blocked ? `\n  🚫 bloqueado: ${row.blocked_reason ?? 'sem motivo informado'}` : ''}`,
    )
    .join('\n');
}

export async function listProjectOkrs(projectId: string): Promise<string> {
  const supabase = await getSupabase();

  const { data, error } = await supabase
    .from('project_okrs')
    .select('id, objective, status, progress_percent, target_date, key_results:project_key_results(description, current_value, target_value, unit)')
    .eq('project_id', projectId)
    .order('created_at');

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return 'Nenhum objetivo definido neste projeto.';

  return (data as unknown as OkrRow[])
    .map((row) => {
      const krs = row.key_results ?? [];
      const krLines = krs.map((kr) => {
        const progress =
          kr.target_value != null ? ` (${kr.current_value ?? 0}/${kr.target_value}${kr.unit ?? ''})` : '';
        return `    - ${kr.description}${progress}`;
      });

      return (
        `• ${row.objective}\n` +
        `  ${Math.round(row.progress_percent ?? 0)}% · ${row.status}` +
        `${row.target_date ? ` · alvo ${row.target_date}` : ''}` +
        (krLines.length > 0 ? `\n${krLines.join('\n')}` : '')
      );
    })
    .join('\n');
}
