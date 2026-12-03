/**
 * Leituras da visão do membro (US-0086). Equipe e horas vêm de RPCs com projeção fixa: o membro só
 * lê a própria linha de alocação e de lançamento, e nenhuma delas traz custo.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { minhasHorasPorProjeto, MINHAS_HORAS_VAZIAS, paraPessoaDaEquipe } from '@/lib/visaoDoMembro';
import type {
  DadosDoMembro,
  FaseDoRoadmap,
  MarcoDoProjeto,
  MinhasHoras,
  MinhasHorasDB,
  ObjetivoDoProjeto,
  PessoaDaEquipe,
  PessoaDaEquipeDB,
  StakeholderDoProjeto,
} from '@/types/visaoDoMembro';

/** Sem o genérico do schema: as RPCs novas ainda não estão nos tipos gerados. */
const db = supabase as unknown as SupabaseClient;

interface MarcoDB {
  title: string;
  deliverables: string | null;
  start_date: string;
  end_date: string;
  status: string;
  completed_date: string | null;
}

interface ObjetivoDB {
  id: string;
  objective: string;
  key_results: { description: string; current_value: number | string | null }[] | null;
}

interface StakeholderDB {
  name: string;
  role: string;
  organization: string | null;
  job_title: string | null;
  email: string | null;
  phone: string | null;
}

/** As horas da própria pessoa nos projetos: total e do mês (`minhas_horas_nos_projetos`). */
export async function buscarMinhasHoras(projectIds: string[], mes: Date): Promise<Map<string, MinhasHoras>> {
  if (projectIds.length === 0) return new Map();
  const { data, error } = await db.rpc('minhas_horas_nos_projetos', {
    p_project_ids: projectIds,
    p_ano: mes.getFullYear(),
    p_mes: mes.getMonth() + 1,
  });
  if (error) throw error;
  return minhasHorasPorProjeto((data ?? []) as MinhasHorasDB[]);
}

/** Quem está no projeto e o papel de cada um, sem horas (`equipe_do_projeto`). */
export async function buscarEquipeDoProjeto(projectId: string): Promise<PessoaDaEquipe[]> {
  const { data, error } = await db.rpc('equipe_do_projeto', { p_project_id: projectId });
  if (error) throw error;
  return ((data ?? []) as PessoaDaEquipeDB[]).map(paraPessoaDaEquipe);
}

function paraMarco(m: MarcoDB): MarcoDoProjeto {
  return { titulo: m.title, data: m.end_date, status: m.status, concluidoEm: m.completed_date ?? null };
}

function paraFase(m: MarcoDB): FaseDoRoadmap {
  return {
    title: m.title,
    deliverables: m.deliverables ?? null,
    startDate: m.start_date,
    endDate: m.end_date,
    status: m.status,
    completedDate: m.completed_date ?? null,
  };
}

function paraObjetivo(okr: ObjetivoDB): ObjetivoDoProjeto {
  return {
    id: okr.id,
    objective: okr.objective,
    keyResults: (okr.key_results ?? []).map((kr) => ({ description: kr.description, progress: Number(kr.current_value) || 0 })),
  };
}

function paraStakeholder(s: StakeholderDB): StakeholderDoProjeto {
  return {
    name: s.name,
    role: s.role,
    organization: s.organization ?? null,
    jobTitle: s.job_title ?? null,
    email: s.email ?? null,
    phone: s.phone ?? null,
  };
}

/** Objetivos, marcos e stakeholders do projeto (as três tabelas são lidas pelo tenant). */
async function buscarPlanoDoProjeto(projectId: string) {
  const [objetivos, stakeholders, marcos] = await Promise.all([
    supabase
      .from('project_okrs')
      .select('id, objective, key_results:project_key_results(description, current_value)')
      .eq('project_id', projectId),
    supabase
      .from('project_stakeholders')
      .select('name, role, organization, job_title, email, phone')
      .eq('project_id', projectId)
      .order('created_at', { ascending: true }),
    supabase
      .from('project_milestones')
      .select('title, deliverables, start_date, end_date, status, completed_date')
      .eq('project_id', projectId)
      .order('start_date', { ascending: true }),
  ]);
  const erro = objetivos.error ?? stakeholders.error ?? marcos.error;
  if (erro) throw erro;
  return {
    objetivos: ((objetivos.data ?? []) as unknown as ObjetivoDB[]).map(paraObjetivo),
    stakeholders: ((stakeholders.data ?? []) as StakeholderDB[]).map(paraStakeholder),
    marcos: (marcos.data ?? []) as MarcoDB[],
  };
}

/** Tudo o que a tela do membro mostra além do cabeçalho. */
export async function buscarDadosDoMembro(projectId: string, mes: Date): Promise<DadosDoMembro> {
  const [equipe, plano, horas] = await Promise.all([
    buscarEquipeDoProjeto(projectId),
    buscarPlanoDoProjeto(projectId),
    buscarMinhasHoras([projectId], mes),
  ]);
  return {
    equipe,
    objetivos: plano.objetivos,
    stakeholders: plano.stakeholders,
    marcos: plano.marcos.map(paraMarco),
    roadmap: plano.marcos.map(paraFase),
    minhasHoras: horas.get(projectId) ?? MINHAS_HORAS_VAZIAS,
  };
}
