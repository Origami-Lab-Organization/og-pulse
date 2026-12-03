import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { dataDaqui } from '@/lib/budget/estadoDoOrcamento';
import type { PropsDaJanelaDeValidade } from '@/types/estadoDoOrcamento';

/** Enviar ou prorrogar (US-0058): a validade do orçamento, a partir de hoje. */
export function JanelaDeValidade(props: PropsDaJanelaDeValidade) {
  const { aberto, titulo, inicial, pendente, onFechar, onConfirmar } = props;
  const [validade, setValidade] = useState(inicial);
  useEffect(() => {
    if (aberto) setValidade(inicial);
  }, [aberto, inicial]);
  const hoje = dataDaqui(0);
  return (
    <Dialog open={aberto} onOpenChange={(a) => !a && onFechar()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="validade-do-orcamento">Validade</Label>
          <Input id="validade-do-orcamento" type="date" min={hoje} value={validade} onChange={(e) => setValidade(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>Cancelar</Button>
          <Button disabled={pendente || !validade || validade < hoje} onClick={() => onConfirmar(validade)}>Confirmar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
