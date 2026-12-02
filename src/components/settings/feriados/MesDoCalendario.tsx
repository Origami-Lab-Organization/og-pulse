import { memo } from 'react';
import type { MesDoCalendarioProps } from '@/types/feriadosCalendario';
import { BotaoDoDia } from './BotaoDoDia';
import { COLUNAS_DA_SEMANA } from './estiloDoDia';

/** Um mês do calendário do ano (US-0078): cartão com o nome e a grade de semanas, de domingo a sábado. */
export const MesDoCalendario = memo(function MesDoCalendario(props: MesDoCalendarioProps) {
  const { ano, mes, foco, aberto, onAbrir, onTecla } = props;
  const idDoTitulo = `feriados-mes-${mes.indice}`;
  return (
    <section aria-labelledby={idDoTitulo} className="min-w-0 rounded-lg border bg-card p-3">
      <h3 id={idDoTitulo} className="mb-2 text-[13px] font-semibold">
        {mes.nome}
      </h3>
      <div role="grid" aria-label={`${mes.nome} de ${ano}`} className="space-y-0.5">
        <div role="row" className="grid grid-cols-7 gap-0.5">
          {COLUNAS_DA_SEMANA.map((coluna) => (
            <span key={coluna.nome} role="columnheader" aria-label={coluna.nome} className="py-0.5 text-center text-[10px] font-semibold text-muted-foreground">
              {coluna.letra}
            </span>
          ))}
        </div>
        {mes.semanas.map((semana, i) => (
          <div key={i} role="row" className="grid grid-cols-7 gap-0.5">
            {semana.map((dia, j) => (
              <div key={dia?.iso ?? `vazio-${j}`} role="gridcell">
                {dia && <BotaoDoDia dia={dia} focavel={dia.iso === foco} aberto={dia.iso === aberto} onAbrir={onAbrir} onTecla={onTecla} />}
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
});
