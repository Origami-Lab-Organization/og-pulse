import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { linhasDasVersoes, rotuloDaVigencia, VIGENCIA_DESDE_O_INICIO } from '@/lib/configuracoes/versoesDosEncargos';
import { todayLocalDateString } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { SituacaoDaVersao, type VersoesDosEncargosProps } from '@/types/configuracaoTelas';

/** As versões dos encargos com a data de início (US-0070). */

const COR: Record<SituacaoDaVersao, string> = {
  [SituacaoDaVersao.AO_SALVAR]: 'bg-warning-subtle text-warning-emphasis',
  [SituacaoDaVersao.AGENDADA]: 'bg-info-subtle text-info-emphasis',
  [SituacaoDaVersao.VIGENTE]: 'bg-success-subtle text-success-emphasis',
  [SituacaoDaVersao.ANTERIOR]: 'bg-muted text-muted-foreground font-medium',
};

export function VersoesDosEncargos(props: VersoesDosEncargosProps) {
  const { vigencias, aSalvar } = props;
  const linhas = linhasDasVersoes(vigencias, aSalvar, todayLocalDateString());
  return (
    <CartaoDeConfiguracao titulo="Versões" className="flex-[1_1_300px]" semRecuo>
      {linhas.map((l) => (
        <div key={l.effectiveFrom} className="flex items-center gap-2.5 border-t px-4 py-3.5 text-sm first:border-t-0">
          <span
            className={cn(
              'flex-1',
              l.effectiveFrom === VIGENCIA_DESDE_O_INICIO ? 'text-muted-foreground' : 'font-mono',
              l.situacao === SituacaoDaVersao.AO_SALVAR && 'font-semibold',
            )}
          >
            {rotuloDaVigencia(l.effectiveFrom)}
          </span>
          <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-semibold', COR[l.situacao])}>{l.situacao}</span>
        </div>
      ))}
    </CartaoDeConfiguracao>
  );
}
