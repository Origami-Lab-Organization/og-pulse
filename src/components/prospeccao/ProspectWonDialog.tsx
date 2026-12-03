import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useMarkProspectWon } from '@/hooks/useProspects';
import { useOrcamentosDaOportunidade } from '@/hooks/useEstadoDoOrcamento';
import { FRASE_GANHO_SEM_ENVIADO, orcamentoDoGanho } from '@/lib/prospecting/proposta';
import { ProspectProjectDialog } from './ProspectProjectDialog';
import { opportunityName, toISODate, type ProspectStage, type ProspectWithCompany } from '@/types/prospect';

const ETAPA_GANHO: ProspectStage = 'ganho';

interface ProspectWonDialogProps {
  prospect: ProspectWithCompany | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * O Ganho novo, desde a US-0092 (03/12/2026): o aceite do orçamento enviado, num passo só. O valor
 * é o do orçamento (o banco aceita o Enviado e grava o valor dele); sem orçamento enviado não há
 * Ganho, e a tela diz isso com a frase do banco.
 */
function useOrcamentoDoGanho(prospectId: string | null, ganhoNovo: boolean) {
  const { can } = useAuth();
  const consulta = useOrcamentosDaOportunidade(ganhoNovo ? prospectId : null);
  const orcamento = orcamentoDoGanho(consulta.data ?? []);
  // Sem `orcamento:ler` a tela não sabe: quem decide é o banco.
  const semEnviado = ganhoNovo && can('orcamento:ler') && consulta.isSuccess && !orcamento;
  return { valor: Number(orcamento?.final_total ?? 0), semEnviado };
}

/** O valor e a trava do botão: corrigindo, o digitado (e exige valor); Ganho novo, o do orçamento. */
function useValorDoGanho(prospect: ProspectWithCompany | null, open: boolean, digitado: number) {
  const editando = !!prospect?.won_on;
  const doOrcamento = useOrcamentoDoGanho(prospect?.id ?? null, open && !editando);
  if (editando) return { editando, valor: digitado, semEnviado: false, travado: digitado <= 0 };
  return { editando, valor: doOrcamento.valor, semEnviado: doOrcamento.semEnviado, travado: doOrcamento.semEnviado };
}

function AvisoSemEnviado({ visivel }: { visivel: boolean }) {
  if (!visivel) return null;
  return <p role="alert" className="text-sm text-destructive">{FRASE_GANHO_SEM_ENVIADO}</p>;
}

/**
 * Fechamos negócio: registra o dia e o valor vendido (28/09/2026).
 *
 * Ganho novo leva o valor do orçamento enviado, que ele aceita (US-0092). Aberto num contato que
 * já está em Ganho, corrige data e valor — e o valor pode ficar para depois, sinalizado "Sem valor"
 * (os Ganhos de antes da US-0092 não mudam).
 *
 * Ganho novo oferece criar o projeto na sequência (29/09/2026) — era o "Fechar negócio" das
 * Oportunidades. É oferta, não passo obrigatório: quem ainda não tem data de início fecha e
 * cria depois pela ficha do contato.
 */
export function ProspectWonDialog(props: ProspectWonDialogProps) {
  const { prospect, open, onOpenChange } = props;
  const registrar = useMarkProspectWon();
  const [data, setData] = useState(toISODate(new Date()));
  const [valor, setValor] = useState(0);
  // Cópia do contato ganho: o pai zera `prospect` ao fechar, e a oferta vem depois.
  const [ganho, setGanho] = useState<ProspectWithCompany | null>(null);
  const [projetoAberto, setProjetoAberto] = useState(false);
  const { can } = useAuth();
  const { editando, valor: valorDoGanho, semEnviado, travado } = useValorDoGanho(prospect, open, valor);

  useEffect(() => {
    if (!open || !prospect) return;
    setData(prospect.won_on ?? toISODate(new Date()));
    setValor(prospect.won_value ?? 0);
  }, [open, prospect]);

  const posGanho = (
    <>
      <OfertaDeProjeto
        aberta={!!ganho && !projetoAberto}
        onAgoraNao={() => setGanho(null)}
        onCriar={() => setProjetoAberto(true)}
      />
      <ProspectProjectDialog
        prospect={ganho}
        open={projetoAberto}
        onOpenChange={(aberto) => {
          setProjetoAberto(aberto);
          if (!aberto) setGanho(null);
        }}
      />
    </>
  );

  if (!prospect) return posGanho;

  const salvar = (comValor: boolean) =>
    registrar.mutate(
      { id: prospect.id, wonOn: data, value: comValor ? valorDoGanho : null },
      {
        onSuccess: () => {
          onOpenChange(false);
          if (!editando && can('projeto:editar')) {
            setGanho({ ...prospect, stage: ETAPA_GANHO, won_on: data, won_value: comValor ? valorDoGanho : null });
          }
        },
      },
    );

  return (
    <>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar ganho' : 'Registrar ganho'}</DialogTitle>
          <DialogDescription>{descricaoDe(prospect)}</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="ganho-data">Data do fechamento</Label>
            <Input
              id="ganho-data"
              type="date"
              value={data}
              max={toISODate(new Date())}
              onChange={(e) => setData(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ganho-valor">Valor vendido</Label>
            <CurrencyInput id="ganho-valor" value={valorDoGanho} onValueChange={setValor} disabled={!editando} showPrefix />
          </div>
        </div>

        <AvisoSemEnviado visivel={semEnviado} />

        <Rodape
          pendente={registrar.isPending}
          semData={!data}
          semValor={travado}
          editando={editando}
          onSemValor={() => salvar(false)}
          onSalvar={() => salvar(true)}
          onCancelar={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>

      {posGanho}
    </>
  );
}

function descricaoDe(prospect: ProspectWithCompany): string {
  return `${opportunityName(prospect)}. O cliente aceitou a proposta.`;
}

interface RodapeProps {
  pendente: boolean;
  semData: boolean;
  semValor: boolean;
  editando: boolean;
  onSemValor: () => void;
  onSalvar: () => void;
  onCancelar: () => void;
}

function Rodape(props: RodapeProps) {
  const { pendente, semData, semValor, editando, onSemValor, onSalvar, onCancelar } = props;
  const rotulo = editando ? 'Salvar' : 'Registrar ganho';
  return (
    <DialogFooter className="gap-2 sm:justify-between">
      {/* O Ganho novo leva o valor do orçamento: "sem valor" só corrige um Ganho que já existe. */}
      {editando ? (
        <Button variant="ghost" onClick={onSemValor} disabled={pendente || semData}>
          Registrar sem valor
        </Button>
      ) : (
        <span />
      )}
      <div className="flex gap-2">
        <Button variant="outline" onClick={onCancelar} disabled={pendente}>
          Cancelar
        </Button>
        <Button onClick={onSalvar} disabled={pendente || semData || semValor}>
          {pendente ? 'Salvando...' : rotulo}
        </Button>
      </div>
    </DialogFooter>
  );
}

function OfertaDeProjeto(props: { aberta: boolean; onAgoraNao: () => void; onCriar: () => void }) {
  const { aberta, onAgoraNao, onCriar } = props;
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && onAgoraNao()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ganho registrado</DialogTitle>
          <DialogDescription>
            Quer criar o projeto agora? Com orçamento vinculado, equipe, fornecedores e materiais vêm dele.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onAgoraNao}>Agora não</Button>
          <Button onClick={onCriar}>Criar projeto</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
