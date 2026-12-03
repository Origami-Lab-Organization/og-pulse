import { Link } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { BudgetStatusBadge } from '@/components/budgets/BudgetStatusBadge';
import { useAuth } from '@/contexts/AuthContext';
import { useOrcamentosDaOportunidade } from '@/hooks/useEstadoDoOrcamento';
import { podeTerOrcamento } from '@/lib/budget/estadoDoOrcamento';
import { formatCurrency } from '@/lib/formatters';
import type { ProspectWithCompany } from '@/types/prospect';
import type { ProspectBudgetLite } from '@/types/prospectDeal';

function LinhaDoOrcamento({ orcamento }: { orcamento: ProspectBudgetLite }) {
  return (
    <li>
      <Link
        to={`/budgets/${orcamento.id}`}
        className="flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
      >
        <span className="shrink-0 font-mono tabular-nums text-muted-foreground">#{orcamento.budget_number} · v{orcamento.versao ?? 1}</span>
        <span className="ml-auto shrink-0 font-semibold tabular-nums">{formatCurrency(orcamento.final_total)}</span>
        <BudgetStatusBadge status={orcamento.status} validade={orcamento.valid_until} className="shrink-0 text-[11px]" />
        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  );
}

function NovoOrcamento({ prospectId }: { prospectId: string }) {
  return (
    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
      <Link to={`/budgets/new?prospectId=${prospectId}`}>
        <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
        Novo orçamento
      </Link>
    </Button>
  );
}

function ListaDosOrcamentos(props: { orcamentos: ProspectBudgetLite[]; carregando: boolean; erro: boolean }) {
  const { orcamentos, carregando, erro } = props;
  if (carregando) return <Skeleton className="h-9 w-full" />;
  if (erro) return <p className="text-xs text-destructive">Não foi possível carregar os orçamentos.</p>;
  if (!orcamentos.length) return null;
  return (
    <ul className="divide-y overflow-hidden rounded-lg border">
      {orcamentos.map((o) => <LinhaDoOrcamento key={o.id} orcamento={o} />)}
    </ul>
  );
}

/** Mostra o bloco a quem lê orçamento, quando há algum ou quando dá para criar. */
function useBlocoDeOrcamentos(prospect: ProspectWithCompany) {
  const { can } = useAuth();
  const consulta = useOrcamentosDaOportunidade(prospect.id);
  const orcamentos = consulta.data ?? [];
  // O orçamento nasce com o serviço da Oportunidade (US-0091): sem ele, escolhe-se no Negócio antes.
  const podeCriar = can('orcamento:editar') && podeTerOrcamento(prospect.stage) && !!prospect.service_id;
  const visivel = can('orcamento:ler') && (orcamentos.length > 0 || podeCriar || consulta.isLoading);
  return { orcamentos, podeCriar, visivel, carregando: consulta.isLoading, erro: consulta.isError };
}

/**
 * Os orçamentos da Oportunidade (US-0058): número, versão, valor e estado de cada um. Só nasce
 * orçamento a partir de Oportunidade qualificada; sem `orcamento:ler`, o bloco não aparece.
 */
export function OrcamentosDaOportunidade({ prospect }: { prospect: ProspectWithCompany }) {
  const { orcamentos, podeCriar, visivel, carregando, erro } = useBlocoDeOrcamentos(prospect);
  if (!visivel) return null;
  return (
    <section aria-label="Orçamentos" className="space-y-1.5">
      <div className="flex min-h-7 items-center justify-between">
        <h4 className="ui-label">Orçamentos</h4>
        {podeCriar && <NovoOrcamento prospectId={prospect.id} />}
      </div>
      <ListaDosOrcamentos orcamentos={orcamentos} carregando={carregando} erro={erro} />
    </section>
  );
}
