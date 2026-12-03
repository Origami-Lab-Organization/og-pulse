import { format, parseISO } from 'date-fns';
import { CheckCircle2, RefreshCw, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { useDecidirRenovacao, useDesfazerDecisao } from '@/hooks/useEncerramento';
import { DecisaoDeRenovacao, type BlocoDeRenovacaoProps, type DecisaoDoProjeto } from '@/types/encerramento';

const TITULO_DA_DECISAO: Record<DecisaoDeRenovacao, string> = {
  [DecisaoDeRenovacao.RENOVACAO]: 'Oportunidade de renovação aberta',
  [DecisaoDeRenovacao.ENCERRA]: 'Encerramento confirmado',
};

function quandoEQuem(decisao: DecisaoDoProjeto, quem: string | null) {
  const quando = format(parseISO(decisao.decididaEm), 'dd/MM/yyyy');
  return quem ? `Em ${quando}, por ${quem}` : `Em ${quando}`;
}

function DesfazerDecisao(props: { projectId: string }) {
  const desfazer = useDesfazerDecisao(props.projectId);
  return (
    <ConfirmarAcao
      titulo="Desfazer a decisão de renovação?"
      descricao="O bloco volta com as duas opções. A Oportunidade já aberta continua no Pipeline."
      rotuloConfirmar="Desfazer"
      onConfirmar={() => desfazer.mutateAsync()}
      gatilho={
        <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive-subtle hover:text-destructive">
          <Undo2 />
          Desfazer decisão
        </Button>
      }
    />
  );
}

function DecisaoTomada(props: BlocoDeRenovacaoProps & { decisao: DecisaoDoProjeto }) {
  const { decisao, quemDecidiu, podeDesfazer, projectId } = props;
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-foreground">{TITULO_DA_DECISAO[decisao.decisao]}</p>
          <p className="text-sm text-muted-foreground">{quandoEQuem(decisao, quemDecidiu)}</p>
        </div>
      </div>
      {podeDesfazer && <DesfazerDecisao projectId={projectId} />}
    </div>
  );
}

function OpcoesDeRenovacao(props: { projectId: string }) {
  const decidir = useDecidirRenovacao(props.projectId);
  return (
    <div className="flex flex-wrap gap-2">
      <ConfirmarAcao
        titulo="Abrir a Oportunidade de renovação?"
        descricao="Ela entra no Pipeline em Oportunidade qualificada, com o GP do projeto como responsável."
        rotuloConfirmar="Abrir Oportunidade"
        perigo={false}
        onConfirmar={() => decidir.mutateAsync(DecisaoDeRenovacao.RENOVACAO)}
        gatilho={
          <Button size="sm">
            <RefreshCw />
            Abrir Oportunidade de renovação
          </Button>
        }
      />
      <ConfirmarAcao
        titulo="Confirmar que o projeto encerra?"
        descricao="Nenhuma Oportunidade de renovação é aberta."
        rotuloConfirmar="Confirmar que encerra"
        perigo={false}
        onConfirmar={() => decidir.mutateAsync(DecisaoDeRenovacao.ENCERRA)}
        gatilho={
          <Button size="sm" variant="outline">
            Confirmar que encerra
          </Button>
        }
      />
    </div>
  );
}

/**
 * "Este projeto vai ter continuidade?" (US-0043, cenários 2 a 6a): as duas opções para o GP do
 * projeto ou o admin; decidida, vira o aviso com a data e quem decidiu, e só o admin desfaz.
 */
export function BlocoDeRenovacao(props: BlocoDeRenovacaoProps) {
  const { decisao, podeDecidir, projectId } = props;
  // Sem decisão, só quem decide vê o bloco: os demais veem o aviso depois (cenário 6).
  if (!decisao && !podeDecidir) return null;
  return (
    <section aria-label="Renovação" className="space-y-3 rounded-lg border bg-card p-5">
      <h3 className="text-sm font-semibold">Este projeto vai ter continuidade?</h3>
      {decisao && <DecisaoTomada {...props} decisao={decisao} />}
      {!decisao && <OpcoesDeRenovacao projectId={projectId} />}
    </section>
  );
}
