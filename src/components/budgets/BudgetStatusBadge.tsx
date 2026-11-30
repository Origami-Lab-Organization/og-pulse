import { Badge } from '@/components/ui/badge';
import { ESTADO_DO_ORCAMENTO, ESTILO_DO_ESTADO, ROTULO_DO_ESTADO } from '@/lib/budget/estadoDoOrcamento.constants';
import { estadoDoOrcamento } from '@/lib/budget/estadoDoOrcamento';
import { formatDate } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import type { PropsDaEtiquetaDoEstado } from '@/types/estadoDoOrcamento';

/** O estado do orçamento (US-0058); no Enviado, a validade ("Enviado · vence 15/12"). */
export function BudgetStatusBadge(props: PropsDaEtiquetaDoEstado) {
  const { status, validade, className } = props;
  const estado = estadoDoOrcamento(status);
  const vence = estado === ESTADO_DO_ORCAMENTO.ENVIADO && validade ? ` · vence ${formatDate(validade).slice(0, 5)}` : '';
  return (
    <Badge variant="outline" className={cn('border-0 font-medium', ESTILO_DO_ESTADO[estado], className)}>
      {ROTULO_DO_ESTADO[estado] ?? status}{vence}
    </Badge>
  );
}
