import { FormProvider } from 'react-hook-form';
import { AppLayout } from '@/components/layout/AppLayout';
import { Skeleton } from '@/components/ui/skeleton';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { TimesheetReminderSettings } from '@/components/admin/TimesheetReminderSettings';
import { TabelaDeAvisos } from '@/components/configuracoes/alertas/TabelaDeAvisos';
import { CartaoDeRenovacao } from '@/components/configuracoes/alertas/CartaoDeRenovacao';
import { useFormularioDeAlertas } from '@/hooks/useFormularioDeAlertas';

/**
 * Configurações › Alertas (US-0073): os avisos automáticos do Pulse num lugar só, cada um com
 * ligado, horário no fuso da empresa e quem recebe, e o prazo da renovação por linha e serviço
 * (US-0098). O timesheet, os avisos e o prazo salvam juntos.
 */
export default function ConfiguracoesAlertas() {
  const { form, salvar, descartar, salvando, carregando, erro, perfis, fuso } = useFormularioDeAlertas();

  if (carregando) {
    return (
      <AppLayout title="Alertas">
        <div className="grid gap-4">
          <Skeleton className="h-48 rounded-lg" />
          <Skeleton className="h-96 rounded-lg" />
          <Skeleton className="h-48 rounded-lg" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Alertas">
      <FormProvider {...form}>
        <BarraDeSalvar sujo={form.formState.isDirty} salvando={salvando} bloqueado={erro} onSalvar={salvar} onDescartar={descartar} />
        <div className="grid gap-4">
          <TimesheetReminderSettings fuso={fuso} />
          <TabelaDeAvisos todosOsPerfis={perfis} fuso={fuso} />
          <CartaoDeRenovacao />
        </div>
      </FormProvider>
    </AppLayout>
  );
}
