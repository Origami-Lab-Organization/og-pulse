import { AppLayout } from '@/components/layout/AppLayout';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { TimesheetReminderSettings } from '@/components/admin/TimesheetReminderSettings';
import { OUTROS_ALERTAS } from '@/lib/configuracoes/alertas';

/**
 * Configurações › Alertas (releitura de 01/12/2026, pedido do Victor): os avisos automáticos do
 * Pulse num lugar só. Os de timesheet se configuram aqui; os outros aparecem com quando saem e para
 * quem, sempre ligados, até ganharem configuração própria.
 */
export default function ConfiguracoesAlertas() {
  return (
    <AppLayout title="Alertas">
      <div className="grid gap-6">
        <section aria-labelledby="alertas-timesheet" className="grid gap-3">
          <h2 id="alertas-timesheet" className="text-sm font-semibold">
            Timesheet
          </h2>
          <TimesheetReminderSettings />
        </section>
        <CartaoDeConfiguracao
          titulo="Outros alertas"
          extra={<span className="font-mono text-xs text-muted-foreground">{OUTROS_ALERTAS.length}</span>}
          semRecuo
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-40">Área</TableHead>
                <TableHead>Alerta</TableHead>
                <TableHead className="w-56">Quando</TableHead>
                <TableHead className="w-64">Para quem</TableHead>
                <TableHead className="w-32" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {OUTROS_ALERTAS.map((a) => (
                <TableRow key={a.nome}>
                  <TableCell className="text-muted-foreground">{a.area}</TableCell>
                  <TableCell className="font-medium">{a.nome}</TableCell>
                  <TableCell className="font-mono text-[13px]">{a.quando}</TableCell>
                  <TableCell>{a.paraQuem}</TableCell>
                  <TableCell className="text-right">
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">Sempre ligado</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CartaoDeConfiguracao>
      </div>
    </AppLayout>
  );
}
