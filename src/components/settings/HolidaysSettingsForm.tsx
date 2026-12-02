import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarClock, Pencil, Trash2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAjustarFeriadoNacional, useFeriadosDaConfiguracao } from '@/hooks/useHolidays';
import { Holiday, HOLIDAY_TYPE_LABELS, type AcoesDoNacionalProps, type LinhaDoFeriadoProps } from '@/types/holiday';
import { MudarDataDoFeriadoDialog } from './MudarDataDoFeriadoDialog';
import { cn } from '@/lib/utils';
import { dataOriginalSeMovido } from '@/lib/configuracoes/feriadosNacionais';
import { HolidayFormDialog } from './HolidayFormDialog';
import { DeleteHolidayDialog } from './DeleteHolidayDialog';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { BarraDaLista } from '@/components/layout/BarraDaLista';
import { anosDoCalendario, feriadosDoAno } from '@/lib/configuracoes/feriadosDoAno';

function TipoDoFeriado({ feriado }: Pick<LinhaDoFeriadoProps, 'feriado'>) {
  if (!feriado.feriado_nacional) return <Badge variant="secondary">{HOLIDAY_TYPE_LABELS[feriado.holiday_type]}</Badge>;
  if (!feriado.is_active) return <Badge variant="outline" className="text-muted-foreground">Desligado</Badge>;
  return <Badge className="border-transparent bg-success-subtle text-success-emphasis hover:bg-success-subtle">Nacional</Badge>;
}

function DataOriginal({ feriado }: Pick<LinhaDoFeriadoProps, 'feriado'>) {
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

/**
 * Feriados e folgas (US-0069, US-0066): o calendário de um ano por vez. Os nacionais entram sozinhos
 * todo ano; o admin muda a data (o combinado com a equipe) ou desliga, mas não apaga. Feriados da
 * cidade e folgas são livres. Fixo aparece em todo ano; móvel e pontual, só no ano da data.
 */
export function HolidaysSettingsForm() {
  const { data: holidays, isLoading } = useFeriadosDaConfiguracao();
  const [mudandoData, setMudandoData] = useState<Holiday | null>(null);
  const anos = useMemo(() => anosDoCalendario(new Date()), []);
  const [ano, setAno] = useState(anos[0]);
  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedHoliday, setSelectedHoliday] = useState<Holiday | null>(null);

  const linhas = useMemo(() => feriadosDoAno(holidays ?? [], ano), [holidays, ano]);

  const editar = (holiday: Holiday) => {
    setSelectedHoliday(holiday);
    setFormDialogOpen(true);
  };
  const remover = (holiday: Holiday) => {
    setSelectedHoliday(holiday);
    setDeleteDialogOpen(true);
  };
  const novo = () => {
    setSelectedHoliday(null);
    setFormDialogOpen(true);
  };

  return (
    <>
      <BotaoNovo rotulo="Feriado ou folga" onClick={novo} />
      <BarraDaLista className="mb-3" comAcoesDaPagina>
        <ControleSegmentado
          valor={String(ano)}
          opcoes={anos.map((a) => ({ valor: String(a), rotulo: String(a) }))}
          onChange={(v) => setAno(Number(v))}
          rotuloAcessivel="Ano"
          naBarraDaLista
        />
      </BarraDaLista>

      <CartaoDeConfiguracao
        titulo={`Calendário de ${ano}`}
        extra={<span className="font-mono text-xs text-muted-foreground">{linhas.length}</span>}
        semRecuo
      >
        {isLoading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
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
                      <AcoesDoNacional feriado={feriado} onMudarData={setMudandoData} />
                    ) : (
                      <AcoesDoAvulso feriado={feriado} onEditar={editar} onRemover={remover} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CartaoDeConfiguracao>

      <HolidayFormDialog open={formDialogOpen} onOpenChange={setFormDialogOpen} holiday={selectedHoliday} />
      <DeleteHolidayDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} holiday={selectedHoliday} />
      <MudarDataDoFeriadoDialog feriado={mudandoData} onOpenChange={(aberto) => !aberto && setMudandoData(null)} />
    </>
  );
}
