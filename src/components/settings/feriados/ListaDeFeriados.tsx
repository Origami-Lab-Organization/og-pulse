import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarClock, Pencil, Trash2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAjustarFeriadoNacional } from '@/hooks/useHolidays';
import { HOLIDAY_TYPE_LABELS, type AcoesDoNacionalProps, type LinhaDoFeriadoProps } from '@/types/holiday';
import type { ListaDeFeriadosProps } from '@/types/feriadosCalendario';
import { cn } from '@/lib/utils';
import { dataOriginalSeMovido } from '@/lib/configuracoes/feriadosNacionais';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';

function TipoDoFeriado(props: Pick<LinhaDoFeriadoProps, 'feriado'>) {
  const { feriado } = props;
  if (!feriado.feriado_nacional) return <Badge variant="secondary">{HOLIDAY_TYPE_LABELS[feriado.holiday_type]}</Badge>;
  if (!feriado.is_active) return <Badge variant="outline" className="text-muted-foreground">Desligado</Badge>;
  return <Badge className="border-transparent bg-success-subtle text-success-emphasis hover:bg-success-subtle">Nacional</Badge>;
}

function DataOriginal(props: Pick<LinhaDoFeriadoProps, 'feriado'>) {
  const { feriado } = props;
  const era = dataOriginalSeMovido(feriado.feriado_nacional, feriado.reference_year, feriado.specific_date);
  if (!era) return null;
  return <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">era {era}</span>;
}

function AcoesDoNacional(props: AcoesDoNacionalProps) {
  const { feriado, onMudarData } = props;
  const ajustar = useAjustarFeriadoNacional();
  return (
    <div className="flex items-center justify-end gap-2">
      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onMudarData(feriado)} aria-label={`Mudar a data de ${feriado.name}`}>
        <CalendarClock className="h-4 w-4" />
      </Button>
      <Switch
        checked={feriado.is_active}
        disabled={ajustar.isPending}
        onCheckedChange={(ligado) => ajustar.mutate({ id: feriado.id, mudanca: { is_active: ligado } })}
        aria-label={`${feriado.name} ligado`}
      />
    </div>
  );
}

function AcoesDoAvulso(props: LinhaDoFeriadoProps) {
  const { feriado, onEditar, onRemover } = props;
  return (
    <div className="flex justify-end gap-1">
      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onEditar(feriado)} aria-label={`Editar ${feriado.name}`}>
        <Pencil className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onRemover(feriado)} aria-label={`Remover ${feriado.name}`}>
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
    </div>
  );
}

function Carregando() {
  return (
    <div className="space-y-2 p-4">
      {[1, 2, 3, 4, 5].map((i) => (
        <Skeleton key={i} className="h-10 w-full" />
      ))}
    </div>
  );
}

/** A visão Lista de Feriados e folgas (US-0069, US-0066): a tabela do ano, como era antes do calendário. */
export function ListaDeFeriados(props: ListaDeFeriadosProps) {
  const { ano, linhas, carregando, onMudarData, onEditar, onRemover } = props;
  return (
    <CartaoDeConfiguracao
      titulo={`Calendário de ${ano}`}
      extra={<span className="font-mono text-xs text-muted-foreground">{linhas.length}</span>}
      semRecuo
    >
      {carregando ? (
        <Carregando />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Data</TableHead>
              <TableHead className="w-20">Dia</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead className="w-32">Tipo</TableHead>
              <TableHead className="w-28" aria-label="Ações" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhas.length === 0 && <LinhaVazia colunas={5} texto={`Nenhum feriado em ${ano}`} />}
            {linhas.map(({ feriado, data }) => (
              <TableRow key={feriado.id} className={cn(!feriado.is_active && 'text-muted-foreground')}>
                <TableCell className="font-mono tabular-nums">{format(data, 'dd/MM')}</TableCell>
                <TableCell className="text-muted-foreground">{format(data, 'EEE', { locale: ptBR })}</TableCell>
                <TableCell>
                  <span className={cn('font-medium', !feriado.is_active && 'line-through')}>{feriado.name}</span>
                  <DataOriginal feriado={feriado} />
                </TableCell>
                <TableCell>
                  <TipoDoFeriado feriado={feriado} />
                </TableCell>
                <TableCell className="text-right">
                  {feriado.feriado_nacional ? (
                    <AcoesDoNacional feriado={feriado} onMudarData={onMudarData} />
                  ) : (
                    <AcoesDoAvulso feriado={feriado} onEditar={onEditar} onRemover={onRemover} />
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </CartaoDeConfiguracao>
  );
}
