import { format, parseISO } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useMaskedCurrency } from '@/contexts/HideValuesContext';
import { desviosDaLinhaDeBase } from '@/lib/linhaDeBase';
import { cn } from '@/lib/utils';
import type { LinhaDeBaseDoProjetoProps } from '@/types/linhaDeBase';

const sinal = (valor: number) => (valor > 0 ? '+' : '');

/**
 * Linha de base × planejado de hoje do projeto sem orçamento (US-0094, cenário 7): a linha de base
 * não muda; a mudança de escopo aparece no desvio.
 */
export function LinhaDeBaseDoProjeto({ linhaDeBase, planejado }: LinhaDeBaseDoProjetoProps) {
  const money = useMaskedCurrency();
  const quem = linhaDeBase.fixada_por_nome ? ` · ${linhaDeBase.fixada_por_nome}` : '';
  return (
    <Card aria-label="Linha de base">
      <CardHeader className="p-5 pb-3">
        <CardTitle className="text-sm font-semibold">Linha de base</CardTitle>
        <p className="text-xs text-muted-foreground">
          Fixada em {format(parseISO(linhaDeBase.fixada_em), 'dd/MM/yyyy')}
          {quem}
        </p>
      </CardHeader>
      <CardContent className="p-5 pt-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="pb-1 text-left font-normal"><span className="sr-only">Linha</span></th>
              <th scope="col" className="pb-1 text-right font-normal">Linha de base</th>
              <th scope="col" className="pb-1 text-right font-normal">Planejado</th>
              <th scope="col" className="pb-1 text-right font-normal">Desvio</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {desviosDaLinhaDeBase(linhaDeBase, planejado).map((linha) => (
              <tr key={linha.rotulo} className={cn(linha.rotulo === 'Resultado' && 'border-t font-semibold')}>
                <td className="py-1 font-sans text-muted-foreground">{linha.rotulo}</td>
                <td className="py-1 text-right">{money(linha.linhaDeBase)}</td>
                <td className="py-1 text-right">{money(linha.planejado)}</td>
                <td className={cn('py-1 text-right', linha.piora && 'font-semibold text-warning-emphasis')}>
                  {linha.desvio === 0 ? '—' : `${sinal(linha.desvio)}${money(linha.desvio)}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
