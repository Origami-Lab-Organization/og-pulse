import { useState, useEffect, useCallback, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { WeekDay, TimesheetEntry } from '@/hooks/useTimesheetData';
import { useUpsertTimesheet } from '@/hooks/useProjectTimesheets';
import { cn } from '@/lib/utils';
import { Holiday } from '@/types/holiday';
import { isHoliday } from '@/hooks/useHolidays';
import { parseISO, isAfter, startOfDay, format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Lock } from 'lucide-react';
import { ReactNode } from 'react';
import { toast } from 'sonner';
import { usePwaEnvironment } from '@/hooks/use-pwa-environment';
import { EMPTY_HOURS_BY_DATE, sameDateSet, sameHours } from '@/lib/timesheet/horasPorData';

export type SaveStatus = 'idle' | 'unsaved' | 'saving' | 'saved' | 'error';
export interface SaveStatusInfo {
  status: SaveStatus;
  lastSavedAt?: Date;
}

interface TimesheetWeekRowProps {
  label: string;
  subLabel?: string;
  clientName?: string;
  /** Extra content rendered after the label (e.g. alert icons) */
  labelExtra?: ReactNode;
  avatarUrl?: string | null;
  projectId: string;
  projectName?: string;
  memberId: string;
  weekDays: WeekDay[];
  existingEntries: TimesheetEntry[];
  holidays?: Holiday[];
  isLocked?: boolean;
  isAdmin?: boolean;
  actionSlot?: ReactNode;
  statusSlot?: ReactNode;
  /** Sugestão de horas por data (pré-preenchimento). Só aparece em células vazias. */
  suggestions?: Record<string, number>;
  /** Total hours per date from ALL projects (server-side entries) */
  allDailyTotals?: Record<string, number>;
  /** Employee daily work hours (jornada_diaria) for soft limit */
  dailyWorkHours?: number;
  /** Callback reporting this row's current total hours (local state) */
  onLocalTotalChange?: (memberId: string, total: number) => void;
  /** Callback reporting per-day hours for this row (local state) */
  onLocalDayHoursChange?: (memberId: string, dayHours: Record<string, number>) => void;
  /** Callback reporting save status changes */
  onSaveStatusChange?: (memberId: string, info: SaveStatusInfo) => void;
}

export function TimesheetWeekRow({
  label,
  subLabel,
  clientName,
  labelExtra,
  avatarUrl,
  projectId,
  memberId,
  weekDays,
  existingEntries,
  holidays = [],
  isLocked = false,
  isAdmin = false,
  actionSlot,
  statusSlot,
  suggestions = EMPTY_HOURS_BY_DATE,
  allDailyTotals = EMPTY_HOURS_BY_DATE,
  dailyWorkHours = 8,
  onLocalTotalChange,
  onLocalDayHoursChange,
  onSaveStatusChange,
}: TimesheetWeekRowProps) {
  const upsertTimesheet = useUpsertTimesheet();
  const { isOnline } = usePwaEnvironment();

  // Valores editados pelo usuário, mantidos até o servidor confirmar o mesmo
  // valor. Evita o "flick" em que a célula reverte para a sugestão/valor antigo
  // enquanto o refetch ainda não reflete o que acabou de ser salvo.
  const editedValuesRef = useRef<Map<string, number>>(new Map());

  // Helper: célula vazia (sem lançamento salvo) que possui sugestão.
  const isSuggestedDate = useCallback(
    (date: string): boolean => {
      if (editedValuesRef.current.has(date)) return false; // usuário já tocou
      if ((suggestions[date] ?? 0) <= 0) return false;
      const entry = existingEntries.find(
        (e) => e.projectMemberId === memberId && e.workDate === date
      );
      return !entry; // CA-03: sugestão só preenche células sem lançamento salvo
    },
    [suggestions, existingEntries, memberId]
  );

  // Initialize hours from existing entries, caindo para a sugestão quando vazio
  const getInitialHours = useCallback(() => {
    const hours: Record<string, number> = {};
    weekDays.forEach((day) => {
      const entry = existingEntries.find(
        (e) => e.projectMemberId === memberId && e.workDate === day.date
      );
      hours[day.date] = entry?.hours ?? (suggestions[day.date] ?? 0);
    });
    return hours;
  }, [weekDays, existingEntries, memberId, suggestions]);

  const getInitialSuggested = useCallback(() => {
    const set = new Set<string>();
    weekDays.forEach((day) => {
      if (isSuggestedDate(day.date)) set.add(day.date);
    });
    return set;
  }, [weekDays, isSuggestedDate]);

  const [hours, setHours] = useState<Record<string, number>>(getInitialHours);
  const [pendingSaves, setPendingSaves] = useState<Set<string>>(new Set());
  // Datas atualmente exibindo sugestão (estado de UI, não persistido).
  const [suggestedDates, setSuggestedDates] = useState<Set<string>>(getInitialSuggested);
  const suggestedDatesRef = useRef<Set<string>>(getInitialSuggested());

  // Ref to track pending saves for use in effects (avoids stale closure)
  const pendingSavesRef = useRef<Set<string>>(new Set());
  const hoursRef = useRef<Record<string, number>>(hours);
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
  // Keep refs in sync with state
  useEffect(() => {
    pendingSavesRef.current = pendingSaves;
  }, [pendingSaves]);

  useEffect(() => {
    hoursRef.current = hours;
  }, [hours]);

  useEffect(() => {
    suggestedDatesRef.current = suggestedDates;
  }, [suggestedDates]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      debounceTimersRef.current.forEach(t => clearTimeout(t));
      if (retryTimerRef.current) clearTimeout(retryTimerRef.current);
    };
  }, []);

  // Update hours when existingEntries/suggestions change, preserving in-flight
  // edits e mantendo a sugestão nas células ainda vazias (CA-03).
  useEffect(() => {
    const prev = hoursRef.current;
    const edited = editedValuesRef.current;
    const nextHours: Record<string, number> = {};
    const nextSuggested = new Set<string>();

    weekDays.forEach((day) => {
      const date = day.date;
      const entry = existingEntries.find(
        (e) => e.projectMemberId === memberId && e.workDate === date
      );

      if (pendingSavesRef.current.has(date)) {
        nextHours[date] = prev[date] ?? 0; // edição em andamento (salvando)
      } else if (edited.has(date)) {
        const editedVal = edited.get(date)!;
        // Só liberamos o valor editado quando o servidor reflete exatamente ele.
        if (entry && Math.round(entry.hours * 10) === Math.round(editedVal * 10)) {
          edited.delete(date);
          nextHours[date] = entry.hours;
        } else {
          nextHours[date] = editedVal; // mantém o que o usuário digitou
        }
      } else if (entry) {
        nextHours[date] = entry.hours; // lançamento salvo nunca é sobrescrito
      } else {
        nextHours[date] = suggestions[date] ?? 0; // sugestão ou vazio
        if (isSuggestedDate(date)) nextSuggested.add(date);
      }
    });

    // Conteúdo igual mantém a referência: senão, dependência instável vira loop de effects.
    setHours((cur) => (sameHours(cur, nextHours) ? cur : nextHours));
    setSuggestedDates((cur) => (sameDateSet(cur, nextSuggested) ? cur : nextSuggested));
  }, [existingEntries, weekDays, memberId, suggestions, isSuggestedDate]);

  const MAX_HOURS_PER_DAY = 12;

  const saveDate = useCallback(async (date: string) => {
    const value = hoursRef.current[date] ?? 0;
    onSaveStatusChange?.(memberId, { status: 'saving' });
    
    try {
      await upsertTimesheet.mutateAsync({
        projectId,
        projectMemberId: memberId,
        workDate: date,
        hours: value,
      });
      setPendingSaves((prev) => {
        const next = new Set(prev);
        next.delete(date);
        return next;
      });
      // Check if all saves done
      const remaining = new Set(pendingSavesRef.current);
      remaining.delete(date);
      if (remaining.size === 0) {
        onSaveStatusChange?.(memberId, { status: 'saved', lastSavedAt: new Date() });
      }
    } catch (error) {
      console.error('Error saving timesheet:', error);
      onSaveStatusChange?.(memberId, { status: 'error' });
      // Retry after 5 seconds
      retryTimerRef.current = setTimeout(() => saveDate(date), 5000);
    }
  }, [projectId, memberId, upsertTimesheet, onSaveStatusChange]);

  const scheduleSave = useCallback((date: string) => {
    // Clear existing timer for this date
    const existing = debounceTimersRef.current.get(date);
    if (existing) clearTimeout(existing);
    
    const timer = setTimeout(() => {
      debounceTimersRef.current.delete(date);
      saveDate(date);
    }, 2000);
    debounceTimersRef.current.set(date, timer);
  }, [saveDate]);

  const handleHoursChange = (date: string, value: string) => {
    if (!isOnline) { toast.error('Sem conexão. Reconecte para salvar.'); return; }
    const raw = value === '' ? 0 : parseFloat(value);
    if (isNaN(raw) || raw < 0) return;
    let numValue = Math.round(raw * 10) / 10;
    
    if (numValue > MAX_HOURS_PER_DAY) {
      numValue = MAX_HOURS_PER_DAY;
      toast.error('O máximo permitido por dia é 12h', { duration: 3000 });
    }
    
    setHours((prev) => ({ ...prev, [date]: numValue }));
    editedValuesRef.current.set(date, numValue); // protege contra flick no refetch
    setPendingSaves((prev) => new Set(prev).add(date));
    // Ao editar, a célula deixa de ser sugestão e passa a ser lançamento real.
    setSuggestedDates((prev) => {
      if (!prev.has(date)) return prev;
      const next = new Set(prev);
      next.delete(date);
      return next;
    });
    onSaveStatusChange?.(memberId, { status: 'unsaved' });
    scheduleSave(date);
  };

  /** Compute effective daily total for a given date, adjusting server totals with local state */
  const getEffectiveDailyTotal = (date: string): number => {
    const serverTotal = allDailyTotals[date] ?? 0;
    const serverHoursForThisRow = existingEntries.find(
      (e) => e.projectMemberId === memberId && e.workDate === date
    )?.hours ?? 0;
    const localHoursForThisRow = hours[date] ?? 0;
    return serverTotal - serverHoursForThisRow + localHoursForThisRow;
  };

  const handleBlur = async (date: string) => {
    // Flush any pending debounce for this date immediately
    const existing = debounceTimersRef.current.get(date);
    if (existing) {
      clearTimeout(existing);
      debounceTimersRef.current.delete(date);
    }
    if (!pendingSavesRef.current.has(date)) return;
    saveDate(date);
  };

  const totalHours = Object.values(hours).reduce((sum, h) => sum + (h || 0), 0);

  // Report local total to parent for real-time footer updates
  useEffect(() => {
    onLocalTotalChange?.(memberId, totalHours);
  }, [totalHours, memberId, onLocalTotalChange]);

  // Report per-day hours to parent for daily totals row
  useEffect(() => {
    onLocalDayHoursChange?.(memberId, hours);
  }, [hours, memberId, onLocalDayHoursChange]);

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  const initials = label
    .split(' ')
    .map((n) => n[0])
    .join('')
    .substring(0, 2)
    .toUpperCase();

  const getHolidayForDate = (dateStr: string): Holiday | null => {
    const date = parseISO(dateStr);
    return isHoliday(date, holidays);
  };

  return (
    <div className={cn(
      "flex flex-col gap-2 rounded-xl border bg-muted/20 p-3 md:grid md:items-center md:border-0 md:bg-transparent md:py-2 md:px-3 md:hover:bg-muted/50",
      (statusSlot || actionSlot) ? "grid-cols-[minmax(0,1.5fr)_repeat(5,68px)_72px_90px]" : "grid-cols-[minmax(0,1.5fr)_repeat(5,68px)_72px]"
    )}>
      <div className="flex items-center gap-2 min-w-0">
        {avatarUrl !== undefined && (
          <Avatar className="h-8 w-8 flex-shrink-0">
            <AvatarImage src={avatarUrl || undefined} alt={label} />
            <AvatarFallback className="text-xs">{initials}</AvatarFallback>
          </Avatar>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 min-w-0">
            <div className="text-sm font-medium truncate">{label}</div>
            {labelExtra}
          </div>
          {clientName && (
            <div className="text-xs text-muted-foreground truncate">{clientName}</div>
          )}
        </div>
      </div>
      
      {weekDays.map((day) => {
        const holiday = getHolidayForDate(day.date);
        const isHolidayDay = !!holiday;
        const isFutureDay = isAfter(startOfDay(parseISO(day.date)), startOfDay(new Date()));
        const isToday = day.date === todayStr;
        const dayName = format(parseISO(day.date), 'EEEE', { locale: ptBR });

        // Holiday cell - always disabled
        if (isHolidayDay) {
          return (
            <TooltipProvider key={day.date}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="min-h-12 flex items-center justify-between px-3 text-sm text-muted-foreground bg-destructive/10 rounded-md border border-destructive/20 cursor-not-allowed md:h-8 md:min-h-0 md:justify-center md:px-0"
                    aria-label={`Feriado: ${holiday.name}`}
                    tabIndex={-1}
                  >
                    <span className="capitalize md:hidden">{dayName} · {format(parseISO(day.date), 'dd/MM')}</span><span>--</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>{holiday.name}</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }

        // Future day cell - disabled
        if (isFutureDay) {
          return (
            <TooltipProvider key={day.date}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="min-h-12 flex items-center justify-between px-3 text-sm text-muted-foreground bg-muted/30 rounded-md border cursor-not-allowed md:h-8 md:min-h-0 md:justify-center md:px-0"
                    aria-label={`${dayName}: dia futuro, lançamento não permitido`}
                    aria-disabled="true"
                    tabIndex={-1}
                  >
                    <span className="capitalize md:hidden">{dayName} · {format(parseISO(day.date), 'dd/MM')}</span><span>—</span>
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Não é possível lançar horas em dias futuros</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }

        // Locked cell for non-admins and admins (now just display, no click)
        if (isLocked) {
          return (
            <TooltipProvider key={day.date}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <div
                    className="min-h-12 flex items-center justify-between px-3 text-sm bg-muted/50 rounded-md border cursor-not-allowed gap-1 md:h-8 md:min-h-0 md:justify-center md:px-0"
                    aria-label={`Horas ${dayName}, projeto ${label}: ${hours[day.date] || 0}h — enviado, somente admin pode editar`}
                    aria-readonly="true"
                    tabIndex={-1}
                  >
                    <span className="capitalize md:hidden">{dayName} · {format(parseISO(day.date), 'dd/MM')}</span><span>{hours[day.date] || 0}</span>
                    <Lock className="h-3 w-3 text-muted-foreground" />
                  </div>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Semana enviada - valores travados</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
          );
        }

        // Normal editable cell
        const effectiveTotal = getEffectiveDailyTotal(day.date);
        const isOverWorkday = effectiveTotal > dailyWorkHours;
        const isSuggested = suggestedDates.has(day.date);

        // Mensagem opcional do tooltip. A estrutura (TooltipProvider > Tooltip >
        // TooltipTrigger > conteúdo responsivo) é SEMPRE a mesma — só o conteúdo
        // do tooltip é condicional —
        // para que o <input> nunca seja remontado ao alternar de sugestão para
        // edição, o que faria o campo perder o foco no meio da digitação.
        const tooltipMessage = isOverWorkday
          ? 'Volume acima da jornada diária. Tem certeza?'
          : isSuggested
            ? 'Sugestão a partir da sua alocação. Edite ou confirme para lançar.'
            : null;

        const input = (
          <Input
            type="number"
            min={0}
            max={12}
            step={0.1}
            value={hours[day.date] || ''}
            onChange={(e) => handleHoursChange(day.date, e.target.value)}
            onBlur={() => handleBlur(day.date)}
            aria-label={
              isSuggested
                ? `Sugestão de horas ${dayName}, projeto ${label}: ${hours[day.date]}h — edite ou confirme para lançar`
                : `Horas ${dayName}, projeto ${label}`
            }
            disabled={!isOnline}
            inputMode="decimal"
            className={cn(
              "h-11 text-center text-base px-2 md:h-8 md:text-sm md:px-1",
              isToday && "bg-primary/5 ring-1 ring-primary/20",
              pendingSaves.has(day.date) && "border-primary",
              isSuggested &&
                "border-dashed border-primary/40 text-muted-foreground italic",
              isOverWorkday && "border-amber-500 focus-visible:ring-amber-500"
            )}
            placeholder="0"
          />
        );

        const responsiveInput = (
          <div className="flex min-h-14 items-center justify-between gap-3 rounded-lg border bg-background p-2 md:block md:min-h-0 md:border-0 md:bg-transparent md:p-0">
            <span className="text-sm capitalize md:hidden">{dayName}<small className="ml-1 text-muted-foreground">{format(parseISO(day.date), 'dd/MM')}</small></span>
            <div className="w-28 md:w-auto">{input}</div>
          </div>
        );

        return (
          <TooltipProvider key={day.date}>
            <Tooltip>
              <TooltipTrigger asChild>
                {responsiveInput}
              </TooltipTrigger>
              {tooltipMessage && (
                <TooltipContent>
                  <p>{tooltipMessage}</p>
                </TooltipContent>
              )}
            </Tooltip>
          </TooltipProvider>
        );
      })}
      
      <div className="flex items-center justify-between border-t pt-3 text-sm font-medium md:block md:border-0 md:pt-0 md:pr-2 md:text-right">
        <span className="md:hidden">Total da semana</span><span>{totalHours.toFixed(1)}h</span>
      </div>
      {(statusSlot || actionSlot) && (
        <div className="flex items-center justify-center gap-1">
          {statusSlot}
          {actionSlot}
        </div>
      )}
    </div>
  );
}
