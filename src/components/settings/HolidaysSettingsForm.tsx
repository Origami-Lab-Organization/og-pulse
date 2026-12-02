import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useHolidays } from '@/hooks/useHolidays';
import { Holiday, HOLIDAY_TYPE_LABELS } from '@/types/holiday';
import { HolidayFormDialog } from './HolidayFormDialog';
import { DeleteHolidayDialog } from './DeleteHolidayDialog';
import { BotaoNovo } from '@/components/configuracoes/BotaoNovo';
import { CartaoDeConfiguracao, LinhaVazia } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';
import { AcoesDaPagina } from '@/components/layout/AcoesDaPagina';
import { anosDoCalendario, feriadosDoAno } from '@/lib/configuracoes/feriadosDoAno';

/**
 * Feriados e folgas (US-0069): o calendário de um ano por vez, como o admin pensa nele. Fixo
 * aparece em todo ano; móvel e pontual, só no ano da data.
 */
export function HolidaysSettingsForm() {
  const { data: holidays, isLoading } = useHolidays();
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
      <AcoesDaPagina>
        <ControleSegmentado
          valor={String(ano)}
          opcoes={anos.map((a) => ({ valor: String(a), rotulo: String(a) }))}
          onChange={(v) => setAno(Number(v))}
          rotuloAcessivel="Ano"
        />
      </AcoesDaPagina>
      <BotaoNovo rotulo="Feriado ou folga" onClick={novo} />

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
                <TableHead className="w-24" aria-label="Ações" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhas.length === 0 && <LinhaVazia colunas={5} texto={`Nenhum feriado em ${ano}`} />}
              {linhas.map(({ feriado, data }) => (
                <TableRow key={feriado.id}>
                  <TableCell className="font-mono tabular-nums">{format(data, 'dd/MM')}</TableCell>
                  <TableCell className="text-muted-foreground">{format(data, 'EEE', { locale: ptBR })}</TableCell>
                  <TableCell className="font-medium">{feriado.name}</TableCell>
                  <TableCell>
                    <Badge variant="secondary">{HOLIDAY_TYPE_LABELS[feriado.holiday_type]}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => editar(feriado)} aria-label={`Editar ${feriado.name}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => remover(feriado)} aria-label={`Remover ${feriado.name}`}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CartaoDeConfiguracao>

      <HolidayFormDialog open={formDialogOpen} onOpenChange={setFormDialogOpen} holiday={selectedHoliday} />
      <DeleteHolidayDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen} holiday={selectedHoliday} />
    </>
  );
}
