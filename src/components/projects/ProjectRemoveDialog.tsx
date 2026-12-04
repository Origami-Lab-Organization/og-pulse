import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useChecagemDeRemocao } from '@/hooks/useChecagemDeRemocao';
import { MotivoDoArquivamento, ROTULO_DO_MOTIVO } from '@/lib/projetoRemocao.constants';
import { MOTIVO_NAO_COMECOU, aindaNaoComecou, erroDaDataDoCancelamento } from '@/lib/projetoCancelado';
import type {
  CampoDaJustificativaProps,
  CamposDoArquivamentoProps,
  MarcarComoCanceladoProps,
  ProjectRemoveDialogProps,
} from '@/types/projetoRemocao';

const JUSTIFICATIVA_MINIMA = 10;
const hoje = () => format(new Date(), 'yyyy-MM-dd');

function Carregando() {
  return (
    <div className="space-y-3 py-2">
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

function CamposDoArquivamento(props: CamposDoArquivamentoProps) {
  const { data, onData, inicio, hoje: diaDeHoje, erroDaData, motivo, onMotivo, observacao, onObservacao } = props;
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="archive-date">Data do cancelamento *</Label>
        <Input
          id="archive-date"
          type="date"
          min={inicio}
          max={diaDeHoje}
          value={data}
          onChange={(e) => onData(e.target.value)}
          aria-invalid={Boolean(erroDaData)}
          aria-describedby={erroDaData ? 'archive-date-error' : undefined}
        />
        {erroDaData && (
          <p id="archive-date-error" className="text-sm text-destructive">
            {erroDaData}
          </p>
        )}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="archive-reason">Motivo *</Label>
        <Select value={motivo} onValueChange={(v) => onMotivo(v as MotivoDoArquivamento)}>
          <SelectTrigger id="archive-reason">
            <SelectValue placeholder="Selecione" />
          </SelectTrigger>
          <SelectContent>
            {Object.values(MotivoDoArquivamento).map((m) => (
              <SelectItem key={m} value={m}>
                {ROTULO_DO_MOTIVO[m]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="archive-notes">Observação</Label>
        <Textarea id="archive-notes" value={observacao} onChange={(e) => onObservacao(e.target.value)} rows={3} />
      </div>
    </div>
  );
}

function CampoDaJustificativa(props: CampoDaJustificativaProps) {
  const { valor, onChange } = props;
  return (
    <div className="space-y-1.5">
      <Label htmlFor="delete-justification">
        Justificativa para exclusão *{' '}
        <span className="text-muted-foreground font-normal">(mín. {JUSTIFICATIVA_MINIMA} caracteres)</span>
      </Label>
      <Textarea id="delete-justification" value={valor} onChange={(e) => onChange(e.target.value)} rows={4} />
      <p className="text-xs text-muted-foreground">
        {valor.trim().length}/{JUSTIFICATIVA_MINIMA} caracteres mínimos
      </p>
    </div>
  );
}

/**
 * "Marcar como cancelado" (US-0085), com a data do cancelamento (US-0088) e o motivo. Projeto que
 * ainda não começou não é cancelado (Victor Couto, 03/12/2026): o verbo fica travado, com o porquê
 * na dica, e sem campos.
 */
export function MarcarComoCancelado(props: MarcarComoCanceladoProps) {
  const { open, onOpenChange, projectName, startDate, onArchive, isProcessing } = props;
  const [data, setData] = useState(hoje);
  const [motivo, setMotivo] = useState<MotivoDoArquivamento | ''>('');
  const [observacao, setObservacao] = useState('');

  useEffect(() => {
    if (!open) return;
    setData(hoje());
    setMotivo('');
    setObservacao('');
  }, [open]);

  const diaDeHoje = hoje();
  const naoComecou = aindaNaoComecou(startDate, diaDeHoje);
  const erroDaData = erroDaDataDoCancelamento(data, startDate, diaDeHoje);
  const campos = (
    <CamposDoArquivamento
      data={data}
      onData={setData}
      inicio={startDate}
      hoje={diaDeHoje}
      erroDaData={erroDaData}
      motivo={motivo}
      onMotivo={setMotivo}
      observacao={observacao}
      onObservacao={setObservacao}
    />
  );
  return (
    <ConfirmarAcao
      aberto={open}
      onAbertoChange={onOpenChange}
      titulo={`Marcar “${projectName}” como cancelado?`}
      descricao={naoComecou ? undefined : 'Com horas, custos ou parcelas lançados, o projeto não é excluído: sai do portfólio e o histórico fica.'}
      rotuloConfirmar="Marcar como cancelado"
      perigo={false}
      onConfirmar={() => onArchive(motivo as MotivoDoArquivamento, observacao.trim(), data)}
      carregando={isProcessing}
      confirmarDesativado={naoComecou || !motivo || Boolean(erroDaData)}
      motivoDesativado={naoComecou ? MOTIVO_NAO_COMECOU : undefined}
    >
      {naoComecou ? null : campos}
    </ConfirmarAcao>
  );
}

/**
 * Excluir projeto (US-0085). Com lançamento (hora, custo pago, parcela faturada ou recebida) o
 * banco não exclui: o diálogo vira "Marcar como cancelado", com a data do cancelamento (US-0088:
 * hoje por padrão, entre o início do projeto e hoje) e o motivo, e o verbo não é vermelho — o
 * histórico fica. Sem lançamento, exclui como antes: com atividade (OKR, marco, stakeholder, comissão
 * paga), pede justificativa.
 */
export function ProjectRemoveDialog(props: ProjectRemoveDialogProps) {
  const { open, onOpenChange, projectId, projectName, onDelete, isProcessing } = props;
  const { checando, temLancamento, temAtividade } = useChecagemDeRemocao(projectId, open);
  const [justificativa, setJustificativa] = useState('');

  useEffect(() => {
    if (open) setJustificativa('');
  }, [open]);

  if (!checando && temLancamento) return <MarcarComoCancelado {...props} />;

  const justificativaOk = !temAtividade || justificativa.trim().length >= JUSTIFICATIVA_MINIMA;

  return (
    <ConfirmarAcao
      aberto={open}
      onAbertoChange={onOpenChange}
      titulo={`Excluir “${projectName}”?`}
      descricao="Equipe, parcelas, custos, marcos e o orçamento vinculado saem junto, sem volta."
      rotuloConfirmar="Excluir"
      onConfirmar={onDelete}
      carregando={isProcessing}
      confirmarDesativado={checando || !justificativaOk}
    >
      {checando ? <Carregando /> : temAtividade && <CampoDaJustificativa valor={justificativa} onChange={setJustificativa} />}
    </ConfirmarAcao>
  );
}
