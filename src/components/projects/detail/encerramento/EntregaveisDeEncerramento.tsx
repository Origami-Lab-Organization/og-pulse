import { useRef, type ReactNode } from 'react';
import { format, parseISO } from 'date-fns';
import { CheckCircle2, Circle, ExternalLink, Target, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { useConfirmarResultados, useEnviarEntregavel } from '@/hooks/useEncerramento';
import { ENTREGAVEIS_DE_ENCERRAMENTO, TOTAL_DE_ENTREGAVEIS } from '@/lib/encerramento.constants';
import { projectFileService } from '@/services/projectFileService';
import { OrigemDoArquivo, TipoDeEntregavel, type EntregaveisDeEncerramentoProps, type EntregavelFeito } from '@/types/encerramento';

type TipoDeArquivo = TipoDeEntregavel.VALUE_BOOK | TipoDeEntregavel.CASE;

const dataBr = (iso: string) => format(parseISO(iso), 'dd/MM/yyyy');

function feitoPorQuem(feito: EntregavelFeito, nomeDe: EntregaveisDeEncerramentoProps['nomeDe'], verbo: string) {
  const quem = nomeDe(feito.feitoPor);
  return `${verbo} ${quem ? `por ${quem} ` : ''}em ${dataBr(feito.feitoEm)}`;
}

async function abrirArquivoDoPulse(feito: EntregavelFeito) {
  if (!feito.projectFileId) return;
  const files = await projectFileService.list(feito.projectId);
  const arquivo = files.find((f) => f.id === feito.projectFileId);
  if (arquivo) window.open(await projectFileService.createDownloadUrl(arquivo.storagePath, arquivo.fileName), '_blank', 'noopener');
}

function NomeDoArquivo(props: { feito: EntregavelFeito }) {
  const { feito } = props;
  if (feito.arquivoOrigem === OrigemDoArquivo.ONEDRIVE && feito.arquivoUrl) {
    return (
      <a href={feito.arquivoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
        {feito.arquivoNome}
        <ExternalLink className="h-3 w-3" aria-hidden />
      </a>
    );
  }
  if (feito.projectFileId) {
    return (
      <button type="button" onClick={() => void abrirArquivoDoPulse(feito)} className="font-medium text-primary hover:underline">
        {feito.arquivoNome}
      </button>
    );
  }
  return <span className="font-medium text-foreground">{feito.arquivoNome}</span>;
}

function Situacao(props: { feito?: EntregavelFeito; rotulo: string; children?: ReactNode; acao?: ReactNode }) {
  const Icone = props.feito ? CheckCircle2 : Circle;
  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-start gap-2">
        <Icone className={props.feito ? 'mt-0.5 h-4 w-4 shrink-0 text-success' : 'mt-0.5 h-4 w-4 shrink-0 text-muted-foreground'} aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="font-medium text-foreground">{props.rotulo}</p>
          {props.children}
        </div>
      </div>
      {props.acao && <div className="flex shrink-0 flex-wrap gap-2">{props.acao}</div>}
    </li>
  );
}

function AcoesDosResultados(props: { projectId: string; feito?: EntregavelFeito; bloqueado: boolean; onAbrirObjetivos?: () => void }) {
  const confirmar = useConfirmarResultados(props.projectId);
  return (
    <>
      {props.onAbrirObjetivos && (
        <Button size="sm" variant="ghost" onClick={props.onAbrirObjetivos}>
          <Target />
          Objetivos
        </Button>
      )}
      {!props.bloqueado && (
        <ConfirmarAcao
          titulo="Os resultados estão atualizados na aba Objetivos?"
          rotuloConfirmar="Confirmar"
          perigo={false}
          onConfirmar={() => confirmar.mutateAsync()}
          gatilho={<Button size="sm" variant="outline">{props.feito ? 'Confirmar de novo' : 'Confirmar resultados'}</Button>}
        />
      )}
    </>
  );
}

function Resultados(props: EntregaveisDeEncerramentoProps & { feito?: EntregavelFeito; rotulo: string }) {
  const { feito, rotulo, faltaResultadoChave, podeEditar, onAbrirObjetivos, nomeDe, projectId } = props;
  const bloqueado = faltaResultadoChave && !feito;
  const acao = podeEditar && <AcoesDosResultados projectId={projectId} feito={feito} bloqueado={bloqueado} onAbrirObjetivos={onAbrirObjetivos} />;
  return (
    <Situacao feito={feito} rotulo={rotulo} acao={acao}>
      {feito && <p className="text-muted-foreground">{feitoPorQuem(feito, nomeDe, 'Confirmado')}</p>}
      {bloqueado && <p className="text-muted-foreground">Cadastre os resultados-chave do projeto</p>}
    </Situacao>
  );
}

function Arquivo(props: EntregaveisDeEncerramentoProps & { tipo: TipoDeArquivo; feito?: EntregavelFeito; rotulo: string }) {
  const { tipo, feito, rotulo, podeEditar, nomeDe, projectId } = props;
  const entrada = useRef<HTMLInputElement>(null);
  const enviar = useEnviarEntregavel(projectId);
  const escolher = (arquivo: File | undefined) => {
    if (arquivo) enviar.mutate({ tipo, arquivo });
    if (entrada.current) entrada.current.value = '';
  };
  const acao = podeEditar && (
    <>
      <input ref={entrada} type="file" className="sr-only" aria-label={`Arquivo do ${rotulo.toLowerCase()}`} onChange={(e) => escolher(e.target.files?.[0])} />
      <Button size="sm" variant="outline" carregando={enviar.isPending} onClick={() => entrada.current?.click()}>
        <Upload />
        {feito ? 'Trocar arquivo' : 'Enviar arquivo'}
      </Button>
    </>
  );
  return (
    <Situacao feito={feito} rotulo={rotulo} acao={acao}>
      {feito && (
        <p className="text-muted-foreground">
          <NomeDoArquivo feito={feito} /> · {feitoPorQuem(feito, nomeDe, 'Enviado')}
        </p>
      )}
    </Situacao>
  );
}

/**
 * "Entregáveis de encerramento · N de 3" (US-0043, cenários 7 a 10): os resultados confirmados pelo
 * GP e o value book e o case enviados pelo próprio entregável, com o prazo de uma semana depois do fim.
 */
export function EntregaveisDeEncerramento(props: EntregaveisDeEncerramentoProps) {
  const feitos = new Map(props.entregaveis.map((feito) => [feito.tipo, feito]));
  return (
    <section aria-label="Entregáveis de encerramento" className="rounded-lg border bg-card p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">
          Entregáveis de encerramento · {feitos.size} de {TOTAL_DE_ENTREGAVEIS}
        </h3>
        <span className="text-xs text-muted-foreground">Até {dataBr(props.prazo)}</span>
      </div>
      <ul className="divide-y">
        {ENTREGAVEIS_DE_ENCERRAMENTO.map(({ tipo, rotulo }) =>
          tipo === TipoDeEntregavel.RESULTADOS ? (
            <Resultados key={tipo} {...props} feito={feitos.get(tipo)} rotulo={rotulo} />
          ) : (
            <Arquivo key={tipo} {...props} tipo={tipo as TipoDeArquivo} feito={feitos.get(tipo)} rotulo={rotulo} />
          ),
        )}
      </ul>
    </section>
  );
}
