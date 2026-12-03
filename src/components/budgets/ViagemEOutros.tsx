import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CurrencyInput } from '@/components/ui/currency-input';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CATEGORIAS_DE_VIAGEM_E_OUTROS, ROTULO_DA_CATEGORIA } from '@/lib/budget/custosDoOrcamento.constants';
import { categoriaDoCusto } from '@/lib/budget/custosDoOrcamento';
import { formatCurrency } from '@/lib/formatters';
import type { BudgetMaterialInput } from '@/types/budget';
import type { CategoriaDoCusto, PropsDeViagemEOutros } from '@/types/custosDoOrcamento';

/** Viagem e "Outros" (US-0063): custos pontuais previstos pelo comercial; o real o GP lança no projeto. */
export function ViagemEOutros(props: PropsDeViagemEOutros) {
  const { custos, onCustos } = props;
  const trocar = (novo: BudgetMaterialInput) => onCustos(custos.map((c) => (c.tempId === novo.tempId ? novo : c)));
  const incluir = () => onCustos([...custos, { tempId: crypto.randomUUID(), description: '', value: 0, categoria: 'viagem' }]);
  const total = custos.reduce((soma, c) => soma + (c.value || 0), 0);
  return (
    <div className="space-y-2">
      {custos.map((c) => (
        <div key={c.tempId} className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[8rem_1fr_9rem_auto] sm:items-center">
          <Select value={categoriaDoCusto(c)} onValueChange={(v) => trocar({ ...c, categoria: v as CategoriaDoCusto })}>
            <SelectTrigger aria-label="Tipo do custo" className="h-8"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CATEGORIAS_DE_VIAGEM_E_OUTROS.map((cat) => <SelectItem key={cat} value={cat}>{ROTULO_DA_CATEGORIA[cat]}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input aria-label="Descrição" value={c.description} className="h-8 text-sm"
            onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
            onChange={(e) => trocar({ ...c, description: e.target.value })} />
          <CurrencyInput aria-label="Valor" value={c.value} className="h-8 text-sm" onValueChange={(value) => trocar({ ...c, value })} />
          <Button type="button" variant="ghost" size="icon" aria-label="Remover" onClick={() => onCustos(custos.filter((x) => x.tempId !== c.tempId))}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" className="w-full border-dashed" onClick={incluir}>
        <Plus className="mr-1.5 h-4 w-4" /> Adicionar viagem ou outro custo
      </Button>
      {custos.length > 0 && (
        <div className="flex items-center justify-between border-t pt-2 text-sm">
          <span className="text-muted-foreground">Total viagem e outros</span>
          <span className="font-semibold tabular-nums">{formatCurrency(total)}</span>
        </div>
      )}
    </div>
  );
}
