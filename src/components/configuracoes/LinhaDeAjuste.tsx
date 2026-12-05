import { cn } from '@/lib/utils';
import type { LinhaDeAjusteProps } from '@/types/configuracaoUi';

/** Uma linha "rótulo — controle" dentro do cartão de configuração (US-0069). */
export function LinhaDeAjuste(props: LinhaDeAjusteProps) {
  const { rotulo, children, desligado, recuado } = props;
  return (
    <div className={cn('flex min-h-[52px] items-center justify-between gap-4 border-t px-4 py-2 text-sm first:border-t-0', recuado && 'pl-10')}>
      <span className={cn(desligado && 'text-muted-foreground', recuado && 'text-[13px]')}>{rotulo}</span>
      {children}
    </div>
  );
}
