import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CurrencyInput } from '@/components/ui/currency-input';
import { usePortfolioGoals, useSavePortfolioGoals } from '@/hooks/usePortfolioGoals';
import { BarraDeSalvar } from '@/components/configuracoes/BarraDeSalvar';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { ControleSegmentado } from '@/components/configuracoes/ControleSegmentado';

const currentYear = new Date().getFullYear();
const YEARS = [currentYear - 1, currentYear, currentYear + 1];

/**
 * Metas do portfólio por ano (US-0036): receita do ano e margem bruta. Provisório até as metas
 * virem da Estratégia. A meta de margem de cada projeto continua no cartão "Meta de projeto".
 *
 * US-0069: ano no controle segmentado, e "Salvar metas de {ano}" na barra só com alteração.
 */
export function PortfolioGoalsForm() {
  const [year, setYear] = useState(currentYear);
  const { data: goals, isLoading } = usePortfolioGoals(year);
  const save = useSavePortfolioGoals();
  const [revenue, setRevenue] = useState(0);
  const [margin, setMargin] = useState('');
  const [error, setError] = useState<string | null>(null);

  const salvoReceita = goals?.revenueTarget ?? 0;
  const salvoMargem = goals ? String(goals.grossMarginTargetPercent).replace('.', ',') : '';

  useEffect(() => {
    setRevenue(salvoReceita);
    setMargin(salvoMargem);
    setError(null);
  }, [salvoReceita, salvoMargem, year]);

  const sujo = revenue !== salvoReceita || margin !== salvoMargem;

  const salvar = () => {
    const marginValue = Number(margin.replace(',', '.'));
    if (!(revenue > 0)) return setError('Informe a meta de receita do ano.');
    if (!(marginValue > 0 && marginValue < 100)) return setError('A meta de margem fica entre 0 e 100%.');
    setError(null);
    save.mutate({ year, revenueTarget: revenue, grossMarginTargetPercent: marginValue });
  };

  return (
    <div className="max-w-5xl">
      <BarraDeSalvar
        sujo={sujo}
        salvando={save.isPending}
        onSalvar={salvar}
        onDescartar={() => {
          setRevenue(salvoReceita);
          setMargin(salvoMargem);
          setError(null);
        }}
        rotuloSalvar={`Salvar metas de ${year}`}
      />
      <CartaoDeConfiguracao
        titulo="Metas do portfólio"
        extra={
          <ControleSegmentado
            valor={String(year)}
            opcoes={YEARS.map((y) => ({ valor: String(y), rotulo: String(y) }))}
            onChange={(v) => setYear(Number(v))}
            rotuloAcessivel="Ano das metas"
            disabled={sujo}
          />
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            salvar();
          }}
          className="grid gap-4 sm:grid-cols-2"
        >
          <div className="grid gap-1.5">
            <Label htmlFor="goals-revenue" className="text-xs text-muted-foreground">Receita de {year}</Label>
            <CurrencyInput id="goals-revenue" value={revenue} onValueChange={setRevenue} disabled={isLoading} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="goals-margin" className="text-xs text-muted-foreground">Margem bruta do portfólio</Label>
            <div className="relative">
              <Input
                id="goals-margin"
                inputMode="decimal"
                value={margin}
                onChange={(e) => setMargin(e.target.value)}
                disabled={isLoading}
                className="pr-7 text-right font-mono tabular-nums"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          </div>
          {error && <p className="text-sm text-destructive sm:col-span-2">{error}</p>}
        </form>
      </CartaoDeConfiguracao>
    </div>
  );
}
