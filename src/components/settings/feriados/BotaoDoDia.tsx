import { memo } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { linhasDoTooltip } from '@/lib/configuracoes/calendarioDoAno';
import type { DiaDoCalendarioProps } from '@/types/feriadosCalendario';
import { CLASSE_DE_HOJE, CLASSE_DO_ABERTO, CLASSE_DO_DIA, CLASSE_DO_TIPO } from './estiloDoDia';

/**
 * Um dia do calendário (US-0078): botão com o nome acessível completo, foco itinerante (só um dia
 * da grade fica no Tab; as setas andam entre os dias) e, no dia com feriado, o tooltip com o nome
 * de cada feriado ou folga do dia, no mouse e no foco do teclado.
 */
export const BotaoDoDia = memo(function BotaoDoDia(props: DiaDoCalendarioProps) {
  const { dia, focavel, aberto, onAbrir, onTecla } = props;
  const tooltip = linhasDoTooltip(dia);
  const botao = (
    <button
      type="button"
      data-dia={dia.iso}
      tabIndex={focavel ? 0 : -1}
      aria-label={dia.rotulo}
      aria-haspopup="dialog"
      aria-expanded={aberto}
      aria-current={dia.hoje ? 'date' : undefined}
      className={cn(CLASSE_DO_DIA, CLASSE_DO_TIPO[dia.tipo], dia.hoje && CLASSE_DE_HOJE, aberto && CLASSE_DO_ABERTO)}
      onClick={(e) => onAbrir(dia, e.currentTarget)}
      onKeyDown={(e) => onTecla(dia, e.key) && e.preventDefault()}
    >
      {dia.data.getDate()}
    </button>
  );
  if (!tooltip.length) return botao;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{botao}</TooltipTrigger>
      <TooltipContent>
        {tooltip.map((linha, i) => (
          <span key={i} className="block">
            {linha}
          </span>
        ))}
      </TooltipContent>
    </Tooltip>
  );
});
