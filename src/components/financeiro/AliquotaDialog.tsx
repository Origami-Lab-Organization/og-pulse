import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useDefinirAliquota } from '@/hooks/useImpostos';
import { numeroDoTexto } from '@/lib/financeiro/impostos';
import type { AliquotaDialogProps } from '@/types/impostos';

/** Informar a alíquota do mês à mão: vale nos orçamentos a partir de hoje (US-0072). */
export function AliquotaDialog(props: AliquotaDialogProps) {
  const { open, onOpenChange, atual } = props;
  const definir = useDefinirAliquota();
  const [texto, setTexto] = useState('');

  useEffect(() => {
    if (open) setTexto(atual === null ? '' : atual.toLocaleString('pt-BR', { maximumFractionDigits: 4 }));
  }, [open, atual]);

  const aliquota = numeroDoTexto(texto);
  const valida = aliquota !== null && aliquota >= 0 && aliquota < 100 && aliquota !== atual;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[380px]">
        <DialogHeader>
          <DialogTitle>Alíquota nos orçamentos</DialogTitle>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="aliquota-orcamentos" className="text-xs text-muted-foreground">
            Alíquota efetiva do mês
          </Label>
          <div className="relative">
            <Input
              id="aliquota-orcamentos"
              inputMode="decimal"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              className="pr-8 text-right font-mono text-lg"
              autoFocus
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">%</span>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={definir.isPending}>
            Cancelar
          </Button>
          <Button
            disabled={!valida || definir.isPending}
            onClick={() => aliquota !== null && definir.mutate(aliquota, { onSuccess: () => onOpenChange(false) })}
          >
            {definir.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
