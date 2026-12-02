import { Pencil } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { useAliquotaVigente } from '@/hooks/useImpostos';
import { dataBr, percentual } from '@/lib/financeiro/impostos';
import type { CartaoDaAliquotaProps } from '@/types/impostos';

/** A alíquota que os orçamentos usam hoje (versão vigente do Financeiro) e a anterior (US-0072). */
export function CartaoDaAliquota(props: CartaoDaAliquotaProps) {
  const { podeEditar, onEditar } = props;
  const { data: vigente, isLoading } = useAliquotaVigente();
  return (
    <CartaoDeConfiguracao
      titulo="Alíquota nos orçamentos"
      extra={<span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-success-emphasis">Simples Nacional</span>}
      className="flex flex-col"
      semRecuo
    >
      <div className="flex flex-1 flex-col gap-1.5 px-5 py-6">
        {isLoading ? (
          <Skeleton className="h-12 w-40" />
        ) : (
          <div className="flex items-center gap-3">
            <span className="font-mono text-4xl font-semibold tracking-tight">{percentual(vigente?.aliquota ?? null)}</span>
            {podeEditar && (
              <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" aria-label="Informar a alíquota" onClick={onEditar}>
                <Pencil className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
        {vigente && <span className="text-[13px] text-muted-foreground">desde {dataBr(vigente.desde)}</span>}
      </div>
      {vigente?.anterior && (
        <div className="flex justify-between border-t px-5 py-3.5 text-[13px]">
          <span className="text-muted-foreground">Anterior</span>
          <span className="font-mono">
            {percentual(vigente.anterior.aliquota)} · {dataBr(vigente.anterior.desde)}
          </span>
        </div>
      )}
    </CartaoDeConfiguracao>
  );
}
