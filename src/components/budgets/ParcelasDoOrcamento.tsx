import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ESCOPO_FIXO, MAXIMO_DE_PARCELAS, textoDasParcelas } from '@/lib/budget/parcelas';
import { formatCurrency } from '@/lib/formatters';
import type { PropsDasParcelas } from '@/types/estadoDoOrcamento';

/**
 * Escopo fixo (US-0059): o valor final dividido pelo número de parcelas que o comercial informa. Sem
 * datas: elas entram no Ganho. Fora do escopo fixo, não aparece.
 */
export function ParcelasDoOrcamento(props: PropsDasParcelas) {
  const { formulario, parcelas, total, mudar } = props;
  if (formulario !== ESCOPO_FIXO) return null;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="orcamento-parcelas">Parcelas</Label>
        <Input
          id="orcamento-parcelas"
          type="number"
          min={1}
          max={MAXIMO_DE_PARCELAS}
          value={parcelas}
          onChange={(e) => mudar({ parcelas: e.target.value })}
          className="w-24 text-right"
        />
      </div>
      <span className="text-sm tabular-nums text-muted-foreground">
        {textoDasParcelas(total, Number(parcelas), formatCurrency) ?? '—'}
      </span>
    </div>
  );
}

/** Na página do orçamento: "Parcelas · 6 × R$ 20.000,00", só no escopo fixo com parcelas. */
export function ParcelasNoDetalhe(props: { formulario: string | null; parcelas: number | null; total: number }) {
  const { formulario, parcelas, total } = props;
  const texto = formulario === ESCOPO_FIXO && parcelas ? textoDasParcelas(total, parcelas, formatCurrency) : null;
  if (!texto) return null;
  return (
    <div className="flex justify-between text-sm">
      <span className="text-muted-foreground">Parcelas</span>
      <span className="tabular-nums">{texto}</span>
    </div>
  );
}
