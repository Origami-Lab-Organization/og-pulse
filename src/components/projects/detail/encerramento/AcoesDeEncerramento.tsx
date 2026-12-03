import { useId, useState } from 'react';
import { format } from 'date-fns';
import { CheckCheck, RotateCcw } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuth } from '@/contexts/AuthContext';
import { useConcluirProjeto, useReabrirProjeto, useSituacaoDoEncerramento } from '@/hooks/useEncerramento';
import { useProjectPlanningReadiness } from '@/hooks/useProjectPlanningReadiness';
import { erroDaDataDeConclusao, estaEmAndamento } from '@/lib/encerramento';
import { STATUS_ARQUIVADO } from '@/lib/encerramento.constants';
import { PORTFOLIO_STAGE } from '@/types/portfolio';
import type { ProjectWithRelations } from '@/types/project';
import type { AcoesDeEncerramentoProps } from '@/types/encerramento';

const hoje = () => format(new Date(), 'yyyy-MM-dd');

interface Prontidao {
  faltam: string[];
  avisos: string[];
}

/** Cronograma e pagamentos, como o arrasto conferia (ADR-0038: pagamento pendente só avisa). */
function useProntidaoDoCronograma(projectId: string) {
  const { checkCompletionReadiness } = useProjectPlanningReadiness();
  const [prontidao, setProntidao] = useState<Prontidao>({ faltam: [], avisos: [] });
  const conferir = () => {
    void checkCompletionReadiness(projectId).then(({ missing, warnings }) => setProntidao({ faltam: missing, avisos: warnings }));
  };
  return { prontidao, conferir };
}

function ConcluirProjeto(props: AcoesDeEncerramentoProps) {
  const { projectId, projectName, startDate, faltam } = props;
  const concluir = useConcluirProjeto(projectId);
  const { prontidao, conferir } = useProntidaoDoCronograma(projectId);
  const [data, setData] = useState(hoje);
  const idDoCampo = useId();
  const idDoAviso = useId();
  const erro = erroDaDataDeConclusao(data, startDate, hoje());
  const abrir = (aberto: boolean) => {
    if (!aberto) return;
    setData(hoje());
    conferir();
  };
  const botao = (
    <Button size="sm" disabled={faltam.length > 0} aria-describedby={faltam.length ? idDoAviso : undefined}>
      <CheckCheck />
      Concluir projeto
    </Button>
  );
  if (faltam.length) {
    const aviso = `Para concluir, falta: ${faltam.join(', ')}.`;
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span tabIndex={0} className="inline-flex rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {botao}
            <span id={idDoAviso} className="sr-only">{aviso}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{aviso}</TooltipContent>
      </Tooltip>
    );
  }
  return (
    <ConfirmarAcao
      titulo={`Concluir “${projectName}”?`}
      rotuloConfirmar="Concluir projeto"
      perigo={false}
      confirmarDesativado={Boolean(erro) || prontidao.faltam.length > 0}
      onConfirmar={() => concluir.mutateAsync(data)}
      onAbertoChange={abrir}
      gatilho={botao}
    >
      <div className="space-y-2">
        <Label htmlFor={idDoCampo}>Data de conclusão</Label>
        <Input id={idDoCampo} type="date" min={startDate} max={hoje()} value={data} onChange={(e) => setData(e.target.value)} />
        {erro && <p className="text-sm text-destructive">{erro}</p>}
        {prontidao.faltam.map((item) => (
          <p key={item} className="text-sm text-destructive">Falta: {item}</p>
        ))}
        {prontidao.avisos.length > 0 && (
          <Alert variant="warning">
            <AlertDescription>{prontidao.avisos.join(' · ')}</AlertDescription>
          </Alert>
        )}
      </div>
    </ConfirmarAcao>
  );
}

function ReabrirProjeto(props: AcoesDeEncerramentoProps) {
  const reabrir = useReabrirProjeto(props.projectId);
  return (
    <ConfirmarAcao
      titulo={`Reabrir “${props.projectName}”?`}
      descricao="O projeto volta ao Encerramento, sem a data de conclusão."
      rotuloConfirmar="Reabrir projeto"
      perigo={false}
      onConfirmar={() => reabrir.mutateAsync()}
      gatilho={
        <Button size="sm" variant="outline">
          <RotateCcw />
          Reabrir projeto
        </Button>
      }
    />
  );
}

/**
 * "Concluir projeto" (GP do projeto ou admin, liberado só com os entregáveis, cenários 11 e 12) e
 * "Reabrir projeto" (só o admin, cenário 14), nas ações do projeto.
 */
export function AcoesDeEncerramento(props: AcoesDeEncerramentoProps) {
  if (props.podeReabrir) return <ReabrirProjeto {...props} />;
  if (props.podeConcluir) return <ConcluirProjeto {...props} />;
  return null;
}

/**
 * As ações de encerramento de um projeto: "Concluir projeto" para quem gere o projeto em andamento
 * (de qualquer linha; os entregáveis só travam o da linha Projetos), "Reabrir projeto" para o admin.
 */
export function AcoesDeEncerramentoDoProjeto(props: { project: ProjectWithRelations; podeGerir: boolean }) {
  const { project, podeGerir } = props;
  const { can } = useAuth();
  const { faltam } = useSituacaoDoEncerramento(project);
  const concluido = project.portfolio_stage === PORTFOLIO_STAGE.COMPLETED && project.status !== STATUS_ARQUIVADO;
  return (
    <AcoesDeEncerramento
      projectId={project.id}
      projectName={project.name}
      startDate={project.start_date}
      podeConcluir={podeGerir && estaEmAndamento(project)}
      faltam={faltam}
      podeReabrir={can('projeto:reabrir') && concluido}
    />
  );
}
