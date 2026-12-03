import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useMaskedCurrency } from '@/contexts/HideValuesContext';
import { useVendasDeExpansao } from '@/hooks/useAditivos';
import { useEmployeeDirectoryMap } from '@/hooks/useEmployeeDirectory';
import { resolvePeriod } from '@/lib/prospecting/periods';
import { cn } from '@/lib/utils';
import type { PeriodSelection } from '@/types/prospectMetrics';

const ROTULO_DO_PAPEL = { comercial: 'Comercial da conta', gp: 'GP' } as const;

/**
 * Vendas de expansão no período (US-0064): cada aditivo aplicado conta para o comercial da conta e para
 * o GP; o que reduz o valor conta negativo.
 */
export function VendasDeExpansao(props: { selecao: PeriodSelection }) {
  const { selecao } = props;
  const { range } = useMemo(() => resolvePeriod(selecao), [selecao]);
  const { data = [] } = useVendasDeExpansao(range.from, range.to);
  const { byId: nomes } = useEmployeeDirectoryMap();
  const formatCurrency = useMaskedCurrency();
  if (data.length === 0) return null;
  return (
    <Card className="mt-4">
      <CardHeader className="p-5 pb-3"><CardTitle className="text-sm font-semibold">Vendas de expansão (aditivos)</CardTitle></CardHeader>
      <CardContent className="p-5 pt-0">
        <ul className="divide-y">
          {data.map((v) => (
            <li key={`${v.employee_id}-${v.papel}`} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0 truncate">{nomes.get(v.employee_id)?.nome ?? '—'} <span className="text-muted-foreground">· {ROTULO_DO_PAPEL[v.papel]}</span></span>
              <span className={cn('shrink-0 tabular-nums', Number(v.valor) < 0 && 'text-destructive')}>
                {v.aditivos} · {formatCurrency(Number(v.valor))}
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
