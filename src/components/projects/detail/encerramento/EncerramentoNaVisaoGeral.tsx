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
  /** Dias antes do fim pela regra da linha ou do serviço (US-0098). */
  prazoDaRenovacao: number | null;
}

type Encerramento = ReturnType<typeof useSituacaoDoEncerramento>['encerramento'];
type NomeDe = (id: string | null) => string | null;

function propsDaRenovacao(ctx: Contexto, encerramento: Encerramento, nomeDe: NomeDe): BlocoDeRenovacaoProps | null {
  const { project, hoje } = ctx;
  if (!encerramento.decisao && !naJanelaDaRenovacao(project, hoje, ctx.prazoDaRenovacao)) return null;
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

/**
 * Os dois blocos da Visão Geral: a renovação, quando o projeto entra na regra de renovação (US-0098), e
 * os entregáveis, só na linha Projetos (US-0043).
 */
function useBlocosDoEncerramento(project: ProjectWithRelations, podeGerir: boolean) {
  const { can } = useAuth();
  const { byId } = useEmployeeDirectoryMap();
  const { entra, entraNaRenovacao, prazoDaRenovacao, encerramento } = useSituacaoDoEncerramento(project);
  const precisaDeResultadoChave = entra && exigeResultadoChave(project.created_at);
  const temResultadoChave = useTemResultadoChave(project.id, precisaDeResultadoChave);
  const ctx: Contexto = { project, podeGerir, podeReabrir: can('projeto:reabrir'), hoje: format(new Date(), 'yyyy-MM-dd'), prazoDaRenovacao };
  const nomeDe: NomeDe = (id) => (id ? byId.get(id)?.nome ?? null : null);
  return {
    // A decisão já registrada continua à vista, mesmo que a regra tenha sido desligada depois.
    renovacao: entraNaRenovacao || encerramento.decisao ? propsDaRenovacao(ctx, encerramento, nomeDe) : null,
    entregaveis: entra ? propsDosEntregaveis(ctx, encerramento, nomeDe, precisaDeResultadoChave && !temResultadoChave) : null,
  };
}

/**
 * Renovação e entregáveis na Visão Geral (US-0043): no projeto de cliente com data de fim. A
 * renovação aparece na janela do prazo da regra (US-0098), ou decidida; os entregáveis, só na linha
 * Projetos, no Encerramento e depois de concluído, para achar o value book e o case.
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
