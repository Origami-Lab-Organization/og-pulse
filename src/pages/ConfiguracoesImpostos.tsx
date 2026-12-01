import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AppLayout } from '@/components/layout/AppLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { AliquotaDialog } from '@/components/financeiro/AliquotaDialog';
import { CartaoDaAliquota } from '@/components/financeiro/CartaoDaAliquota';
import { CurvaDaAliquota } from '@/components/financeiro/CurvaDaAliquota';
import { GuiasDoDas } from '@/components/financeiro/GuiasDoDas';
import { useAuth } from '@/contexts/AuthContext';
import { useAliquotaVigente, useDefinirAliquota } from '@/hooks/useImpostos';
import { numeroDoTexto } from '@/lib/financeiro/impostos';
import type { CartaoDaAliquotaProps, PrimeiraAliquotaProps } from '@/types/impostos';

/**
 * Configurações › Tributação › Impostos (US-0072). Conta nova: a primeira alíquota é item
 * obrigatório da Visão geral, e a tela pede só ela. Depois: a alíquota em uso, a curva da alíquota
 * e do valor do DAS mês a mês, e os meses lançados (o lançamento é em Financeiro › Impostos).
 */

function PrimeiraAliquota({ podeEditar }: PrimeiraAliquotaProps) {
  const definir = useDefinirAliquota();
  const [texto, setTexto] = useState('');
  const aliquota = numeroDoTexto(texto);
  const valida = aliquota !== null && aliquota > 0 && aliquota < 100;
  return (
    <CartaoDeConfiguracao titulo="Alíquota de impostos" className="max-w-md">
      <form
        className="flex items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (valida) definir.mutate(aliquota);
        }}
      >
        <div className="grid flex-1 gap-1.5">
          <Label htmlFor="primeira-aliquota" className="text-xs text-muted-foreground">
            Alíquota efetiva do mês
          </Label>
          <div className="relative">
            <Input
              id="primeira-aliquota"
              inputMode="decimal"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              disabled={!podeEditar}
              className="pr-8 text-right font-mono text-lg"
              aria-required
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">%</span>
          </div>
        </div>
        <Button type="submit" disabled={!podeEditar || !valida || definir.isPending}>
          {definir.isPending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
          Salvar
        </Button>
      </form>
    </CartaoDeConfiguracao>
  );
}

function ConteudoDosImpostos({ podeEditar, onEditar }: CartaoDaAliquotaProps) {
  const { data: vigente, isLoading } = useAliquotaVigente();
  if (isLoading) return <Skeleton className="h-40 w-full max-w-md" />;
  if ((vigente?.aliquota ?? 0) <= 0) return <PrimeiraAliquota podeEditar={podeEditar} />;
  return (
    <div className="grid gap-4">
      <div className="grid items-stretch gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <CartaoDaAliquota podeEditar={podeEditar} onEditar={onEditar} />
        <CurvaDaAliquota />
      </div>
      <GuiasDoDas podeEditar={false} onEditar={() => undefined} />
    </div>
  );
}

export default function ConfiguracoesImpostos() {
  const { can } = useAuth();
  const podeEditar = can('configuracao:editar') || can('financeiro:editar');
  const { data: vigente } = useAliquotaVigente();
  const [editando, setEditando] = useState(false);

  return (
    <AppLayout title="Impostos">
      <ConteudoDosImpostos podeEditar={podeEditar} onEditar={() => setEditando(true)} />
      <AliquotaDialog open={editando} onOpenChange={setEditando} atual={vigente?.aliquota ?? null} />
    </AppLayout>
  );
}
