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
import { useRegistrarGanhoComProjeto } from '@/hooks/useGanhoComProjeto';
import { useProjetoDoGanho } from '@/hooks/useProjetoDoGanho';
import { useMarkProspectWon } from '@/hooks/useProspects';
import { useOrcamentosDaOportunidade } from '@/hooks/useEstadoDoOrcamento';
import { useServicoSugerido } from '@/hooks/useServicoDaOportunidade';
import { FRASE_GANHO_SEM_ENVIADO, opcoesDoGanho, orcamentoDoGanho } from '@/lib/prospecting/proposta';
import { pedeServico } from '@/lib/prospecting/servicoDaOportunidade';
import { EscolhaDoGanho } from './EscolhaDoGanho';
import { CamposDoProjetoDoGanho } from './ganho/CamposDoProjetoDoGanho';
import { SeletorDeServico } from './servico/SeletorDeServico';
import { opportunityName, toISODate, type ProspectStage, type ProspectWithCompany } from '@/types/prospect';
import type { EstadoDoProjetoDoGanho, PropsDoProjetoNoGanho } from '@/types/ganhoComProjeto';
import type { ProspectBudgetLite } from '@/types/prospectDeal';
import type { ProspectWonDialogProps } from '@/types/proposta';

const ETAPA_GANHO: ProspectStage = 'ganho';

/**
 * O Ganho novo, desde a US-0092 (03/12/2026): o aceite do orçamento enviado, num passo só. Com mais
 * de um Enviado, a pessoa escolhe qual o cliente aceitou; com um só, confere as condições e os
 * valores dele. O valor é o do orçamento (o banco aceita o escolhido e grava o valor dele); sem
 * orçamento enviado não há Ganho, e a tela diz isso com a frase do banco.
 */
function useOrcamentoDoGanho(prospectId: string | null, ganhoNovo: boolean, escolhido: string | null) {
  const { can } = useAuth();
  const consulta = useOrcamentosDaOportunidade(ganhoNovo ? prospectId : null);
  // Sem `orcamento:ler` a tela não sabe: quem decide é o banco.
  const lido = ganhoNovo && can('orcamento:ler') && consulta.isSuccess;
  return leituraDoGanho(consulta.data ?? [], escolhido, lido);
}

function leituraDoGanho(lista: ProspectBudgetLite[], escolhido: string | null, lido: boolean) {
  const opcoes = opcoesDoGanho(lista);
  const orcamento = orcamentoDoGanho(lista, escolhido);
  return { opcoes, orcamento, semEnviado: lido && opcoes.length === 0, semEscolha: lido && !orcamento };
}

/** Corrigindo um Ganho: o valor é o digitado, e o botão exige valor. */
function correcaoDoGanho(digitado: number) {
  return { editando: true, valor: digitado, opcoes: [], orcamentoId: null, semEnviado: false, travado: digitado <= 0 };
}

/** Ganho novo: o valor é o do orçamento aceito; sem orçamento definido, o botão trava. */
function ganhoNovo(doOrcamento: ReturnType<typeof leituraDoGanho>) {
  const { opcoes, orcamento, semEnviado, semEscolha } = doOrcamento;
  return {
    editando: false,
    valor: Number(orcamento?.final_total ?? 0),
    opcoes,
    orcamentoId: orcamento?.id ?? null,
    semEnviado,
    travado: semEscolha,
  };
}

/** O valor e a trava do botão: corrigindo, o digitado (e exige valor); Ganho novo, o do orçamento. */
function useValorDoGanho(prospect: ProspectWithCompany | null, open: boolean, digitado: number, escolhido: string | null) {
  const editando = !!prospect?.won_on;
  const doOrcamento = useOrcamentoDoGanho(prospect?.id ?? null, open && !editando, escolhido);
  return editando ? correcaoDoGanho(digitado) : ganhoNovo(doOrcamento);
}

const tituloDoGanho = (editando: boolean) => (editando ? 'Editar ganho' : 'Registrar ganho');
const rotuloDoValor = (editando: boolean) => (editando ? 'Valor vendido' : 'Valor do contrato');
const larguraDoGanho = (editando: boolean) => (editando ? 'max-w-md' : 'max-w-2xl');

/** Sem data, sem o serviço que o Ganho pede, ou — no Ganho novo — sem o projeto confirmado. */
const ganhoIncompleto = (data: string, faltaServico: boolean, editando: boolean, projetoPronto: boolean) =>
  !data || faltaServico || (!editando && !projetoPronto);

/** O projeto do Ganho novo (US-0093): aparece com o orçamento aceito escolhido. */
function ProjetoNoGanho({ visivel, projeto }: PropsDoProjetoNoGanho) {
  return visivel ? <CamposDoProjetoDoGanho projeto={projeto} /> : null;
}

function AvisoSemEnviado({ visivel }: { visivel: boolean }) {
  if (!visivel) return null;
  return <p role="alert" className="text-sm text-destructive">{FRASE_GANHO_SEM_ENVIADO}</p>;
}

/**
 * Fechamos negócio: registra o dia e o valor vendido (28/09/2026).
 *
 * Ganho novo leva o valor do orçamento enviado, que ele aceita (US-0092), e cria o projeto no mesmo
 * passo (US-0093): o GP, as datas das parcelas e o CNPJ de faturamento são confirmados aqui, e o
 * banco grava tudo numa transação (`registrar_ganho_com_projeto`). Aberto num contato que já está
 * em Ganho, corrige data e valor — e o valor pode ficar para depois, sinalizado "Sem valor" (os
 * Ganhos de antes da US-0092 não mudam).
 */
export function ProspectWonDialog(props: ProspectWonDialogProps) {
  const { prospect, open, onOpenChange, orcamentoId = null } = props;
  const [data, setData] = useState(toISODate(new Date()));
  const [valor, setValor] = useState(0);
  const [escolhido, setEscolhido] = useState<string | null>(orcamentoId);
  const doGanho = useValorDoGanho(prospect, open, valor, escolhido);
  const { editando, valor: valorDoGanho, semEnviado, travado } = doGanho;
  const doServico = useServicoDoGanho(prospect, open);
  const projeto = useProjetoDoGanho(open && !editando, doGanho.orcamentoId, prospect?.company?.cnpj);
  const gravar = useGravarGanho(() => onOpenChange(false));

  useEffect(() => {
    if (!open || !prospect) return;
    setData(prospect.won_on ?? toISODate(new Date()));
    setValor(prospect.won_value ?? 0);
    setEscolhido(orcamentoId);
  }, [open, prospect, orcamentoId]);

  if (!prospect) return null;

  const salvar = (comValor: boolean) =>
    gravar.salvar({
      prospect,
      editando,
      data,
      valor: comValor ? valorDoGanho : null,
      budgetId: doGanho.orcamentoId,
      serviceId: doServico.servico,
      projeto,
    });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={larguraDoGanho(editando)}>
        <DialogHeader>
          <DialogTitle>{tituloDoGanho(editando)}</DialogTitle>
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
            <Label htmlFor="ganho-valor">{rotuloDoValor(editando)}</Label>
            <CurrencyInput id="ganho-valor" value={valorDoGanho} onValueChange={setValor} disabled={!editando} showPrefix />
          </div>
        </div>
        {doServico.pede && (
          <SeletorDeServico id="ganho-servico" rotulo="Serviço" valor={doServico.servico ?? ''} onChange={doServico.escolher} />
        )}

        <EscolhaDoGanho opcoes={doGanho.opcoes} escolhido={doGanho.orcamentoId} onEscolher={setEscolhido} />

        <AvisoSemEnviado visivel={semEnviado} />

        <ProjetoNoGanho visivel={!editando && !!doGanho.orcamentoId} projeto={projeto} />

        <Rodape
          pendente={gravar.pendente}
          incompleto={ganhoIncompleto(data, doServico.falta, editando, projeto.pronto)}
          semValor={travado}
          editando={editando}
          onSemValor={() => salvar(false)}
          onSalvar={() => salvar(true)}
          onCancelar={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface PedidoDoGanho {
  prospect: ProspectWithCompany;
  editando: boolean;
  data: string;
  valor: number | null;
  budgetId: string | null;
  serviceId: string | null;
  projeto: EstadoDoProjetoDoGanho;
}

/** Corrigindo, o Ganho de sempre (`mark_prospect_won`); Ganho novo, o Ganho com o projeto. */
function useGravarGanho(aoGravar: () => void) {
  const corrigir = useMarkProspectWon();
  const ganhar = useRegistrarGanhoComProjeto();
  const salvar = (p: PedidoDoGanho) => {
    if (p.editando) {
      corrigir.mutate({ id: p.prospect.id, wonOn: p.data, value: p.valor, serviceId: p.serviceId }, { onSuccess: aoGravar });
      return;
    }
    ganhar.mutate(
      { prospectId: p.prospect.id, wonOn: p.data, budgetId: p.budgetId, serviceId: p.serviceId, ...p.projeto.decisoes },
      { onSuccess: aoGravar },
    );
  };
  return { salvar, pendente: corrigir.isPending || ganhar.isPending };
}

/** Ganho de quem ainda não tem serviço pede o serviço (US-0091), com o de maior fit já escolhido. */
function useServicoDoGanho(prospect: ProspectWithCompany | null, open: boolean) {
  const sugerido = useServicoSugerido(prospect);
  // Nulo enquanto a pessoa não escolhe: vale o sugerido, que chega quando o catálogo carrega.
  const [escolhido, setEscolhido] = useState<string | null>(null);
  useEffect(() => {
    if (open) setEscolhido(null);
  }, [open, prospect?.id]);
  const pede = !!prospect && pedeServico(prospect.stage, ETAPA_GANHO, prospect.service_id);
  const servico = pede ? escolhido ?? sugerido : null;
  return { pede, servico, falta: pede && !servico, escolher: setEscolhido };
}

function descricaoDe(prospect: ProspectWithCompany): string {
  return `${opportunityName(prospect)}. O cliente aceitou a proposta.`;
}

interface RodapeProps {
  pendente: boolean;
  /** Sem data ou, no Ganho que pede o serviço (US-0091), sem serviço. */
  incompleto: boolean;
  semValor: boolean;
  editando: boolean;
  onSemValor: () => void;
  onSalvar: () => void;
  onCancelar: () => void;
}

function Rodape(props: RodapeProps) {
  const { pendente, incompleto, semValor, editando, onSemValor, onSalvar, onCancelar } = props;
  const rotulo = editando ? 'Salvar' : 'Registrar ganho';
  return (
    <DialogFooter className="gap-2 sm:justify-between">
      {/* O Ganho novo leva o valor do orçamento: "sem valor" só corrige um Ganho que já existe. */}
      {editando ? (
        <Button variant="ghost" onClick={onSemValor} disabled={pendente || incompleto}>
          Registrar sem valor
        </Button>
      ) : (
        <span />
      )}
      <div className="flex gap-2">
        <Button variant="outline" onClick={onCancelar} disabled={pendente}>
          Cancelar
        </Button>
        <Button onClick={onSalvar} carregando={pendente} disabled={incompleto || semValor}>
          {rotulo}
        </Button>
      </div>
    </DialogFooter>
  );
}
