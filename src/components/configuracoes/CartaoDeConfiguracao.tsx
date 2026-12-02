import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { CartaoDeConfiguracaoProps, LinhaVaziaProps } from '@/types/configuracaoUi';
import { TableCell, TableRow } from '@/components/ui/table';

/**
 * O cartão das telas de Configurações (US-0069): título curto com uma divisória embaixo, sempre
 * igual, sem ícone e sem frase de descrição.
 */
export function CartaoDeConfiguracao(props: CartaoDeConfiguracaoProps) {
  const { titulo, extra, children, className, semRecuo } = props;
  return (
    <Card className={cn('min-w-0 overflow-hidden', className)}>
      <div className="flex min-h-[48px] items-center gap-3 border-b px-4 py-2.5">
        <h2 className="flex-1 text-sm font-semibold">{titulo}</h2>
        {extra}
      </div>
      <div className={cn(!semRecuo && 'p-4')}>{children}</div>
    </Card>
  );
}

/** Estado vazio dentro da própria tabela: o cabeçalho continua, e a ação está na barra. */
export function LinhaVazia(props: LinhaVaziaProps) {
  const { colunas, texto } = props;
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colunas} className="py-8 text-center text-sm text-muted-foreground">
        {texto}
      </TableCell>
    </TableRow>
  );
}
