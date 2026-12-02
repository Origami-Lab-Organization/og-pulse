import { cn } from '@/lib/utils';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';
import type { BarraDaListaProps } from '@/types/layout';

const temTotal = (total: BarraDaListaProps['total']) => total !== undefined && total !== null;

/**
 * A barra de cima de toda lista (padrão de 02/12/2026): abaixo das abas e acima da lista. A busca
 * vem primeiro, depois filtros e toggles, e o total de itens fica à direita. O topo da página fica
 * só com o título; as abas, só com as abas. Se a barra é a primeira linha da tela
 * (`comAcoesDaPagina`), as ações da página vêm à direita, depois do total.
 */
export function BarraDaLista(props: BarraDaListaProps) {
  const { busca, children, total, rotuloAcessivel, className, comAcoesDaPagina } = props;
  return (
    <div role={rotuloAcessivel ? 'group' : undefined} aria-label={rotuloAcessivel} className={cn('flex flex-wrap items-center gap-2', className)}>
      {busca}
      {children}
      {temTotal(total) && (
        <span data-total className="ml-auto whitespace-nowrap text-sm tabular-nums text-muted-foreground">
          {total}
        </span>
      )}
      {/* Sem total, o encaixe é que encosta à direita; com total, vem logo depois dele. */}
      {comAcoesDaPagina && <EncaixeDasAcoes className={cn(!temTotal(total) && 'ml-auto')} />}
    </div>
  );
}
