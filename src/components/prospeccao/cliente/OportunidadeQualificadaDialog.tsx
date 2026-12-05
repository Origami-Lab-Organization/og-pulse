import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { useAbrirOportunidadeQualificada } from '@/hooks/useOportunidadeDoCliente';
import { useResponsaveisDaProspeccao } from '@/hooks/useResponsaveisDaProspeccao';
import { formularioCompleto, LIMITE_DO_NOME } from '@/lib/prospecting/oportunidadeDoCliente';
import { getProspectStageLabel, type ProspectStage } from '@/types/prospect';
import type {
  EvidenciaConfirmada,
  FormularioDaQualificada,
  InicialDaQualificada,
  PropsDaOportunidadeQualificada,
} from '@/types/oportunidadeDoCliente';
import { SeletorDeServico } from '@/components/prospeccao/servico/SeletorDeServico';

const ETAPA_QUALIFICADA: ProspectStage = 'qualificado';
const VAZIA: EvidenciaConfirmada = { texto: '', fonte: '' };
const formularioDe = (inicial: InicialDaQualificada): FormularioDaQualificada => ({ ...inicial, budget: VAZIA, timing: VAZIA });

/** Uma letra confirmada (decisão 3): o que sabemos e a fonte, os dois obrigatórios. */
function LetraConfirmada(props: { nome: string; valor: EvidenciaConfirmada; onChange: (e: EvidenciaConfirmada) => void }) {
  const { nome, valor, onChange } = props;
  const id = useId();
  return (
    <fieldset className="space-y-2 rounded-md border p-3">
      <legend className="px-1 text-sm font-medium">{nome}</legend>
      <div className="space-y-1">
        <Label htmlFor={`${id}-texto`} className="text-xs text-muted-foreground">O que sabemos</Label>
        <Textarea id={`${id}-texto`} rows={2} value={valor.texto} maxLength={2000} onChange={(e) => onChange({ ...valor, texto: e.target.value })} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-fonte`} className="text-xs text-muted-foreground">Fonte</Label>
        <Input id={`${id}-fonte`} value={valor.fonte} maxLength={500} onChange={(e) => onChange({ ...valor, fonte: e.target.value })} />
      </div>
    </fieldset>
  );
}

/** Quem pode ser responsável; quem já vem escolhido (o GP) fica na lista mesmo sem editar o Comercial. */
function Responsavel(props: { valor: string; onChange: (id: string) => void }) {
  const { valor, onChange } = props;
  const id = useId();
  const { data: responsaveis = [] } = useResponsaveisDaProspeccao();
  const { byId } = useEmployeeDirectoryMap();
  const faltaOAtual = !!valor && !responsaveis.some((p) => p.id === valor);
  const opcoes = faltaOAtual ? [{ id: valor, nome: byId.get(valor)?.nome ?? 'Responsável' }, ...responsaveis] : responsaveis;
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">Responsável</Label>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger id={id}>
          <SelectValue placeholder="Escolha" />
        </SelectTrigger>
        <SelectContent>
          {opcoes.map((p) => <SelectItem key={p.id} value={p.id}>{p.nome}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

function NomeDaOportunidade(props: { valor: string; onChange: (nome: string) => void }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id} className="text-xs text-muted-foreground">Nome da Oportunidade</Label>
      <Input id={id} value={props.valor} maxLength={LIMITE_DO_NOME} onChange={(e) => props.onChange(e.target.value)} />
    </div>
  );
}

/** O serviço escolhido pela pessoa; enquanto ela não escolhe, vale o sugerido, que pode chegar depois. */
type Escolhas = Omit<FormularioDaQualificada, 'servicoId'> & { servicoId: string | null };

/**
 * O conteúdo do diálogo: o Radix o desmonta ao fechar, então cada abertura recomeça do que vem
 * preenchido.
 */
function ConteudoDaQualificada(props: PropsDaOportunidadeQualificada) {
  const { porta, titulo, inicial, onAbertaChange } = props;
  const abrir = useAbrirOportunidadeQualificada();
  const [escolhas, setEscolhas] = useState<Escolhas>(() => ({ ...formularioDe(inicial), servicoId: null }));
  const formulario: FormularioDaQualificada = { ...escolhas, servicoId: escolhas.servicoId ?? inicial.servicoId };
  const mudar = (parte: Partial<Escolhas>) => setEscolhas((e) => ({ ...e, ...parte }));
  const confirmar = () => abrir.mutate({ porta, formulario }, { onSuccess: () => onAbertaChange(false) });

  return (
    <>
      <DialogHeader>
        <DialogTitle>{getProspectStageLabel(ETAPA_QUALIFICADA)}</DialogTitle>
        <DialogDescription>{titulo}</DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <SeletorDeServico id="qualificada-servico" rotulo="Serviço" valor={formulario.servicoId} onChange={(servicoId) => mudar({ servicoId })} />
        <LetraConfirmada nome="Budget" valor={formulario.budget} onChange={(budget) => mudar({ budget })} />
        <LetraConfirmada nome="Timing" valor={formulario.timing} onChange={(timing) => mudar({ timing })} />
        <NomeDaOportunidade valor={formulario.nome} onChange={(nome) => mudar({ nome })} />
        <Responsavel valor={formulario.ownerId} onChange={(ownerId) => mudar({ ownerId })} />
      </div>
      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={() => onAbertaChange(false)} disabled={abrir.isPending}>
          Cancelar
        </Button>
        <Button onClick={confirmar} disabled={!formularioCompleto(formulario)} carregando={abrir.isPending}>
          Abrir Oportunidade
        </Button>
      </DialogFooter>
    </>
  );
}

/**
 * A Oportunidade de quem já é cliente, já qualificada (US-0101): serviço, Budget e Timing
 * confirmados com a fonte, nome (opcional) e responsável. Authority e Need o banco grava pelo
 * relacionamento. Ao abrir, a ficha da Oportunidade aparece.
 */
export function OportunidadeQualificadaDialog(props: PropsDaOportunidadeQualificada) {
  return (
    <Dialog open={props.aberta} onOpenChange={props.onAbertaChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <ConteudoDaQualificada {...props} />
      </DialogContent>
    </Dialog>
  );
}
