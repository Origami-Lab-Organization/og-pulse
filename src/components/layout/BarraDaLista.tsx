import { cn } from '@/lib/utils';
import type { BarraDaListaProps } from '@/types/layout';

/**
 * A barra de cima de toda lista (padrão de 02/12/2026): abaixo das abas e acima da lista. A busca
 * vem primeiro, depois filtros e toggles, e o total de itens fica à direita. O topo da página fica
 * só com o título e as ações; as abas, só com as abas.
 */
export function BarraDaLista(props: BarraDaListaProps) {
  const { busca, children, total, rotuloAcessivel, className } = props;
  return (
    <div role={rotuloAcessivel ? 'group' : undefined} aria-label={rotuloAcessivel} className={cn('flex flex-wrap items-center gap-2', className)}>
      {busca}
      {children}
      {total !== undefined && total !== null && (
        <span data-total className="ml-auto whitespace-nowrap text-sm tabular-nums text-muted-foreground">
          {total}
        </span>
      )}
    </div>
  );
}
