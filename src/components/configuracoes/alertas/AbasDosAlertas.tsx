import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { EncaixeDasAcoes } from '@/components/layout/AcoesDaPagina';
import { TimesheetReminderSettings } from '@/components/admin/TimesheetReminderSettings';
import { CartaoDeRenovacao } from '@/components/configuracoes/alertas/CartaoDeRenovacao';
import { PilulaNeutra } from '@/components/configuracoes/alertas/PilulaNeutra';
import { TabelaDeAvisos } from '@/components/configuracoes/alertas/TabelaDeAvisos';
import { ABAS_DOS_ALERTAS } from '@/lib/configuracoes/alertas';
import { AbaDosAlertas, type AbasDosAlertasProps } from '@/types/alertas';

/** O sublinhado das abas de linha própria (o mesmo de Perfis de acesso e de Atividades internas). */
const ABA =
  '-mb-px rounded-none border-b-2 border-transparent bg-transparent px-3 py-2.5 font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none';

/**
 * Alertas em três abas (Victor, 05/12/2026), como Perfis de acesso e Atividades internas: Timesheet,
 * Avisos automáticos e Prazo da renovação. A linha das abas leva, à direita, o fuso dos horários e
 * o Salvar. Cada aba é um cartão sem título: a aba já diz o que é. O formulário é um só e mora na
 * página; com alteração não salva as outras abas travam, para o Salvar valer só para o que está na tela.
 */
export function AbasDosAlertas(props: AbasDosAlertasProps) {
  const { aba, travadas, fuso, perfis, onAba } = props;
  return (
    <Tabs value={aba} onValueChange={(v) => onAba(v as AbaDosAlertas)}>
      <div className="flex flex-wrap items-end gap-x-2 border-b">
        <TabsList aria-label="Alertas" className="flex h-auto flex-wrap justify-start gap-1 rounded-none bg-transparent p-0">
          {ABAS_DOS_ALERTAS.map((a) => (
            <TabsTrigger key={a.valor} value={a.valor} disabled={travadas && a.valor !== aba} className={ABA}>
              {a.rotulo}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2 py-1.5">
          {aba !== AbaDosAlertas.RENOVACAO && <PilulaNeutra>{fuso}</PilulaNeutra>}
          <EncaixeDasAcoes />
        </div>
      </div>
      <TabsContent value={AbaDosAlertas.TIMESHEET} className="mt-4">
        <TimesheetReminderSettings />
      </TabsContent>
      <TabsContent value={AbaDosAlertas.AVISOS} className="mt-4">
        <TabelaDeAvisos todosOsPerfis={perfis} />
      </TabsContent>
      <TabsContent value={AbaDosAlertas.RENOVACAO} className="mt-4">
        <CartaoDeRenovacao />
      </TabsContent>
    </Tabs>
  );
}
