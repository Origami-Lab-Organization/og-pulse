import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { CurrencyInput } from '@/components/ui/currency-input';
import { usePortfolioGoals, useSavePortfolioGoals } from '@/hooks/usePortfolioGoals';
import { useParteDoSalvarJunto, useSalvarJunto } from '@/hooks/useSalvarJunto';
import { CartaoDeConfiguracao } from '@/components/configuracoes/CartaoDeConfiguracao';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const currentYear = new Date().getFullYear();
const YEARS = [currentYear - 1, currentYear, currentYear + 1];

/**
 * Metas do portfólio por ano (US-0036): receita do ano e margem bruta. Provisório até as metas
 * virem da Estratégia. A meta de margem de cada projeto continua no cartão "Meta de projeto".
 *
 * US-0069 e releitura: ano num seletor e linhas "rótulo — campo". Sem botão próprio (Victor,
 * 02/12/2026): é uma parte do Salvar único do Financeiro, e gravar a meta não gera versão da
 * política de preço.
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

  const descartar = () => {
    setRevenue(salvoReceita);
    setMargin(salvoMargem);
    setError(null);
  };

  const salvar = async () => {
    const marginValue = Number(margin.replace(',', '.'));
    const invalido = erroDasMetas(revenue, marginValue);
    setError(invalido);
    if (invalido) throw new Error(invalido);
    await save.mutateAsync({ year, revenueTarget: revenue, grossMarginTargetPercent: marginValue });
  };

  useParteDoSalvarJunto({ sujo, salvar, descartar });
  // Enter num campo vale o Salvar da tela, que grava também o que mudou na política.
  const salvarTela = useSalvarJunto().salvar;

  return (
    <div>
      <CartaoDeConfiguracao
        titulo="Metas do portfólio"
        semRecuo
        extra={
          <Select value={String(year)} onValueChange={(v) => setYear(Number(v))} disabled={sujo}>
            <SelectTrigger className="h-8 w-24 font-mono" aria-label="Ano das metas">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {YEARS.map((y) => (
                <SelectItem key={y} value={String(y)} className="font-mono">
                  {y}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void salvarTela();
          }}
        >
          <div className="flex min-h-[56px] items-center justify-between gap-4 px-5 py-2">
            <Label htmlFor="goals-revenue" className="flex-1 text-sm font-normal text-muted-foreground">
              Receita de {year}
            </Label>
            <CurrencyInput id="goals-revenue" value={revenue} onValueChange={setRevenue} disabled={isLoading} className="h-9 w-48 text-right font-mono" />
          </div>
          <div className="flex min-h-[56px] items-center justify-between gap-4 border-t px-5 py-2">
            <Label htmlFor="goals-margin" className="flex-1 text-sm font-normal text-muted-foreground">
              Margem bruta do portfólio
            </Label>
            <div className="relative w-28">
              <Input
                id="goals-margin"
                inputMode="decimal"
                value={margin}
                onChange={(e) => setMargin(e.target.value)}
                disabled={isLoading}
                className="h-9 pr-7 text-right font-mono tabular-nums"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          </div>
          {error && <p className="px-5 pb-3 text-sm text-destructive">{error}</p>}
        </form>
      </CartaoDeConfiguracao>
    </div>
  );
}

function erroDasMetas(receita: number, margem: number): string | null {
  if (!(receita > 0)) return 'Informe a meta de receita do ano.';
  if (!(margem > 0 && margem < 100)) return 'A meta de margem fica entre 0 e 100%.';
  return null;
}
