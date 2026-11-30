import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, ChevronDown, Copy, Edit, Send } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/contexts/AuthContext';
import { useEnviarOrcamento, useNovaVersao, useProrrogarOrcamento, useRegistrarResposta, useValidadePadrao } from '@/hooks/useEstadoDoOrcamento';
import { ACAO_DO_ORCAMENTO, ACOES_DO_ESTADO, CAPACIDADE_DA_ACAO, type AcaoDoOrcamento } from '@/lib/budget/estadoDoOrcamento.constants';
import { dataDaqui, estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import type { OrcamentoComEstado, PropsDasAcoesDoOrcamento } from '@/types/estadoDoOrcamento';
import { BudgetStatusBadge } from './BudgetStatusBadge';
import { JanelaDeValidade } from './JanelaDeValidade';

type PropsDaAcao = { orcamento: OrcamentoComEstado };

/** A validade que o campo já traz: a informada (se ainda vale) ou hoje + a padrão. */
function useValidadeInicial(orcamento: OrcamentoComEstado): string {
  const { data: dias } = useValidadePadrao();
  const informada = orcamento.valid_until;
  return informada && informada >= dataDaqui(0) ? informada : dataDaqui(dias ?? 0);
}

function Editar({ orcamento }: PropsDaAcao) {
  const navigate = useNavigate();
  return (
    <Button variant="outline" onClick={() => navigate(`/budgets/${orcamento.id}/edit`)}>
      <Edit className="mr-2 h-4 w-4" aria-hidden="true" />
      Editar
    </Button>
  );
}

function Enviar({ orcamento }: PropsDaAcao) {
  const [aberto, abrir] = useState(false);
  const enviar = useEnviarOrcamento();
  const inicial = useValidadeInicial(orcamento);
  return (
    <>
      <Button disabled={!!orcamento.margin_override_pending} onClick={() => abrir(true)}>
        <Send className="mr-2 h-4 w-4" aria-hidden="true" />
        Enviar ao cliente
      </Button>
      <JanelaDeValidade
        aberto={aberto}
        titulo="Enviar ao cliente"
        inicial={inicial}
        pendente={enviar.isPending}
        onFechar={() => abrir(false)}
        onConfirmar={(validade) => enviar.mutate({ id: orcamento.id, validade }, { onSuccess: () => abrir(false) })}
      />
    </>
  );
}

function Prorrogar({ orcamento }: PropsDaAcao) {
  const [aberto, abrir] = useState(false);
  const prorrogar = useProrrogarOrcamento();
  const inicial = useValidadeInicial({ ...orcamento, valid_until: null });
  return (
    <>
      <Button variant="outline" onClick={() => abrir(true)}>
        <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
        Prorrogar validade
      </Button>
      <JanelaDeValidade
        aberto={aberto}
        titulo="Prorrogar validade"
        inicial={inicial}
        pendente={prorrogar.isPending}
        onFechar={() => abrir(false)}
        onConfirmar={(validade) => prorrogar.mutate({ id: orcamento.id, validade }, { onSuccess: () => abrir(false) })}
      />
    </>
  );
}

function Responder({ orcamento }: PropsDaAcao) {
  const responder = useRegistrarResposta();
  const registrar = (aceito: boolean) => responder.mutate({ id: orcamento.id, aceito });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button disabled={responder.isPending}>
          Registrar resposta
          <ChevronDown className="ml-2 h-4 w-4" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => registrar(true)}>Aceito</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => registrar(false)}>Recusado</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function NovaVersao({ orcamento }: PropsDaAcao) {
  const navigate = useNavigate();
  const [aberto, abrir] = useState(false);
  const nova = useNovaVersao();
  const proxima = (orcamento.versao ?? 1) + 1;
  const confirmar = () => nova.mutate({ id: orcamento.id }, { onSuccess: () => navigate(`/budgets/${orcamento.id}/edit`) });
  return (
    <>
      <Button variant="outline" onClick={() => abrir(true)}>
        <Copy className="mr-2 h-4 w-4" aria-hidden="true" />
        Nova versão
      </Button>
      <AlertDialog open={aberto} onOpenChange={abrir}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Criar a versão {proxima} em rascunho?</AlertDialogTitle>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={nova.isPending} onClick={confirmar}>Criar versão {proxima}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

const BOTAO_DA_ACAO: Readonly<Record<AcaoDoOrcamento, (p: PropsDaAcao) => JSX.Element>> = {
  [ACAO_DO_ORCAMENTO.EDITAR]: Editar,
  [ACAO_DO_ORCAMENTO.ENVIAR]: Enviar,
  [ACAO_DO_ORCAMENTO.RESPONDER]: Responder,
  [ACAO_DO_ORCAMENTO.PRORROGAR]: Prorrogar,
  [ACAO_DO_ORCAMENTO.NOVA_VERSAO]: NovaVersao,
};

/**
 * Cabeçalho do orçamento (US-0058): o estado, a versão e só as ações que valem nele, conforme a
 * capacidade de quem vê. O modelo de serviço só edita.
 */
export function AcoesDoOrcamento(props: PropsDasAcoesDoOrcamento) {
  const { orcamento } = props;
  const { can } = useAuth();
  const acoes = orcamento.is_template ? [ACAO_DO_ORCAMENTO.EDITAR] : ACOES_DO_ESTADO[estadoDoOrcamento(orcamento.status)] ?? [];
  const permitidas = acoes.filter((a) => can(CAPACIDADE_DA_ACAO[a] as Parameters<typeof can>[0]));
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <BudgetStatusBadge status={orcamento.status} validade={orcamento.valid_until} />
      <span className="text-xs text-muted-foreground">v{orcamento.versao ?? 1}</span>
      {permitidas.map((a) => {
        const Botao = BOTAO_DA_ACAO[a];
        return <Botao key={a} orcamento={orcamento} />;
      })}
    </div>
  );
}
