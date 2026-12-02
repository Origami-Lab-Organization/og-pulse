import { useCallback, useEffect, useRef, useState } from 'react';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { acaoResolveNoLugar, diaVizinho, focoInicial, tituloDoDia } from '@/lib/configuracoes/calendarioDoAno';
import type { Holiday } from '@/types/holiday';
import type { AcaoDoDia, CalendarioDoAnoProps, DiaDoCalendario } from '@/types/feriadosCalendario';
import { AcoesDoDia } from './AcoesDoDia';
import { MesDoCalendario } from './MesDoCalendario';
import { CLASSE_DO_TIPO, LEGENDA } from './estiloDoDia';

function LegendaDoCalendario() {
  return (
    <ul aria-label="Legenda" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {LEGENDA.map((item) => (
        <li key={item.tipo} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={cn('inline-block h-3 w-3 rounded', CLASSE_DO_TIPO[item.tipo])} />
          {item.rotulo}
        </li>
      ))}
    </ul>
  );
}

/** Foco itinerante: as setas mudam o dia focado; o efeito leva o foco do navegador até ele. */
function useFocoDaGrade(ano: number) {
  const [foco, setFoco] = useState(() => focoInicial(ano));
  const grade = useRef<HTMLDivElement>(null);
  const andou = useRef(false);

  useEffect(() => setFoco(focoInicial(ano)), [ano]);
  useEffect(() => {
    if (!andou.current) return;
    andou.current = false;
    grade.current?.querySelector<HTMLButtonElement>(`[data-dia="${foco}"]`)?.focus();
  }, [foco]);

  const onTecla = useCallback(
    (dia: DiaDoCalendario, tecla: string) => {
      const destino = diaVizinho(dia.iso, tecla, ano);
      if (!destino) return false;
      andou.current = true;
      setFoco(destino);
      return true;
    },
    [ano],
  );
  return { foco, setFoco, grade, onTecla };
}

/**
 * Feriados e folgas na visão Calendário (US-0078): os 12 meses do ano em grade. Clicar num dia (ou
 * Enter no dia focado) abre as ações dele num Popover; Esc fecha e devolve o foco ao dia. Não tem
 * arrastar e soltar: trocar o dia de um feriado é uma ação do Popover.
 */
export function CalendarioDoAno(props: CalendarioDoAnoProps) {
  const { ano, meses, onAcao } = props;
  const { foco, setFoco, grade, onTecla } = useFocoDaGrade(ano);
  const [aberto, setAberto] = useState<DiaDoCalendario | null>(null);
  const ancora = useRef<HTMLButtonElement | null>(null);
  const devolverFoco = useRef(true);

  useEffect(() => setAberto(null), [ano]);

  const onAbrir = useCallback(
    (dia: DiaDoCalendario, botao: HTMLButtonElement) => {
      ancora.current = botao;
      devolverFoco.current = true;
      setFoco(dia.iso);
      setAberto(dia);
    },
    [setFoco],
  );

  const agir = (acao: AcaoDoDia, feriado: Holiday | null) => {
    if (!aberto) return;
    devolverFoco.current = acaoResolveNoLugar(acao);
    setAberto(null);
    onAcao(acao, aberto, feriado);
  };

  const aoFecharFoco = (evento: Event) => {
    evento.preventDefault();
    if (devolverFoco.current) ancora.current?.focus();
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-4">
        <LegendaDoCalendario />
        <div ref={grade} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {meses.map((mes) => (
            <MesDoCalendario key={mes.indice} ano={ano} mes={mes} foco={foco} aberto={aberto?.iso ?? null} onAbrir={onAbrir} onTecla={onTecla} />
          ))}
        </div>
      </div>
      <Popover open={!!aberto} onOpenChange={(abrir) => !abrir && setAberto(null)}>
        <PopoverAnchor virtualRef={ancora} />
        {aberto && (
          <PopoverContent
            aria-label={tituloDoDia(aberto)}
            className="w-64 p-3"
            onInteractOutside={() => (devolverFoco.current = false)}
            onCloseAutoFocus={aoFecharFoco}
          >
            <AcoesDoDia dia={aberto} onAcao={agir} />
          </PopoverContent>
        )}
      </Popover>
    </TooltipProvider>
  );
}
