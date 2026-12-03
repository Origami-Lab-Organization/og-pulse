import { format } from 'date-fns';
import { useAuth } from '@/contexts/AuthContext';
import { useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { useSituacaoDoEncerramento } from '@/hooks/useEncerramento';
import { useProjectOKRs } from '@/hooks/useProjectOKRs';
import { estaEmAndamento, exigeResultadoChave, faseDoProjeto, naJanelaDaRenovacao, prazoDosEntregaveis } from '@/lib/encerramento';
import { FaseDoProjeto, type BlocoDeRenovacaoProps } from '@/types/encerramento';
import type { ProjectWithRelations } from '@/types/project';
import { BlocoDeRenovacao } from './BlocoDeRenovacao';
import { EntregaveisDeEncerramento } from './EntregaveisDeEncerramento';

interface EncerramentoNaVisaoGeralProps {
  project: ProjectWithRelations;
  /** GP do projeto ou admin (`projeto:editar` + `can_manage_project`). */
  podeGerir: boolean;
  onAbrirObjetivos?: () => void;
}

const FASES_COM_ENTREGAVEIS = new Set([FaseDoProjeto.ENCERRAMENTO, FaseDoProjeto.CONCLUIDO]);

function useTemResultadoChave(projectId: string, precisa: boolean) {
  const { data: okrs } = useProjectOKRs(precisa ? projectId : undefined);
  return (okrs ?? []).some((okr) => (okr.key_results ?? []).length > 0);
}

interface Contexto {
  project: ProjectWithRelations;
  podeGerir: boolean;
  podeReabrir: boolean;
  hoje: string;
}

type Encerramento = ReturnType<typeof useSituacaoDoEncerramento>['encerramento'];
type NomeDe = (id: string | null) => string | null;

function propsDaRenovacao(ctx: Contexto, encerramento: Encerramento, nomeDe: NomeDe): BlocoDeRenovacaoProps | null {
  const { project, hoje } = ctx;
  if (!encerramento.decisao && !naJanelaDaRenovacao(project, hoje)) return null;
  return {
    projectId: project.id,
    decisao: encerramento.decisao,
    quemDecidiu: nomeDe(encerramento.decisao?.decididaPor ?? null),
    podeDecidir: ctx.podeGerir && estaEmAndamento(project),
    podeDesfazer: ctx.podeReabrir && faseDoProjeto(project, hoje) !== FaseDoProjeto.CONCLUIDO,
  };
}

function propsDosEntregaveis(ctx: Contexto, encerramento: Encerramento, nomeDe: NomeDe, faltaResultadoChave: boolean) {
  const { project, hoje } = ctx;
  if (!project.end_date || !FASES_COM_ENTREGAVEIS.has(faseDoProjeto(project, hoje))) return null;
  return {
    projectId: project.id,
    prazo: prazoDosEntregaveis(project.end_date),
    entregaveis: encerramento.entregaveis,
    nomeDe,
    faltaResultadoChave,
    podeEditar: ctx.podeGerir && estaEmAndamento(project),
  };
}

/** Os dois blocos da Visão Geral, ou null quando o projeto não entra no encerramento com renovação. */
function useBlocosDoEncerramento(project: ProjectWithRelations, podeGerir: boolean) {
  const { can } = useAuth();
  const { byId } = useEmployeeDirectoryMap();
  const { entra, encerramento } = useSituacaoDoEncerramento(project);
  const precisaDeResultadoChave = entra && exigeResultadoChave(project.created_at);
  const temResultadoChave = useTemResultadoChave(project.id, precisaDeResultadoChave);
  if (!entra) return { renovacao: null, entregaveis: null };
  const ctx: Contexto = { project, podeGerir, podeReabrir: can('projeto:reabrir'), hoje: format(new Date(), 'yyyy-MM-dd') };
  const nomeDe: NomeDe = (id) => (id ? byId.get(id)?.nome ?? null : null);
  return {
    renovacao: propsDaRenovacao(ctx, encerramento, nomeDe),
    entregaveis: propsDosEntregaveis(ctx, encerramento, nomeDe, precisaDeResultadoChave && !temResultadoChave),
  };
}

/**
 * Renovação e entregáveis na Visão Geral (US-0043): só no projeto de cliente da linha Projetos com
 * data de fim. A renovação aparece na janela dos 45 dias (ou decidida); os entregáveis, no
 * Encerramento e depois de concluído, para achar o value book e o case.
 */
export function EncerramentoNaVisaoGeral(props: EncerramentoNaVisaoGeralProps) {
  const { renovacao, entregaveis } = useBlocosDoEncerramento(props.project, props.podeGerir);
  if (!renovacao && !entregaveis) return null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {renovacao && <BlocoDeRenovacao {...renovacao} />}
      {entregaveis && <EntregaveisDeEncerramento {...entregaveis} onAbrirObjetivos={props.onAbrirObjetivos} />}
    </div>
  );
}
