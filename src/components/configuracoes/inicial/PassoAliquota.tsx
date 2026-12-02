import { useState } from 'react';
import { DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RodapeDoPasso } from '@/components/configuracoes/inicial/RodapeDoPasso';
import { useDefinirAliquota } from '@/hooks/useImpostos';
import { mesPorExtenso } from '@/lib/configuracoes/configuracaoInicial';
import { numeroDoTexto } from '@/lib/financeiro/impostos';
import type { PassoInicialProps } from '@/types/configuracaoInicial';

/** Passo 2, Alíquota do mês: a primeira alíquota efetiva do Simples, como na tela Impostos (US-0067). */
export function PassoAliquota(props: PassoInicialProps) {
  const { onConcluir, onVoltar, onPular } = props;
  const definir = useDefinirAliquota();
  const [texto, setTexto] = useState('');
  const aliquota = numeroDoTexto(texto);
  const valida = aliquota !== null && aliquota > 0 && aliquota < 100;
  return (
    <>
      <DialogTitle className="text-xl">Alíquota de impostos</DialogTitle>
      <div className="flex items-center gap-3 rounded-lg bg-muted px-3.5 py-3 text-sm">
        <span className="flex-1 text-muted-foreground">Regime tributário</span>
        <span className="font-semibold">Simples Nacional</span>
      </div>
      <div className="grid max-w-[260px] gap-1.5">
        <Label htmlFor="inicial-aliquota" className="text-xs text-muted-foreground">
          Alíquota efetiva de {mesPorExtenso()}
        </Label>
        <div className="relative">
          <Input
            id="inicial-aliquota"
            inputMode="decimal"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="h-12 pr-9 text-right font-mono text-xl"
            aria-required
            autoFocus
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-base text-muted-foreground">%</span>
        </div>
      </div>
      <RodapeDoPasso
        onVoltar={onVoltar}
        onPular={onPular}
        onConfirmar={() => aliquota !== null && definir.mutate(aliquota, { onSuccess: onConcluir })}
        confirmar="Confirmar"
        podeConfirmar={valida}
        confirmando={definir.isPending}
      />
    </>
  );
}
