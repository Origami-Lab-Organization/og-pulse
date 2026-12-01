import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAjustarFeriadoNacional } from '@/hooks/useHolidays';
import type { MudarDataDoFeriadoDialogProps } from '@/types/holiday';

/** Mudar a data de um feriado nacional dentro do ano dele (US-0066): o combinado com a equipe. */
export function MudarDataDoFeriadoDialog(props: MudarDataDoFeriadoDialogProps) {
  const { feriado, onOpenChange } = props;
  const ajustar = useAjustarFeriadoNacional();
  const [data, setData] = useState('');
  const ano = feriado?.reference_year ?? new Date().getFullYear();

  useEffect(() => {
    setData(feriado?.specific_date ?? '');
  }, [feriado]);

  const valida = data.startsWith(`${ano}-`) && data !== feriado?.specific_date;

  return (
    <Dialog open={!!feriado} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>{feriado?.name}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="feriado-nova-data" className="text-xs text-muted-foreground">
            Data em {ano}
          </Label>
          <Input
            id="feriado-nova-data"
            type="date"
            min={`${ano}-01-01`}
            max={`${ano}-12-31`}
            value={data}
            onChange={(e) => setData(e.target.value)}
            className="font-mono"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={ajustar.isPending}>
            Cancelar
          </Button>
          <Button
            disabled={!valida || ajustar.isPending}
            onClick={() => feriado && ajustar.mutate({ id: feriado.id, mudanca: { specific_date: data } }, { onSuccess: () => onOpenChange(false) })}
          >
            {ajustar.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
