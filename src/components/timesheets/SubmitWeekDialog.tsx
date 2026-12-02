import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AlertTriangle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { diferencaDaSemana, horasEmTexto } from '@/lib/timesheet/diferencaDaSemana';
import type { AvisoDeDiferencaProps, LinhaDoResumoProps, SubmitAllProjectsDialogProps } from '@/types/timesheetSubmission';

interface SubmitProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectName: string;
  weekStart: Date;
  weekEnd: Date;
  totalHours: number;
  onConfirm: () => void;
  isSubmitting: boolean;
}

export function SubmitProjectDialog({
  open,
  onOpenChange,
  projectName,
  weekStart,
  weekEnd,
  totalHours,
  onConfirm,
  isSubmitting,
}: SubmitProjectDialogProps) {
  const weekStartStr = format(weekStart, "dd/MM", { locale: ptBR });
  const weekEndStr = format(weekEnd, "dd/MM/yyyy", { locale: ptBR });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Enviar Projeto</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <p>
              Deseja enviar os timesheets do projeto{' '}
              <strong className="text-foreground">{projectName}</strong> para a semana de{' '}
              <strong className="text-foreground">{weekStartStr} - {weekEndStr}</strong>?
            </p>
            <p>
              Total de horas: <strong className="text-foreground">{totalHours.toFixed(1)}h</strong>
            </p>
            <p className="text-sm">
              Após o envio, os valores ficarão travados e apenas administradores poderão editá-los.
            </p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction 
            onClick={onConfirm} 
            disabled={isSubmitting}
            className="gap-2"
          >
            {isSubmitting ? 'Enviando...' : 'Confirmar Envio'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function LinhaDoResumo(props: LinhaDoResumoProps) {
  const { rotulo, valor, forte } = props;
  return (
    <div className={cn('flex items-center justify-between border-b py-2 text-sm last:border-b-0', forte && 'font-semibold')}>
      <span className={cn(!forte && 'text-muted-foreground')}>{rotulo}</span>
      <span className="font-mono">{valor}</span>
    </div>
  );
}

function AvisoDeDiferenca(props: AvisoDeDiferencaProps) {
  const { total, esperado } = props;
  const diferenca = diferencaDaSemana(total, esperado);
  if (!diferenca || !esperado) return null;
  return (
    <div role="status" className="flex items-center gap-3 rounded-lg bg-warning-subtle px-3.5 py-3 text-warning-emphasis">
      <AlertTriangle className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      <span className="flex-1 font-semibold">
        <span className="font-mono">{horasEmTexto(diferenca.horas)}</span> {diferenca.sentido} do esperado
      </span>
      <span className="font-mono text-[13px]">esperado {horasEmTexto(esperado)}</span>
    </div>
  );
}

/**
 * Envio da semana (US-0071): quantos projetos e atividades, o total e, quando difere, quantas horas
 * faltam ou sobram em relação ao esperado. A pessoa envia mesmo assim.
 */
export function SubmitAllProjectsDialog(props: SubmitAllProjectsDialogProps) {
  const { open, onOpenChange, pendingCount, activityCount = 0, weekStart, weekEnd, totalHours, esperadoHoras, onConfirm, isSubmitting } =
    props;
  const totalParaComparar = props.totalParaComparar ?? totalHours;
  const periodo = `${format(weekStart, 'dd', { locale: ptBR })} a ${format(weekEnd, 'dd/MM', { locale: ptBR })}`;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-[480px]">
        <AlertDialogHeader>
          <AlertDialogTitle>Enviar semana de {periodo}</AlertDialogTitle>
          <AlertDialogDescription className="sr-only">
            {pendingCount} projeto(s), {activityCount} atividade(s) interna(s), total {horasEmTexto(totalHours)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div>
          <LinhaDoResumo rotulo="Projetos" valor={String(pendingCount)} />
          {activityCount > 0 && <LinhaDoResumo rotulo="Atividades internas" valor={String(activityCount)} />}
          <LinhaDoResumo rotulo="Total" valor={horasEmTexto(totalHours)} forte />
        </div>
        <AvisoDeDiferenca total={totalParaComparar} esperado={esperadoHoras} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} disabled={isSubmitting} className="gap-2">
            {isSubmitting ? 'Enviando...' : 'Enviar semana'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Keep legacy export for backward compatibility
export function SubmitWeekDialog({
  open,
  onOpenChange,
  weekStart,
  weekEnd,
  onConfirm,
  isSubmitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  weekStart: Date;
  weekEnd: Date;
  onConfirm: () => void;
  isSubmitting: boolean;
}) {
  const weekStartStr = format(weekStart, "dd/MM", { locale: ptBR });
  const weekEndStr = format(weekEnd, "dd/MM/yyyy", { locale: ptBR });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Enviar Semana</AlertDialogTitle>
          <AlertDialogDescription>
            Deseja enviar os timesheets da semana{' '}
            <strong className="text-foreground">{weekStartStr} - {weekEndStr}</strong>?
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSubmitting}>Cancelar</AlertDialogCancel>
          <AlertDialogAction 
            onClick={onConfirm} 
            disabled={isSubmitting}
            className="gap-2"
          >
            {isSubmitting ? 'Enviando...' : 'Confirmar Envio'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
