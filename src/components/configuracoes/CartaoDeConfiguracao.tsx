import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { CartaoDeConfiguracaoProps, LinhaVaziaProps } from '@/types/configuracaoUi';
import { TableCell, TableRow } from '@/components/ui/table';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';

/**
 * O cartão das telas de Configurações (US-0069): título curto com uma divisória embaixo, sempre
 * igual, sem ícone e sem frase de descrição. O cartão que abre a tela leva as ações da página à
 * direita do título (`comAcoesDaPagina`, 02/12/2026); no celular, elas quebram para baixo.
 */
export function CartaoDeConfiguracao(props: CartaoDeConfiguracaoProps) {
  const { titulo, extra, children, className, semRecuo, comAcoesDaPagina } = props;
  return (
    <Card className={cn('min-w-0 overflow-hidden', className)}>
      <div className={cn('flex min-h-[48px] items-center gap-3 border-b px-4 py-2.5', comAcoesDaPagina && 'flex-wrap gap-y-2')}>
        <h2 className="flex-1 text-sm font-semibold">{titulo}</h2>
        {extra}
        {comAcoesDaPagina && <EncaixeDasAcoes />}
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
