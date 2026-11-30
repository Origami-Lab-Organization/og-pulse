import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useChanceDoServico } from '@/hooks/useDadosComerciaisDoOrcamento';
import { formatCurrency } from '@/lib/formatters';
import { margemDoConjunto, percentualAdicionalGravado, ponderarPercentual } from '@/lib/budget/percentual';
import { cn } from '@/lib/utils';
import type { PropsDaReceitaPonderada, PropsDoPercentualAdicional, PropsDoPercentualNoDetalhe } from '@/types/percentualDoOrcamento';

const rotuloDaChance = (chance: number | null) => (chance == null ? 'Receita ponderada' : `Receita ponderada (chance ${chance}%)`);

function Linha(props: { rotulo: string; valor: string; forte?: boolean; alerta?: boolean }) {
  const { rotulo, valor, forte = false, alerta = false } = props;
  return (
    <div className="flex items-center justify-between py-1 text-sm">
      <span className="text-muted-foreground">{rotulo}</span>
      <span className={cn('tabular-nums', forte && 'font-semibold', alerta && 'text-destructive')}>{valor}</span>
    </div>
  );
}

/** Percentual puro (US-0060): a receita ponderada pela chance do serviço e a margem sobre ela. */
export function ReceitaPonderada(props: PropsDaReceitaPonderada) {
  const { cheia, chance, custos, despesas, minimo } = props;
  const r = ponderarPercentual(cheia, chance, custos, despesas);
  return (
    <div className="mt-2 rounded-lg border p-3">
      <Linha rotulo={rotuloDaChance(chance)} valor={formatCurrency(r.ponderada)} forte />
      <Linha rotulo="Margem sobre a ponderada" valor={`${r.margemPercent.toFixed(1)}%`} alerta={r.margemPercent < minimo} />
    </div>
  );
}

/**
 * Escopo fixo + Percentual (US-0060): o fixo sai do markup e o percentual vem por cima, com o benefício
 * potencial e o percentual. A margem mostrada é a do conjunto (fixo + percentual ponderado).
 */
export function PercentualAdicional(props: PropsDoPercentualAdicional) {
  const { ativo, percentual, base, onPercentual, onBase, chance, calculo, despesas, minimo } = props;
  if (!ativo) return null;
  const cheio = base * (percentual / 100);
  const conjunto = margemDoConjunto(calculo, cheio, chance, despesas);
  return (
    <div className="space-y-3 rounded-lg border p-4">
      <p className="ui-label">Percentual</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="percentual-base">Benefício potencial</Label>
          <CurrencyInput id="percentual-base" value={base} onValueChange={onBase} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="percentual-taxa">Percentual (%)</Label>
          <Input id="percentual-taxa" type="number" min={0} max={100} step={0.1} value={percentual} onChange={(e) => onPercentual(Number(e.target.value) || 0)} />
        </div>
      </div>
      <Linha rotulo="Percentual cheio" valor={formatCurrency(cheio)} />
      <Linha rotulo={rotuloDaChance(chance)} valor={formatCurrency(conjunto.ponderada)} />
      <Linha rotulo="Fixo + percentual ponderado" valor={formatCurrency(conjunto.receita)} forte />
      <Linha rotulo="Margem do conjunto" valor={`${conjunto.margemPercent.toFixed(1)}%`} alerta={conjunto.margemPercent < minimo} />
    </div>
  );
}

/** Na página do orçamento: o percentual que vem por cima do fixo, cheio e ponderado. */
export function PercentualNoDetalhe(props: PropsDoPercentualNoDetalhe) {
  const { orcamento } = props;
  const chance = useChanceDoServico(orcamento.service_id ?? '');
  const { percentual, base } = percentualAdicionalGravado(orcamento);
  if (!percentual || !base) return null;
  const cheio = base * (percentual / 100);
  const ponderado = chance == null ? cheio : cheio * (chance / 100);
  return (
    <>
      <Linha rotulo={`Percentual (${percentual}% de ${formatCurrency(base)})`} valor={formatCurrency(cheio)} />
      <Linha rotulo={rotuloDaChance(chance)} valor={formatCurrency(ponderado)} />
    </>
  );
}
