import { supabase } from '@/integrations/supabase/client';
import { soEmAndamento } from '@/lib/projetoEmAndamento';

/**
 * Vínculo pessoa↔projeto para as telas do colaborador.
 *
 * A alocação grava em `project_role_allocations` (ADR-0006); `project_members` é o modelo
 * antigo, e várias telas ainda perguntam a ele "esta pessoa é do projeto?". Quem foi alocado
 * só pelo modelo novo não tem linha lá e some da própria tela — em "Meus Projetos" isso
 * aparecia como "Projeto não encontrado" para quem estava, sim, alocado.
 *
 * A RPC `ensure_project_membership` (§5.3) é a ponte já existente: SECURITY DEFINER,
 * idempotente, e só materializa quando existe alocação real para o par projeto/pessoa —
 * sem alocação ela levanta exceção, que aqui vira "não é do projeto".
 */
export async function garantirVinculoPorAlocacao(
  projectId: string,
  employeeId: string,
): Promise<string | null> {
  const { data, error } = await supabase.rpc('ensure_project_membership', {
    p_project_id: projectId,
    p_employee_id: employeeId,
  });
  if (error || !data) return null;
  return data;
}

/** Projetos em andamento (regra única, US-0095) em que a pessoa tem alocação, com ou sem linha em project_members. */
export async function projetosComAlocacao(employeeId: string): Promise<string[]> {
  const consulta = supabase
    .from('project_role_allocations')
    .select('project_id, projects!inner(portfolio_stage, cancelled_at)')
    .eq('employee_id', employeeId);
  const { data, error } = await soEmAndamento(consulta, 'projects');

  if (error || !data) return [];
  return [...new Set(data.map((row) => row.project_id))];
}

/**
 * Todos os projetos de cuja equipe a pessoa faz parte, concluídos inclusive: alocação
 * (`project_role_allocations`) ou membro (`project_members`, o legado) — a mesma regra do
 * `is_project_team_member`. O Portfólio de quem não tem `portfolio:ler` é recortado por aqui (US-0089).
 */
export async function projetosDaEquipe(employeeId: string): Promise<string[]> {
  const [alocacoes, membros] = await Promise.all([
    supabase.from('project_role_allocations').select('project_id').eq('employee_id', employeeId),
    supabase.from('project_members').select('project_id').eq('employee_id', employeeId),
  ]);
  if (alocacoes.error) throw alocacoes.error;
  if (membros.error) throw membros.error;
  return [...new Set([...(alocacoes.data ?? []), ...(membros.data ?? [])].map((linha) => linha.project_id))];
}
