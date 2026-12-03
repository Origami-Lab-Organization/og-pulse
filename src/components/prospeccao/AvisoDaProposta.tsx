import { Link, useNavigate } from 'react-router-dom';
import { CircleAlert, Copy, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ConfirmarAcao } from '@/components/ui/confirmar-acao';
import { useAuth } from '@/contexts/AuthContext';
import { useNovaVersao, useOrcamentosDaOportunidade } from '@/hooks/useEstadoDoOrcamento';
import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import { ESTADO_DO_ORCAMENTO } from '@/lib/budget/estadoDoOrcamento.constants';
import { AVISO_DA_PROPOSTA, ROTULO_DO_AVISO, avisoDaProposta, orcamentoDoAviso } from '@/lib/prospecting/proposta';
import { cn } from '@/lib/utils';
import type {
  AvisoDaProposta, PropsDaEtiquetaDoAviso, PropsDoAvisoDaProposta, PropsDoAvisoNoCard, PropsDoCaminhoDoOrcamento,
} from '@/types/proposta';

/**
 * O aviso da Oportunidade em Proposta sem orçamento Enviado nem Aceito (US-0092, decisão 4 de
 * 03/12/2026): "Orçamento vencido" ou "Orçamento recusado", no card do Pipeline e na ficha. Fica
 * enquanto a versão nova está em Rascunho e sai quando ela é enviada. Sem texto explicativo: só o
 * aviso e, na ficha, os dois caminhos — a versão nova do orçamento e a Perda.
 */

const ESTILO_DO_AVISO: Readonly<Record<AvisoDaProposta, string>> = {
  [AVISO_DA_PROPOSTA.VENCIDO]: 'bg-warning-subtle text-warning-emphasis',
  [AVISO_DA_PROPOSTA.RECUSADO]: 'bg-destructive-subtle text-destructive',
  [AVISO_DA_PROPOSTA.EM_RASCUNHO]: 'bg-muted text-muted-foreground',
};

function Etiqueta(props: PropsDaEtiquetaDoAviso) {
  const { aviso, className } = props;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium', ESTILO_DO_AVISO[aviso], className)}>
      <CircleAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
      {ROTULO_DO_AVISO[aviso]}
    </span>
  );
}

/** No card do quadro: só a etiqueta. */
export function AvisoNoCard(props: PropsDoAvisoNoCard) {
  const { aviso } = props;
  if (!aviso) return null;
  return <Etiqueta aviso={aviso} />;
}

/** A versão nova do orçamento que terminou (fluxo de versões da US-0058), ou abrir a que já está em Rascunho. */
function CaminhoDoOrcamento(props: PropsDoCaminhoDoOrcamento) {
  const { orcamento } = props;
  const { can } = useAuth();
  const navigate = useNavigate();
  const nova = useNovaVersao();
  if (estadoDoOrcamento(orcamento.status) === ESTADO_DO_ORCAMENTO.RASCUNHO) {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to={`/budgets/${orcamento.id}`}>
          <FileText aria-hidden="true" />
          Abrir orçamento
        </Link>
      </Button>
    );
  }
  if (!can('orcamento:editar')) return null;
  const proxima = (orcamento.versao ?? 1) + 1;
  return (
    <ConfirmarAcao
      titulo={`Criar a versão ${proxima} em rascunho?`}
      rotuloConfirmar={`Criar versão ${proxima}`}
      perigo={false}
      onConfirmar={() => nova.mutateAsync({ id: orcamento.id }).then(() => navigate(`/budgets/${orcamento.id}/edit`))}
      gatilho={
        <Button variant="outline" size="sm">
          <Copy aria-hidden="true" />
          Nova versão
        </Button>
      }
    />
  );
}

/** Na ficha: o aviso e os dois caminhos, a versão nova do orçamento e a Perda. */
export function AvisoDaPropostaNaFicha(props: PropsDoAvisoDaProposta) {
  const { prospect, somenteLeitura, onDescartar } = props;
  const { data: orcamentos = [] } = useOrcamentosDaOportunidade(prospect.id);
  const aviso = avisoDaProposta(prospect.stage, orcamentos);
  const orcamento = orcamentoDoAviso(prospect.stage, orcamentos);
  if (!aviso || !orcamento) return null;
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/50 px-4 py-2.5">
      <Etiqueta aviso={aviso} className="text-sm" />
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">#{orcamento.budget_number} · v{orcamento.versao ?? 1}</span>
      {!somenteLeitura && <CaminhoDoOrcamento orcamento={orcamento} />}
      {!somenteLeitura && (
        <Button
          variant="outline"
          size="sm"
          className="border-destructive/30 text-destructive hover:bg-destructive-subtle hover:text-destructive"
          onClick={onDescartar}
        >
          Marcar perda
        </Button>
      )}
    </div>
  );
}
