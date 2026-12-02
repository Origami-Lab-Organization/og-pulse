import { useFormContext, useWatch } from 'react-hook-form';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { PilulaNeutra } from '@/components/configuracoes/alertas/PilulaNeutra';
import { cn } from '@/lib/utils';
import type {
  CampoDeToleranciaProps,
  CartaoDeTimesheetProps,
  DiaHoraLigadoProps,
  FormularioDeAlertas,
  LinhaDoTimesheetProps,
} from '@/types/alertas';

/**
 * Timesheet em Configurações › Alertas (US-0066, US-0073). O horário é o do fuso da empresa. A
 * partir do dia e hora do lembrete, a pessoa é lembrada a cada dia útil às 9h e nessa hora até
 * enviar a semana; o alerta ao gestor sai no dia e hora escolhidos e traz também quem enviou a
 * semana fora do esperado, além da tolerância (US-0071).
 */

const DIAS = [
  { valor: '1', rotulo: 'Seg' },
  { valor: '2', rotulo: 'Ter' },
  { valor: '3', rotulo: 'Qua' },
  { valor: '4', rotulo: 'Qui' },
  { valor: '5', rotulo: 'Sex' },
];

export function LinhaDoTimesheet(props: LinhaDoTimesheetProps) {
  const { rotulo, desligado, destaque, children } = props;
  return (
    <div
      className={cn(
        'flex min-h-[56px] flex-wrap items-center gap-x-4 gap-y-3 border-t px-5 py-2 text-sm first:border-t-0',
        destaque && 'bg-accent-subtle/40',
      )}
    >
      <span className={cn('flex-[1_1_220px] text-muted-foreground', desligado && 'opacity-60')}>{rotulo}</span>
      {children}
    </div>
  );
}

function DiaHoraLigado(props: DiaHoraLigadoProps) {
  const { prefixo, rotulo } = props;
  const { control, setValue, register } = useFormContext<FormularioDeAlertas>();
  const ligado = useWatch({ control, name: `timesheet.${prefixo}_enabled` });
  const dia = useWatch({ control, name: `timesheet.${prefixo}_day` });
  const mudar = { shouldDirty: true };
  return (
    <LinhaDoTimesheet rotulo={rotulo} desligado={!ligado}>
      <ControleSegmentado
        valor={String(dia)}
        opcoes={DIAS}
        onChange={(v) => setValue(`timesheet.${prefixo}_day`, Number(v), mudar)}
        rotuloAcessivel={`Dia: ${rotulo}`}
        disabled={!ligado}
      />
      <Input
        type="time"
        className="h-[34px] w-[100px] font-mono text-[13px]"
        aria-label={`Horário: ${rotulo}`}
        disabled={!ligado}
        {...register(`timesheet.${prefixo}_time`)}
      />
      <Switch
        checked={ligado}
        onCheckedChange={(v) => setValue(`timesheet.${prefixo}_enabled`, v, mudar)}
        aria-label={`${rotulo} ligado`}
      />
    </LinhaDoTimesheet>
  );
}

function CampoDeTolerancia(props: CampoDeToleranciaProps) {
  const { nome, rotulo, disabled } = props;
  const { control, setValue } = useFormContext<FormularioDeAlertas>();
  const valor = useWatch({ control, name: `timesheet.${nome}` });
  return (
    <label className="inline-flex items-center gap-2 text-[13px] text-muted-foreground">
      {rotulo}
      <span className="relative w-[84px]">
        <Input
          type="number"
          min={0}
          step={0.5}
          inputMode="decimal"
          className="h-[34px] pr-6 text-right font-mono text-[13px]"
          aria-label={`Tolerância ${rotulo.toLowerCase()}, em horas`}
          disabled={disabled}
          value={valor}
          onChange={(e) => setValue(`timesheet.${nome}`, Math.max(0, Number(e.target.value) || 0), { shouldDirty: true })}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[13px]">h</span>
      </span>
    </label>
  );
}

function ForaDoEsperado() {
  const { control, setValue } = useFormContext<FormularioDeAlertas>();
  const ligado = useWatch({ control, name: 'timesheet.fora_do_esperado_enabled' });
  return (
    <LinhaDoTimesheet rotulo="Semana enviada fora do esperado" desligado={!ligado} destaque>
      <CampoDeTolerancia nome="tolerancia_abaixo_horas" rotulo="Abaixo de" disabled={!ligado} />
      <CampoDeTolerancia nome="tolerancia_acima_horas" rotulo="Acima de" disabled={!ligado} />
      <Switch
        checked={ligado}
        onCheckedChange={(v) => setValue('timesheet.fora_do_esperado_enabled', v, { shouldDirty: true })}
        aria-label="Alerta de semana fora do esperado ligado"
      />
    </LinhaDoTimesheet>
  );
}

export function TimesheetReminderSettings(props: CartaoDeTimesheetProps) {
  const { fuso } = props;
  const { control } = useFormContext<FormularioDeAlertas>();
  const lembreteLigado = useWatch({ control, name: 'timesheet.employee_reminder_enabled' });
  const horaDoLembrete = useWatch({ control, name: 'timesheet.employee_reminder_time' });
  return (
    <CartaoDeConfiguracao titulo="Timesheet" extra={<PilulaNeutra>{fuso}</PilulaNeutra>} semRecuo comAcoesDaPagina>
      <DiaHoraLigado prefixo="employee_reminder" rotulo="Lembrete para o time" />
      <LinhaDoTimesheet rotulo="Até enviar a semana" desligado={!lembreteLigado}>
        <span className="font-medium">
          todo dia útil às <span className="font-mono">09:00</span> e <span className="font-mono">{horaDoLembrete}</span>
        </span>
      </LinhaDoTimesheet>
      <DiaHoraLigado prefixo="manager_alert" rotulo="Alerta ao gestor do projeto" />
      <ForaDoEsperado />
    </CartaoDeConfiguracao>
  );
}
