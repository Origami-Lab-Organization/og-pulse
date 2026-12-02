import { useFormContext, useWatch } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { PilulaNeutra } from '@/components/configuracoes/alertas/PilulaNeutra';
import { QuemRecebe } from '@/components/configuracoes/alertas/QuemRecebe';
import { definicaoDoAviso } from '@/lib/configuracoes/alertas';
import { cn } from '@/lib/utils';
import { AreaDoAlerta, type FormularioDeAlertas, type LinhaDoAvisoProps, type TabelaDeAvisosProps } from '@/types/alertas';

/** Avisos automáticos da conta (US-0073): horário no fuso da empresa, quem recebe e ligado. */

function LinhaDoAviso(props: LinhaDoAvisoProps) {
  const { indice, todosOsPerfis } = props;
  const { control, setValue } = useFormContext<FormularioDeAlertas>();
  const alerta = useWatch({ control, name: `avisos.${indice}` });
  const definicao = definicaoDoAviso(alerta.aviso);
  const mudar = { shouldDirty: true };
  return (
    <TableRow>
      <TableCell className={cn('font-medium', !alerta.ligado && 'text-muted-foreground')}>
        {definicao.nome}
        <span className="block text-xs font-normal text-muted-foreground">{definicao.quando}</span>
      </TableCell>
      <TableCell className={cn(!alerta.ligado && 'text-muted-foreground')}>{definicao.area}</TableCell>
      <TableCell>
        {alerta.horario === null ? (
          <PilulaNeutra>Consulta diária</PilulaNeutra>
        ) : (
          <Input
            type="time"
            className="h-[34px] w-[100px] font-mono text-[13px]"
            value={alerta.horario}
            disabled={!alerta.ligado}
            aria-label={`Horário de ${definicao.nome}`}
            onChange={(e) => setValue(`avisos.${indice}.horario`, e.target.value, mudar)}
          />
        )}
      </TableCell>
      <TableCell>
        <QuemRecebe
          definicao={definicao}
          responsavel={alerta.responsavel}
          perfis={alerta.perfis}
          todosOsPerfis={todosOsPerfis}
          disabled={!alerta.ligado}
          onResponsavel={(v) => setValue(`avisos.${indice}.responsavel`, v, mudar)}
          onPerfis={(v) => setValue(`avisos.${indice}.perfis`, v, mudar)}
        />
      </TableCell>
      <TableCell className="text-right">
        <Switch
          checked={alerta.ligado}
          onCheckedChange={(v) => setValue(`avisos.${indice}.ligado`, v, mudar)}
          aria-label={`${definicao.nome} ligado`}
        />
      </TableCell>
    </TableRow>
  );
}

export function TabelaDeAvisos(props: TabelaDeAvisosProps) {
  const { todosOsPerfis, fuso } = props;
  const { control } = useFormContext<FormularioDeAlertas>();
  const avisos = useWatch({ control, name: 'avisos' });
  return (
    <CartaoDeConfiguracao titulo="Avisos automáticos" extra={<PilulaNeutra>{fuso}</PilulaNeutra>} semRecuo>
      <div className="overflow-x-auto">
        <Table className="min-w-[860px]">
          <TableHeader>
            <TableRow>
              <TableHead>Aviso</TableHead>
              <TableHead className="w-[120px]">Área</TableHead>
              <TableHead className="w-[130px]">Horário</TableHead>
              <TableHead>Quem recebe</TableHead>
              <TableHead className="w-[70px] text-right">Ligado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {avisos.map((a, i) => (
              <LinhaDoAviso key={a.aviso} indice={i} todosOsPerfis={todosOsPerfis} />
            ))}
            <TableRow>
              <TableCell className="font-medium">Lembretes do Meu Kanban</TableCell>
              <TableCell>{AreaDoAlerta.MEU_KANBAN}</TableCell>
              <TableCell>
                <PilulaNeutra>Cada pessoa</PilulaNeutra>
              </TableCell>
              <TableCell>
                <span className="inline-flex h-[26px] items-center rounded-full bg-accent-subtle px-2.5 text-xs font-medium text-primary-deep">
                  Dono do card
                </span>
              </TableCell>
              <TableCell className="text-right">
                <span className="rounded-full bg-success-subtle px-2.5 py-0.5 text-xs font-semibold text-success-emphasis">Sempre</span>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </CartaoDeConfiguracao>
  );
}
