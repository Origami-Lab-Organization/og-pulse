import { cn } from '@/lib/utils';
import type { MarcaSemOrcamentoProps } from '@/types/linhaDeBase';

/** "Sem orçamento" no card do portfólio e no cabeçalho do projeto (US-0094). */
export function MarcaSemOrcamento({ className }: MarcaSemOrcamentoProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground',
        className,
      )}
    >
      Sem orçamento
    </span>
  );
}
