import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useGravarValidadePadrao, useValidadePadrao } from '@/hooks/useEstadoDoOrcamento';

const MINIMO = 1;
const MAXIMO = 365;

/** Validade padrão do orçamento enviado sem data (US-0058): 15 dias, até o admin mudar. */
export function ValidadeDoOrcamentoForm() {
  const { data: dias, isLoading } = useValidadePadrao();
  const gravar = useGravarValidadePadrao();
  const [texto, setTexto] = useState('');
  useEffect(() => {
    if (dias != null) setTexto(String(dias));
  }, [dias]);
  const valor = Number(texto);
  const valido = Number.isInteger(valor) && valor >= MINIMO && valor <= MAXIMO;
  const salvar = (e: React.FormEvent) => {
    e.preventDefault();
    if (valido) gravar.mutate(valor);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
          Validade do orçamento
        </CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={salvar} className="grid max-w-xl gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="validade-padrao">Dias depois do envio</Label>
            <Input
              id="validade-padrao"
              type="number"
              min={MINIMO}
              max={MAXIMO}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              disabled={isLoading}
              className="w-[140px]"
            />
          </div>
          <div>
            <Button type="submit" disabled={!valido || gravar.isPending || isLoading}>Salvar</Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
